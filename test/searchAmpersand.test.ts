import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import type { SyncedIndexer } from '../src/types.js';
import { normalizeSearchQuery, normalizeTitle } from '../src/parsers/titleMatching.js';
import { UsenetSearcher } from '../src/parsers/usenetSearcher.js';
import { ProwlarrSearcher } from '../src/searchers/prowlarrSearcher.js';
import { NzbhydraSearcher } from '../src/searchers/nzbhydraSearcher.js';
import { EasynewsSearcher } from '../src/searchers/easynewsSearcher.js';

test('title conjunctions normalize once without changing compact names, years or episode tokens', () => {
  for (const [input, expected] of [
    ['Dungeons & Dragons S01', 'Dungeons and Dragons S01'],
    ['Law & Order S03E07', 'Law and Order S03E07'],
    ['A & B & C 2024', 'A and B and C 2024'],
    ['AT&T R&B C++', 'AT&T R&B C++'],
    ['Already and Done', 'Already and Done'],
  ]) {
    assert.equal(normalizeSearchQuery(input), expected);
    assert.equal(normalizeSearchQuery(expected), expected);
    assert.equal(normalizeTitle(input), normalizeTitle(expected));
  }
});

test('one request per text search with normalized query and unchanged credentials and IDs', async t => {
  const calls: URL[] = [];
  const previous = process.env.PROXY_MODE;
  process.env.PROXY_MODE = 'disabled';
  t.after(() => {
    if (previous === undefined) delete process.env.PROXY_MODE;
    else process.env.PROXY_MODE = previous;
  });
  const key = 'fixture&key';
  t.mock.method(axios, 'get', async (url: string, opts: any) => {
    const target = new URL(axios.getUri({ url, params: opts.params }));
    calls.push(target);
    const data = target.pathname === '/api/v1/search' ? []
      : target.searchParams.has('gps') ? { data: [] }
      : '<rss><channel></channel></rss>';
    return { status: 200, headers: {}, data };
  });
  const host = 'http://127.0.0.1:19876';
  const synced: SyncedIndexer = { id: '7', name: 'fixture', enabledForSearch: true,
    enabledForHealthCheck: false, movieSearchMethod: ['text'], tvSearchMethod: ['text'] };
  const direct = new UsenetSearcher({ name: 'fixture', url: host + '/api', apiKey: key, enabled: true });
  await direct.search('Dungeons & Dragons S01', '5000');
  await new ProwlarrSearcher(host, key, [synced]).searchMovie('', 'A & B', '2024');
  await new NzbhydraSearcher(host, key, [synced]).searchMovie('', 'C & D');
  await new EasynewsSearcher('fixture', key).searchMovie('E & F');
  await new NzbhydraSearcher(host, key, [{ ...synced, movieSearchMethod: ['imdb'] }])
    .searchMovie('tt1234567', 'G & H');

  assert.equal(calls.length, 5);
  const [pack, manager, hydra, easynews, byId] = calls.map(url => url.searchParams);
  assert.equal(pack.get('q'), 'Dungeons and Dragons S01');
  assert.equal(pack.get('cat'), '5000');
  assert.equal(pack.get('apikey'), key);
  assert.equal(manager.get('query'), 'A and B 2024');
  assert.equal(manager.get('indexerIds'), '7');
  assert.equal(hydra.get('q'), 'C and D');
  assert.equal(hydra.get('apikey'), key);
  assert.equal(easynews.get('gps'), 'E and F');
  assert.equal(byId.get('imdbid'), '1234567');
  assert.equal(byId.has('q'), false);
});
