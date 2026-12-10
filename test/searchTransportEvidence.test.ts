import test from 'node:test';
import assert from 'node:assert/strict';
import { observeTransport, recordTransport, recordPaginationUncertain, recordOrchestrationFailure } from '../src/routes/searchTransportEvidence.js';
import { parseNewznabXmlWithMeta } from '../src/parsers/newznabClient.js';

test('empty replies and failed requests are distinct; concurrent observations isolated',async()=>{
  const [a,b]=await Promise.all([
    observeTransport(async()=>{ recordTransport('aggregate','empty'); await Promise.resolve(); recordTransport('perIndexer','failed'); recordPaginationUncertain(); return []; }),
    observeTransport(async()=>{ recordTransport('perIndexer','nonempty'); await Promise.resolve(); recordOrchestrationFailure(); return [1]; }),
  ]);
  assert.deepEqual(a.transport.aggregate,{empty:1,nonempty:0,failed:0});
  assert.deepEqual(a.transport.perIndexer,{empty:0,nonempty:0,failed:1});
  assert.equal(a.transport.paginationUncertain,1);
  assert.equal(b.transport.aggregate.empty,0);
  assert.equal(b.transport.perIndexer.nonempty,1);
  assert.equal(b.transport.orchestrationFailures,1);
  assert.deepEqual(a.result,[]);
});
test('valid empty RSS is distinguishable from an error document',async()=>{
  const valid=await parseNewznabXmlWithMeta('<rss><channel><title>Example</title></channel></rss>');
  const invalid=await parseNewznabXmlWithMeta('<error code="100" description="Unavailable"/>');
  assert.equal(valid.validFeed,true);
  assert.equal(invalid.validFeed,false);
  assert.deepEqual(valid.results,invalid.results);
});
