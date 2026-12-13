import assert from 'node:assert/strict';
import { test } from 'node:test';

test('invalid job identifiers cannot cause outgoing poll, cancellation or history removal', async () => {
  const { submitNzb, cancelJob, waitForJobCompletion } = await import('../src/nzbdav/nzbdavApi.js');
  const { cacheNzbContent } = await import('../src/health/nzbContentCache.js');
  cacheNzbContent('http://fixture.invalid/nzb','<nzb></nzb>');
  const { deleteFromHistory, cleanupHistoryForPath } = await import('../src/nzbdav/historyApi.js');
  const cfg = {url:'http://fixture.invalid',apiKey:'fixture',webdavUrl:'http://fixture.invalid',
    webdavUser:'',webdavPassword:'',moviesCategory:'movies',tvCategory:'tv'};
  const good='019ba000-1234-7abc-8def-0123456789ab', second='019ba000-1235-7abc-8def-0123456789ab';
  const original=globalThis.fetch;
  const calls: URL[]=[];
  let slots: any[]=[];
  let submitId: unknown=good;
  globalThis.fetch=async input=>{
    const url=new URL(String(input));
    calls.push(url);
    if(url.searchParams.get('mode')==='addfile') return Response.json({status:true,nzo_ids:[submitId]});
    if(url.searchParams.get('name')==='delete') return Response.json({status:true});
    if(url.searchParams.get('mode')==='history') return Response.json({history:{slots}});
    return Response.json({queue:{slots:[]}});
  };
  try {
    for(const invalid of ['all','ALL','All','failed','FAILED',' all','all\n','all,failed','%61ll',null,42,{},'job123']){
      submitId=invalid;
      calls.length=0;
      await assert.rejects(submitNzb('http://fixture.invalid/nzb','fixture',cfg,'movie',3000,'','fixture',undefined), /No NZO ID/);
      assert.equal(calls.length,1);
      calls.length=0;
      await cancelJob(invalid as any,cfg);
      await assert.rejects(waitForJobCompletion(invalid as any,cfg,1000,10),/Invalid NZBDav job identifier/);
      await deleteFromHistory([good,invalid] as any,cfg);
      assert.equal(calls.length,0);
      slots=[{name:'fixture',category:'movies',nzo_id:good},{name:'fixture',category:'movies',nzo_id:invalid}];
      await cleanupHistoryForPath('/content/movies/fixture','pack',cfg);
      assert.equal(calls.length,1);
      assert.equal(calls[0].searchParams.get('name'),null);
    }
    submitId=good;
    assert.equal(await submitNzb('http://fixture.invalid/nzb','fixture',cfg,'movie',3000,'','fixture',undefined),good);
    calls.length=0;
    await cancelJob(good,cfg);
    assert.deepEqual(calls[0].searchParams.getAll('value'),[good]);
    calls.length=0;
    slots=[{name:'fixture',category:'movies',nzo_id:good},{name:'fixture',category:'movies',nzo_id:second}];
    await cleanupHistoryForPath('/content/movies/fixture','pack',cfg);
    assert.equal(calls.length,2);
    assert.deepEqual(calls[1].searchParams.getAll('value'),[good,second]);
    calls.length=0;
    slots=[{name:'fixture',category:'movies',nzo_id:good,status:'Completed'}];
    assert.equal(await waitForJobCompletion(good,cfg,1000,10),'completed');
  } finally {globalThis.fetch=original;}
});
