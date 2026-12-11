import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import express from 'express';
import { createNewznabRoutes } from '../src/routes/newznab.js';
import { generateNewznabReference } from '../src/auth/auth.js';
import { downloadAndParseNzb } from '../src/health/nzbParser.js';
import { prefetchNzbPayload, submitNzb } from '../src/nzbdav/nzbdavApi.js';

test('a visible refusal in Arr or health suppresses all guarded non-proxy NZB consumers on the same origin',{timeout:15000},async()=>{
  const original=globalThis.fetch;
  const oldProxy=process.env.PROXY_MODE;
  const app=express();
  app.use('/:manifestKey/newznab',createNewznabRoutes());
  const server=http.createServer(app);
  const a='https://shared-arr-refusal.invalid/one';
  const b='https://shared-health-refusal.invalid/one';
  const c='https://shared-prefetch-refusal.invalid/one';
  const calls:string[]=[];
  const config={url:'http://fixture-nzbdav.invalid',apiKey:'fixture',webdavUrl:'http://fixture-nzbdav.invalid',webdavUser:'',webdavPassword:'',moviesCategory:'movies',tvCategory:'tv',scanUncategorized:false};
  try{
    process.env.PROXY_MODE='disabled';
    globalThis.fetch=async input=>{
      const url=String(input);
      calls.push(url);
      assert.ok([a,b,c].includes(url),'unexpected upstream request');
      return new Response('<error code="429" description="Retry in 1 hour"/>',{status:429,headers:{'Retry-After':'3600'}});
    };
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const port=(server.address() as net.AddressInfo).port;
    const key='fixture-manifest';
    const grab=(target:string)=>original('http://127.0.0.1:'+port+'/'+key+'/newznab/api?t=get&d='+encodeURIComponent(generateNewznabReference(target,key)),{signal:AbortSignal.timeout(5000)});
    const refused=await grab(a);
    assert.equal(refused.status,503);
    assert.ok(Number(refused.headers.get('retry-after'))>=3599);
    await assert.rejects(downloadAndParseNzb(a.replace('/one','/two'),'fixture-agent'),/temporarily unavailable/);
    assert.equal(await prefetchNzbPayload(a.replace('/one','/three'),'',true),undefined);
    await assert.rejects(submitNzb(a.replace('/one','/four'),'fixture',config,'movie'),/temporarily unavailable/);
    await assert.rejects(downloadAndParseNzb(b,'fixture-agent'),/rate limited/);
    assert.equal((await grab(b.replace('/one','/two'))).status,503);
    assert.equal(await prefetchNzbPayload(b.replace('/one','/three'),'',true),undefined);
    assert.equal(await prefetchNzbPayload(c,'',true),undefined);
    assert.equal((await grab(c.replace('/one','/two'))).status,503);
    await assert.rejects(downloadAndParseNzb(c.replace('/one','/three'),'fixture-agent'),/temporarily unavailable/);
    assert.deepEqual(calls,[a,b,c]);
  }finally{
    globalThis.fetch=original;
    if(oldProxy===undefined)delete process.env.PROXY_MODE;else process.env.PROXY_MODE=oldProxy;
    if(server.listening){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
  }
});
