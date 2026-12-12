import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { ProwlarrSearcher } from '../src/searchers/prowlarrSearcher.js';
import { observeTransport } from '../src/routes/searchTransportEvidence.js';

async function fixture(reply: (n:number)=>unknown, check:(count:()=>number)=>Promise<void>) {
  const get=axios.get;
  const logs=[console.log,console.error,console.warn] as const;
  const flag=process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
  let calls=0;
  try {
    delete process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
    console.log=console.error=console.warn=()=>{};
    (axios as any).get=async()=>reply(++calls);
    await check(()=>calls);
  } finally {
    axios.get=get;
    [console.log,console.error,console.warn]=logs;
    if(flag===undefined) delete process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
    else process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN=flag;
  }
}
const aggregate=(s:any)=>s.doAggregateSearch(['1','2'],'search','fixture',['5000']);
const idSearch=(s:any)=>s.doNewznabSearch('1','fixture',{t:'tvsearch',cat:'5000',tvdbid:123,season:1,ep:'2'});

test('visible manager 429 stops aggregate and ID search across instances, not other accounts',async()=>{
  await fixture(n=>{
    if(n===1) throw Object.assign(new Error('fixture refusal'),{isAxiosError:true,response:{status:429,data:'',headers:{'retry-after':'120'}}});
    return {status:200,data:[],headers:{}};
  },async count=>{
    const make=()=>new ProwlarrSearcher('http://127.0.0.1:19090','fixture-key',[]);
    const a=await observeTransport(()=>aggregate(make()));
    assert.deepEqual(a.result,[]);
    assert.equal(a.transport.aggregate.failed,1);
    const b=await observeTransport(()=>idSearch(make()));
    assert.equal(b.transport.perIndexer.failed,0);
    assert.equal(b.transport.orchestrationFailures,1);
    assert.equal(count(),1);
    await observeTransport(()=>aggregate(new ProwlarrSearcher('http://127.0.0.1:19090','other-key',[])));
    assert.equal(count(),2);
  });
});

test('XML limit refusal at ID endpoint suppresses later aggregate searches',async()=>{
  await fixture(()=>({status:200,headers:{},data:'<error code="429" description="API limit reached. Retry in 2 minutes"/>'}),async count=>{
    const make=()=>new ProwlarrSearcher('http://127.0.0.1:19091','fixture-key',[]);
    const a=await observeTransport(()=>idSearch(make()));
    assert.equal(a.transport.perIndexer.failed,1);
    const b=await observeTransport(()=>aggregate(make()));
    assert.equal(b.transport.aggregate.failed,0);
    assert.equal(b.transport.orchestrationFailures,1);
    assert.equal(count(),1);
  });
});

test('aggregate page refusal marks partial coverage and prevents later dispatch',async()=>{
  await fixture(n=>n===1?{status:200,headers:{},data:Array.from({length:100},(_,i)=>({title:'fixture '+i,downloadUrl:'https://example.invalid/'+i}))}:{status:429,headers:{'retry-after':'120'},data:''},async count=>{
    const make=()=>new ProwlarrSearcher('http://127.0.0.1:19092','fixture-key',[]);
    const a=await observeTransport(()=>(make() as any).doAggregateSearch(['1'],'search','fixture',['5000'],{enabled:true,additionalPages:3}));
    assert.equal(a.result.length,100);
    assert.equal(a.transport.aggregate.nonempty,1);
    assert.equal(a.transport.aggregate.failed,1);
    assert.ok(a.transport.paginationUncertain>0);
    const b=await observeTransport(()=>idSearch(make()));
    assert.equal(b.transport.orchestrationFailures,1);
    assert.equal(b.transport.perIndexer.failed,0);
    assert.equal(count(),2);
  });
});


test('identical concurrent manager searches share all pages without refreshing follower evidence',async()=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve});
  await fixture(async n=>{
    if(n===1) {
      await gate;
      return {status:200,headers:{},data:Array.from({length:100},(_,i)=>({title:'fixture '+i,downloadUrl:'https://example.invalid/'+i}))};
    }
    return {status:200,headers:{},data:[{title:'last',downloadUrl:'https://example.invalid/last'}]};
  },async count=>{
    const make=()=>new ProwlarrSearcher('http://127.0.0.1:19093','fixture-key',[]);
    const query=()=>observeTransport(()=>(make() as any).doAggregateSearch(['1'],'search','fixture',['5000'],{enabled:true,additionalPages:3}));
    const first=query();
    const second=query();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(count(),1);
    release();
    const [leader,follower]=await Promise.all([first,second]);
    assert.equal(count(),2);
    assert.equal(leader.result.length,101);
    assert.equal(follower.result.length,101);
    assert.equal(leader.transport.aggregate.nonempty,2);
    assert.equal(follower.transport.aggregate.nonempty,0);
    assert.equal(follower.transport.rawReuse?.coalesced,1);
    leader.result[0].title='mutated';
    assert.equal(follower.result[0].title,'fixture 0');
    await query();
    assert.equal(count(),3,'settled responses are not cached');
  });
});

