import assert from 'node:assert/strict';
import test from 'node:test';
import { videoBudget, videoDimensions } from './video-engine.mjs';

test('video sizing keeps portrait orientation and uses even dimensions without enlarging', () => {
  assert.deepEqual(videoDimensions(1080, 1920, 1280), { width: 720, height: 1280 });
  assert.deepEqual(videoDimensions(901, 509, 1280), { width: 900, height: 508 });
});

test('long videos reserve room for audio and muxing, and reject impossible budgets', () => {
  const audible = videoBudget(4_000_000, 60, true);
  const silent = videoBudget(4_000_000, 60, false);
  assert(audible.audio > 0);
  assert(audible.video < silent.video);
  assert((audible.video + audible.audio) * 60 / 8 < 4_000_000);
  assert.throws(() => videoBudget(100_000, 600, true), /too small/);
});
