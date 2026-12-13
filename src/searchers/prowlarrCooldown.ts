/** Shared Prowlarr account cooldown for search and recent-feed dispatch.
 * Process-local by default; optional single-process persistent ledger.
 * No retry, refresh, timer, or cross-host locking.
 */
import path from 'node:path';
import { CONFIG_FILE } from '../config/index.js';
import { IndexerCooldown, indexerAccountKey, rateLimitBackoffMs } from '../parsers/indexerBackoff.js';
import { PersistentIndexerCooldown } from '../parsers/persistentIndexerCooldown.js';

const memory = new IndexerCooldown();
let persistent: PersistentIndexerCooldown | undefined;
function ledger() {
  return process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN === '1'
    ? (persistent ??= new PersistentIndexerCooldown(path.join(path.dirname(CONFIG_FILE), 'prowlarr-search-cooldown.json')))
    : undefined;
}
export function managerAccount(url: string, apiKey: string): string {
  return indexerAccountKey(url.replace(/\/+$/, ''), apiKey);
}
export function managerUntil(key: string, now = Date.now()): number | undefined {
  const until = Math.max(memory.until(key, now) ?? 0, ledger()?.until(key, now) ?? 0);
  return until > now ? until : undefined;
}
export function noteManagerRefusal(key: string, status: number | undefined, body: unknown, retryAfter: unknown, now = Date.now()): boolean {
  if (rateLimitBackoffMs(status, body, retryAfter, now) === undefined) return false;
  memory.note(key, status, body, retryAfter, now);
  ledger()?.note(key, status, body, retryAfter, now);
  return true;
}

/** Prowlarr enforces these suspensions in both its per-indexer and aggregate
 * search endpoints. Scope only its explicit controller-generated HTTP 429
 * error, never a generic upstream limit or an aggregate refusal.
 * Reference: Prowlarr.Api.V1/Indexers/NewznabController.cs (CreateErrorXML).
 */
export function isProwlarrIndexerSuspension(status: number | undefined, body: unknown): boolean {
  if (status !== 429 || typeof body !== 'string') return false;
  return /^\s*(?:<\?xml[^?]*\?>\s*)?<error\s+code="429"\s+description="(?:Indexer is disabled till [^"<>]+ due to recent failures\.|User configurable Indexer Query Limit of \d+ in last \d+ hour\(s\) reached\.)"\s*\/\s*>\s*$/i.test(body);
}
export function prowlarrIndexerAccount(manager: string, indexerId: string): string {
  return indexerAccountKey('prowlarr-indexer-v1:' + manager, indexerId);
}
