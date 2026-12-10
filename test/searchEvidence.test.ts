import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchEvidenceStore, identityKey } from '../src/routes/searchEvidence.js';

const id={type:'series' as const,tvdbId:'123',season:1,episode:2};
const counts={observedAtMs:1000,raw:120,preFiltered:110,clientFiltered:105,afterDeadCache:103};

test('passive evidence is exact, scoped, capped and never establishes rarity',()=>{
  const s=new SearchEvidenceStore(2,600);
  s.remember('a',id,counts,100,100,1001);
  const row=s.inspect('a',id,1002);
  assert.equal(row.status,'observed');
  assert.equal(row.coverage,'unknown');
  assert.equal(row.rarity,'unknown');
  assert.equal(row.eligibleAlternatives,null);
  assert.equal(row.possiblyCapped,true);
  assert.equal(s.inspect('b',id,1002).status,'not-observed');
  assert.equal(s.inspect('a',{...id,episode:3},1002).status,'not-observed');
  assert.equal(s.inspect('a',id,1600).status,'not-observed');
  assert.equal(identityKey({...id,episode:undefined}),undefined);
});

test('cached evidence retains original age and zero results do not prove scarcity',()=>{
  const s=new SearchEvidenceStore(1,600);
  s.remember('a',id,{...counts,raw:0,preFiltered:0,clientFiltered:0,afterDeadCache:0},0,100,1001);
  assert.equal(s.inspect('a',id,1002).rarity,'unknown');
  s.remember('a',id,counts,100,100,1601);
  assert.equal(s.inspect('a',id,1601).status,'not-observed');
  s.remember('a',{...id,episode:3},{...counts,observedAtMs:1601},0,100,1601);
  assert.equal(s.inspect('a',id,1601).status,'not-observed');
});
