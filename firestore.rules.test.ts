/**
 * Security Rule Verification Specification (Dirty Dozen Adversarial Suite)
 * Run with Firebase Rules Unit Testing when emulator is active.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  { name: 'Cross-Tenant Read', path: '/users/userA/documents/doc_1', actor: 'userB', op: 'get', expect: 'PERMISSION_DENIED' },
  { name: 'Cross-Tenant List', path: '/users/userA/records', actor: 'userB', op: 'list', expect: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', path: '/users/userA/years/2026', actor: 'userA_unverified', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: 'OwnerId Spoofing', path: '/users/userA/documents/doc_1', payload: { ownerId: 'userB' }, expect: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection', path: '/users/userA/records/rec_1', payload: { isAdmin: true }, expect: 'PERMISSION_DENIED' },
  { name: 'Orphaned Record Injection', path: '/users/userA/records/rec_1', payload: { documentId: 'non_existent' }, expect: 'PERMISSION_DENIED' },
  { name: 'Original Document Deletion', path: '/users/userA/documents/doc_1', op: 'delete', expect: 'PERMISSION_DENIED' },
  { name: 'Immutable SHA-256 Tampering', path: '/users/userA/documents/doc_1', op: 'update', payload: { sha256: 'tampered' }, expect: 'PERMISSION_DENIED' },
  { name: 'Client Timestamp Forgery', path: '/users/userA/years/2026', payload: { createdAt: '2020-01-01T00:00:00Z' }, expect: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: '/users/userA/documents/' + 'a'.repeat(200), op: 'create', expect: 'PERMISSION_DENIED' },
  { name: 'Oversized String Exhaustion', path: '/users/userA/documents/doc_1', payload: { rawTextPreview: 'x'.repeat(20000) }, expect: 'PERMISSION_DENIED' },
  { name: 'Unbounded Array Injection', path: '/users/userA/documents/doc_1', payload: { sheetNames: Array(60).fill('Sheet') }, expect: 'PERMISSION_DENIED' }
];
