/**
 * NZBDav History API
 * Best-effort cleanup of nzbdav history entries after a webdav delete.
 * Reads/deletes history via the SABnzbd-compatible `mode=history` API.
 */

import { posix as pathPosix } from 'path';
import { config as globalConfig } from '../config/index.js';
import { getLatestVersions } from '../versionFetcher.js';
import type { NZBDavConfig } from './types.js';
import { validJobBatch, validJobId, operationVerdict } from './jobResponse.js';

/**
 * Extract `name` (release folder, matches the submitted `nzbname`) and
 * `category` (first segment under /content/) from a webdav target path.
 * Assumes the caller already passed validateDeletePath; we don't re-validate.
 */
export function extractReleaseInfo(
  targetPath: string,
  scope: 'file' | 'pack',
): { name: string; category: string } | null {
  const segments = targetPath.split('/').filter(s => s.length > 0);
  if (segments.length < 2 || segments[0] !== 'content') return null;
  const category = segments[1];

  if (scope === 'pack') {
    if (segments.length < 3) return null;
    return { name: segments[2], category };
  }

  if (segments.length >= 4) {
    return { name: segments[2], category };
  }
  if (segments.length === 3) {
    return { name: pathPosix.parse(segments[2]).name, category };
  }
  return null;
}

/**
 * Select history IDs only when the response proves both release name and exact
 * category. The query filter alone is not proof; never widen it on an empty
 * or malformed response. Unknown category/identity means leave history alone.
 */
export async function findHistoryEntriesByName(
  name: string,
  category: string,
  config: NZBDavConfig,
): Promise<string[]> {
  if (!name || !category) return [];
  const baseUrl = config.url.replace(/\/$/, '');
  const userAgent = globalConfig.userAgents?.nzbdavOperations || getLatestVersions().chrome;
  const target = name.toLowerCase();
  const url = `${baseUrl}/api?mode=history&apikey=${config.apiKey}&output=json&category=${encodeURIComponent(category)}`;
  const invalid = (): string[] => {
    console.warn('NZBDav history cleanup skipped: invalid or ambiguous history response');
    return [];
  };
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return invalid();
    const data: unknown = await res.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return invalid();
    const response = data as { status?: unknown; error?: unknown; history?: { slots?: unknown } };
    if ((response.status !== undefined && response.status !== true) ||
        (response.error !== undefined && response.error !== null && response.error !== '' && response.error !== false) ||
        !Array.isArray(response.history?.slots)) return invalid();
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const slot of response.history.slots) {
      if (!slot || typeof slot !== 'object' || Array.isArray(slot) ||
          typeof slot.name !== 'string' || !slot.name ||
          typeof slot.category !== 'string' ||
          !validJobId(slot.nzo_id) || seen.has(slot.nzo_id)) return invalid();
      seen.add(slot.nzo_id);
      if (slot.name.toLowerCase() === target && slot.category === category) ids.push(slot.nzo_id);
    }
    return ids;
  } catch {
    return invalid();
  }
}

/**
 * Delete one or more history entries in a single batched HTTP call using
 * nzbdav's repeated `?value=` param shape (matches RemoveFromHistoryController's
 * native batch path: ids land in RemoveRange + one SaveChangesAsync).
 * Single attempt; swallows errors as warnings. The wrapping cleanup flow is
 * best-effort and the user can re-trigger delete to retry naturally.
 */
export async function deleteFromHistory(nzoIds: string[], config: NZBDavConfig, reason?: string): Promise<void> {
  if (Array.isArray(nzoIds) && nzoIds.length === 0) return;
  if (!validJobBatch(nzoIds)) {
    console.warn('NZBDav history removal skipped: invalid job identifier in batch');
    return;
  }
  const baseUrl = config.url.replace(/\/$/, '');
  const params = new URLSearchParams();
  params.set('mode', 'history');
  params.set('name', 'delete');
  for (const id of nzoIds) params.append('value', id);
  params.set('apikey', config.apiKey);
  const url = `${baseUrl}/api?${params.toString()}`;


  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': globalConfig.userAgents?.nzbdavOperations || getLatestVersions().chrome },
      signal: AbortSignal.timeout(5000),
    });
    const verdict = await operationVerdict(response);
    if (verdict === 'confirmed') console.log(`Removed NZBDav history entries (${nzoIds.length}; confirmed)`);
    else if (verdict === 'failed') console.warn('NZBDav history removal failed');
    else console.warn('NZBDav history removal unconfirmed; not retried');
  } catch (err) {
    console.warn('NZBDav history removal outcome unknown; not retried');
  }
}

/**
 * Wrapper called from the webdav delete routes. Looks up history entries by
 * release name and deletes them sequentially. Never throws — best-effort.
 */
export async function cleanupHistoryForPath(
  targetPath: string,
  scope: 'file' | 'pack',
  config: NZBDavConfig,
): Promise<void> {
  try {
    const info = extractReleaseInfo(targetPath, scope);
    if (!info) return;
    const ids = await findHistoryEntriesByName(info.name, info.category, config);
    if (ids.length === 0) return;
    await deleteFromHistory(ids, config, info.name);
  } catch (err) {
    console.warn('NZBDav history cleanup failed (details withheld)');
  }
}
