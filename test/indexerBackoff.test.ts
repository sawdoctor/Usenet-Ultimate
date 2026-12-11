import test from 'node:test';
import assert from 'node:assert/strict';
import { indexerAccountKey, IndexerCooldown, rateLimitBackoffMs } from '../src/parsers/indexerBackoff.js';

const now = Date.parse('2026-12-11T12:00:00Z');
const minute = 60_000;

test('429 honors the longest explicit provider instruction, including HTTP dates', () => {
  assert.equal(rateLimitBackoffMs(429, '<error description="Request limit reached. Retry in 175 minutes."/>', '120', now), 175 * minute);
  assert.equal(rateLimitBackoffMs(429, '', new Date(now + 3 * minute).toUTCString(), now), 3 * minute);
  assert.equal(rateLimitBackoffMs(429, '', undefined, now), 10 * minute);
  assert.equal(rateLimitBackoffMs(429, 'Retry in 90 hours', undefined, now), 90 * 60 * minute);
});

test('XML limit refusals are not valid empty searches', () => {
  assert.equal(rateLimitBackoffMs(200, '<error code="429"/>', '120', now), 2 * minute);
  assert.equal(rateLimitBackoffMs(200, '<ERROR description="API limit reached. Retry in 2 hours"/>', undefined, now), 120 * minute);
  assert.equal(rateLimitBackoffMs(200, '<rss><channel/></rss>', undefined, now), undefined);
  assert.equal(rateLimitBackoffMs(500, '<error description="Incorrect parameter"/>', undefined, now), undefined);
});

test('account identity is hashed, and different credentials or endpoints are isolated', () => {
  const key = indexerAccountKey('https://indexer.invalid/api', 'secret-test-key');
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.equal(key.includes('secret-test-key'), false);
  assert.notEqual(key, indexerAccountKey('https://indexer.invalid/api', 'different-key'));
  assert.notEqual(key, indexerAccountKey('https://other.invalid/api', 'secret-test-key'));
});

test('later refusals never shorten a cooldown and normal responses do not clear it', () => {
  const limiter = new IndexerCooldown();
  limiter.note('a', 429, '', '3600', now);
  limiter.note('a', 429, '', '10', now + minute);
  limiter.note('a', 200, '<rss/>', undefined, now + 2 * minute);
  assert.equal(limiter.until('a', now + 59 * minute), now + 60 * minute);
  assert.equal(limiter.until('b', now), undefined);
  assert.equal(limiter.until('a', now + 60 * minute), undefined);
});


// Mock the actual HTTP dispatch boundary; no sockets or external network access.
import axios from 'axios';
import { UsenetSearcher } from '../src/parsers/usenetSearcher.js';
import { observeTransport } from '../src/routes/searchTransportEvidence.js';

async function mockedIndexer(
  reply: (count: number) => unknown,
  check: (count: () => number) => Promise<void>,
) {
  let count = 0;
  const original = axios.get;
  const originalLog = console.log;
  const originalError = console.error;
  const originalWarn = console.warn;
  try {
    console.log = console.error = console.warn = () => {};
    (axios as any).get = async () => reply(++count);
    await check(() => count);
  } finally {
    axios.get = original;
    console.log = originalLog;
    console.error = originalError;
    console.warn = originalWarn;
  }
}

test('HTTP 429 prevents later text and ID dispatches for the same account', async () => {
  await mockedIndexer(() => {
    throw Object.assign(new Error('fixture refusal'), {
      isAxiosError: true,
      response: { status: 429, headers: { 'retry-after': '120' }, data: '<error code="429"/>' },
    });
  }, async count => {
    const indexer = { name: 'local-rate-test', url: 'http://127.0.0.1:19081/api', apiKey: 'fixture-http', enabled: true };
    const first = await observeTransport(() => new UsenetSearcher(indexer).search('fixture'));
    assert.deepEqual(first.result, []);
    assert.equal(first.transport.perIndexer.failed, 1);
    const second = await observeTransport(() => new UsenetSearcher({ ...indexer, name: 'alias' }).searchMovie('tt1234567', 'Fixture'));
    assert.deepEqual(second.result, []);
    assert.equal(second.transport.perIndexer.failed, 0);
    assert.ok(second.transport.orchestrationFailures > 0);
    assert.equal(count(), 1);
  });
});

test('XML refusal during pagination marks uncertainty and prevents later dispatch', async () => {
  await mockedIndexer(count => ({
    status: 200, headers: {},
    data: count === 1
      ? '<rss xmlns:newznab="http://www.newznab.com/DTD/2010/feeds/attributes/"><channel><newznab:response offset="0" total="3"/><item><title>Fixture</title><link>https://example.invalid/fixture</link></item></channel></rss>'
      : '<error code="429" description="API limit reached. Retry in 2 minutes"/>',
  }), async count => {
    const indexer = { name: 'local-page-test', url: 'http://127.0.0.1:19082/api', apiKey: 'fixture-page', enabled: true, pagination: true, maxPages: 3 };
    const first = await observeTransport(() => new UsenetSearcher(indexer).search('fixture'));
    assert.equal(first.result.length, 1);
    assert.equal(first.transport.perIndexer.failed, 1);
    assert.equal(first.transport.paginationUncertain, 1);
    assert.equal(count(), 2);
    const second = await observeTransport(() => new UsenetSearcher(indexer).search('different fixture'));
    assert.deepEqual(second.result, []);
    assert.equal(second.transport.perIndexer.failed, 0);
    assert.ok(second.transport.orchestrationFailures > 0);
    assert.equal(count(), 2);
  });
});
