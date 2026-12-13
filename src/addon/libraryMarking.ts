import type { HealthCheckResult } from '../health/index.js';
import { checkNzbLibrary, listLibraryFolderNames } from '../nzbdav/videoDiscovery.js';
import { buildDateEpisodePattern } from '../nzbdav/utils.js';
import type { NZBDavConfig } from '../nzbdav/types.js';

/** Keeps the results whose title has a library folder. An unknown listing keeps every result. */
export function pickLibraryLookups<T extends { title: string; inLibrary?: boolean; link?: string }>(
  results: T[], folders: Set<string> | undefined, previousLibrary: (r: T) => boolean = () => false,
): T[] {
  // Always recheck previously marked candidates, even when the listing no longer
  // contains their folder. A missing listing entry must not preserve a stale badge.
  return folders ? results.filter(r => folders.has(r.title) || r.inLibrary || previousLibrary(r)) : results;
}

const LOOKUP_CONCURRENCY = 8;

/**
 * Mark candidates that already exist in the NZBDav library by calling
 * checkNzbLibrary in parallel. Skips entries already in healthResults so
 * concurrent callers (libraryPreCheck + displayLibraryInResults) don't
 * double-probe the same URL. Library hits are tagged
 * `{status:'verified', message:'Library', playable:true}` so the existing
 * streamBuilder maps them to the 📚 status badge. Returns the hit count.
 */
export async function markLibraryHits(
  candidates: any[],
  healthResults: Map<string, HealthCheckResult>,
  nzbdavConfig: NZBDavConfig,
  episodePattern: string | undefined,
  contentType: 'movie' | 'series',
  episodesInSeason: number | undefined,
  episodeAired?: string,
  deps = { listLibraryFolderNames, checkNzbLibrary },
): Promise<number> {
  // Re-check entries whose existing health entry is a Library tag — the file
  // may have been deleted from WebDAV since the cached search ran, so trusting
  // the prior `Library` verdict on cache hit leaves a stale 📚 icon on tiles
  // pointing at files that no longer exist. Non-library health results
  // (NNTP/Zyclops verdicts) are stable; skip those.
  const unchecked = candidates.filter(r => {
    const h = healthResults.get(r.link);
    return !h || h.message === 'Library';
  });
  if (unchecked.length === 0) return 0;
  // One folder listing replaces a WebDAV lookup per result. A result without a
  // matching folder cannot be a library hit, so it never needs the lookup.
  const lookups = pickLibraryLookups(unchecked, await deps.listLibraryFolderNames(nzbdavConfig, contentType),
    r => healthResults.get(r.link)?.message === 'Library');
  // Pass 2 fallback: daily/talk-show files in the library are date-named, so
  // SxxExx-only matching misses them. When the search context carries an
  // aired date, fall back to a date-pattern check after Pass 1 returns null.
  // Mirrors the search-side alias-fallback gate.
  const datePattern = buildDateEpisodePattern(episodeAired);
  let hits = 0;
  const lookup = async (r: any) => {
    try {
      let result = await deps.checkNzbLibrary(
        r.title, nzbdavConfig, episodePattern, contentType, episodesInSeason, '', true,
      );
      if (!result && datePattern) {
        result = await deps.checkNzbLibrary(
          r.title, nzbdavConfig, datePattern, contentType, episodesInSeason, '', true,
        );
      }
      if (result) {
        healthResults.set(r.link, { status: 'verified', message: 'Library', playable: true });
        // Local flag consumed by sortResults' preferLibraryResults tier-zero
        // comparator. Mutating the result here keeps the sort phase from needing
        // to thread the healthResults Map through its signature.
        r.inLibrary = true;
        hits++;
      } else if (r.inLibrary || healthResults.get(r.link)?.message === 'Library') {
        // Was in the library on the prior run but isn't now (file deleted via
        // the delete tile, manually removed from WebDAV, etc). Clear the stale
        // flag and drop the cached Library health entry so downstream sort and
        // streamBuilder stop painting the 📚 badge.
        r.inLibrary = false;
        if (healthResults.get(r.link)?.message === 'Library') {
          healthResults.delete(r.link);
        }
      }
    } catch {
      // A transient failure is not proof of missing media, but an old library
      // verification is no longer current. Remove only the cached Library badge.
      r.inLibrary = false;
      if (healthResults.get(r.link)?.message === 'Library') healthResults.delete(r.link);
    }
  };
  for (let i = 0; i < lookups.length; i += LOOKUP_CONCURRENCY) {
    await Promise.all(lookups.slice(i, i + LOOKUP_CONCURRENCY).map(lookup));
  }
  return hits;
}
