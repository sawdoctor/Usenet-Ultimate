import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeDownloadFailure, classifyFailMessage } from '../src/utils/upstreamFailure.js';

test('failure categories survive replacement of upstream diagnostics', () => {
  const secret = 'https://indexer.invalid/get?apikey=synthetic-key';
  for (const raw of ['password required', 'PAR2 repair failed', 'missing articles', 'unexpected failure']) {
    const message = raw + ' ' + secret;
    const safe = safeDownloadFailure(message);
    assert.equal(classifyFailMessage(safe), classifyFailMessage(message));
    assert.ok(!safe.includes('synthetic-key'));
    assert.ok(!safe.includes('http'));
  }
  assert.equal(safeDownloadFailure({ password: secret }), 'Download failed (upstream details withheld)');
});

test('cached NZB submission does not propagate upstream secrets', async () => {
  const { submitNzb, waitForJobCompletion } = await import('../src/nzbdav/nzbdavApi.js');
  const secret = 'https://fixture.invalid/get?apikey=synthetic-submit-secret';
  const cfg = { url: 'http://fixture.invalid', apiKey: 'fixture-key', webdavUrl: 'http://fixture.invalid',
    webdavUser: '', webdavPassword: '', moviesCategory: 'movies', tvCategory: 'tv' };
  const original = globalThis.fetch;
  const { cacheNzbContent } = await import('../src/health/nzbContentCache.js');
  cacheNzbContent(secret,'<nzb></nzb>');
  const fails = async (mock: typeof fetch, expected: RegExp) => {
    globalThis.fetch = mock;
    await assert.rejects(
      submitNzb(secret, 'fixture', cfg, 'movie', 3000, '', 'fixture', undefined),
      (err: Error) => expected.test(err.message) && !err.message.includes('synthetic-submit-secret')
    );
  };
  try {
    await fails(async () => { throw new Error(secret); }, /submission failed/);
    await fails(async () => new Response(secret, { status: 403 }), /HTTP 403/);
    await fails(async () => new Response(secret, { status: 200 }), /invalid JSON/);
    await fails(async () => Response.json({ error: secret }), /No NZO ID/);
    globalThis.fetch = async () => Response.json({ nzo_ids: ['019ba000-1234-7abc-8def-0123456789ab'] });
    assert.equal(await submitNzb(secret, 'fixture', cfg, 'movie', 3000, '', 'fixture', undefined), '019ba000-1234-7abc-8def-0123456789ab');
    globalThis.fetch = async () => Response.json({ history: { slots: [
      { nzo_id: '019ba000-1234-7abc-8def-0123456789ab', status: 'Failed', fail_message: 'missing articles ' + secret }
    ] } });
    await assert.rejects(waitForJobCompletion('019ba000-1234-7abc-8def-0123456789ab', cfg, 3000, 10, 'movie'),
      (err: Error) => classifyFailMessage(err.message) === 'missing_articles' &&
        !err.message.includes('synthetic-submit-secret'));
  } finally { globalThis.fetch = original; }
});
