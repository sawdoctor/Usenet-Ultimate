import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readReputation } from '../src/reputationLoad.js';

test('read failures, malformed history and wrong schema never mean empty history', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uu-reputation-load-'));
  const file = path.join(dir, 'reputation.json');
  const valid = { releases: {}, groups: {}, indexers: {} };
  const original = fs.readFileSync;
  try {
    assert.deepEqual(readReputation(file, true), { kind: 'absent' });
    assert.throws(() => readReputation(file, false));
    for (const bad of ['{broken', '{}', '{"releases":[],"groups":{},"indexers":{}}']) {
      fs.writeFileSync(file, bad);
      assert.throws(() => readReputation(file, true));
      assert.equal(fs.readFileSync(file, 'utf8'), bad);
    }
    fs.writeFileSync(file, JSON.stringify(valid));
    for (const code of ['EACCES', 'EIO', 'ENOENT']) {
      fs.readFileSync = ((...args: any[]) => {
        if (args[0] === file) throw Object.assign(new Error('synthetic'), { code });
        return (original as any)(...args);
      }) as typeof fs.readFileSync;
      assert.throws(() => readReputation(file, true));
    }
    fs.readFileSync = original;
    assert.deepEqual(readReputation(file, false), {kind:'loaded',value:valid});
  } finally {
    fs.readFileSync = original;
    fs.rmSync(dir, { recursive:true, force:true });
  }
});

test('real tracker refuses saves until a valid existing history can be reloaded', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uu-reputation-recovery-'));
  const file = path.join(dir, 'reputation.json');
  const rec = { title:'historical', releaseGroup:null, indexer:null, firstSeen:'2026-01-01',
    lastSeen:'2026-01-02', health:{alive:1,dead:0,lastResult:'alive'}, passworded:false,
    grabs:[], outcome:{status:'success'} };
  const valid = { releases:{historical:rec},groups:{},indexers:{} };
  fs.writeFileSync(file, JSON.stringify(valid));
  const initial = fs.readFileSync(file,'utf8');
  const originals = {lstatSync:fs.lstatSync,readFileSync:fs.readFileSync,openSync:fs.openSync,
    renameSync:fs.renameSync,unlinkSync:fs.unlinkSync};
  const originalNow = Date.now;
  let deny = true;
  let clock = originalNow();
  // Only redirect reputation file IO, never the actual checkout's history.
  const map = (p:any) => typeof p === 'string' && /[/\\\\]config[/\\\\]reputation\.json(?:\.|$)/.test(p)
    ? file + p.slice(p.indexOf('reputation.json')+'reputation.json'.length) : p;
  try {
    for(const name of Object.keys(originals) as (keyof typeof originals)[]){
      (fs as any)[name] = (...args:any[]) => {
        const mapped = map(args[0]);
        if(name==='readFileSync' && mapped===file && deny)
          throw Object.assign(new Error('synthetic startup read failure'),{code:'EIO'});
        args[0]=mapped;
        if(name==='renameSync') args[1]=map(args[1]);
        return (originals[name] as any)(...args);
      };
    }
    Date.now=()=>clock;
    const tracker=await import('../src/reputationTracker.js');
    assert.throws(()=>tracker.getReputationData(), /unavailable/);
    tracker.recordHealthCheck('discarded',null,true);
    deny=false;
    tracker.recordHealthCheck('still-suspended',null,true);
    await new Promise(r=>setTimeout(r,2100));
    assert.equal(originals.readFileSync(file,'utf8'),initial);
    clock+=31_000;
    tracker.recordHealthCheck('new record',null,true);
    assert.equal(tracker.getReputationData().summary.releases,2);
    await new Promise(r=>setTimeout(r,2100));
    const saved=JSON.parse(originals.readFileSync(file,'utf8'));
    assert.deepEqual(saved.releases.historical,rec);
    assert.ok(saved.releases['new record']);
    assert.equal(Object.keys(saved.releases).length,2);
  } finally {
    Object.assign(fs,originals);
    Date.now=originalNow;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
