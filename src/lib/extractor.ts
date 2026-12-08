import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  CategoryName,
  DocumentFile,
  PhoneRecord,
  RecordStatus,
  SupportedFileType,
} from '../types/dms';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedFileOutput {
  document: Omit<DocumentFile, 'uploadedAt' | 'updatedAt'>;
  records: Omit<PhoneRecord, 'createdAt' | 'updatedAt'>[];
  detectedYear: number;
  duplicatesCount: number;
}

export interface DuplicateLookup {
  fileHashes: Map<string, string>;
  serials: Map<string, string>;
  macs: Map<string, string>;
  assets: Map<string, string>;
}

const clamp = (val: string, max: number): string => {
  const s = (val || '').trim();
  return s.length > max ? s.slice(0, max) : s;
};

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getSupportedFileType(fileName: string): SupportedFileType | null {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'docx' || ext === 'doc' || ext === 'pdf') {
    return ext;
  }
  return null;
}

export function detectYearFromText(
  folderPath: string,
  fileName: string,
  textSample: string,
  fallbackYear: number,
): number {
  const pathMatch = `${folderPath}/${fileName}`.match(/\b(199\d|20\d{2})\b/);
  if (pathMatch) {
    const parsed = Number(pathMatch[1]);
    if (parsed >= 1990 && parsed <= 2100) return parsed;
  }
  const contentMatch = textSample.slice(0, 2000).match(/\b(20\d{2})\b/);
  if (contentMatch) {
    const parsed = Number(contentMatch[1]);
    if (parsed >= 2000 && parsed <= 2100) return parsed;
  }
  return fallbackYear;
}

export function classifyCategory(
  folderPath: string,
  fileName: string,
  sheetName: string,
  text: string,
  status: RecordStatus,
): CategoryName {
  const hay = `${folderPath} ${fileName} ${sheetName} ${text}`.toLowerCase();

  if (/\bdoa\b|dead on arrival/.test(hay)) return 'DOA Approvals';
  if (/\bcapex\b|capital expenditure|budget approval|procurement request/.test(hay)) return 'CAPEX Requests';
  if (/replace|replacement|swap|swapped/.test(hay) || status === 'Replaced') return 'Replacement Records';
  if (/faulty|damaged|broken|defective|dead/.test(hay) || status === 'Faulty') return 'Faulty/Damaged Phones';
  if (/repair|maintenance|rma|service ticket|servicing/.test(hay) || status === 'Under Repair') return 'Repair & Maintenance';
  if (/warranty|amc|support expiry|coverage/.test(hay) || status === 'Warranty Expired') return 'Warranty Information';
  if (/vendor|supplier|distributor|oem|invoice|po\b/.test(hay)) return 'Vendor Details';
  if (/technical report|diagnostic|network log|firmware|sip report/.test(hay)) return 'Technical Reports';
  if (/asset|fixed asset|asset tag|asset register/.test(hay)) return 'Asset Details';
  if (/mac address|mac list|mac table/.test(hay)) return 'MAC Addresses';
  if (/ip address|subnet|ip plan|ip allocation/.test(hay)) return 'IP Addresses';
  if (/serial number|serial list|s\/n/.test(hay)) return 'Serial Numbers';
  if (/employee|staff|user list|directory|assignee/.test(hay)) return 'Employee Details';
  if (/department|division|cost center/.test(hay)) return 'Department Records';
  if (/location|site|branch|building|floor/.test(hay)) return 'Location Records';
  return 'IP Phone Inventory';
}

export function normalizeStatus(rawStatus: string, warrantyRaw: string, contextText: string): RecordStatus {
  const s = `${rawStatus} ${warrantyRaw}`.toLowerCase();
  const ctx = contextText.toLowerCase();

  if (/\bdoa\b|dead on arrival/.test(s)) return 'DOA';
  if (/under repair|repairing|rma|in service|sent for repair/.test(s)) return 'Under Repair';
  if (/faulty|damaged|broken|defective|not working|dead|failed/.test(s)) return 'Faulty';
  if (/replaced|swapped|decommissioned/.test(s)) return 'Replaced';
  if (/warranty expired|expired|out of warranty|no warranty/.test(s)) return 'Warranty Expired';
  if (/active|working|operational|deployed|in use|online|ok|good/.test(s)) return 'Active';

  if (/\bdoa\b|dead on arrival/.test(ctx)) return 'DOA';
  if (/warranty expired/.test(ctx)) return 'Warranty Expired';
  return 'Unspecified';
}

