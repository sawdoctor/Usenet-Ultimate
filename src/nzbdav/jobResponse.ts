/** Explicit single-job identifiers. Never trim, split, decode or coerce.
 * InfiniDysk emits canonical hyphenated UUIDs; SABnzbd emits SABnzbd_nzo_*.
 * Arbitrary alphanumeric strings are not safe selectors.
 */
export function validJobId(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 128 || /\s/.test(value)) return false;
  if (/^(all|failed)$/i.test(value)) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
    || /^SABnzbd_nzo_[A-Za-z0-9_-]+$/.test(value);
}

export function validJobBatch(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  // Array.every skips holes: inspect every position explicitly.
  for (const id of value) if (!validJobId(id)) return false;
  return true;
}

function hasExplicitError(error: unknown): boolean {
  return error !== undefined && error !== null && error !== '' && error !== false;
}

/** HTTP success alone does not establish that a destructive operation succeeded. */
export async function operationVerdict(response: Response): Promise<'confirmed' | 'failed' | 'unknown'> {
  if (!response.ok) return 'failed';
  try {
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) return 'unknown';
    const result = value as { status?: unknown; error?: unknown };
    if (result.status === false || hasExplicitError(result.error)) return 'failed';
    return result.status === true ? 'confirmed' : 'unknown';
  } catch {
    return 'unknown';
  }
}

export function submittedJobId(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const response = value as { nzo_ids?: unknown; status?: unknown; error?: unknown };
  if (Array.isArray(value) || hasExplicitError(response.error)) return undefined;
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
