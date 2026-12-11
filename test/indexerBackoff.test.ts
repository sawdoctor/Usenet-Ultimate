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
