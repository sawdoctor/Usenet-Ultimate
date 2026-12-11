import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadAndParseNzb, parseNzbXml } from '../src/health/nzbParser.js';
import { performHealthCheck } from '../src/health/healthCheckPipeline.js';
import { getCachedNzbContent } from '../src/health/nzbContentCache.js';

test('non-proxy Stremio health checks share a held NZB even when cache admission fails', async () => {
  const original = globalThis.fetch;
  const savedProxy = process.env.PROXY_MODE;
  const savedLimit = process.env.NZB_CACHE_MAX_ENTRY_BYTES;
  const url = 'https://stremio-health-flight.invalid/example.nzb';
  const payload = '<nzb><file subject="fixture.mkv"><segments><segment bytes="100" number="1">fixture@invalid</segment></segments></file></nzb>';
  let calls = 0;
  try {
    process.env.PROXY_MODE = 'disabled';
    process.env.NZB_CACHE_MAX_ENTRY_BYTES = '1';
    globalThis.fetch = async input => {
      assert.equal(String(input),url);
      calls++;
      return new Response(payload,{status:200});
    };
    const [a,b] = await Promise.all([
      downloadAndParseNzb(url,'fixture-agent','fixture'),
      downloadAndParseNzb(url,'fixture-agent','fixture'),
    ]);
    assert.equal(calls,1);
    assert.equal(a.files.length,1);
    assert.equal(b.files[0].segments[0].messageId,'fixture@invalid');
    a.files[0].subject = 'changed';
    assert.equal(b.files[0].subject,'fixture.mkv');
    assert.equal(getCachedNzbContent(url),undefined);
  } finally {
    globalThis.fetch = original;
    if (savedProxy === undefined) delete process.env.PROXY_MODE; else process.env.PROXY_MODE = savedProxy;
    if (savedLimit === undefined) delete process.env.NZB_CACHE_MAX_ENTRY_BYTES; else process.env.NZB_CACHE_MAX_ENTRY_BYTES = savedLimit;
  }
});

test('non-NZB errors stay inconclusive, never cached or interpreted as missing files; refusals suppress dispatch', async () => {
  const original = globalThis.fetch;
  const savedProxy = process.env.PROXY_MODE;
  const a = 'https://stremio-health-refusal.invalid/one';
  const b = 'https://stremio-health-refusal.invalid/two';
  const malformed = 'https://stremio-health-malformed.invalid/one';
  const calls: string[] = [];
  try {
    process.env.PROXY_MODE = 'disabled';
    globalThis.fetch = async input => {
      const url = String(input);
      calls.push(url);
      if (url === a) return new Response('<error code="429" description="Retry in 1 hour"/>',{status:200});
      if (url === malformed) return new Response('<error code="100" description="Bad authentication"/>',{status:200});
      throw new Error('Unexpected HTTP dispatch');
    };
    const opts = {archiveInspection:false,sampleCount:3 as const,segmentChecks:true};
    for (const url of [a,b,malformed,malformed]) {
      const result = await performHealthCheck(url,[],'fixture-agent',opts);
      assert.equal(result.status,'error');
      assert.equal(getCachedNzbContent(url),undefined);
    }
    assert.deepEqual(calls,[a,malformed]);
    await assert.rejects(parseNzbXml('<error code="100"/>',malformed),/not an NZB document/);
  } finally {
    globalThis.fetch = original;
    if (savedProxy === undefined) delete process.env.PROXY_MODE; else process.env.PROXY_MODE = savedProxy;
  }
});
