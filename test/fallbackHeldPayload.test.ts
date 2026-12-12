import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { HeldNzbBudget } from '../src/nzbdav/heldNzbBudget.js';
import { prefetchNzbPayload, submitNzb } from '../src/nzbdav/nzbdavApi.js';
import { performHealthCheckFromPayload } from '../src/health/healthCheckPipeline.js';
import { getCachedNzbContent } from '../src/health/nzbContentCache.js';

test('fallback held payload budget does not evict active leases and releases idempotently',()=>{
  const budget=new HeldNzbBudget(10,8);
  const first=budget.hold('12345678')!;
  assert.equal(first.xml,'12345678');
  assert.equal(budget.retainedBytes,8);
  assert.equal(budget.hold('abc'),undefined);
  assert.equal(budget.hold('123456789'),undefined);
  const second=budget.hold('é')!;
  assert.equal(budget.retainedBytes,10);
  first.release();first.release();
  assert.equal(first.xml,undefined);
  assert.equal(second.xml,'é');
  assert.equal(budget.retainedBytes,2);
  second.release();
  assert.equal(budget.retainedBytes,0);
});

test('fallback prefetch, actual sampled health and submission reuse held XML even when cache refuses it',{timeout:15000},async()=>{
  const original=globalThis.fetch;
  const keys=['PROXY_MODE','NZB_CACHE_MAX_ENTRY_BYTES'];
  const env=keys.map(k=>[k,process.env[k]] as const);
  const sockets=new Set<net.Socket>();
  let stats=0,downloads=0,submissions=0;
  const provider=net.createServer(socket=>{
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
    socket.write('200 fixture ready\r\n');let pending='';
    socket.on('data',data=>{
      pending+=data.toString();const lines=pending.split('\r\n');pending=lines.pop()||'';
      for(const line of lines) if(line.startsWith('STAT ')){
        stats++;socket.write('223 0 '+line.slice(5)+'\r\n');
      }
    });
  });
  const jobId='019ba000-1234-7abc-8def-0123456789ab';
  const url='https://fallback-payload.invalid/one';
  const payload='<nzb><file subject="fixture.mkv"><segments>'+[1,2,3].map(n=>'<segment bytes="100" number="'+n+'">fixture-'+n+'@invalid</segment>').join('')+'</segments></file></nzb>';
  const config={url:'http://fixture-nzbdav.invalid',apiKey:'fixture',webdavUrl:'http://fixture-nzbdav.invalid',webdavUser:'',webdavPassword:'',moviesCategory:'movies',tvCategory:'tv',scanUncategorized:false};
  try{
    process.env.PROXY_MODE='disabled';process.env.NZB_CACHE_MAX_ENTRY_BYTES='1';
    await new Promise<void>(resolve=>provider.listen(0,'127.0.0.1',resolve));
    const port=(provider.address() as net.AddressInfo).port;
    globalThis.fetch=async(input,init)=>{
      if(String(input)===url){downloads++;return new Response(payload,{status:200});}
      const target=new URL(String(input));
      assert.equal(target.origin,'http://fixture-nzbdav.invalid');
      assert.equal(target.searchParams.get('mode'),'addfile');
      assert.equal(init?.method,'POST');submissions++;
      assert.equal(await ((init?.body as FormData).get('nzbFile') as Blob).text(),payload);
      return new Response(JSON.stringify({nzo_ids:[jobId]}),{status:200});
    };
    const xml=await prefetchNzbPayload(url,'',true);
    assert.equal(xml,payload);
    assert.equal(getCachedNzbContent(url),undefined);
    const budget=new HeldNzbBudget();
    const held=budget.hold(xml!)!;
    const health=await performHealthCheckFromPayload(url,held.xml!,[{id:'fixture',name:'fixture',host:'127.0.0.1',port,useTLS:false,username:'',password:'',enabled:true,type:'pool'}],{archiveInspection:false,sampleCount:3,segmentChecks:true});
    assert.equal(health.status,'verified');
    assert.equal(stats,3);
    assert.equal(await submitNzb(url,'fixture',config,'movie',undefined,'',undefined,undefined,held.xml),jobId);
    held.release();
    await assert.rejects(submitNzb(url,'fixture',config,'movie',undefined,'',undefined,undefined,''),/Held NZB payload unavailable/);
    assert.equal(downloads,1);
    assert.equal(submissions,1);
    assert.equal(budget.retainedBytes,0);
  }finally{
    globalThis.fetch=original;
    for(const [k,v] of env){if(v===undefined)delete process.env[k];else process.env[k]=v;}
    for(const socket of sockets)socket.destroy();
    if(provider.listening)await new Promise<void>(resolve=>provider.close(()=>resolve()));
  }
});
