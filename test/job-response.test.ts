import assert from 'node:assert/strict';
import { test } from 'node:test';
import { submittedJobId, queueStatusLabel, validJobId, validJobBatch, operationVerdict } from '../src/nzbdav/jobResponse.js';

test('job response requires exactly one safe string in the array',()=>{
  for(const value of [null,{}, {nzo_ids:'job123'}, {nzo_ids:[]}, {nzo_ids:['job123','job456']},
    {nzo_ids:[123]}, {nzo_ids:['https://fixture.invalid/api?apikey=secret']},
    {nzo_ids:['job123'],status:false}, {nzo_ids:['job123'],status:'true'}]){
    assert.equal(submittedJobId(value),undefined);
  }
  assert.equal(submittedJobId({status:true,nzo_ids:['019ba000-1234-7abc-8def-0123456789ab']}),'019ba000-1234-7abc-8def-0123456789ab');
  assert.equal(submittedJobId({nzo_ids:['SABnzbd_nzo_abc-123']}),'SABnzbd_nzo_abc-123');
  assert.equal(queueStatusLabel('Downloading'),'downloading');
  assert.equal(queueStatusLabel('https://fixture.invalid/api?apikey=secret'),'unknown');
});

test('reserved selectors, malformed and mixed identifiers are never valid', () => {
  for (const id of ['all','ALL','All','failed','FAILED',' all','all ','all\n','failed,all',
    'all%2Cfailed','job123','019ba000-1234-7abc-8def-0123456789ab,all','019ba000-1234-7abc-8def-0123456789ab\n',null,{},42, ['019ba000-1234-7abc-8def-0123456789ab']]) {
    assert.equal(validJobId(id), false);
    assert.equal(submittedJobId({nzo_ids:[id]}),undefined);
    assert.equal(validJobBatch(['019ba000-1234-7abc-8def-0123456789ab',id]),false);
  }
  assert.equal(validJobBatch(['019ba000-1234-7abc-8def-0123456789ab','SABnzbd_nzo_abc-123']),true);
  assert.equal(validJobBatch(new Array(1)),false);
});


test('contradictory submission is rejected even with a valid identifier', () => {
  const id = '019ba000-1234-7abc-8def-0123456789ab';
  for (const status of [true, undefined, false]) {
    for (const error of ['synthetic-error', {}, 42, true]) {
      assert.equal(submittedJobId({status, error, nzo_ids:[id]}), undefined);
    }
  }
  for (const error of [undefined, null, '', false]) {
    assert.equal(submittedJobId({status:true,error,nzo_ids:[id]}), id);
  }
});

test('destructive operation requires explicit uncontradicted confirmation', async () => {
  for (const data of [{status:false}, {status:true,error:'synthetic-error'}, {error:'synthetic-error'}]) {
    assert.equal(await operationVerdict(Response.json(data)), 'failed');
  }
  for (const data of [{}, {status:'true'}, null, [], {status:1}]) {
    assert.equal(await operationVerdict(Response.json(data)), 'unknown');
  }
  assert.equal(await operationVerdict(new Response('not json')), 'unknown');
  assert.equal(await operationVerdict(new Response(null,{status:204})), 'unknown');
  assert.equal(await operationVerdict(Response.json({status:true},{status:403})), 'failed');
  assert.equal(await operationVerdict(Response.json({status:true})), 'confirmed');
  assert.equal(await operationVerdict(Response.json({status:true,error:null})), 'confirmed');
});
