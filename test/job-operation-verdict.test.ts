import assert from 'node:assert/strict';
import { test } from 'node:test';
import { format } from 'node:util';

test('cancellation and history removal do not claim success or retry on ambiguous or failed replies', async () => {
  const { cancelJob } = await import('../src/nzbdav/nzbdavApi.js');
  const { deleteFromHistory } = await import('../src/nzbdav/historyApi.js');
  const cfg = {url:'http://fixture.invalid',apiKey:'fixture',webdavUrl:'http://fixture.invalid',
    webdavUser:'',webdavPassword:'',moviesCategory:'movies',tvCategory:'tv'};
  const id = '019ba000-1234-7abc-8def-0123456789ab';
  const originalFetch=globalThis.fetch;
  const originalLog=console.log, originalWarn=console.warn;
  const lines:string[]=[];
  console.log=console.warn=(...args:unknown[])=>{lines.push(format(...args));};
  let calls=0;
  try {
    for(const run of [()=>cancelJob(id,cfg),()=>deleteFromHistory([id],cfg)]) {
      for(const fixture of [
        {reply:()=>Response.json({status:false,error:'secret-marker'}), expected:'failed'},
        {reply:()=>Response.json({status:true,error:'secret-marker'}), expected:'failed'},
        {reply:()=>Response.json({}), expected:'unconfirmed'},
        {reply:()=>new Response('secret-marker'), expected:'unconfirmed'},
        {reply:()=>{throw new Error('secret-marker');}, expected:'unknown'},
        {reply:()=>Response.json({status:true}), expected:'confirmed'},
      ]) {
        lines.length=0; calls=0;
        globalThis.fetch=async()=>{calls++;return fixture.reply();};
        await run();
        assert.equal(calls,1);
        assert.equal(lines.length,1);
        assert.ok(lines[0].includes(fixture.expected));
        assert.ok(!lines[0].includes('secret-marker'));
        if(fixture.expected!=='confirmed') assert.doesNotMatch(lines[0],/Cancelled NZBDav job|Removed NZBDav history entries/);
      }
    }
  } finally {globalThis.fetch=originalFetch;console.log=originalLog;console.warn=originalWarn;}
});
