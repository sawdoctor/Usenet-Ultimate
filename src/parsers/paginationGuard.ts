/** Conservative pagination admission. Never advance on a repeated or
 * structurally inconsistent page. Preserve earlier usable results, but do
 * not treat an incomplete observation as evidence of scarcity.
 */
import type { NewznabParsedResponse } from './newznabClient.js';
import type { NZBSearchResult } from '../types.js';

export function newPage(previous: readonly NZBSearchResult[], incoming: readonly NZBSearchResult[]): boolean {
  if (!incoming.length) return false;
  const seen = new Set(previous.map(r => r.link));
  for (const row of incoming) {
    if (!row || typeof row.link !== 'string' || !row.link || !row.title || seen.has(row.link)) return false;
    seen.add(row.link);
  }
  return true;
}
export function initialPage(page: NewznabParsedResponse): boolean {
  return page.validFeed === true && page.offset === 0 &&
    Number.isSafeInteger(page.total) && page.total! >= page.results.length &&
    (page.total === 0 ? page.results.length === 0 : newPage([],page.results));
}
export function nextPage(previous: readonly NZBSearchResult[], page: NewznabParsedResponse, total: number, offset: number): boolean {
  return page.validFeed === true && Number.isSafeInteger(total) &&
    Number.isSafeInteger(offset) && offset === previous.length && offset > 0 &&
    page.offset === offset && page.total === total &&
    offset + page.results.length <= total && newPage(previous,page.results);
}
