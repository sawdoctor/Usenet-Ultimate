import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import express from 'express';
import { configData } from '../src/config/index.js';
import { generateNewznabReference } from '../src/auth/auth.js';
import { createNewznabRoutes } from '../src/routes/newznab.js';
import { getCachedNzbContent } from '../src/health/nzbContentCache.js';
import { performHealthCheckFromPayload } from '../src/health/healthCheckPipeline.js';

const target = 'https://fixture.invalid/selected-grab.nzb';
const payload = '<?xml version="1.0"?><nzb><file subject="Fixture.mkv"><segments>' +
  [1, 2, 3].map(n => '<segment bytes="100" number="' + n + '">fixture-' + n + '@example.invalid</segment>').join('') +
  '</segments></file></nzb>';

test('selected Arr grab verifies actual held bytes even when NZB cache rejects the payload', { timeout: 15000 }, async () => {
  const keys = ['NZB_CACHE_MAX_ENTRY_BYTES', 'HEALTH_CHECK_ENABLED', 'HEALTH_CHECK_NNTP_HOST', 'PROXY_MODE'];
  const env = new Map(keys.map(k => [k, process.env[k]]));
  const saved = configData.healthChecks;
  const fetchOriginal = globalThis.fetch;
  const logs = [console.log, console.warn, console.error] as const;
  const sockets = new Set<net.Socket>();
  let nzbFetches = 0;
  let statCount = 0;
  const provider = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.write('200 fixture ready\r\n');
    let pending = '';
    socket.on('data', data => {
      pending += data.toString();
      const lines = pending.split('\r\n');
      pending = lines.pop() || '';
      for (const line of lines) {
        if (line.startsWith('STAT ')) {
          statCount++;
          socket.write('223 0 ' + line.slice(5) + '\r\n');
        }
      }
    });
  });
  const app = express();
  app.use('/:manifestKey/newznab', createNewznabRoutes());
  const server = http.createServer(app);
  try {
    console.log = console.warn = console.error = () => {};
    for (const k of keys) delete process.env[k];
    process.env.NZB_CACHE_MAX_ENTRY_BYTES = '1';
    process.env.HEALTH_CHECK_ENABLED = 'true';
    process.env.PROXY_MODE = 'disabled';
    await new Promise<void>(resolve => provider.listen(0, '127.0.0.1', resolve));
    const nntpAddress = provider.address() as net.AddressInfo;
    configData.healthChecks = {
      enabled: true, archiveInspection: false, sampleCount: 3,
      nzbsToInspect: 6, autoQueueMode: 'off', hideBlocked: true,
      providers: [{id:'payload-fixture',name:'fixture',host:'127.0.0.1',port:nntpAddress.port,
        useTLS:false,username:'',password:'',enabled:true,type:'pool'}],
    };
    globalThis.fetch = async (input) => {
      if (String(input) !== target) throw new Error('Unexpected HTTP fetch in fixture');
      nzbFetches++;
      return new Response(payload, {status:200, headers:{'Content-Type':'application/x-nzb'}});
    };
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as net.AddressInfo;
    const key = 'fixture-manifest';
    const reference = generateNewznabReference(target, key);
    const res = await fetchOriginal('http://127.0.0.1:' + address.port + '/' + key +
      '/newznab/api?t=get&d=' + encodeURIComponent(reference), {signal:AbortSignal.timeout(10000)});
    assert.equal(res.status, 200);
    assert.equal(await res.text(), payload);
    assert.equal(getCachedNzbContent(target), undefined, 'fixture must actually force a cache miss');
    assert.equal(nzbFetches, 1, 'verification must not fetch selected NZB again');
    assert.equal(statCount, 3, 'real sampled verification must still run');
  } finally {
    globalThis.fetch = fetchOriginal;
    configData.healthChecks = saved;
    for (const [k,v] of env) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    for (const socket of sockets) socket.destroy();
    if (server.listening) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
    if (provider.listening) await new Promise<void>(resolve => provider.close(() => resolve()));
    [console.log, console.warn, console.error] = logs;
  }
});

test('missing or malformed held NZB never falls back to HTTP download', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected fetch'); };
  try {
    const options = {archiveInspection:false, sampleCount:3 as const, segmentChecks:true};
    const missing = await performHealthCheckFromPayload(target, '', [], options);
    const malformed = await performHealthCheckFromPayload(target, '<nzb>', [], options);
    assert.equal(missing.status, 'error');
    assert.equal(malformed.status, 'error');
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});


test('selected-grab route suppresses repeat failures and visible rate-limit refusals', {timeout:15000}, async () => {
  const fetchOriginal = globalThis.fetch;
  const logs = [console.log, console.warn, console.error] as const;
  const a = 'https://grab-retry.invalid/nzb/one';
  const b = 'https://grab-retry.invalid/nzb/two';
  const c = 'https://grab-retry.invalid/nzb/three';
  const x = 'https://grab-xml.invalid/nzb/one';
  const y = 'https://grab-xml.invalid/nzb/two';
  const calls: string[] = [];
  const app = express();
  app.use('/:manifestKey/newznab', createNewznabRoutes());
  const server = http.createServer(app);
  try {
    console.log = console.warn = console.error = () => {};
    globalThis.fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url === a) return new Response('temporary failure', {status:502});
      if (url === b) return new Response('<error code="429"/>', {status:429, headers:{'Retry-After':'3600'}});
      if (url === x) return new Response('<error code="429" description="Retry in 2 hours"/>', {status:200});
      throw new Error('Unexpected upstream fetch');
    };
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as net.AddressInfo;
    const manifest = 'fixture-retry-manifest';
    const grab = (url:string) => fetchOriginal('http://127.0.0.1:' + address.port + '/' + manifest +
      '/newznab/api?t=get&d=' + encodeURIComponent(generateNewznabReference(url, manifest)),
      {signal:AbortSignal.timeout(10000)});
    assert.equal((await grab(a)).status,502);
    const retry = await grab(a);
    assert.equal(retry.status,503);
    assert.ok(Number(retry.headers.get('retry-after')) > 0);
    const refusal = await grab(b);
    assert.equal(refusal.status,503);
    assert.ok(Number(refusal.headers.get('retry-after')) >= 3599);
    assert.equal((await grab(c)).status,503);
    assert.equal((await grab(x)).status,503);
    assert.equal((await grab(y)).status,503);
    assert.deepEqual(calls,[a,b,x]);
    assert.equal(getCachedNzbContent(x),undefined);
  } finally {
    globalThis.fetch = fetchOriginal;
    if (server.listening) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
    [console.log, console.warn, console.error] = logs;
  }
});
