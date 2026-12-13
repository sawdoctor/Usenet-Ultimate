import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { configData } from '../src/config/index.js';
import { UsenetSearcher } from '../src/parsers/usenetSearcher.js';
import { observeTransport } from '../src/routes/searchTransportEvidence.js';

function feed(offset: number, total: number, title: string) {
  return '<rss xmlns:newznab="http://www.newznab.com/DTD/2010/feeds/attributes/"><channel>' +
    '<newznab:response offset="' + offset + '" total="' + total + '"/>' +
    '<item><title>' + title + '</title><link>https://example.invalid/' + title +
    '</link></item></channel></rss>';
}

test('experimental direct cache reuses only complete pages and accounts for reuse separately', async () => {
  const keys = Object.keys(process.env).filter(k => /^(http|https|all)_proxy$/i.test(k));
  keys.push('UU_EXPERIMENTAL_RAW_CACHE', 'INDEX_MANAGER', 'PROXY_MODE');
  const previous = new Map(keys.map(k => [k, process.env[k]]));
  const saved = { indexManager: configData.indexManager, proxyMode: configData.proxyMode,
    cacheEnabled: configData.cacheEnabled, cacheTTL: configData.cacheTTL };
  const get = axios.get;
  const logs = [console.log, console.error, console.warn] as const;
  let calls = 0;
  let partial = false;
  try {
    for (const k of keys) delete process.env[k];
    process.env.UU_EXPERIMENTAL_RAW_CACHE = '1';
    configData.indexManager = 'newznab';
    configData.proxyMode = 'disabled';
    configData.cacheEnabled = true;
    configData.cacheTTL = 600;
    console.log = console.error = console.warn = () => {};
    (axios as any).get = async (_url: string, opts: any) => {
      calls++;
      const offset = opts.params.offset ?? 0;
      return { status: 200, headers: {},
        data: feed(offset, partial ? 3 : 2, 'Fixture' + offset) };
    };
    const indexer = { name: 'raw-cache-fixture', url: 'http://127.0.0.1:19083/api',
      apiKey: 'fixture-only', enabled: true, pagination: true, maxPages: 1 };
    const search = () => new UsenetSearcher(indexer).search('fixture', '5000');
    const first = await observeTransport(search);
    assert.equal(first.result.length, 2);
    assert.equal(first.transport.perIndexer.nonempty, 2);
    assert.equal(calls, 2);
    const second = await observeTransport(search);
    assert.equal(second.result.length, 2);
    assert.equal(second.transport.perIndexer.nonempty, 0);
    assert.equal(second.transport.rawReuse?.cache, 1);
    assert.equal(calls, 2);

    partial = true;
    const incomplete = () => new UsenetSearcher(indexer).search('incomplete', '5000');
    await observeTransport(incomplete);
    const repeated = await observeTransport(incomplete);
    assert.equal(repeated.transport.rawReuse, undefined);
    assert.equal(calls, 6);

    process.env.UU_EXPERIMENTAL_RAW_CACHE = '0';
    await observeTransport(search);
    assert.equal(calls, 8);
  } finally {
    axios.get = get;
    [console.log, console.error, console.warn] = logs;
    Object.assign(configData, saved);
    for (const [k,v] of previous) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});
