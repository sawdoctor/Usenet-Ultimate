/** Read reputation only after confirming absence or a valid existing snapshot.
 * Never interpret a read/parse/shape failure as empty history.
 */
import fs from 'node:fs';

function map(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validReputation(value: unknown): boolean {
  if (!map(value) || !map(value.releases) || !map(value.groups) || !map(value.indexers)) return false;
  for (const aggregate of [...Object.values(value.groups), ...Object.values(value.indexers)]) {
    // Older versions have missing/null counters; the tracker already normalizes them.
    if (!map(aggregate)) return false;
  }
  for (const rec of Object.values(value.releases)) {
    if (!map(rec) || typeof rec.title !== 'string' || !rec.title ||
        typeof rec.firstSeen !== 'string' || typeof rec.lastSeen !== 'string' ||
        !map(rec.health) || !map(rec.outcome) || !Array.isArray(rec.grabs) ||
        ![null, 'pending', 'success', 'failed', 'lost'].includes(rec.outcome.status) ||
        ![null, 'alive', 'dead'].includes(rec.health.lastResult) ||
        typeof rec.passworded !== 'boolean' ||
        !(rec.indexer === null || typeof rec.indexer === 'string') ||
        !(rec.releaseGroup === null || typeof rec.releaseGroup === 'string') ||
        (rec.streams !== undefined && !map(rec.streams)) ||
        !rec.grabs.every((g: unknown) => map(g) && typeof g.timestamp === 'string' &&
          (g.source === 'arr' || g.source === 'other'))) return false;
  }
  return true;
}

export function readReputation(file: string, allowAbsent: boolean): { kind: 'absent' } | { kind: 'loaded'; value: unknown } {
  try {
    const info = fs.lstatSync(file);
    if (!info.isFile()) throw new Error('Reputation path is not a regular file');
  } catch (error) {
    if (allowAbsent && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      // Ensure the containing directory itself exists; ENOENT from a missing
      // directory is not evidence of an intentionally empty history.
      if (!fs.statSync(requireParent(file)).isDirectory()) throw new Error('Missing reputation directory');
      return { kind: 'absent' };
    }
    throw error;
  }
  const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!validReputation(value)) throw new Error('Invalid reputation history');
  return { kind: 'loaded', value };
}

function requireParent(file: string): string {
  return path.dirname(file);
}
import path from 'node:path';
