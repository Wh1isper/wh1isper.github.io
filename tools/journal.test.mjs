import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyJournal, progress, record } from '../src/lib/journal.ts';

const post = (id, section = 'essay', featured = false) => ({ path: `/post-${id}/`, section, featured });

test('the first read and each action pay once across reloads', () => {
  const state = emptyJournal();
  assert.equal(progress(state).points, 0);
  assert.equal(progress(state).title, '迷雾旅人');
  assert.deepEqual(record(state, post(1), 100).map(m => m.id), ['first']);
  assert.equal(progress(state).points, 20);
  for (const action of ['theme', 'hearth', 'search']) {
    assert.deepEqual(record(state, action, 200).map(m => m.id), [action]);
  }
  const restored = JSON.parse(JSON.stringify(state));
  for (const event of [post(1), 'theme', 'hearth', 'search']) assert.equal(record(restored, event, 300), undefined);
  assert.deepEqual(restored, state);
  assert.equal(progress(restored).points, 50);
  assert.equal(progress(restored).title, '博学者');
});

test('two featured posts and three distinct sections can unlock together', () => {
  const state = emptyJournal();
  record(state, post(1, 'essay', true));
  record(state, post(2, 'weekly'));
  record(state, post(3, 'pulse'));
  assert.equal(progress(state).points, 40);
  const unlocked = record(state, post(4, 'engineering', true), 500);
  assert.deepEqual(unlocked.map(m => m.id), ['legend', 'mastery']);
  assert.equal(state.milestones.mastery, 500);
  assert.equal(progress(state).points, 95);
  assert.equal(progress(state).title, '卡拉赞学徒');
});

test('only distinct reads advance the five and fifteen article thresholds', () => {
  const state = emptyJournal();
  for (let i = 1; i <= 15; i++) {
    record(state, post(i));
    record(state, post(i));
    assert.equal(progress(state).points, 10 * i + 10 + (i >= 5 ? 25 : 0) + (i >= 15 ? 50 : 0));
  }
  assert.equal(progress(state).title, '最后守护者');
});
