import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DirectPayloadFlights, type DirectPayloadPolicy } from '../src/nzbdav/directPayloadFlights.js';

const base: DirectPayloadPolicy = {
  target:'https://fixture.invalid/get?apikey=synthetic', account:'fixture-account',
  userAgent:'fixture', accept:'application/x-nzb', redirectPolicy:'manual-5',
  maxBytes:1024, routing:'direct'
};
const deferred = <T>() => {
  let resolve!: (value:T)=>void, reject!: (error:Error)=>void;
  const promise=new Promise<T>((ok,bad)=>{resolve=ok;reject=bad;});
  return {promise,resolve,reject};
};

test('three compatible consumers share a single transport', async()=>{
  const flights=new DirectPayloadFlights();
  const gate=deferred<string>();
  let calls=0;
  const work=async()=>{calls++;return gate.promise;};
  const requests=[flights.run(base,1000,work),flights.run({...base},1000,work),
    flights.run({...base},1000,work)];
  await Promise.resolve();
  assert.equal(calls,1);
  gate.resolve('<nzb/>');
  const results=await Promise.all(requests);
  assert.deepEqual(results.map(r=>r.delivery),['leader','coalesced','coalesced']);
  assert.deepEqual(results.map(r=>r.payload),['<nzb/>','<nzb/>','<nzb/>']);
});

test('account, exact URL, headers, redirect or size policy differences isolate flights',async()=>{
  const flights=new DirectPayloadFlights();
  const gate=deferred<string>();let calls=0;
  const work=async()=>{calls++;return gate.promise;};
  const variants:DirectPayloadPolicy[]=[base,{...base,target:base.target+'2'},
    {...base,account:'other-account'},{...base,userAgent:'other'},
    {...base,accept:'*/*'},{...base,redirectPolicy:'follow'},{...base,maxBytes:2048}];
  const pending=variants.map(p=>flights.run(p,1000,work));
  await Promise.resolve();
  assert.equal(calls,variants.length);
  gate.resolve('<nzb/>');
  await Promise.all(pending);
  await assert.rejects(flights.run({...base,routing:'proxy'} as any,1000,work),/policy/);
});

test('failure reaches all waiters; next explicit attempt starts new transport',async()=>{
  const flights=new DirectPayloadFlights();
  const gate=deferred<string>();let calls=0;
  const work=async()=>{calls++;return gate.promise;};
  const pending=[flights.run(base,1000,work),flights.run(base,1000,work)];
  const result=Promise.allSettled(pending);
  gate.reject(new Error('fixture failure'));
  assert.ok((await result).every(r=>r.status==='rejected'));
  assert.equal(calls,1);
  assert.equal((await flights.run(base,1000,async()=>{calls++;return '<nzb/>';})).delivery,'leader');
  assert.equal(calls,2);
});

test('short consumer deadline does not cancel a longer compatible consumer',async()=>{
  const flights=new DirectPayloadFlights();
  const gate=deferred<string>();let signal:AbortSignal|undefined;
  const work=async(s:AbortSignal)=>{signal=s;return gate.promise;};
  const short=flights.run(base,10,work);
  const long=flights.run(base,1000,work);
  await assert.rejects(short,/deadline/);
  assert.equal(signal?.aborted,false);
  gate.resolve('<nzb/>');
  assert.equal((await long).payload,'<nzb/>');
});

test('last waiter aborts transport but no replacement starts until it settles',async()=>{
  const flights=new DirectPayloadFlights();
  const gate=deferred<string>();let signal:AbortSignal|undefined,calls=0;
  const work=async(s:AbortSignal)=>{calls++;signal=s;return gate.promise;};
  await assert.rejects(flights.run(base,10,work),/deadline/);
  assert.equal(signal?.aborted,true);
  await assert.rejects(flights.run(base,1000,work),/cancellation pending/);
  assert.equal(calls,1);
  gate.resolve('<nzb/>');
  await new Promise(r=>setImmediate(r));
  assert.equal((await flights.run(base,1000,async()=>'<nzb/>')).delivery,'leader');
});

test('oversized result is rejected and capacity cannot trigger bypass',async()=>{
  const flights=new DirectPayloadFlights(1);
  const gate=deferred<string>();
  const pending=flights.run(base,1000,()=>gate.promise);
  await assert.rejects(flights.run({...base,account:'other'},1000,async()=>'<nzb/>'),/capacity/);
  gate.resolve('x'.repeat(1025));
  await assert.rejects(pending,/oversized/);
});
