import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import { createNewznabRoutes } from '../src/routes/newznab.js';

test('opt-in stable GUIDs distinguish long shared prefixes and links across interactive and RSS pages', {timeout:15000}, async () => {
  const keys=['UU_NEWZNAB_STABLE_GUIDS','INDEX_MANAGER','PROWLARR_URL','PROWLARR_API_KEY','UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN'];
  const saved=keys.map(k=>[k,process.env[k]] as const);
  const original=globalThis.fetch;
  const title='Fixture with a shared release name prefix longer than thirty bytes';
  const results=[
    {title:title+' A',link:'https://guid-fixture.invalid/1'},
    {title:title+' B',link:'https://guid-fixture.invalid/2'},
    {title:title+' A',link:'https://guid-fixture.invalid/3'},
    {title:title+' A',link:'https://guid-fixture.invalid/1'},
  ].map(r=>({...r,size:100,pubDate:'2026-01-01T00:00:00Z',indexerName:'Fixture'}));
  const pipeline=async()=>{
    const at=Date.now();
    return {at,results,evidence:{observedAtMs:at,raw:4,preFiltered:4,clientFiltered:4,afterDeadCache:4}};
  };
  const app=express();
  const server=http.createServer(app);
  let rssCalls=0;
  try {
    delete process.env.UU_NEWZNAB_STABLE_GUIDS;
    app.use('/legacy/:manifestKey/newznab',createNewznabRoutes(pipeline));
    process.env.UU_NEWZNAB_STABLE_GUIDS='1';
    app.use('/stable/:manifestKey/newznab',createNewznabRoutes(pipeline));
    delete process.env.UU_NEWZNAB_STABLE_GUIDS;
    process.env.INDEX_MANAGER='prowlarr';
    process.env.PROWLARR_URL='https://guid-rss-fixture.invalid';
    process.env.PROWLARR_API_KEY='fixture';
    delete process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
    globalThis.fetch=async input=>{
      const url=new URL(String(input));
      assert.equal(url.origin,'https://guid-rss-fixture.invalid');
      assert.equal(url.pathname,'/api/v1/search');
      rssCalls++;
      return new Response(JSON.stringify(results.map(r=>({
        title:r.title,downloadUrl:r.link,protocol:'usenet',categories:[{id:2040}],
        publishDate:r.pubDate,size:r.size
      }))),{status:200});
    };
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const port=(server.address() as net.AddressInfo).port;
    const read=async(route:string,query:string,manifest='one')=>{
      const res=await original('http://127.0.0.1:'+port+'/'+route+'/'+manifest+'/newznab/api?'+query,{signal:AbortSignal.timeout(5000)});
      assert.equal(res.status,200);
      return res.text();
    };
    const guids=(xml:string)=>Array.from(xml.matchAll(/<guid isPermaLink="false">([^<]+)<\/guid>/g),m=>m[1]);
    const movie='t=movie&imdbid=1234567';
    const tv='t=tvsearch&imdbid=1234567&season=1&ep=2';
    const legacy=await read('legacy',movie);
    assert.deepEqual(guids(legacy),[Buffer.from(results[0].title+'\n'+results[0].link).toString('base64url').slice(0,40)]);
    const full=await read('stable',movie);
    const ids=guids(full);
    assert.match(full,/offset="0" total="3"/);
    assert.equal(ids.length,3);
    assert.equal(new Set(ids).size,3);
    for(const id of ids) assert.match(id,/^uu2-[a-f0-9]{64}$/);
    assert.deepEqual(guids(await read('stable',tv)),ids);
    assert.deepEqual(guids(await read('stable',movie+'&offset=1&limit=1','two')),[ids[1]]);
    const rss=await read('stable','t=movie');
    assert.match(rss,/offset="0" total="3"/);
    assert.deepEqual(guids(rss),ids);
    assert.deepEqual(guids(await read('stable','t=movie&offset=2&limit=1')),[ids[2]]);
    assert.equal(rssCalls,1);
    const legacyRss=guids(await read('legacy','t=movie'));
    assert.equal(legacyRss.length,4);
    assert.equal(new Set(legacyRss).size,1);
  } finally {
    globalThis.fetch=original;
    for(const [k,v] of saved){if(v===undefined)delete process.env[k];else process.env[k]=v;}
    if(server.listening){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
  }
});
