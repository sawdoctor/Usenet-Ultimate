import test from 'node:test';
import assert from 'node:assert/strict';
import { directSearchKey, RawSearchCache, type DirectSearchIdentity, type RawObservation } from '../src/parsers/searchCache.js';

const identity: DirectSearchIdentity = {
  endpoint: 'https://indexer.invalid/api', apiKey: 'fixture-secret',
  indexerName: 'fixture', query: 'Example S01', category: '5000',
  paginationEnabled: true, maxExtraPages: 3, timeoutMs: 15000, userAgent: 'fixture-agent',
};

test('resolved request identity includes account, query, pagination and header settings', () => {
  const key = directSearchKey(identity);
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.equal(key.includes(identity.apiKey), false);
  assert.equal(key, directSearchKey({ ...identity }));
  for (const change of [
    { endpoint: 'https://other.invalid/api' }, { apiKey: 'another' },
    { indexerName: 'another' }, { query: 'Example S02' }, { category: undefined },
    { paginationEnabled: false }, { maxExtraPages: 4 }, { timeoutMs: undefined },
    { userAgent: 'other-agent' },
  ]) assert.notEqual(key, directSearchKey({ ...identity, ...change }));
});

test('one in-flight search preserves timestamp and isolates callers even with different TTLs', async () => {
  let now = 100000;
  const cache = new RawSearchCache<{ title: string }>(4, () => now);
  let calls = 0;
  let finish!: (value: RawObservation<{ title: string }>) => void;
  const search = () => {
    calls++;
    return new Promise<RawObservation<{ title: string }>>(resolve => { finish = resolve; });
  };
  const leader = cache.run('query', 300000, search);
  const follower = cache.run('query', 0, search);
  await Promise.resolve();
  finish({ results: [{ title: 'original' }], observedAtMs: now, complete: true });
  const [a, b] = await Promise.all([leader, follower]);
  assert.equal(calls, 1);
  assert.equal(a.delivery, 'executed');
  assert.equal(b.delivery, 'coalesced');
  a.observation.results[0].title = 'mutated';
  assert.equal(b.observation.results[0].title, 'original');
  now += 1000;
  const hit = await cache.run('query', 300000, search);
  assert.equal(hit.delivery, 'cache');
  assert.equal(hit.observation.observedAtMs, 100000);
  assert.equal(hit.observation.results[0].title, 'original');
  assert.equal(calls, 1);
});

test('complete empty results have a short cache lifetime; incomplete results are never cached', async () => {
  let now = 100000;
  const cache = new RawSearchCache<string>(4, () => now);
  let calls = 0;
  const empty = async () => ({ results: [], complete: true, observedAtMs: (calls++, now) });
  await cache.run('empty', 300000, empty);
  now += 59000;
  assert.equal((await cache.run('empty', 300000, empty)).delivery, 'cache');
  now += 1000;
  assert.equal((await cache.run('empty', 300000, empty)).delivery, 'executed');
  assert.equal(calls, 2);
  const partial = async () => ({ results: ['partial'], complete: false, observedAtMs: now });
  await cache.run('partial', 300000, partial);
  assert.equal((await cache.run('partial', 300000, partial)).delivery, 'executed');
});

test('bounded cache and explicit caller TTL prevent old or disabled cache reuse', async () => {
  let now = 100000;
  const cache = new RawSearchCache<string>(1, () => now);
  const search = async () => ({ results: ['fixture'], complete: true, observedAtMs: now });
  await cache.run('a', 300000, search);
  await cache.run('b', 300000, search);
  assert.equal((await cache.run('a', 300000, search)).delivery, 'executed');
  now += 1000;
  assert.equal((await cache.run('a', 1000, search)).delivery, 'executed');
  assert.equal((await cache.run('a', 0, search)).delivery, 'executed');
  assert.equal((await cache.run('a', 300000, search)).delivery, 'executed');
  const future = async () => ({ results: ['future'], complete: true, observedAtMs: now + 1000 });
  await cache.run('future', 300000, future);
  assert.equal((await cache.run('future', 300000, future)).delivery, 'executed');
});
