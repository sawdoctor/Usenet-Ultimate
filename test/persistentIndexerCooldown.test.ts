import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { indexerAccountKey } from '../src/parsers/indexerBackoff.js';
import { PersistentIndexerCooldown } from '../src/parsers/persistentIndexerCooldown.js';

const key = indexerAccountKey('https://fixture.invalid/api','fixture-secret');
const another = indexerAccountKey('https://another.invalid/api','different-secret');
const now = Date.parse('2026-12-11T12:00:00Z');

function fixture(run: (file: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uu-cooldown-'));
  try { run(path.join(dir, 'cooldowns.json')); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('rate-limit deadline survives restart without storing credentials or response body', () => fixture(file => {
  const first = new PersistentIndexerCooldown(file, () => now);
  assert.equal(first.available, true);
  assert.equal(first.until(key), undefined);
  first.note(key, 429, 'private-response', '3600');
  assert.equal(first.available, true);
  const raw = fs.readFileSync(file, 'utf8');
  assert.equal(raw.includes('fixture-secret'), false);
  assert.equal(raw.includes('fixture.invalid'), false);
  assert.equal(raw.includes('private-response'), false);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const restarted = new PersistentIndexerCooldown(file, () => now + 60_000);
  assert.equal(restarted.until(key), now + 3600000);
  assert.equal(restarted.until(another), undefined);
  restarted.note(key, 429, '', '10');
  assert.equal(new PersistentIndexerCooldown(file, () => now + 120000).until(key), now + 3600000);
  assert.equal(restarted.until(key, now + 3600000), undefined);
}));

test('corrupt or future-dated state fails closed', () => fixture(file => {
  fs.writeFileSync(file, 'broken');
  const corrupt = new PersistentIndexerCooldown(file, () => now);
  assert.equal(corrupt.available, false);
  assert.equal(corrupt.until(key), Number.MAX_SAFE_INTEGER);
  fs.writeFileSync(file, JSON.stringify({schema:1,savedAt:now+1,entries:[]}));
  const future = new PersistentIndexerCooldown(file, () => now);
  assert.equal(future.available, false);
  assert.equal(future.until(another), Number.MAX_SAFE_INTEGER);
}));

test('write failure keeps the guard closed rather than silently permitting more traffic', () => fixture(file => {
  const guard = new PersistentIndexerCooldown(file, () => now);
  // A directory at the destination makes atomic replacement fail.
  fs.mkdirSync(file);
  guard.note(key, 429, '', '120');
  assert.equal(guard.available, false);
  assert.equal(guard.until(key), Number.MAX_SAFE_INTEGER);
  assert.equal(guard.until(another), Number.MAX_SAFE_INTEGER);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['cooldowns.json']);
}));

test('no file is written on normal responses and invalid fingerprint is blocked', () => fixture(file => {
  const guard = new PersistentIndexerCooldown(file, () => now);
  guard.note(key, 200, '<rss/>', undefined);
  assert.equal(fs.existsSync(file), false);
  assert.equal(guard.until(key), undefined);
  assert.equal(guard.until('raw-secret'), Number.MAX_SAFE_INTEGER);
}));
