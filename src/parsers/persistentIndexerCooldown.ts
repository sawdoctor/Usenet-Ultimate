/**
 * Restart-safe cooldown ledger for one UU process and one private config directory.
 * No shared-host locking, timers, retries, or network access.
 * Do not mount the same ledger into multiple running processes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { rateLimitBackoffMs } from './indexerBackoff.js';

const MAX_ENTRIES = 4096;
const MAX_BYTES = 512 * 1024;
const BLOCKED = Number.MAX_SAFE_INTEGER;
const fingerprint = /^[a-f0-9]{64}$/;

export class PersistentIndexerCooldown {
  private blocked = new Map<string, number>();
  private faulted = false;

  constructor(private readonly file: string, private readonly clock: () => number = Date.now) {
    try {
      if (!fs.statSync(path.dirname(file)).isDirectory()) throw new Error('Missing ledger directory');
      let raw: string;
      try {
        const info = fs.lstatSync(file);
        if (!info.isFile() || info.size > MAX_BYTES) throw new Error('Invalid ledger file');
        raw = fs.readFileSync(file, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
      }
      const state = JSON.parse(raw);
      if (state?.schema !== 1 || !Array.isArray(state.entries) || state.entries.length > MAX_ENTRIES ||
          !Number.isSafeInteger(state.savedAt) || state.savedAt > this.clock() || state.savedAt < 0) {
        throw new Error('Invalid cooldown ledger');
      }
      for (const entry of state.entries) {
        if (!Array.isArray(entry) || entry.length !== 2 ||
            typeof entry[0] !== 'string' || !fingerprint.test(entry[0]) ||
            !Number.isSafeInteger(entry[1]) || entry[1] < state.savedAt || this.blocked.has(entry[0])) {
          throw new Error('Invalid cooldown entry');
        }
        this.blocked.set(entry[0], entry[1]);
      }
    } catch {
      this.faulted = true;
    }
  }

  get available(): boolean { return !this.faulted; }

  until(key: string, now = this.clock()): number | undefined {
    if (this.faulted || !fingerprint.test(key)) return BLOCKED;
    const until = this.blocked.get(key);
    if (until !== undefined && until > now) return until;
    return undefined;
  }

  note(key: string, status: number | undefined, body: unknown, retryAfter: unknown, now = this.clock()): void {
    const duration = rateLimitBackoffMs(status, body, retryAfter, now);
    if (duration === undefined) return;
    if (this.faulted || !fingerprint.test(key)) { this.faulted = true; return; }
    for (const [k, until] of this.blocked) {
      if (until <= now) this.blocked.delete(k);
    }
    this.blocked.set(key, Math.max(this.blocked.get(key) ?? 0, now + duration));
    try {
      if (this.blocked.size > MAX_ENTRIES) throw new Error('Cooldown ledger capacity exceeded');
      this.save(now);
    } catch {
      // Retain refusal in memory and stop all guarded dispatch until operator
      // intervention. A failed disk write cannot promise restart durability.
      this.faulted = true;
    }
  }

  private save(now: number): void {
    const temp = this.file + '.' + randomUUID() + '.tmp';
    const raw = JSON.stringify({ schema: 1, savedAt: now, entries: [...this.blocked] });
    let fd: number | undefined;
    let created = false;
    try {
      fd = fs.openSync(temp, 'wx', 0o600);
      created = true;
      fs.writeFileSync(fd, raw, 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = undefined;
      fs.renameSync(temp, this.file);
      created = false;
      const dir = fs.openSync(path.dirname(this.file), 'r');
      try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      if (created) { try { fs.unlinkSync(temp); } catch { /* preserve original error */ } }
    }
  }
}
