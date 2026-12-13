import test from 'node:test';
import assert from 'node:assert/strict';
import { ArrPipelineFlights, arrPipelineKey, reusedPipeline, type SearchSnapshot } from '../src/routes/arrPipelineFlight.js';
import { SearchEvidenceStore } from '../src/routes/searchEvidence.js';
import { fetchProwlarrRecent, RecentFeedUnavailable } from '../src/searchers/prowlarrRecent.js';
import { managerAccount, managerUntil, noteManagerRefusal } from '../src/searchers/prowlarrCooldown.js';

test('Arr pipeline shares only exact identity/config, preserves original evidence, and isolates returned data', async () => {
  const flights = new ArrPipelineFlights();
  const identity = ['series','tt123','45',1,2];
  const key = arrPipelineKey(identity,{account:'private-fixture'});
  assert.notEqual(key,arrPipelineKey([...identity.slice(0,4),3],{account:'private-fixture'}));
  assert.notEqual(key,arrPipelineKey(identity,{account:'other-fixture'}));
  assert.match(key,/^[a-f0-9]{64}$/);
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const at = Date.now();
  const source: SearchSnapshot = {at,results:[{title:'fixture'}],evidence:{
    observedAtMs:at,raw:1,preFiltered:1,clientFiltered:1,afterDeadCache:1,
    transport:{aggregate:{empty:0,nonempty:1,failed:0},perIndexer:{empty:0,nonempty:0,failed:0},paginationUncertain:0,orchestrationFailures:0}
  }};
  const run = async () => { calls++; await gate; return source; };
  const a = flights.run(key,run);
  const b = flights.run(key,run);
  const c = flights.run(arrPipelineKey([...identity.slice(0,4),3],{account:'private-fixture'}),run);
  release();
  const [leader,follower,other] = await Promise.all([a,b,c]);
  assert.equal(calls,2);
  assert.equal(leader.evidence.transport?.aggregate.nonempty,1);
  assert.equal(other.evidence.transport?.aggregate.nonempty,1);
  assert.equal(follower.evidence.transport?.aggregate.nonempty,0);
  assert.equal(follower.evidence.transport?.rawReuse?.coalesced,1);
  assert.equal(follower.evidence.observedAtMs,at);
  follower.results[0].title = 'changed';
  assert.equal(leader.results[0].title,'fixture');
  assert.equal(source.results[0].title,'fixture');
  const cached = reusedPipeline(source);
  assert.equal(cached.evidence.transport?.rawReuse?.cache,1);
  assert.equal(cached.evidence.observedAtMs,at);
  assert.equal(source.evidence.transport?.rawReuse,undefined);
  const evidence = new SearchEvidenceStore();
  const id = {type:'series' as const,imdbId:'tt123',tvdbId:'45',season:1,episode:2};
  evidence.remember('leader',id,leader.evidence,1,100,at);
  evidence.remember('follower',id,follower.evidence,1,100,at);
  evidence.remember('cached',id,cached.evidence,1,100,at);
  assert.equal(evidence.inspect('leader',id,at).status,'observed');
  assert.equal(evidence.inspect('follower',id,at).status,'not-observed');
  assert.equal(evidence.inspect('cached',id,at).status,'not-observed');
  await flights.run(key,run);
  assert.equal(calls,3,'single flight does not keep settled work');
});

test('RSS shares concurrent and sequential page batches, isolates categories/accounts, and shares manager cooldown', async () => {
  const original = globalThis.fetch;
  const flag = process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
  delete process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN;
  const calls: {url:string;key:string}[] = [];
  const base = 'https://rss-fixture.invalid';
  const key = 'rss-fixture';
  try {
    globalThis.fetch = async (input,init) => {
      const url = String(input);
      const credential = new Headers(init?.headers).get('X-Api-Key') || '';
      calls.push({url,key:credential});
      if (credential === 'refused') return new Response('<error code="429" description="Retry in 2 hours"/>',{status:429,headers:{'Retry-After':'3600'}});
      if (credential === 'xml') return new Response('<error code="429"/>',{status:200});
      if (credential === 'invalid') return new Response('{}',{status:200});
      return new Response(JSON.stringify([{title:'fixture',downloadUrl:'https://fixture.invalid/one'}]),{status:200});
    };
    const [a,b] = await Promise.all([fetchProwlarrRecent(base,key,[2000,5000],100),fetchProwlarrRecent(base+'/',key,[5000,2000],100)]);
    assert.equal(calls.length,1);
    a[0].title = 'changed';
    assert.equal(b[0].title,'fixture');
    assert.equal((await fetchProwlarrRecent(base,key,[2000,5000],100))[0].title,'fixture');
    assert.equal(calls.length,1);
    await fetchProwlarrRecent(base,key,[2000],100);
    await fetchProwlarrRecent(base,'another',[2000],100);
    assert.equal(calls.length,3);
    assert.equal(new URL(calls[0].url).searchParams.get('offset'),'0');
    assert.deepEqual(new URL(calls[0].url).searchParams.getAll('categories'),['2000','5000']);
    await assert.rejects(fetchProwlarrRecent(base,'refused',[2000],100),RecentFeedUnavailable);
    assert.ok((managerUntil(managerAccount(base,'refused')) || 0) - Date.now() > 7190000);
    await assert.rejects(fetchProwlarrRecent(base,'refused',[5000],100),RecentFeedUnavailable);
    assert.equal(calls.length,4);
    await assert.rejects(fetchProwlarrRecent(base,'xml',[2000],100),RecentFeedUnavailable);
    assert.ok(managerUntil(managerAccount(base,'xml')));
    noteManagerRefusal(managerAccount(base,key),429,undefined,'3600');
    await assert.rejects(fetchProwlarrRecent(base,key,[2000,5000],100),RecentFeedUnavailable);
    assert.equal(calls.length,5,'shared refusal suppresses even a previously cached feed');
    await assert.rejects(fetchProwlarrRecent(base,'invalid',[2000],100),/Invalid/);
    await assert.rejects(fetchProwlarrRecent(base,'invalid',[2000],100),/Invalid/);
    assert.equal(calls.length,7,'malformed responses never become cached successful empties');
  } finally {
    globalThis.fetch = original;
    if (flag !== undefined) process.env.UU_EXPERIMENTAL_PROWLARR_PERSISTENT_COOLDOWN = flag;
  }
});
