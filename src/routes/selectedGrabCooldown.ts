/**
 * Shared NZB download retry guard. No retries, timers, persistence or network.
 * An ordinary failure pauses the exact target; a visible rate-limit refusal
 * pauses the entire requested origin conservatively (manager accounts may
 * conceal the actual upstream indexer). Shared within one UU process; does not coordinate other hosts.
 */
import { createHash } from 'node:crypto';
import { rateLimitBackoffMs } from '../parsers/indexerBackoff.js';

const FAILED_FETCH_MS = 60_000;
const digest = (kind: string, value: string) =>
  createHash('sha256').update(kind).update('\0').update(value).digest('hex');

export class SelectedGrabCooldown {
  private readonly deadlines = new Map<string, number>();
  private overflowUntil = 0;

  constructor(private readonly maxEntries = 4096) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) throw new RangeError('Invalid grab guard capacity');
  }

  private key(target: string) { return digest('target', target); }
  private origin(target: string) { return digest('origin', new URL(target).origin); }

  until(target: string, now = Date.now()): number | undefined {
    const until = Math.max(this.overflowUntil, this.deadlines.get(this.key(target)) ?? 0,
      this.deadlines.get(this.origin(target)) ?? 0);
    return until > now ? until : undefined;
  }

  failure(target: string, status?: number, body?: unknown, retryAfter?: unknown,
    now = Date.now(), responseUrl?: string): void {
    this.note(this.key(target), now + FAILED_FETCH_MS, now);
    const delay = rateLimitBackoffMs(status, body, retryAfter, now);
    if (delay === undefined) return;
    this.note(this.origin(target), now + delay, now);
    // A followed redirect may expose a refusal at another origin. Pause both
    // known origins, without guessing account identity from a download URL.
    if (responseUrl) {
      try { this.note(this.origin(responseUrl), now + delay, now); } catch { /* original origin already guarded */ }
    }
  }

  private note(key: string, deadline: number, now: number): void {
    for (const [k, until] of this.deadlines) {
      if (until <= now) this.deadlines.delete(k);
    }
    if (!this.deadlines.has(key) && this.deadlines.size >= this.maxEntries) {
      // Never evict an active refusal to make room for another. Temporarily
      // pause all guarded dispatch instead when tracking capacity is exceeded.
      this.overflowUntil = Math.max(this.overflowUntil, deadline);
      return;
    }
    this.deadlines.set(key, Math.max(this.deadlines.get(key) ?? 0, deadline));
  }
}

/** One origin/target refusal ledger for Arr and non-proxy Stremio consumers. */
export const sharedNzbCooldown = new SelectedGrabCooldown();
