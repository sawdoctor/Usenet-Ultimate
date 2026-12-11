/** Fixed Prowlarr recent-feed batch, shared across equivalent page requests.
 * Short demand-driven cache only; no polling, warming or retry.
 */
import { createHash } from 'node:crypto';
import { SearchSingleFlight } from '../parsers/searchSingleFlight.js';
import { managerAccount, managerUntil, noteManagerRefusal } from './prowlarrCooldown.js';

const TTL_MS = 60_000;
const MAX_FEEDS = 128;
type Batch = { at: number; rows: any[] };
const cache = new Map<string, Batch>();
const flights = new SearchSingleFlight<Batch>(MAX_FEEDS);

export class RecentFeedUnavailable extends Error {
  constructor(readonly deadline: number) {
    super('Prowlarr recent feed temporarily unavailable');
  }
}
function checkCooldown(account: string): void {
  const until = managerUntil(account);
  if (until !== undefined) throw new RecentFeedUnavailable(until);
}
async function errorPrefix(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (size < 8192) {
      const {done, value} = await reader.read();
      if (done) break;
      const bytes = Buffer.from(value.subarray(0, 8192 - size));
      chunks.push(bytes);
      size += bytes.length;
    }
  } catch { /* status and header still usable */ }
  finally { try { await reader.cancel(); } catch { /* no retry */ } }
  return Buffer.concat(chunks).toString('utf8');
}

export async function fetchProwlarrRecent(url: string, apiKey: string, categories: number[], limit: number): Promise<any[]> {
  const base = url.replace(/\/+$/, '');
  const account = managerAccount(base, apiKey);
  const cats = [...new Set(categories)].sort((a,b) => a-b);
  const key = createHash('sha256').update(JSON.stringify(['rss-v1', account, cats, limit])).digest('hex');
  checkCooldown(account);
  const hit = cache.get(key);
  if (hit && Date.now() >= hit.at && Date.now() - hit.at < TTL_MS) return structuredClone(hit.rows);
  const delivery = await flights.run(key, async () => {
    checkCooldown(account);
    const params = new URLSearchParams({query:'', type:'search', limit:String(limit), offset:'0'});
    for (const cat of cats) params.append('categories', String(cat));
    const response = await fetch(base + '/api/v1/search?' + params.toString(), {
      headers: {'X-Api-Key':apiKey, Accept:'application/json'},
      signal: AbortSignal.timeout(20_000),
    });
    const retryAfter = response.headers.get('retry-after');
    // Reserve immediately on HTTP 429 even if the body cannot be read.
    if (response.status === 429) noteManagerRefusal(account,response.status,undefined,retryAfter);
    const body = response.ok ? await response.text() : await errorPrefix(response);
    if (noteManagerRefusal(account,response.status,body,retryAfter)) checkCooldown(account);
    if (!response.ok) throw new Error('Prowlarr recent feed request failed');
    let rows: unknown;
    try { rows = JSON.parse(body); } catch { throw new Error('Invalid Prowlarr recent feed'); }
    if (!Array.isArray(rows)) throw new Error('Invalid Prowlarr recent feed');
    const batch = {at:Date.now(), rows};
    cache.delete(key);
    cache.set(key,batch);
    while (cache.size > MAX_FEEDS) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return batch;
  });
  return delivery.value.rows;
}
