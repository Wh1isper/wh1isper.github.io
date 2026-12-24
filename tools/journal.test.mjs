import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyJournal, parseJournal, progress, readingSession, record, withJournalLock } from '../src/lib/journal.ts';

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

test('long reads need 80px of intentional movement and three visible seconds', () => {
  const session = readingSession();
  session.visible(true, 0);
  assert.equal(session.remaining(false, 10000), undefined);
  session.scroll(1, 10000);
  assert.equal(session.remaining(false, 10000), undefined);
  session.scroll(79, 10100);
  assert.equal(session.remaining(false, 10100), 0);
});

test('background time and hidden scrolls cannot complete a read', () => {
  const session = readingSession();
  session.visible(true, 0);
  session.visible(false, 1000);
  session.scroll(1000, 5000);
  session.visible(true, 9000);
  assert.equal(session.remaining(false, 9000), undefined);
  session.scroll(100, 9000);
  assert.equal(session.remaining(false, 10999), 1);
  assert.equal(session.remaining(false, 11000), 0);
  assert.equal(session.remaining(true, 11000), 1000);
});

test('a tiny scroll does not bypass short-post dwell; reset requires a fresh read', () => {
  const session = readingSession();
  session.visible(true, 0);
  session.scroll(1, 5);
  assert.equal(session.remaining(true, 3999), 1);
  assert.equal(session.remaining(true, 4000), 0);
  const reset = readingSession(true);
  reset.visible(true, 4000);
  reset.visible(false, 5000);
  reset.visible(true, 10000);
  assert.equal(reset.remaining(true, 20000), undefined);
  assert.equal(reset.remaining(false, 20000), undefined);
  reset.scroll(-1000, 20000);
  assert.equal(reset.remaining(false, 20000), undefined);
  reset.scroll(1000, 21000);
  assert.equal(reset.remaining(false, 21000), 2000);
  assert.equal(reset.remaining(false, 23000), 0);
});

test('a queued writer reads the previous writer’s result under the same lock', async () => {
  let raw = null;
  const write = event => withJournalLock(() => {
    const state = parseJournal(raw);
    record(state, event, 50);
    raw = JSON.stringify(state);
  });
  let actions;
  await navigator.locks.request('wh1isper-journal', () => {
    actions = Promise.all([write('theme'), write('search')]);
    assert.equal(raw, null);
  });
  await actions;
  assert.deepEqual(parseJournal(raw).actions, { theme: 50, search: 50 });
  assert.equal(progress(parseJournal(raw)).points, 20);
});

test('malformed journal data cannot create reads or unlock actions', () => {
  for (const raw of [null, 'null', '{broken', '[]', '{"read":[],"actions":"yes","milestones":false}']) {
    assert.deepEqual(parseJournal(raw), emptyJournal());
  }
  const good = { section: 'essay', featured: true, at: 10 };
  const raw = JSON.stringify({
    read: {
      '/ok/': good, 'missing/': good, '/slash': good, '/empty/': {}, '/null/': null,
      '/bad-section/': { ...good, section: 'unknown' }, '/bad-type/': { ...good, featured: 'false' },
      '/bad-time/': { ...good, at: '0' }, '/overflow/': { ...good, at: 'huge' },
    },
    actions: { theme: 'false', search: {}, hearth: 0, unknown: 99 },
    milestones: { first: 10, theme: true, search: 'huge', extra: 99 },
  }).replaceAll('"huge"', '1e900');
  const state = parseJournal(raw);
  assert.deepEqual(state, { read: { '/ok/': good }, actions: { hearth: 0 }, milestones: { first: 10 } });
  assert.equal(progress(state).points, 30);
  assert.equal(record(state, 'hearth'), undefined);
});
