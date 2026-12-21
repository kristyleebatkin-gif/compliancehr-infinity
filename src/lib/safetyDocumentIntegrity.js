// Validate references, not the truth of a document's contents.
export function secureDocumentUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
export function validSafetyPdf(file) {
  return Boolean(file && file.size > 0 && file.size <= 20 * 1024 * 1024 && file.type === 'application/pdf' && /\.pdf$/i.test(file.name));
}