type FieldKey =
  | 'employeeName'
  | 'serialNumber'
  | 'ipAddress'
  | 'macAddress'
  | 'phoneNumber'
  | 'assetNumber'
  | 'department'
  | 'location'
  | 'modelNumber'
  | 'vendor'
  | 'status'
  | 'warrantyStatus'
  | 'warrantyExpiry'
  | 'recordDate';

const HEADER_RULES: { field: FieldKey; patterns: RegExp[] }[] = [
  { field: 'employeeName', patterns: [/employee/i, /emp\s*name/i, /^user$/i, /user\s*name/i, /assign/i, /staff/i, /custodian/i, /holder/i, /^name$/i, /full\s*name/i] },
  { field: 'serialNumber', patterns: [/serial/i, /^s\/n$/i, /^sn$/i, /s\.n/i] },
  { field: 'ipAddress', patterns: [/^ip$/i, /ip\s*addr/i, /ipv4/i, /host\s*ip/i, /phone\s*ip/i] },
  { field: 'macAddress', patterns: [/mac/i, /physical\s*addr/i, /eth\s*addr/i] },
  { field: 'phoneNumber', patterns: [/ext/i, /phone\s*no/i, /phone\s*num/i, /telephone/i, /directory\s*num/i, /^dn$/i, /^did$/i, /^line$/i, /^tel$/i] },
  { field: 'assetNumber', patterns: [/asset/i, /inventory\s*id/i, /tag\s*no/i, /fixed\s*asset/i] },
  { field: 'department', patterns: [/dept/i, /department/i, /division/i, /cost\s*center/i, /^unit$/i, /team/i] },
  { field: 'location', patterns: [/location/i, /^loc$/i, /site/i, /branch/i, /building/i, /floor/i, /office/i, /room/i, /city/i] },
  { field: 'modelNumber', patterns: [/model/i, /hardware/i, /device\s*type/i, /phone\s*type/i, /^item$/i] },
  { field: 'vendor', patterns: [/vendor/i, /supplier/i, /manufacturer/i, /^oem$/i, /distributor/i] },
  { field: 'status', patterns: [/status/i, /condition/i, /^state$/i, /operational/i] },
  { field: 'warrantyExpiry', patterns: [/warranty\s*exp/i, /warranty\s*end/i, /support\s*end/i, /expir/i] },
  { field: 'warrantyStatus', patterns: [/warranty/i, /amc/i, /coverage/i] },
  { field: 'recordDate', patterns: [/^date$/i, /purchase\s*date/i, /issue\s*date/i, /report\s*date/i, /install\s*date/i, /invoice\s*date/i] },
];

function matchHeader(headerText: string): FieldKey | null {
  const cleaned = headerText.replace(/[_-]+/g, ' ').trim();
  if (!cleaned) return null;
  for (const rule of HEADER_RULES) {
    if (rule.patterns.some((p) => p.test(cleaned))) {
      return rule.field;
    }
  }
  return null;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).replace(/\s+/g, ' ').trim();
}

function buildSearchableText(rec: {
  documentName: string;
  folderPath: string;
  year: number;
  category: string;
  sheetName: string;
  employeeName: string;
  serialNumber: string;
  ipAddress: string;
  macAddress: string;
  phoneNumber: string;
  assetNumber: string;
  department: string;
  location: string;
  modelNumber: string;
  vendor: string;
  status: string;
  warrantyStatus: string;
  warrantyExpiry: string;
  recordDate: string;
  rawExcerpt: string;
}): string {
  return clamp(
    [
      rec.employeeName,
      rec.serialNumber,
      rec.ipAddress,
      rec.macAddress,
      rec.phoneNumber,
      rec.assetNumber,
      rec.department,
      rec.location,
      rec.modelNumber,
      rec.vendor,
      rec.status,
      rec.warrantyStatus,
      rec.warrantyExpiry,
      rec.recordDate,
      rec.category,
      rec.documentName,
      rec.folderPath,
      rec.sheetName,
      String(rec.year),
      rec.rawExcerpt,
    ]
      .filter(Boolean)
      .join(' | ')
      .toLowerCase(),
    2500,
  );
}

