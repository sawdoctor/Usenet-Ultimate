import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchSingleFlight } from '../src/parsers/searchSingleFlight.js';

test('concurrent equivalent requests share exactly one callback and isolated values', async () => {
  const flights = new SearchSingleFlight<{ titles: string[]; observedAt: number }>();
  let calls = 0;
  let finish!: (value: { titles: string[]; observedAt: number }) => void;
  const search = () => {
    calls++;
    return new Promise<{ titles: string[]; observedAt: number }>(resolve => { finish = resolve; });
  };
  const leader = flights.run('same-exact-key', search);
  const follower = flights.run('same-exact-key', search);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish({ titles: ['Original'], observedAt: 123 });
  const [a, b] = await Promise.all([leader, follower]);
  assert.equal(a.delivery, 'leader');
  assert.equal(b.delivery, 'coalesced');
  a.value.titles.push('Mutation');
  assert.deepEqual(b.value, { titles: ['Original'], observedAt: 123 });
});

test('different keys never share results; settled flights are not cached', async () => {
  const flights = new SearchSingleFlight<number>();
  let calls = 0;
  const search = async () => ++calls;
  const [a, b] = await Promise.all([flights.run('a', search), flights.run('b', search)]);
  assert.equal(a.value, 1);
  assert.equal(b.value, 2);
  assert.equal((await flights.run('a', search)).value, 3);
});

test('failed flight is shared without internal retry; later calls can proceed', async () => {
  const flights = new SearchSingleFlight<number>();
  let calls = 0;
  const fail = async () => { calls++; throw new Error('test refusal'); };
  const results = await Promise.allSettled([flights.run('a', fail), flights.run('a', fail)]);
  assert.equal(calls, 1);
  assert.deepEqual(results.map(r => r.status), ['rejected', 'rejected']);
  assert.equal((await flights.run('a', async () => 42)).value, 42);
});

test('capacity fails closed without invoking a new callback', async () => {
  const flights = new SearchSingleFlight<number>(1);
  let finish!: (n: number) => void;
  const leader = flights.run('a', () => new Promise<number>(resolve => { finish = resolve; }));
  let extra = 0;
  await assert.rejects(flights.run('b', async () => ++extra), /capacity/);
  assert.equal(extra, 0);
  finish(1);
  await leader;
});
