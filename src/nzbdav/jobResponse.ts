/** SAB-compatible single-job response. No coercion of untrusted IDs. */
export function validJobId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export function submittedJobId(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const response = value as { nzo_ids?: unknown; status?: unknown };
  if (response.status !== undefined && response.status !== true) return undefined;
  if (!Array.isArray(response.nzo_ids) || response.nzo_ids.length !== 1) return undefined;
  return validJobId(response.nzo_ids[0]) ? response.nzo_ids[0] : undefined;
}

export function queueStatusLabel(value: unknown): string {
  if (typeof value !== 'string') return 'unknown';
  const status = value.toLowerCase();
  return ['queued','paused','downloading','processing','verifying','repairing','extracting','moving','completed','failed','fetching'].includes(status)
    ? status : 'unknown';
}
