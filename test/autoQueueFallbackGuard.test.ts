import test from 'node:test';
import assert from 'node:assert/strict';
import { AutoQueueGuard } from '../src/addon/autoQueueGuard.js';
import { fallbackHealthState } from '../src/nzbdav/fallbackHealthState.js';

test('auto-queue guard suppresses in-flight and recent equivalent dispatches, including ambiguous failures', async () => {
  let now=1000;
  const guard=new AutoQueueGuard(2,600_000,()=>now);
  let calls=0;
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const first=guard.run('fixture-one',async()=>{calls++;await gate;});
  assert.equal(await guard.run('fixture-one',async()=>{calls++;}),false);
  await assert.rejects(guard.run('fixture-two',async()=>{calls++;throw Error('ambiguous');}),/ambiguous/);
  assert.equal(await guard.run('fixture-two',async()=>{calls++;}),false);
  assert.equal(await guard.run('fixture-three',async()=>{calls++;}),false);
  release();
  assert.equal(await first,true);
  assert.equal(await guard.run('fixture-one',async()=>{calls++;}),false);
  assert.equal(calls,2);
  now+=600_000;
  assert.equal(await guard.run('fixture-one',async()=>{calls++;}),true);
  assert.equal(calls,3);
});

test('fallback health only treats explicitly blocked verdicts as dead',()=>{
  assert.equal(fallbackHealthState({status:'error',message:'timeout',playable:false}),'error');
  assert.equal(fallbackHealthState({status:'blocked',message:'confirmed absent',playable:false}),'dead');
  assert.equal(fallbackHealthState({status:'verified',message:'inconclusive',playable:false}),'error');
  for(const status of ['verified','verified_stored','verified_archive'] as const){
    assert.equal(fallbackHealthState({status,message:'ok',playable:true}),'healthy');
  }
});
