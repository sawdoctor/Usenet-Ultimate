import test from 'node:test';
import assert from 'node:assert/strict';
import { markLibraryHits, pickLibraryLookups } from '../src/addon/libraryMarking.js';

test('only results with a library folder need a lookup', () => {
  // Arrange
  const results = [{ title: 'Show.S01E01' }, { title: 'Show.S01E02' }, { title: 'Other.S01E01' }];
  const folders = new Set(['Show.S01E02']);

  // Act
  const lookups = pickLibraryLookups(results, folders);

  // Assert
  assert.deepEqual(lookups, [{ title: 'Show.S01E02' }]);
});

test('an unknown folder listing keeps every result', () => {
  // Arrange
  const results = [{ title: 'Show.S01E01' }, { title: 'Show.S01E02' }];

  // Act
  const lookups = pickLibraryLookups(results, undefined);

  // Assert
  assert.deepEqual(lookups, results);
});

test('an empty folder listing skips every lookup', () => {
  // Arrange
  const results = [{ title: 'Show.S01E01' }];

  // Act
  const lookups = pickLibraryLookups(results, new Set());

  // Assert
  assert.deepEqual(lookups, []);
});

test('previous library candidates are rechecked even when absent from folder listing', () => {
  const rows = [{ title: 'old', link: 'a', inLibrary: true }, { title: 'cached', link: 'b' }, { title: 'new', link: 'c' }];
  assert.deepEqual(pickLibraryLookups(rows, new Set(), r => r.link === 'b'), rows.slice(0, 2));
});

test('missing or failed recheck clears stale library verification, not unrelated health', async () => {
  const rows = [{ title: 'old', link: 'a', inLibrary: true }, { title: 'cached', link: 'b' }, { title: 'other', link: 'c' }];
  const badge = { status: 'verified', message: 'Library', playable: true } as const;
  const other = { status: 'verified', message: 'NNTP', playable: true } as const;
  const health = new Map<string, import('../src/health/index.js').HealthCheckResult>([['a', badge], ['b', badge], ['c', other]]);
  const checked: string[] = [];
  const count = await markLibraryHits(rows, health, {} as any, undefined, 'movie', undefined, undefined, {
    listLibraryFolderNames: async () => new Set<string>(),
    checkNzbLibrary: async title => { checked.push(title); if (title === 'cached') throw Error('temporary'); return null; },
  });
  assert.equal(count, 0);
  assert.deepEqual(checked.sort(), ['cached', 'old']);
  assert.equal(rows[0].inLibrary, false);
  assert.equal(health.has('a'), false);
  assert.equal(health.has('b'), false);
  assert.equal(health.get('c'), other);
});