function checkDuplicate(
  candidate: { serialNumber: string; macAddress: string; assetNumber: string },
  docLabel: string,
  shaDuplicateLabel: string | undefined,
  lookup: DuplicateLookup,
): { isDuplicate: boolean; reason: string } {
  const reasons: string[] = [];

  if (shaDuplicateLabel) {
    reasons.push(`Identical file checksum already exists (${shaDuplicateLabel})`);
  }
  const sn = candidate.serialNumber.trim().toUpperCase();
  if (sn && sn.length >= 3) {
    const prev = lookup.serials.get(sn);
    if (prev) reasons.push(`Duplicate Serial ${sn} (previously in ${prev})`);
    else lookup.serials.set(sn, docLabel);
  }

  const mac = candidate.macAddress.trim().toUpperCase().replace(/[-.]/g, ':');
  if (mac && mac.length >= 6) {
    const prev = lookup.macs.get(mac);
    if (prev) reasons.push(`Duplicate MAC ${mac} (previously in ${prev})`);
    else lookup.macs.set(mac, docLabel);
  }

  const asset = candidate.assetNumber.trim().toUpperCase();
  if (asset && asset.length >= 2) {
    const prev = lookup.assets.get(asset);
    if (prev) reasons.push(`Duplicate Asset ${asset} (previously in ${prev})`);
    else lookup.assets.set(asset, docLabel);
  }

  return {
    isDuplicate: reasons.length > 0,
    reason: clamp(reasons.join('; '), 256),
  };
}

