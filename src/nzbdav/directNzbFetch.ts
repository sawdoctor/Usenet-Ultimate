/** Non-proxy NZB acquisition for Stremio submission and fallback prefetch.
 * Uses the same refusal ledger as Arr and health checks. Exact matching
 * request policy only; never shares proxy-stamped traffic.
 */
import { createHash } from 'node:crypto';
import { proxyFetch, verifyProxyCircuit } from '../proxy.js';
import { getCachedNzbContent, cacheNzbContent } from '../health/nzbContentCache.js';
import { parseNzbXml } from '../health/nzbParser.js';
import { SearchSingleFlight } from '../parsers/searchSingleFlight.js';
import { sharedNzbCooldown } from '../routes/selectedGrabCooldown.js';
import { rateLimitBackoffMs } from '../parsers/indexerBackoff.js';
import { trackGrab } from '../statsTracker.js';

const flights = new SearchSingleFlight<string>();
class DirectNzbFailure extends Error {}
export async function fetchDirectNzb(url: string, userAgent: string, indexerName: string | undefined,
  timeoutMs: number, title?: string): Promise<string> {
  const hit = getCachedNzbContent(url);
  if (hit) return hit;
  const key = createHash('sha256').update(JSON.stringify([url,userAgent,indexerName ?? null,timeoutMs])).digest('hex');
  return (await flights.run(key, async () => {
    const cached = getCachedNzbContent(url);
    if (cached) return cached;
    if (sharedNzbCooldown.until(url) !== undefined) throw new DirectNzbFailure('NZB download temporarily unavailable');
    await verifyProxyCircuit(url,'nzb-grab',indexerName,undefined);
    try {
      const response = await proxyFetch(url,{headers:{'User-Agent':userAgent},signal:AbortSignal.timeout(timeoutMs)},indexerName);
      const retryAfter = response.headers.get('retry-after');
      if (!response.ok) sharedNzbCooldown.failure(url,response.status,undefined,retryAfter);
      const body = await response.text();
      const prefix = body.slice(0,8192);
      if (rateLimitBackoffMs(response.status,prefix,retryAfter) !== undefined) {
        sharedNzbCooldown.failure(url,response.status,prefix,retryAfter);
        throw new DirectNzbFailure('NZB download rate limited');
      }
      if (!response.ok) throw new DirectNzbFailure('NZB download failed');
      if (Buffer.byteLength(body,'utf8') > 50 * 1024 * 1024) throw new DirectNzbFailure('NZB payload too large');
      await parseNzbXml(body,url);
      cacheNzbContent(url,body);
      const tracked = indexerName?.trim() || '(unknown)';
      if (title && tracked.toLowerCase() !== 'easynews') trackGrab(tracked,title);
      return body;
    } catch (error) {
      sharedNzbCooldown.failure(url);
      // Preserve our own fixed messages, never propagate untrusted transport/parser text.
      if (error instanceof DirectNzbFailure) throw error;
      throw new DirectNzbFailure('NZB download failed (transport or parsing error)');
    }
  })).value;
}
