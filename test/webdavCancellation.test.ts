import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { test, type TestContext } from 'node:test';
import express from 'express';
import { createNzbdavStreamRoutes } from '../src/routes/nzbdav.js';

async function listen(t: TestContext, server: http.Server) {
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  return 'http://127.0.0.1:' + addr.port;
}

async function fixture(t: TestContext, mode: string, handler: http.RequestListener) {
  const base = await listen(t, http.createServer(handler));
  const app = express();
  app.use(createNzbdavStreamRoutes({
    config: { nzbdavWebdavUrl: base, nzbdavStreamingMethod: mode },
    getLatestVersions: () => ({ chrome: 'fixture' }),
  } as Parameters<typeof createNzbdavStreamRoutes>[0]));
  return (await listen(t, http.createServer(app))) + '/v?path=/fixture.mkv';
}

for (const mode of ['proxy', 'pipe']) {
  test(mode + ' HEAD returns metadata and closes WebDAV without waiting for a body', { timeout: 5000 }, async t => {
    let closed!: () => void;
    const stopped = new Promise<void>(resolve => { closed = resolve; });
    const url = await fixture(t, mode, (_req, res) => {
      res.once('close', closed);
      res.writeHead(200, { 'content-length': '1048576', 'etag': '"fixture"' });
      res.flushHeaders(); // Never send the body. A consumer waiting for EOF will hang.
    });
    const head = await fetch(url, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), '1048576');
    assert.equal(head.headers.get('etag'), '"fixture"');
    assert.equal(await head.text(), '');
    await stopped;
  });

  for (const stage of ['initial', 'redirect', '416', 'body', 'reconnect']) {
    test(mode + ' disconnect cancels WebDAV during ' + stage, { timeout: 5000 }, async t => {
      let client: http.ClientRequest;
      let closed!: () => void;
      const stopped = new Promise<void>(resolve => { closed = resolve; });
      const ranges: (string | undefined)[] = [];
      const url = await fixture(t, mode, (req, res) => {
        ranges.push(req.headers.range);
        if (ranges.length === 1) {
          if (stage === 'redirect') return res.writeHead(302, { location: '/next' }).end();
          if (stage === '416') return res.writeHead(416).end();
          if (stage === 'reconnect') {
            res.writeHead(200, { 'content-length': '8' });
            res.write('abcd', () => res.destroy());
            return;
          }
        }
        res.once('close', closed);
        if (stage === 'body') {
          res.write('playing');
        } else {
          // The proxy must cancel the in-flight request even if headers never arrive.
          client.destroy();
        }
      });
      const headers = stage === '416' ? { range: 'bytes=100-' } : {};
      client = http.get(url, { headers, agent: false }, response => {
        response.on('error', () => {}); // Deliberate disconnect
        response.on('data', () => { if (stage === 'body') client.destroy(); });
      });
      client.on('error', () => {}); // Deliberate disconnect before headers
      t.after(() => { client.destroy(); });
      await stopped;
      if (stage === '416') assert.deepEqual(ranges, ['bytes=100-', undefined]);
      else if (stage === 'reconnect') assert.deepEqual(ranges, [undefined, 'bytes=4-7']);
      else assert.equal(ranges.length, stage === 'redirect' ? 2 : 1);
    });
  }

  test(mode + ' normal GET and range playback preserve status, bytes and offsets', { timeout: 5000 }, async t => {
    const url = await fixture(t, mode, (req, res) => {
      if (req.headers.range === 'bytes=3-5') {
        res.writeHead(206, { 'content-range': 'bytes 3-5/8', 'content-length': '3' }).end('def');
      } else {
        res.end('abcdefgh');
      }
    });
    const full = await fetch(url);
    assert.equal(full.status, 200);
    assert.equal(await full.text(), 'abcdefgh');
    const seek = await fetch(url, { headers: { range: 'bytes=3-5' } });
    assert.equal(seek.status, 206);
    assert.equal(seek.headers.get('content-range'), 'bytes 3-5/8');
    assert.equal(await seek.text(), 'def');
  });
}