test('ID flights isolate distinct accounts, parameters and pagination policies',async()=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve});
  await fixture(async()=>{await gate;return {status:200,headers:{},data:'<rss><channel><title>Fixture</title></channel></rss>'}},async count=>{
    const make=(key='fixture-key')=>new ProwlarrSearcher('http://127.0.0.1:19094',key,[]);
    const query=(key:string,ep:string,pages:number)=>observeTransport(()=>(make(key) as any).doNewznabSearch('1','fixture',{t:'tvsearch',cat:'5000',tvdbid:123,season:1,ep},{enabled:true,additionalPages:pages}));
    const jobs=[query('fixture-key','2',1),query('fixture-key','2',1),query('other-key','2',1),query('fixture-key','3',1),query('fixture-key','2',2)];
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(count(),4);
    release();
    const results=await Promise.all(jobs);
    assert.equal(results[1].transport.rawReuse?.coalesced,1);
    assert.equal(results[1].transport.perIndexer.empty,0);
    assert.equal(results[0].transport.perIndexer.empty,1);
    assert.equal(count(),4);
  });
});

test('explicit Prowlarr indexer suspension isolates one ID and leaves healthy IDs and aggregate available',async()=>{
  await fixture(n=>{
    if(n===1) throw Object.assign(new Error('fixture refusal'),{isAxiosError:true,response:{status:429,data:'<?xml version="1.0" encoding="UTF-8"?>\n<error code="429" description="Indexer is disabled till 12/12/2026 16:13:22 due to recent failures." />',headers:{'retry-after':'120'}}});
    if(n===3) return {status:200,data:[],headers:{}};
    return {status:200,data:'<rss><channel><title>Fixture</title></channel></rss>',headers:{}};
  },async count=>{
    const make=(key='fixture-key')=>new ProwlarrSearcher('http://127.0.0.1:19095',key,[]);
    const query=(id:string,key?:string)=>observeTransport(()=>(make(key) as any).doNewznabSearch(id,'fixture',{t:'movie',cat:'2000',imdbid:'1234567'}));
    assert.equal((await query('1')).transport.perIndexer.failed,1);
    assert.equal((await query('1')).transport.orchestrationFailures,1);
    assert.equal(count(),1);
    assert.equal((await query('2')).transport.perIndexer.empty,1);
    assert.equal(count(),2);
    assert.equal((await observeTransport(()=>aggregate(make()))).transport.aggregate.empty,1);
    assert.equal(count(),3);
    assert.equal((await query('1','other-key')).transport.perIndexer.empty,1);
    assert.equal(count(),4);
  });
});

test('explicit Prowlarr query quota refusal is scoped, generic per-indexer 429 stays manager-wide',async()=>{
  await fixture(n=>({status:429,headers:{'retry-after':'120'},data:n===1?
    '<error code="429" description="User configurable Indexer Query Limit of 100 in last 24 hour(s) reached." />':
    '<error code="429" description="Too many requests" />'}),async count=>{
    const make=()=>new ProwlarrSearcher('http://127.0.0.1:19096','fixture-key',[]);
    const query=(id:string)=>observeTransport(()=>(make() as any).doNewznabSearch(id,'fixture',{t:'movie',cat:'2000',imdbid:'1234567'}));
    assert.equal((await query('1')).transport.perIndexer.failed,1);
    assert.equal((await query('1')).transport.orchestrationFailures,1);
    assert.equal(count(),1);
    assert.equal((await query('2')).transport.perIndexer.failed,1);
    assert.equal(count(),2);
    assert.equal((await observeTransport(()=>aggregate(make()))).transport.orchestrationFailures,1);
    assert.equal((await query('3')).transport.orchestrationFailures,1);
    assert.equal(count(),2);
  });
});
