import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import { createNewznabRoutes } from '../src/routes/newznab.js';

test('movie and TV interactive pages honor offset and limit and terminate at the advertised cap',{timeout:15000},async()=>{
  const original=globalThis.fetch;
  const results=Array.from({length:120},(_,i)=>({
    title:'Fixture '+String(i).padStart(3,'0'),link:'https://fixture.invalid/'+i,
    size:100,pubDate:'2026-01-01T00:00:00Z',indexerName:'Fixture'
  }));
  const app=express();
  app.use('/:manifestKey/newznab',createNewznabRoutes(async(type,imdb,tvdb,season,episode)=>{
    assert.ok(type==='movie'||type==='series');
    assert.equal(imdb,'tt1234567');
    if(type==='series'){assert.equal(season,1);assert.equal(episode,2);}
    const at=Date.now();
    return {at,results,evidence:{observedAtMs:at,raw:120,preFiltered:120,clientFiltered:120,afterDeadCache:120}};
  }));
  const server=http.createServer(app);
  try{
    globalThis.fetch=async()=>{throw new Error('Unexpected upstream request');};
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const port=(server.address() as net.AddressInfo).port;
    for(const query of ['t=movie&imdbid=1234567','t=tvsearch&imdbid=1234567&season=1&ep=2']){
      const read=async(manifest:string,params:string)=>{
        const res=await original('http://127.0.0.1:'+port+'/'+manifest+'/newznab/api?'+query+params,{signal:AbortSignal.timeout(5000)});
        assert.equal(res.status,200);
        return res.text();
      };
      const first=await read('one','&offset=0&limit=100');
      assert.match(first,/offset="0" total="100"/);
      assert.equal((first.match(/<item>/g)||[]).length,100);
      assert.match(first,/<title>Fixture 099<\/title>/);
      const end=await read('one','&offset=100&limit=100');
      assert.match(end,/offset="100" total="100"/);
      assert.doesNotMatch(end,/<item>/);
      const slice=await read('two','&offset=98&limit=5');
      assert.match(slice,/offset="98" total="100"/);
      assert.equal((slice.match(/<item>/g)||[]).length,2);
      assert.match(slice,/<title>Fixture 098<\/title>/);
      assert.doesNotMatch(slice,/<title>Fixture 000<\/title>/);
      assert.match(slice,/\/two\/newznab\/api\?t=get/);
      const small=await read('one','&offset=1&limit=2');
      assert.match(small,/offset="1" total="100"/);
      assert.equal((small.match(/<item>/g)||[]).length,2);
      assert.match(small,/<title>Fixture 001<\/title>/);
      assert.match(small,/<title>Fixture 002<\/title>/);
    }
  }finally{
    globalThis.fetch=original;
    if(server.listening){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
  }
});
