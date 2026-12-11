import test from 'node:test';
import assert from 'node:assert/strict';
import { SelectedGrabCooldown } from '../src/routes/selectedGrabCooldown.js';

const a = 'https://manager.invalid/api/download?id=one&apikey=fixture';
const b = 'https://manager.invalid/api/download?id=two';
const c = 'https://other.invalid/nzb/three';
const now = 1_000_000;

test('ordinary failures suppress only the same target for one minute', () => {
  const guard = new SelectedGrabCooldown();
  guard.failure(a, 502, '', undefined, now);
  assert.equal(guard.until(a, now), now + 60_000);
  assert.equal(guard.until(b, now), undefined);
  assert.equal(guard.until(a, now + 60_000), undefined);
});

test('visible rate limits pause all grabs through that origin and respect longer instructions', () => {
  const guard = new SelectedGrabCooldown();
  guard.failure(a, 429, '', '3600', now);
  guard.failure(b, 429, '', '10', now + 1000);
  assert.equal(guard.until(a, now), now + 3_600_000);
  assert.equal(guard.until(b, now), now + 3_600_000);
  assert.equal(guard.until(c, now), undefined);
});

test('XML refusal and redirect origin both receive cooldown', () => {
  const guard = new SelectedGrabCooldown();
  guard.failure(a, 200, '<error code="429" description="Retry in 2 hours"/>', undefined, now, c);
  assert.equal(guard.until(a, now), now + 7_200_000);
  assert.equal(guard.until(c, now), now + 7_200_000);
});

test('bounded state cannot silently evict an active refusal', () => {
  const guard = new SelectedGrabCooldown(1);
  guard.failure(a, 429, '', '3600', now);
  assert.equal(guard.until(c, now), now + 3_600_000);
  assert.equal(guard.until(a, now + 3_600_000), undefined);
});
