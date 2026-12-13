import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { format } from 'node:util';
import express from 'express';
import axios from 'axios';

test('capability, search and integration diagnostics omit endpoint and upstream secrets', async () => {
  const { configData } = await import('../src/config/index.js');
  const { fetchIndexerCaps } = await import('../src/parsers/newznabClient.js');
  const { UsenetSearcher } = await import('../src/parsers/usenetSearcher.js');
  const { createIntegrationRoutes } = await import('../src/routes/integrations.js');
  const { createIndexerRoutes } = await import('../src/routes/indexers.js');
  const markers=['fixture-user-secret','fixture-path-secret','fixture-query-secret','fixture-body-secret','fixture-error-secret'];
  const endpoint='https://fixture-user-secret@fixture.invalid/fixture-path-secret?token=fixture-query-secret';
  const upstreamError=()=>Object.assign(new Error(markers[4]),{response:{status:401,data:markers[3]}});
  const oldGet=axios.get,oldPost=axios.post,oldEndpoint=configData.zyclopsEndpoint;
  const oldLog=console.log,oldWarn=console.warn,oldError=console.error;
  const output:string[]=[];
  console.log=console.warn=console.error=(...args:unknown[])=>{output.push(format(...args));};
  const {getLogBuffer,subscribeToLogs}=await import('../src/logBuffer.js');
  const live:string[]=[];
  const unsubscribe=subscribeToLogs(entry=>live.push(entry.message));
  const app=express(); app.use(express.json());
  const deps={config:{},updateSettings:()=>{},reorderSyncedIndexers:()=>{},getLatestVersions:()=>({chrome:'fixture',prowlarr:'fixture'})};
  app.use('/api',createIntegrationRoutes(deps as any));
  app.use('/api/indexers',createIndexerRoutes({...deps,fetchIndexerCaps:async()=>{throw upstreamError();}} as any));
  const server=app.listen(0,'127.0.0.1');
  let fail=false;
  try {
    await once(server,'listening');
    const address=server.address();assert.ok(address&&typeof address!=='string');
    const base='http://127.0.0.1:'+address.port+'/api';
    const post=async(path:string,body:unknown)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    configData.zyclopsEndpoint=endpoint;
    axios.get=(async(_url:string,options:any)=>{
      if(fail)throw upstreamError();
      return {status:200,data:options?.params?.t==='search'?'<rss><channel></channel></rss>':'<caps><searching><movie-search available="yes" supportedParams="q,imdbid"/></searching></caps>'};
    }) as any;
    const caps=await fetchIndexerCaps(endpoint,'fixture-key','fixture',{enabled:true} as any);
    assert.deepEqual(caps.movieSearchParams,['q','imdbid']);
    await new UsenetSearcher({name:'fixture',url:endpoint,apiKey:'fixture-key',enabled:true,zyclops:{enabled:true}} as any).search('fixture');
    const ok=await post('/zyclops/test',{endpoint});
    assert.equal((await ok.json()).success,true);
    fail=true;
    const bad=await post('/zyclops/test',{endpoint});
    assert.equal(bad.status,500);
    const badText=await bad.text();
    assert.match(badText,/HTTP 401/);
    const capsBad=await post('/indexers/caps',{url:endpoint,apiKey:'fixture-key'});
    assert.equal(capsBad.status,500);
    const capsText=await capsBad.text();
    fail=false;
    axios.post=(async()=>{throw new Error(markers[4]);}) as any;
    axios.get=(async(_url:string,options:any)=>{if(options?.params?.t==='caps')return {data:'<caps></caps>'};throw upstreamError();}) as any;
    const hydra=await post('/nzbhydra/sync',{url:endpoint,apiKey:'fixture-key',username:'fixture',password:'fixture'});
    assert.equal(hydra.status,500);
    const hydraText=await hydra.text();
    for(const text of [output.join('\n'),getLogBuffer().map(e=>e.message).join('\n'),live.join('\n'),badText,capsText,hydraText]){
      for(const marker of markers)assert.ok(!text.includes(marker),'secret marker leaked');
    }
    assert.ok(live.some(line=>line.includes('Zyclops connection test succeeded')));
    assert.ok(live.some(line=>line.includes('stats endpoint unavailable')));
  } finally {
    axios.get=oldGet;axios.post=oldPost;configData.zyclopsEndpoint=oldEndpoint;unsubscribe();
    server.closeAllConnections();
    await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
    console.log=oldLog;console.warn=oldWarn;console.error=oldError;
  }
});
