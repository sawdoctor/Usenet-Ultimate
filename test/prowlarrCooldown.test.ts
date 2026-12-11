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
