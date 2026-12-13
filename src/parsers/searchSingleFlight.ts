/**
 * Process-local single flight for equivalent direct indexer queries.
 * Integration must supply an exact account/query/routing/pagination key.
 * This module does not cache settled results, retry, or initiate background work.
 * It does not authorize sharing proxy- or Zyclops-stamped responses.
 */
export type FlightResult<T> = {
  value: T;
  delivery: 'leader' | 'coalesced';
};

export class SearchSingleFlight<T> {
  private readonly pending = new Map<string, Promise<T>>();

  constructor(private readonly maxPending = 256) {
    if (!Number.isSafeInteger(maxPending) || maxPending < 1) {
      throw new RangeError('Invalid search single-flight capacity');
    }
  }

  async run(key: string, search: () => Promise<T>): Promise<FlightResult<T>> {
    if (!key) throw new Error('Missing search identity');
    const existing = this.pending.get(key);
    if (existing) {
      return { value: structuredClone(await existing), delivery: 'coalesced' };
    }
    if (this.pending.size >= this.maxPending) {
      throw new Error('Search single-flight capacity reached');
    }
    // Register before invoking the callback (including synchronous throws).
    const promise = Promise.resolve().then(search);
    this.pending.set(key, promise);
    try {
      return { value: structuredClone(await promise), delivery: 'leader' };
    } finally {
      if (this.pending.get(key) === promise) this.pending.delete(key);
    }
  }
}
