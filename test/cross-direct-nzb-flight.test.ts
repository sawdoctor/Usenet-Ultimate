import assert from 'node:assert/strict';
import test from 'node:test';
import { downloadAndParseNzb } from '../src/health/nzbParser.js';
import { fetchDirectNzb } from '../src/nzbdav/directNzbFetch.js';
import { getCachedNzbContent } from '../src/health/nzbContentCache.js';

const payload='<nzb><file subject="fixture.mkv"><segments><segment bytes="100" number="1">fixture@invalid</segment></segments></file></nzb>';

test('actual health and direct fetch consumers share one cold request, even without cache admission', async()=>{
  const original=globalThis.fetch;
  const previous=process.env.PROXY_MODE;
  const limit=process.env.NZB_CACHE_MAX_ENTRY_BYTES;
  const url='https://cross-direct-flight.invalid/nzb';
  let calls=0;
  let release!:()=>void;
  const gate=new Promise<void>(ok=>{release=ok;});
  try{
    process.env.PROXY_MODE='disabled';
    process.env.NZB_CACHE_MAX_ENTRY_BYTES='1';
    globalThis.fetch=async(input,options)=>{
      assert.equal(String(input),url);
      assert.equal(new Headers(options?.headers).get('User-Agent'),'fixture-agent');
      calls++;
      await gate;
      return new Response(payload,{status:200});
    };
    const a=downloadAndParseNzb(url,'fixture-agent','fixture');
    const b=fetchDirectNzb(url,'fixture-agent','fixture',30_000);
    const c=fetchDirectNzb(url,'fixture-agent','fixture',60_000);
    await new Promise(r=>setImmediate(r));
    assert.equal(calls,1);
    release();
    const [parsed,first,second]=await Promise.all([a,b,c]);
    assert.equal(parsed.files[0].segments[0].messageId,'fixture@invalid');
    assert.equal(first,payload);
    assert.equal(second,payload);
    assert.equal(getCachedNzbContent(url),undefined);
  }finally{
    release();
    globalThis.fetch=original;
    if(previous===undefined)delete process.env.PROXY_MODE;else process.env.PROXY_MODE=previous;
    if(limit===undefined)delete process.env.NZB_CACHE_MAX_ENTRY_BYTES;else process.env.NZB_CACHE_MAX_ENTRY_BYTES=limit;
  }
});

test('concurrent direct refusal is shared and blocks the next request',async()=>{
  const original=globalThis.fetch;
  const previous=process.env.PROXY_MODE;
  const url='https://cross-direct-refusal.invalid/nzb';
  let calls=0;
  try{
    process.env.PROXY_MODE='disabled';
    globalThis.fetch=async()=>{
      calls++;
      return new Response('<error code="429" description="Retry later"/>',{status:429,headers:{'Retry-After':'3600'}});
    };
    const outcomes=await Promise.allSettled([
      downloadAndParseNzb(url,'fixture-agent','fixture'),
      fetchDirectNzb(url,'fixture-agent','fixture',30_000),
    ]);
    assert.ok(outcomes.every(r=>r.status==='rejected'));
    assert.equal(calls,1);
    await assert.rejects(fetchDirectNzb(url,'fixture-agent','fixture',30_000),/temporarily unavailable/);
    assert.equal(calls,1);
    assert.equal(getCachedNzbContent(url),undefined);
  }finally{
    globalThis.fetch=original;
    if(previous===undefined)delete process.env.PROXY_MODE;else process.env.PROXY_MODE=previous;
  }
});
