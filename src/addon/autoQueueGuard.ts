/** Existing opt-in auto-queue only. No background scheduling or automatic retries.
 * Suppress identical local dispatches in flight and briefly after completion.
 * Never infer a successful NZBDav submission from a transport response.
 */
import { createHash } from 'node:crypto';

export class AutoQueueGuard {
  private readonly pending = new Set<string>();
  private readonly recent = new Map<string, number>();
  constructor(private readonly capacity = 256, private readonly cooldownMs = 600_000,
              private readonly clock: () => number = Date.now) {}
  async run(identity: string, send: () => Promise<void>): Promise<boolean> {
    const key = createHash('sha256').update(identity).digest('hex');
    const now = this.clock();
    for (const [k, until] of this.recent) if (until <= now) this.recent.delete(k);
    if (this.pending.has(key) || this.recent.has(key) ||
        this.pending.size + this.recent.size >= this.capacity) return false;
    this.pending.add(key);
    try {
      await send();
      return true;
    } finally {
      this.pending.delete(key);
      // Even an ambiguous failure could have submitted a job.
      this.recent.set(key,this.clock() + this.cooldownMs);
    }
  }
}
