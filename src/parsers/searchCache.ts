/**
 * Raw direct-search cache, adapted from contributor PR #11.
 * Deliberately separate from live dispatch until provenance is integrated.
 * No disk persistence, background refresh, retries, proxy or Zyclops reuse.
 */
import { createHash } from 'node:crypto';
import { SearchSingleFlight } from './searchSingleFlight.js';

export interface DirectSearchIdentity {
  endpoint: string;
  apiKey: string;
  indexerName: string;
  query: string;
  category?: string;
  paginationEnabled: boolean;
  maxExtraPages: number;
  timeoutMs?: number;
  userAgent: string;
}

export function directSearchKey(identity: DirectSearchIdentity): string {
  // All fields are exact resolved values; do not normalize queries or share
  // across account, route, request headers, or pagination settings.
  return createHash('sha256').update(JSON.stringify([
    'direct-newznab-text-v1', identity.endpoint, identity.apiKey,
    identity.indexerName, identity.query, identity.category ?? null,
    identity.paginationEnabled, identity.maxExtraPages,
    identity.timeoutMs ?? null, identity.userAgent,
  ])).digest('hex');
}

export interface RawObservation<T> {
  results: T[];
  observedAtMs: number;
  // Caller must verify feed and completeness. Never infer it from result count.
  complete: boolean;
}

export interface RawDelivery<T> {
  observation: RawObservation<T>;
  delivery: 'executed' | 'coalesced' | 'cache';
}

interface Entry<T> {
  observation: RawObservation<T>;
  expiresAt: number;
}

export class RawSearchCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly flights = new SearchSingleFlight<RawObservation<T>>();
  constructor(
    private readonly maxEntries = 256,
    private readonly clock: () => number = Date.now,
  ) {
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError('Invalid raw cache capacity');
    }
  }

  async run(
    key: string, ttlMs: number, search: () => Promise<RawObservation<T>>,
  ): Promise<RawDelivery<T>> {
    if (!key || !Number.isSafeInteger(ttlMs) || ttlMs < 0) {
      throw new RangeError('Invalid raw search cache policy');
    }
    const now = this.clock();
    // TTL zero disables settled-result caching, not in-flight deduplication.
    const hit = this.entries.get(key);
    if (ttlMs > 0 && hit && now >= hit.observation.observedAtMs &&
        now < Math.min(hit.expiresAt, hit.observation.observedAtMs + ttlMs)) {
      return { observation: structuredClone(hit.observation), delivery: 'cache' };
    }
    this.entries.delete(key);

    // Include the effective TTL in the flight identity to avoid a caller with
    // disabled caching joining a flight that writes a settled cache entry.
    const flight = await this.flights.run(JSON.stringify([key, ttlMs]), async () => {
      const observed = await search();
      const completedAt = this.clock();
      const effectiveTtl = observed.results.length === 0 ? Math.min(ttlMs, 60_000) : ttlMs;
      const expiresAt = observed.observedAtMs + effectiveTtl;
      if (observed.complete === true && effectiveTtl > 0 &&
          Number.isSafeInteger(observed.observedAtMs) &&
          observed.observedAtMs > 0 && observed.observedAtMs <= completedAt &&
          Number.isSafeInteger(expiresAt) && expiresAt > completedAt) {
        this.entries.delete(key);
        for (const [k, entry] of this.entries) {
          if (entry.expiresAt <= completedAt) this.entries.delete(k);
        }
        while (this.entries.size >= this.maxEntries) {
          const oldest = this.entries.keys().next().value;
          if (oldest === undefined) break;
          this.entries.delete(oldest);
        }
        this.entries.set(key, { observation: structuredClone(observed), expiresAt });
      }
      return observed;
    });
    return {
      observation: flight.value,
      delivery: flight.delivery === 'leader' ? 'executed' : 'coalesced',
    };
  }
}
