import assert from 'node:assert/strict';
import { test } from 'node:test';
import { submittedJobId, queueStatusLabel } from '../src/nzbdav/jobResponse.js';

test('job response requires exactly one safe string in the array',()=>{
  for(const value of [null,{}, {nzo_ids:'job123'}, {nzo_ids:[]}, {nzo_ids:['job123','job456']},
    {nzo_ids:[123]}, {nzo_ids:['https://fixture.invalid/api?apikey=secret']},
    {nzo_ids:['job123'],status:false}, {nzo_ids:['job123'],status:'true'}]){
    assert.equal(submittedJobId(value),undefined);
  }
  assert.equal(submittedJobId({status:true,nzo_ids:['job123']}),'job123');
  assert.equal(submittedJobId({nzo_ids:['SABnzbd_nzo_abc-123']}),'SABnzbd_nzo_abc-123');
  assert.equal(queueStatusLabel('Downloading'),'downloading');
  assert.equal(queueStatusLabel('https://fixture.invalid/api?apikey=secret'),'unknown');
});
