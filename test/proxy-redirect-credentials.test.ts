import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { format } from 'node:util';
import https from 'node:https';

test('direct and proxied redirects never log destination credentials', async () => {
  const names = ['INDEX_MANAGER', 'PROXY_MODE', 'PROXY_URL'] as const;
  const previous = names.map(name => process.env[name]);
  process.env.INDEX_MANAGER = 'newznab';
  process.env.PROXY_MODE = 'disabled';
  process.env.PROXY_URL = 'http://proxy.invalid:3128';
  const { proxyFetch, clearProxyCache } = await import('../src/proxy.js');
  const original = [console.log, console.warn, console.error] as const;
  const originalFetch = globalThis.fetch;
  const originalRequest = https.request;
  const output: string[] = [];
  const stream: string[] = [];
  const capture = (...args: unknown[]) => { output.push(format(...args)); };
  console.log = capture;
  console.warn = capture;
  console.error = capture;
  const { getLogBuffer, subscribeToLogs } = await import('../src/logBuffer.js');
  const unsubscribe = subscribeToLogs(entry => stream.push(entry.message));
  const secret = 'synthetic-redirect-key';
  const start = 'https://indexer.invalid/api';
  const destinations = [
    '/get?apikey=' + secret,
    '?token=' + secret,
    'https://cdn.invalid/' + secret + '/download',
    'https://cdn.invalid/get?signature=' + secret,
  ];
  try {
    for (const mode of ['disabled', 'http']) {
      process.env.PROXY_MODE = mode;
      for (const location of destinations) {
        const expected = new URL(location, start);
        const calls: string[] = [];
        globalThis.fetch = (async (input: string | URL | Request) => {
          const target = String(input);
          calls.push(target);
          return calls.length === 1
            ? new Response(null, { status: 302, headers: { location } })
            : new Response('fixture payload', { status: 200 });
        }) as typeof fetch;
        https.request = ((options: https.RequestOptions, callback: (response: any) => void) => {
          calls.push('https://' + options.hostname + options.path);
          const req = new EventEmitter() as any;
          req.destroy = () => {};
          req.write = () => {};
          req.end = () => {
            queueMicrotask(() => {
              const response = new EventEmitter() as any;
              response.statusCode = calls.length === 1 ? 302 : 200;
              response.headers = calls.length === 1 ? { location } : {};
              response.resume = () => {};
              callback(response);
              if (response.statusCode === 200) {
                response.emit('data', Buffer.from('fixture payload'));
                response.emit('end');
              }
            });
          };
          return req;
        }) as typeof https.request;
        const result = await proxyFetch(start);
        assert.equal(result.status, 200);
        assert.equal(await result.text(), 'fixture payload');
        assert.deepEqual(calls, [start, expected.toString()]);
      }
    }
    for (const logged of [output, getLogBuffer().map(entry => entry.message), stream]) {
      assert.equal(logged.filter(line => line.includes('Redirect 302 (hop 1)')).length, 8);
      assert.ok(!logged.some(line => line.includes(secret)));
      assert.ok(!logged.some(line => line.includes('cdn.invalid/get')));
    }
  } finally {
    unsubscribe();
    clearProxyCache();
    globalThis.fetch = originalFetch;
    https.request = originalRequest;
    [console.log, console.warn, console.error] = original;
    names.forEach((name, i) => {
      if (previous[i] === undefined) delete process.env[name];
      else process.env[name] = previous[i];
    });
  }
});
