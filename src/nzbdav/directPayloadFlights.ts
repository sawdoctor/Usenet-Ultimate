/** Shared in-flight direct NZB acquisition primitive.
 *
 * This is deliberately not a cache or a retry mechanism. Callers must first
 * establish that direct routing is permitted and supply an identical request
 * contract. Proxy-stamped and Zyclops-routed requests do not use this class.
 * A consumer's timeout does not cancel another consumer still waiting.
 */
import { createHash } from 'node:crypto';

export interface DirectPayloadPolicy {
  target: string;          // exact signed URL, including account credentials
  account: string;         // exact caller-known account/indexer identity
  userAgent: string;
  accept: string;
  redirectPolicy: 'manual-5' | 'follow';
  maxBytes: number;
  routing: 'direct';
}

type Entry = {
  controller: AbortController;
  pending: Promise<string>;
  waiters: number;
  expired: boolean;
};

function policyKey(policy: DirectPayloadPolicy): string {
  if (policy.routing !== 'direct' || !policy.target || !policy.account ||
      !policy.userAgent || !policy.accept ||
      !['manual-5','follow'].includes(policy.redirectPolicy) ||
      !Number.isSafeInteger(policy.maxBytes) || policy.maxBytes <= 0) {
    throw new Error('Incomplete direct NZB request policy');
  }
  return createHash('sha256').update(JSON.stringify([
    policy.target, policy.account, policy.userAgent, policy.accept,
    policy.redirectPolicy, policy.maxBytes, policy.routing
  ])).digest('hex');
}

export class DirectPayloadFlights {
  private readonly active = new Map<string, Entry>();

  constructor(private readonly maxPending = 32, private readonly transportMs = 120_000) {
    if (!Number.isSafeInteger(maxPending) || maxPending <= 0 ||
        !Number.isSafeInteger(transportMs) || transportMs <= 0 || transportMs > 120_000)
      throw new RangeError('Invalid direct NZB flight limits');
  }

  async run(policy: DirectPayloadPolicy, waitMs: number,
    work: (signal: AbortSignal) => Promise<string>): Promise<{payload:string;delivery:'leader'|'coalesced'}> {
    if (!Number.isFinite(waitMs) || waitMs <= 0 || waitMs > this.transportMs)
      throw new RangeError('Invalid NZB consumer deadline');
    const key = policyKey(policy);
    let entry = this.active.get(key);
    const delivery = entry ? 'coalesced' : 'leader';
    if (entry?.expired || entry?.controller.signal.aborted)
      throw new Error('NZB transport cancellation pending');
    if (!entry) {
      if (this.active.size >= this.maxPending)
        throw new Error('NZB transport capacity reached');
      const controller = new AbortController();
      const pending = Promise.resolve().then(() => {
        if (controller.signal.aborted) throw new Error('NZB transport cancelled');
        return work(controller.signal);
      }).then(payload => {
        if (controller.signal.aborted) throw new Error('NZB transport cancelled');
        if (typeof payload !== 'string' || Buffer.byteLength(payload,'utf8') > policy.maxBytes)
          throw new Error('Invalid or oversized NZB payload');
        return payload;
      });
      const created: Entry = {controller, pending, waiters:0, expired:false};
      entry = created;
      this.active.set(key, created);
      const transportTimer = setTimeout(() => {
        created.expired = true;
        controller.abort();
      }, this.transportMs);
      const settled = () => {
        clearTimeout(transportTimer);
        if (this.active.get(key) === created) this.active.delete(key);
      };
      // Keep a cancelled flight registered until transport really settles.
      // A transport ignoring abort must not allow a second outgoing request.
      pending.then(settled, settled);
    }

    const joined = entry;
    joined.waiters++;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const payload = await Promise.race([
        joined.pending,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('NZB consumer deadline exceeded')), waitMs);
        })
      ]);
      return {payload, delivery};
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      joined.waiters--;
      if (joined.waiters === 0 && this.active.get(key) === joined) {
        joined.expired = true;
        joined.controller.abort();
      }
    }
  }
}
