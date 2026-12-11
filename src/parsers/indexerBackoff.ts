/**
 * Conservative process-local indexer cooldown, adapted from contributor PR #12.
 * The caller supplies an exact account identity, not a display name.
 * No timers, retries, or background traffic. Not a shared cross-host budget.
 */
import { createHash } from 'node:crypto';

const DEFAULT_MS = 10 * 60 * 1000;
const MIN_MS = 1000;
const LIMIT_TEXT = /request limit|api limit|limit reached|too many requests/i;
const RETRY_IN = /retry in\s+(\d+)\s*(second|minute|hour|day)s?\b/i;
const UNIT_MS: Record<string, number> = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };

/** Excludes the display name so identical configured endpoint/account aliases share a cooldown. */
export function indexerAccountKey(endpoint: string, apiKey: string): string {
  return createHash('sha256').update(JSON.stringify([endpoint, apiKey])).digest('hex');
}

export function rateLimitBackoffMs(
  status: number | undefined, body: unknown, retryAfter: unknown, now = Date.now(),
): number | undefined {
  const text = typeof body === 'string' ? body : '';
  const xmlLimit = /<error\b/i.test(text) &&
    (LIMIT_TEXT.test(text) || /\bcode\s*=\s*["']429["']/i.test(text));
  if (status !== 429 && !xmlLimit) return undefined;
  const requested: number[] = [];
  const retry = RETRY_IN.exec(text);
  if (retry) requested.push(Number(retry[1]) * UNIT_MS[retry[2].toLowerCase()]);
  const header = typeof retryAfter === 'string' || typeof retryAfter === 'number'
    ? String(retryAfter).trim() : '';
  if (/^\d+$/.test(header)) {
    requested.push(Number(header) * 1000);
  } else if (header) {
    const date = Date.parse(header);
    if (Number.isFinite(date) && date > now) requested.push(date - now);
  }
  // Honor the longer instruction; never truncate a provider's requested cooldown.
  // Very large numeric instructions saturate at the largest safe timestamp.
  return Math.max(MIN_MS, Math.min(Number.MAX_SAFE_INTEGER - now,
    requested.length ? Math.max(...requested) : DEFAULT_MS));
}

export class IndexerCooldown {
  private readonly blocked = new Map<string, number>();

  note(key: string, status: number | undefined, body: unknown, retryAfter: unknown, now = Date.now()): void {
    const duration = rateLimitBackoffMs(status, body, retryAfter, now);
    if (duration === undefined) return;
    this.blocked.set(key, Math.max(this.blocked.get(key) ?? 0, now + duration));
  }

  until(key: string, now = Date.now()): number | undefined {
    const deadline = this.blocked.get(key);
    if (deadline === undefined || deadline > now) return deadline;
    this.blocked.delete(key);
    return undefined;
  }
}
