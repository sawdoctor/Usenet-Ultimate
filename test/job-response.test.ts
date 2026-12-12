import assert from 'node:assert/strict';
import { test } from 'node:test';
import { submittedJobId, queueStatusLabel, validJobId, validJobBatch } from '../src/nzbdav/jobResponse.js';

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
