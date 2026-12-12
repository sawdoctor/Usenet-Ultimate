import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { removePrivateReputationFields, writePrivateReputationFile } from '../src/reputationPrivacy.js';

test('legacy reputation migration preserves statistics, strips credentials and is idempotent', () => {
  const secret = 'synthetic-reputation-key';
  const data = {
    releases: {
      fixture: {
        title: 'fixture', indexer: 'indexer', releaseGroup: 'group',
        nzbUrl: 'https://indexer.invalid/api?apikey=' + secret,
        firstSeen: '2026-01-01', lastSeen: '2026-01-02', passworded: true,
        health: { alive: 3, dead: 2, lastResult: 'dead', lastMessage: secret, lastChecked: '2026-01-02' },
        streams: { succeeded: 4, failed: 1, lastMessage: secret, lastAt: '2026-01-02' },
        grabs: [{ timestamp: '2026-01-01', source: 'arr', userAgent: secret }],
        outcome: { status: 'pending', bucket: 'missing_articles', failMessage: secret, source: 'arr-history' }
      }
    },
    groups: { group: { grabs: 1, successes: 0, failures: 0, healthAlive: 3, healthDead: 2 } },
    indexers: { indexer: { grabs: 1, successes: 0, failures: 0, healthAlive: 3, healthDead: 2 } }
  };
  const expected: any = structuredClone(data);
  delete expected.releases.fixture.nzbUrl;
  delete expected.releases.fixture.health.lastMessage;
  delete expected.releases.fixture.streams.lastMessage;
  delete expected.releases.fixture.grabs[0].userAgent;
  delete expected.releases.fixture.outcome.failMessage;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uu-reputation-'));
  try {
    const file = path.join(dir, 'reputation.json');
    fs.writeFileSync(file, JSON.stringify(data));
    assert.equal(removePrivateReputationFields(data), 5);
    assert.deepEqual(data, expected);
    assert.equal(removePrivateReputationFields(data), 0);
    writePrivateReputationFile(file, data);
    const saved = fs.readFileSync(file, 'utf8');
    assert.ok(!saved.includes(secret));
    assert.deepEqual(JSON.parse(saved), expected);
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(dir), ['reputation.json']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
