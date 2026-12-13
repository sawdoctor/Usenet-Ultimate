import type { HealthCheckResult } from '../health/types.js';

/** Only an explicit blocked verdict is negative evidence. Unavailable or
 * inconclusive checks can stop this attempt but must not mark a release dead. */
export function fallbackHealthState(result: HealthCheckResult): 'healthy' | 'dead' | 'error' {
  if (result.status === 'blocked') return 'dead';
  if (result.playable === true && (result.status === 'verified' ||
      result.status === 'verified_stored' || result.status === 'verified_archive')) return 'healthy';
  return 'error';
}
