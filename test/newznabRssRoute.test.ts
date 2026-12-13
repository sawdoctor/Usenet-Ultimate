import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import { createNewznabRoutes } from '../src/routes/newznab.js';

test('Newznab RSS pages use one fixed batch, sign per manifest and report refusals as temporary errors', {timeout:15000}, async () => {
  const original = globalThis.fetch;
  const keys = ['INDEX_MANAGER','PROWLARR_URL','PROWLARR_API_KEY','UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN'];
  const saved = keys.map(k => [k,process.env[k]] as const);
  const app = express();
  app.use('/:manifestKey/newznab',createNewznabRoutes());
  const server = http.createServer(app);
  let calls = 0;
  try {
    process.env.INDEX_MANAGER = 'prowlarr';
    process.env.PROWLARR_URL = 'https://rss-route-fixture.invalid';
    process.env.PROWLARR_API_KEY = 'fixture';
    delete process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
    globalThis.fetch = async (input,init) => {
      const url = new URL(String(input));
      assert.equal(url.origin,'https://rss-route-fixture.invalid');
      assert.equal(url.pathname,'/api/v1/search');
      assert.equal(url.searchParams.get('offset'),'0');
      calls++;
      if (new Headers(init?.headers).get('X-Api-Key') === 'refused')
        return new Response('<error code="429"/>',{status:429,headers:{'Retry-After':'3600'}});
      return new Response(JSON.stringify([1,2,3].map(n => ({
        title:'Fixture '+n,downloadUrl:'https://release.invalid/'+n,protocol:'usenet',
        categories:[{id:2040}],publishDate:'2026-01-0'+(4-n)+'T00:00:00Z',size:100
      }))),{status:200});
    };
    await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve));
    const port = (server.address() as net.AddressInfo).port;
    const read = (manifest:string,query:string) => original('http://127.0.0.1:'+port+'/'+manifest+'/newznab/api?'+query,{signal:AbortSignal.timeout(5000)});
    const first = await read('one','t=movie&offset=0&limit=1');
    assert.equal(first.status,200);
    const xml1 = await first.text();
    assert.match(xml1,/offset="0" total="3"/);
    assert.match(xml1,/<title>Fixture 1<\/title>/);
    assert.doesNotMatch(xml1,/<title>Fixture 2<\/title>/);
    const second = await read('two','t=search&cat=2040&offset=1&limit=1');
    const xml2 = await second.text();
    assert.match(xml2,/offset="1" total="3"/);
    assert.match(xml2,/<title>Fixture 2<\/title>/);
    assert.match(xml2,/\/two\/newznab\/api\?t=get/);
    const end = await read('one','t=movie&offset=3&limit=1');
    const xml3 = await end.text();
    assert.match(xml3,/offset="3" total="3"/);
    assert.doesNotMatch(xml3,/<item>/);
    assert.equal(calls,1);
    process.env.PROWLARR_API_KEY = 'refused';
    const refusal = await read('one','t=movie');
    assert.equal(refusal.status,503);
    assert.ok(Number(refusal.headers.get('retry-after')) >= 3599);
    assert.equal((await read('two','t=tvsearch')).status,503);
    assert.equal(calls,2);
  } finally {
    globalThis.fetch = original;
    for (const [k,v] of saved) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (server.listening) {server.closeAllConnections();await new Promise<void>(resolve => server.close(() => resolve()));}
  }
});
