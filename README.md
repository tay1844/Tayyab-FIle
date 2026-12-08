# IP Phone Centralized Document Management & Smart Search System

A 100% free, browser-local corporate document management, automated data extraction, multi-year analytics, and smart search web application for IP Phone inventories, warranties, repairs, DOA approvals, and CAPEX records.

- **Zero Monthly Fees & Zero Paid APIs**: No Google Cloud billing, no Cloud Run, no paid AI APIs, and no external servers required.
- **100% Browser-Local Persistence**: Saves all indexed IP Phone records, categories, years, upload history, and full original Excel/Word/PDF files directly inside your browser using IndexedDB and localStorage, with one-click `.zip` full workspace backup & restore.
- **Free Permanent Hosting**: Ready out of the box for **GitHub Pages** (via the included `.github/workflows/deploy.yml` workflow) or **Netlify** (`netlify.toml`).

---

## Key Features
- **Corporate Dashboard**: Total IP Phones, Total Records, Total Uploaded Documents, Year-wise Records, Active IP Phones, Faulty IP Phones, Warranty Expired, Under Repair, and Replacement Records.
- **Bulk Folder Upload**: Upload entire year folders (2025, 2026, 2027, 2028, and unlimited future years) including nested subfolders with `.xlsx`, `.xls`, `.csv`, `.docx`, `.doc`, and `.pdf` files.
- **Automated Extraction & 16 Categories**: Automatically scans spreadsheets, Word documents, and PDFs and organizes records into 16 standardized IP Phone categories.
- **Original Document Access**: Every search result links directly to its original file, folder path, Excel sheet name, row number, or PDF page, with built-in preview and original file download.
- **Non-Destructive Duplicate Detection**: Flags duplicate serial numbers, MAC addresses, asset tags, or identical files without deleting or modifying original documents.
- **Export & Full Backup**: Export search results to Excel (`.xlsx`) or export your entire local database + original files as a `.zip` backup anytime.

---

## Free Publishing Guide: GitHub Pages (No Coding Required)

### Step 1: Upload Project to GitHub
1. Download and extract `ip-phone-dms-free-hosting.zip`.
2. Open your GitHub repository: `https://github.com/tay1844/Tayyab-FIle`.
3. Upload all extracted files and folders (making sure `.github/workflows/deploy.yml`, `public/.nojekyll`, `index.html`, `package.json`, `vite.config.ts`, and `src/` are included) and commit changes to `main`.
4. In `.github/workflows/`, keep **only** `deploy.yml` (delete any `jekyll-gh-pages.yml` or `static.yml` files if present, as those deploy unbuilt files and cause a white screen).

### Step 2: Turn On Free GitHub Pages
1. In your GitHub repository, click **Settings** → **Pages**.
2. Under **Build and deployment** → **Source**, choose **GitHub Actions**.
3. GitHub will automatically run the **Deploy to GitHub Pages** workflow to build `dist/` and publish your website at:
   `https://tay1844.github.io/Tayyab-FIle/`

*(Optional Alternative: You can also connect the same GitHub repository to Netlify's free tier; `netlify.toml` is already included.)*