function extractEntitiesFromTextBlock(text: string): Partial<Record<FieldKey, string>> {
  const ipMatch = text.match(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/);
  const macMatch = text.match(
    /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b|\b(?:[0-9A-Fa-f]{4}\.){2}[0-9A-Fa-f]{4}\b/,
  );
  const serialMatch = text.match(/(?:serial(?:\s*(?:no|number|#))?|s\/n)\s*[:=\-#]?\s*([A-Za-z0-9\-_]{4,32})/i);
  const assetMatch = text.match(/(?:asset(?:\s*(?:id|no|number|tag))?)\s*[:=\-#]?\s*([A-Za-z0-9\-_]{3,32})/i);
  const extMatch = text.match(/(?:ext(?:ension)?|phone(?:\s*(?:no|number))?|dn)\s*[:=\-#]?\s*(\+?[0-9][0-9\-\s]{2,18}[0-9])/i);
  const empMatch = text.match(/(?:employee(?:\s*name)?|assigned\s*to|user(?:\s*name)?|staff)\s*[:=\-]\s*([A-Za-z][A-Za-z .'-]{1,60})/i);
  const deptMatch = text.match(/(?:department|dept|division)\s*[:=\-]\s*([A-Za-z0-9 &\/-]{2,50})/i);
  const locMatch = text.match(/(?:location|site|office|building|floor)\s*[:=\-]\s*([A-Za-z0-9 ,\/-]{2,60})/i);
  const modelMatch = text.match(
    /(?:model(?:\s*(?:no|number))?)\s*[:=\-]\s*([A-Za-z0-9\-_/ ]{2,40})|\b((?:Cisco|Yealink|Poly|Polycom|Avaya|Grandstream|Fanvil|Mitel|Snom)\s+[A-Za-z0-9\-]{2,20})\b/i,
  );
  const vendorMatch = text.match(/(?:vendor|supplier|oem)\s*[:=\-]\s*([A-Za-z0-9 &.,'-]{2,50})/i);
  const dateMatch = text.match(/\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/);
  const warrantyExpMatch = text.match(/(?:warranty\s*(?:expiry|end|until)|valid\s*until)\s*[:=\-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i);

  return {
    ipAddress: ipMatch?.[0] || '',
    macAddress: macMatch?.[0] || '',
    serialNumber: serialMatch?.[1] || '',
    assetNumber: assetMatch?.[1] || '',
    phoneNumber: extMatch?.[1]?.trim() || '',
    employeeName: empMatch?.[1]?.trim() || '',
    department: deptMatch?.[1]?.trim() || '',
    location: locMatch?.[1]?.trim() || '',
    modelNumber: (modelMatch?.[1] || modelMatch?.[2] || '').trim(),
    vendor: vendorMatch?.[1]?.trim() || '',
    recordDate: dateMatch?.[1] || '',
    warrantyExpiry: warrantyExpMatch?.[1] || '',
  };
}

function extractLegacyDocText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const asciiMatches: string[] = [];
  let current = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 5) asciiMatches.push(current.trim());
      current = '';
    }
  }
  if (current.trim().length >= 5) asciiMatches.push(current.trim());
  return asciiMatches.join('\n').replace(/\n{3,}/g, '\n\n');
}

export async function parseAndExtractFile(params: {
  file: File;
  folderPath: string;
  ownerId: string;
  batchId: string;
  defaultYear: number;
  manualYearOverride: number | null;
  duplicateLookup: DuplicateLookup;
}): Promise<ParsedFileOutput> {
  const { file, folderPath, ownerId, batchId, defaultYear, manualYearOverride, duplicateLookup } = params;
  const fileType = getSupportedFileType(file.name);
  if (!fileType) {
    throw new Error(`Unsupported file format: ${file.name}`);
  }

  const buffer = await file.arrayBuffer();
  const sha256 = await computeSha256(buffer);
  const existingFileLabel = duplicateLookup.fileHashes.get(sha256);

  const docId = createSafeId('doc');
  const records: Omit<PhoneRecord, 'createdAt' | 'updatedAt'>[] = [];
  let sheetNames: string[] = [];
  let rawTextPreview = '';
  let detectedYear = manualYearOverride ?? defaultYear;
  let duplicatesCount = 0;
  let processingStatus: 'indexed' | 'partial' | 'error' = 'indexed';
  let errorMessage = '';

  const docLabel = folderPath ? `${folderPath}/${file.name}` : file.name;

  try {
    if (fileType === 'xlsx' || fileType === 'xls' || fileType === 'csv') {
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      sheetNames = workbook.SheetNames.slice(0, 50).map((s) => clamp(s, 128));
      const previewParts: string[] = [];

      // Collect sample text first for year detection
      for (const sName of workbook.SheetNames.slice(0, 3)) {
        const sheet = workbook.Sheets[sName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
        for (const r of rows.slice(0, 15)) {
          previewParts.push(r.map(formatCellValue).filter(Boolean).join(' | '));
        }
      }
      const sampleText = previewParts.join('\n');
      if (!manualYearOverride) {
        detectedYear = detectYearFromText(folderPath, file.name, sampleText, defaultYear);
      }

      if (!existingFileLabel) {
        duplicateLookup.fileHashes.set(sha256, `${docLabel} (${detectedYear})`);
      }

      for (const sName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
        if (rows.length === 0) continue;

        // Find best header row within first 15 rows
        let headerRowIdx = -1;
        let bestScore = 0;
        const scanLimit = Math.min(rows.length, 15);
        for (let r = 0; r < scanLimit; r++) {
          const row = rows[r];
          if (!Array.isArray(row)) continue;
          let score = 0;
          for (const cell of row) {
            if (matchHeader(formatCellValue(cell))) score += 1;
          }
          if (score > bestScore) {
            bestScore = score;
            headerRowIdx = r;
          }
        }

        const headers =
          headerRowIdx >= 0
            ? rows[headerRowIdx].map((c) => formatCellValue(c))
            : [];
        const fieldMap = headers.map((h) => matchHeader(h));
        const startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

        for (let r = startRow; r < rows.length; r++) {
          const row = rows[r];
          if (!Array.isArray(row)) continue;
          const nonEmptyCells = row.map(formatCellValue);
          if (nonEmptyCells.every((c) => !c)) continue;

          const extracted: Partial<Record<FieldKey, string>> = {};
          const excerptPairs: string[] = [];

          for (let col = 0; col < nonEmptyCells.length; col++) {
            const val = nonEmptyCells[col];
            if (!val) continue;
            const headerLabel = headers[col] || `Col ${col + 1}`;
            excerptPairs.push(`${headerLabel}: ${val}`);
            const mapped = fieldMap[col];
            if (mapped && !extracted[mapped]) {
              extracted[mapped] = val;
            }
          }

          const rowLine = excerptPairs.join(' · ');
          // Fallback regex extraction on row text if columns weren't clearly labeled
          const regexFallback = extractEntitiesFromTextBlock(rowLine);
          const employeeName = clamp(extracted.employeeName || regexFallback.employeeName || '', 160);
          const serialNumber = clamp(extracted.serialNumber || regexFallback.serialNumber || '', 128);
          const ipAddress = clamp(extracted.ipAddress || regexFallback.ipAddress || '', 64);
          const macAddress = clamp(extracted.macAddress || regexFallback.macAddress || '', 64);
          const phoneNumber = clamp(extracted.phoneNumber || regexFallback.phoneNumber || '', 64);
          const assetNumber = clamp(extracted.assetNumber || regexFallback.assetNumber || '', 128);
          const department = clamp(extracted.department || regexFallback.department || '', 128);
          const location = clamp(extracted.location || regexFallback.location || '', 160);
          const modelNumber = clamp(extracted.modelNumber || regexFallback.modelNumber || '', 128);
          const vendor = clamp(extracted.vendor || regexFallback.vendor || '', 128);
          const warrantyStatus = clamp(extracted.warrantyStatus || '', 64);
          const warrantyExpiry = clamp(extracted.warrantyExpiry || regexFallback.warrantyExpiry || '', 64);
          const recordDate = clamp(extracted.recordDate || regexFallback.recordDate || '', 64);

          const status = normalizeStatus(extracted.status || '', warrantyStatus, rowLine);
          const category = classifyCategory(folderPath, file.name, sName, rowLine, status);
          const dup = checkDuplicate(
            { serialNumber, macAddress, assetNumber },
            `${docLabel} (${detectedYear})`,
            existingFileLabel,
            duplicateLookup,
          );
          if (dup.isDuplicate) duplicatesCount += 1;

          const rawExcerpt = clamp(rowLine, 1500);
          const searchableText = buildSearchableText({
            documentName: file.name,
            folderPath,
            year: detectedYear,
            category,
            sheetName: sName,
            employeeName,
            serialNumber,
            ipAddress,
            macAddress,
            phoneNumber,
            assetNumber,
            department,
            location,
            modelNumber,
            vendor,
            status,
            warrantyStatus,
            warrantyExpiry,
            recordDate,
            rawExcerpt,
          });

          records.push({
            id: createSafeId('rec'),
            ownerId,
            documentId: docId,
            documentName: clamp(file.name, 255),
            folderPath: clamp(folderPath, 512),
            fileType,
            year: detectedYear,
            category: clamp(category, 64),
            sheetName: clamp(sName, 128),
            rowNumber: r + 1,
            pageNumber: 0,
            employeeName,
            serialNumber,
            ipAddress,
            macAddress,
            phoneNumber,
            assetNumber,
            department,
            location,
            modelNumber,
            vendor,
            status,
            warrantyStatus,
            warrantyExpiry,
            recordDate,
            isDuplicate: dup.isDuplicate,
            duplicateReason: dup.reason,
            rawExcerpt,
            searchableText,
          });
        }
      }

      rawTextPreview = clamp(previewParts.join('\n'), 8000);
    } else if (fileType === 'docx' || fileType === 'doc') {
      let fullText = '';
      if (fileType === 'docx') {
        const res = await mammoth.extractRawText({ arrayBuffer: buffer });
        fullText = res.value || '';
      } else {
        fullText = extractLegacyDocText(buffer);
      }

      if (!manualYearOverride) {
        detectedYear = detectYearFromText(folderPath, file.name, fullText, defaultYear);
      }
      if (!existingFileLabel) {
        duplicateLookup.fileHashes.set(sha256, `${docLabel} (${detectedYear})`);
      }

      rawTextPreview = clamp(fullText, 8000);
      const lines = fullText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      // Group lines or extract entity-bearing blocks
      const blocks: string[] = [];
      let currentBlock: string[] = [];
      for (const line of lines) {
        currentBlock.push(line);
        const hasSignal =
          /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/.test(line) ||
          /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/.test(line) ||
          /serial|s\/n|asset/i.test(line);
        if (currentBlock.length >= 6 || (hasSignal && currentBlock.length >= 3)) {
          blocks.push(currentBlock.join(' · '));
          currentBlock = [];
        }
      }
      if (currentBlock.length > 0) {
        blocks.push(currentBlock.join(' · '));
      }

      // If document has entity matches, emit one record per matching block; otherwise 1 document-level summary record
      const entityBlocks = blocks.filter((b) => {
        const e = extractEntitiesFromTextBlock(b);
        return Boolean(e.ipAddress || e.macAddress || e.serialNumber || e.assetNumber || e.employeeName || e.modelNumber);
      });

      const targetBlocks = entityBlocks.length > 0 ? entityBlocks : [blocks.slice(0, 4).join(' · ') || file.name];

      targetBlocks.forEach((blockText, idx) => {
        const entities = extractEntitiesFromTextBlock(blockText);
        const status = normalizeStatus('', '', blockText);
        const category = classifyCategory(folderPath, file.name, '', blockText, status);
        const dup = checkDuplicate(
          {
            serialNumber: entities.serialNumber || '',
            macAddress: entities.macAddress || '',
            assetNumber: entities.assetNumber || '',
          },
          `${docLabel} (${detectedYear})`,
          existingFileLabel,
          duplicateLookup,
        );
        if (dup.isDuplicate) duplicatesCount += 1;

        const rawExcerpt = clamp(blockText, 1500);
        const recBase = {
          documentName: clamp(file.name, 255),
          folderPath: clamp(folderPath, 512),
          year: detectedYear,
          category: clamp(category, 64),
          sheetName: '',
          employeeName: clamp(entities.employeeName || '', 160),
          serialNumber: clamp(entities.serialNumber || '', 128),
          ipAddress: clamp(entities.ipAddress || '', 64),
          macAddress: clamp(entities.macAddress || '', 64),
          phoneNumber: clamp(entities.phoneNumber || '', 64),
          assetNumber: clamp(entities.assetNumber || '', 128),
          department: clamp(entities.department || '', 128),
          location: clamp(entities.location || '', 160),
          modelNumber: clamp(entities.modelNumber || '', 128),
          vendor: clamp(entities.vendor || '', 128),
          status,
          warrantyStatus: '',
          warrantyExpiry: clamp(entities.warrantyExpiry || '', 64),
          recordDate: clamp(entities.recordDate || '', 64),
          rawExcerpt,
        };

        records.push({
          id: createSafeId('rec'),
          ownerId,
          documentId: docId,
          fileType,
          rowNumber: idx + 1,
          pageNumber: 0,
          isDuplicate: dup.isDuplicate,
          duplicateReason: dup.reason,
          searchableText: buildSearchableText(recBase),
          ...recBase,
        });
      });
    } else if (fileType === 'pdf') {
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
      const pdf = await loadingTask.promise;
      const pageTexts: { page: number; text: string }[] = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const textContent = await page.getTextContent();
        const items = textContent.items as Array<{ str?: string; transform?: number[] }>;
        let lastY: number | null = null;
        let lineBuf = '';
        const pageLines: string[] = [];

        for (const item of items) {
          const str = item.str || '';
          const y = item.transform ? Math.round(item.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            if (lineBuf.trim()) pageLines.push(lineBuf.trim());
            lineBuf = str;
          } else {
            lineBuf += (lineBuf ? ' ' : '') + str;
          }
          lastY = y;
        }
        if (lineBuf.trim()) pageLines.push(lineBuf.trim());
        pageTexts.push({ page: p, text: pageLines.join('\n') });
      }

      const fullText = pageTexts.map((pt) => `[Page ${pt.page}]\n${pt.text}`).join('\n\n');
      if (!manualYearOverride) {
        detectedYear = detectYearFromText(folderPath, file.name, fullText, defaultYear);
      }
      if (!existingFileLabel) {
        duplicateLookup.fileHashes.set(sha256, `${docLabel} (${detectedYear})`);
      }

      rawTextPreview = clamp(fullText, 8000);

      for (const pt of pageTexts) {
        const lines = pt.text.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) continue;

        const matchingLines = lines.filter((l) => {
          const e = extractEntitiesFromTextBlock(l);
          return Boolean(e.ipAddress || e.macAddress || e.serialNumber || e.assetNumber);
        });

        const pageTargets = matchingLines.length > 0 ? matchingLines : [lines.slice(0, 8).join(' · ')];
        pageTargets.forEach((lineText, idx) => {
          const entities = extractEntitiesFromTextBlock(lineText);
          const status = normalizeStatus('', '', `${pt.text.slice(0, 400)} ${lineText}`);
          const category = classifyCategory(folderPath, file.name, '', `${lineText} ${pt.text.slice(0, 300)}`, status);
          const dup = checkDuplicate(
            {
              serialNumber: entities.serialNumber || '',
              macAddress: entities.macAddress || '',
              assetNumber: entities.assetNumber || '',
            },
            `${docLabel} (${detectedYear})`,
            existingFileLabel,
            duplicateLookup,
          );
          if (dup.isDuplicate) duplicatesCount += 1;

          const rawExcerpt = clamp(lineText, 1500);
          const recBase = {
            documentName: clamp(file.name, 255),
            folderPath: clamp(folderPath, 512),
            year: detectedYear,
            category: clamp(category, 64),
            sheetName: '',
            employeeName: clamp(entities.employeeName || '', 160),
            serialNumber: clamp(entities.serialNumber || '', 128),
            ipAddress: clamp(entities.ipAddress || '', 64),
            macAddress: clamp(entities.macAddress || '', 64),
            phoneNumber: clamp(entities.phoneNumber || '', 64),
            assetNumber: clamp(entities.assetNumber || '', 128),
            department: clamp(entities.department || '', 128),
            location: clamp(entities.location || '', 160),
            modelNumber: clamp(entities.modelNumber || '', 128),
            vendor: clamp(entities.vendor || '', 128),
            status,
            warrantyStatus: '',
            warrantyExpiry: clamp(entities.warrantyExpiry || '', 64),
            recordDate: clamp(entities.recordDate || '', 64),
            rawExcerpt,
          };

          records.push({
            id: createSafeId('rec'),
            ownerId,
            documentId: docId,
            fileType,
            rowNumber: idx + 1,
            pageNumber: pt.page,
            isDuplicate: dup.isDuplicate,
            duplicateReason: dup.reason,
            searchableText: buildSearchableText(recBase),
            ...recBase,
          });
        });
      }

      if (records.length === 0) {
        processingStatus = 'partial';
        errorMessage = 'PDF contained no extractable text layer (scanned image PDF). Original file stored safely.';
      }
    }
  } catch (err) {
    processingStatus = 'error';
    errorMessage = clamp(err instanceof Error ? err.message : 'Failed to parse document', 500);
  }

  const docCategory =
    records.length > 0
      ? records[0].category
      : classifyCategory(folderPath, file.name, '', rawTextPreview, 'Unspecified');

  return {
    document: {
      id: docId,
      ownerId,
      fileName: clamp(file.name, 255),
      folderPath: clamp(folderPath, 512),
      fileType,
      fileSize: file.size,
      sha256: clamp(sha256, 128),
      year: detectedYear,
      category: clamp(docCategory, 64),
      processingStatus,
      recordCount: records.length,
      sheetNames,
      rawTextPreview,
      errorMessage,
      batchId,
    },
    records,
    detectedYear,
    duplicatesCount,
  };
}
