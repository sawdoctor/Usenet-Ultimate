import assert from 'node:assert/strict';
import { test } from 'node:test';

test('history cleanup requires verified exact category and valid complete response', async () => {
  const { cleanupHistoryForPath } = await import('../src/nzbdav/historyApi.js');
  const cfg = {url:'http://fixture.invalid',apiKey:'fixture',webdavUrl:'http://fixture.invalid',
    webdavUser:'',webdavPassword:'',moviesCategory:'Movies',tvCategory:'TV',scanUncategorized:false};
  const movie={name:'Fixture',category:'Movies',nzo_id:'019ba000-1234-7abc-8def-0123456789ab'};
  const tv={name:'Fixture',category:'TV',nzo_id:'019ba000-1235-7abc-8def-0123456789ab'};
  const second={...movie,nzo_id:'019ba000-1236-7abc-8def-0123456789ab'};
  const original=globalThis.fetch;
  const calls: URL[]=[];
  let payload: unknown;
  globalThis.fetch=async input=>{
    const url=new URL(String(input));
    assert.equal(url.origin,'http://fixture.invalid');
    calls.push(url);
    if(url.searchParams.get('name')==='delete') return Response.json({status:true});
    // An unscoped read would find the same-named TV entry.
    if(!url.searchParams.has('category')) return Response.json({history:{slots:[tv]}});
    return Response.json(payload);
  };
  const run=async(response:unknown,expected:string[])=>{
    payload=response; calls.length=0;
    await cleanupHistoryForPath('/content/Movies/Fixture','pack',cfg);
    assert.equal(calls[0].searchParams.get('category'),'Movies');
    assert.equal(calls.length,expected.length?2:1);
    const removals=calls.filter(u=>u.searchParams.get('name')==='delete');
    assert.equal(removals.length,expected.length?1:0);
    if(expected.length) assert.deepEqual(removals[0].searchParams.getAll('value'),expected);
  };
  try{
    for(const response of [null,{}, {history:{}},{history:{slots:null}},
      {history:{slots:{}}},{status:false,history:{slots:[movie]}},
      {error:'upstream failure',history:{slots:[movie]}},
      {history:{slots:[]}},{history:{slots:[tv]}},
      {history:{slots:[{...movie,category:undefined}]}},
      {history:{slots:[movie,{...second,nzo_id:'all'}]}},
      {history:{slots:[movie,{...tv,nzo_id:movie.nzo_id}]}},
      {history:{slots:[movie,null]}},
      {history:{slots:[{...movie,category:'movies'}]}}]) await run(response,[]);
    await run({status:true,error:null,history:{slots:[movie]}},[movie.nzo_id]);
    await run({history:{slots:[movie,tv]}},[movie.nzo_id]);
    await run({history:{slots:[movie,tv,second]}},[movie.nzo_id,second.nzo_id]);
  }finally{globalThis.fetch=original;}
});
