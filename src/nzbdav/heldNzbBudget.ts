/** Bounded process-local retention of payloads already fetched by fallback.
 * This is a retained UTF-8 byte budget, not a total process memory limit.
 * No new downloads, persistence, timers or eviction of active leases.
 */
export interface HeldNzb {
  readonly xml: string | undefined;
  release(): void;
}
export class HeldNzbBudget {
  private used = 0;
  constructor(private readonly maxBytes = 256 * 1024 * 1024,
              private readonly maxEntry = 50 * 1024 * 1024) {}
  hold(xml: string): HeldNzb | undefined {
    const bytes = Buffer.byteLength(xml, 'utf8');
    if (!bytes || bytes > this.maxEntry || this.used + bytes > this.maxBytes) return undefined;
    this.used += bytes;
    let value: string | undefined = xml;
    return {
      get xml() { return value; },
      release: () => {
        if (value === undefined) return;
        value = undefined;
        this.used -= bytes;
      }
    };
  }
  get retainedBytes(): number { return this.used; }
}
