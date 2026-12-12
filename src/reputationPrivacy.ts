/** Privacy migration: preserve release identity, counters, timestamps and outcomes.
 * Raw URLs and free-form upstream diagnostics are not required for scoring.
 */
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

type LegacyRecord = {
  nzbUrl?: unknown;
  health?: { lastMessage?: unknown };
  streams?: { lastMessage?: unknown };
  outcome?: { failMessage?: unknown };
  grabs?: Array<{ userAgent?: unknown }>;
};

export function removePrivateReputationFields(data: { releases: Record<string, LegacyRecord> }): number {
  let removed = 0;
  function drop(object: object | undefined, key: string) {
    if (object && Object.prototype.hasOwnProperty.call(object, key)) {
      delete (object as Record<string, unknown>)[key];
      removed++;
    }
  }
  for (const record of Object.values(data.releases || {})) {
    drop(record, 'nzbUrl');
    drop(record.health, 'lastMessage');
    drop(record.streams, 'lastMessage');
    drop(record.outcome, 'failMessage');
    if (Array.isArray(record.grabs)) for (const grab of record.grabs) drop(grab, 'userAgent');
  }
  return removed;
}

/** Atomic same-directory replacement; no additional persistent legacy copy. */
export function writePrivateReputationFile(file: string, data: unknown): void {
  const temp = file + '.' + randomUUID() + '.tmp';
  let created = false;
  try {
    const fd = fs.openSync(temp, 'wx', 0o600);
    created = true;
    try {
      fs.writeFileSync(fd, JSON.stringify(data, null, 2), 'utf-8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
    created = false;
  } finally {
    if (created) fs.unlinkSync(temp);
  }
}
