/** Fixed vocabulary for untrusted upstream failure diagnostics.
 * Never return an upstream message, body, URL, credential, or header.
 */
export type OutcomeBucket = 'missing_articles' | 'repair_failed' | 'passworded' | 'other';

export function classifyFailMessage(msg: string | undefined): OutcomeBucket {
  const s = (msg || '').toLowerCase();
  if (/password|encrypt/.test(s)) return 'passworded';
  if (/repair|par2|not enough.*blocks/.test(s)) return 'repair_failed';
  if (/missing|article|segment|430|not found/.test(s)) return 'missing_articles';
  return 'other';
}

export function safeDownloadFailure(message: unknown): string {
  const category = classifyFailMessage(typeof message === 'string' ? message : undefined);
  switch (category) {
    case 'passworded': return 'Password or encrypted archive failure';
    case 'repair_failed': return 'Repair failed';
    case 'missing_articles': return 'Missing articles';
    default: return 'Download failed (upstream details withheld)';
  }
}
