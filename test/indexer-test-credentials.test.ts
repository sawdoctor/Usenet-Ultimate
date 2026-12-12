import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { format } from 'node:util';
import express from 'express';
import { createIndexerRoutes } from '../src/routes/indexers.js';

test('manual indexer tests never emit request credentials in console or dashboard logs', async () => {
  const secret = 'synthetic-secret-not-a-real-key';
  const url = 'https://indexer.invalid/api';
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;
  const output: string[] = [];
  const capture = (...args: unknown[]) => { output.push(format(...args)); };
  console.log = capture;
  console.warn = capture;
  console.error = capture;
  const { getLogBuffer } = await import('../src/logBuffer.js');
  let failure = false;
  let throwError = false;
  let upstreamCalls = 0;
  const app = express();
  app.use(express.json());
  app.use('/api/indexers', createIndexerRoutes({
    config: {},
    getIndexers: () => [{ name: 'fixture', url, apiKey: secret }],
    getLatestVersions: () => ({ chrome: 'fixture', prowlarr: 'fixture' }),
    proxyFetch: async (requestUrl: string) => {
      upstreamCalls++;
      assert.ok(requestUrl.includes(secret));
      if (throwError) throw new Error('transport failed ' + requestUrl);
      return {
        ok: !failure, status: failure ? 403 : 200,
        statusText: secret,
        text: async () => '<rss><channel><item><title>fixture</title></item></channel></rss>'
      };
    }
  } as any));
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = 'http://127.0.0.1:' + address.port + '/api/indexers';
    for (const path of ['/fixture/test', '/test-new']) {
      const options = { method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ name: 'fixture', url, apiKey: secret, query: 'fixture' }) };
      failure = false; throwError = false;
      const ok = await fetch(base + path, options);
      assert.equal(ok.status, 200);
      assert.equal((await ok.json()).results, 1);
      failure = true;
      const bad = await fetch(base + path, options);
      assert.equal(bad.status, 400);
      assert.ok(!(await bad.text()).includes(secret));
      throwError = true;
      const error = await fetch(base + path, options);
      assert.equal(error.status, 500);
      assert.ok(!(await error.text()).includes(secret));
    }
    assert.equal(upstreamCalls, 6);
    const stdout = output.join('\n');
    const buffer = getLogBuffer().map(entry => entry.message).join('\n');
    for (const logged of [stdout, buffer]) {
      assert.ok(logged.includes('Manual indexer test: HTTP 200'));
      assert.ok(logged.includes('Manual indexer test: HTTP 403'));
      assert.ok(!logged.includes(secret));
      assert.ok(!logged.includes(url));
      assert.ok(!logged.includes('apikey='));
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
  }
});
