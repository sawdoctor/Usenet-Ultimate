import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { UsenetSearcher } from '../src/parsers/usenetSearcher.js';
import { observeTransport } from '../src/routes/searchTransportEvidence.js';
import { initialPage, nextPage, newPage } from '../src/parsers/paginationGuard.js';
import { parseNewznabXmlWithMeta } from '../src/parsers/newznabClient.js';

function feed(offset:number,total:number,names:string[]){
  return '<rss xmlns:newznab="http://www.newznab.com/DTD/2010/feeds/attributes/"><channel>'+
    '<newznab:response offset="'+offset+'" total="'+total+'"/>'+
    names.map(n=>'<item><title>'+n+'</title><link>https://fixture.invalid/'+n+'</link></item>').join('')+
    '</channel></rss>';
}

test('page admission stops on repeated or malformed pages',async()=>{
  const first=await parseNewznabXmlWithMeta(feed(0,3,['one']));
  assert.equal(initialPage(first),true);
  assert.equal(initialPage(await parseNewznabXmlWithMeta(feed(0,0,[]))),true);
  assert.equal(initialPage(await parseNewznabXmlWithMeta(feed(0,25,[]))),false);
  assert.equal(initialPage(await parseNewznabXmlWithMeta(feed(1,25,['one']))),false);
  for(const xml of [feed(1,3,[]),feed(0,3,['two']),feed(1,4,['two']),feed(1,3,['one']),
    feed(1,3,['two','two']),feed(1,3,['two','three','four'])]){
    assert.equal(nextPage(first.results,await parseNewznabXmlWithMeta(xml),3,1),false);
  }
  assert.equal(nextPage(first.results,await parseNewznabXmlWithMeta(feed(1,3,['two'])),3,1),true);
  assert.equal(newPage(first.results,first.results),false);
});

test('direct search stops repeated/empty pages without dispatching the next offset',async()=>{
  const original=axios.get;
  const oldProxy=process.env.PROXY_MODE, oldCache=process.env.UU_EXPERIMENTAL_RAW_CACHE;
  const calls:number[]=[];
  let mode='empty-first';
  try{
    process.env.PROXY_MODE='disabled';
    process.env.UU_EXPERIMENTAL_RAW_CACHE='0';
    (axios as any).get=async(_url:string,opts:any)=>{
      const offset=opts.params.offset??0;
      calls.push(offset);
      let data=feed(offset,25,['one']);
      if(mode==='empty-first')data=feed(0,25,[]);
      else if(mode==='repeat')data=feed(offset,25,['one']);
      else if(mode==='wrong-offset'&&offset>0)data=feed(0,25,['two']);
      else if(mode==='valid')data=feed(offset,2,[offset===0?'one':'two']);
      return {status:200,headers:{},data};
    };
    for(const [scenario,expected,length] of [
      ['empty-first',[0],0],['repeat',[0,1],1],['wrong-offset',[0,1],1],['valid',[0,1],2]
    ] as const){
      mode=scenario;calls.length=0;
      const searcher=new UsenetSearcher({name:'pagination-fixture',url:'https://pagination-fixture.invalid/api',
        apiKey:'fixture',enabled:true,pagination:true,maxPages:4});
      const result=await observeTransport(()=>searcher.search('fixture '+scenario));
      assert.deepEqual(calls,expected);
      assert.equal(result.result.length,length);
      if(scenario!=='valid')assert.ok(result.transport.paginationUncertain>0);
    }
  }finally{
    axios.get=original;
    if(oldProxy===undefined)delete process.env.PROXY_MODE;else process.env.PROXY_MODE=oldProxy;
    if(oldCache===undefined)delete process.env.UU_EXPERIMENTAL_RAW_CACHE;else process.env.UU_EXPERIMENTAL_RAW_CACHE=oldCache;
  }
});
