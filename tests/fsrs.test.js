'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../app/js/lib/fsrs.js');

const DAY = F.DAY;
const T0 = new Date(2026, 9, 31, 10, 0).getTime();

test('stability is the number of days until recall probability falls to 90%', () => {
  assert.ok(Math.abs(F.retrievability(10, 10) - 0.9) < 1e-9);
  assert.ok(Math.abs(F.intervalDays(7.5, 0.9) - 7.5) < 1e-9);
  assert.ok(F.retrievability(0, 5) === 1);
  assert.ok(F.retrievability(30, 5) < F.retrievability(5, 5));
});

test('a new card rated Good is scheduled ~3 days out (FSRS-5 default S0)', () => {
  const c = F.review(undefined, 3, T0);
  assert.equal(c.state, 'review');
  assert.equal(c.reps, 1);
  assert.equal(Math.round((c.due - T0) / DAY), 3);
  assert.ok(c.d >= 1 && c.d <= 10);
});

test('Again keeps the card in the current session', () => {
  const c = F.review(undefined, 1, T0);
  assert.equal(c.state, 'learning');
  assert.ok(c.due - T0 <= 5 * 60 * 1000);
  const r = F.review(c, 3, T0 + 2 * 60 * 1000); // same-day relearn
  assert.equal(r.state, 'review');
  assert.ok(r.due > T0 + DAY / 2);
});

test('successful reviews grow the interval; a lapse shrinks stability', () => {
  let c = F.review(undefined, 3, T0);
  const ivl1 = c.due - T0;
  let t = c.due;
  c = F.review(c, 3, t);
  const ivl2 = c.due - t;
  assert.ok(ivl2 > ivl1, 'second interval should be longer');
  t = c.due;
  const before = c.s;
  const lapsed = F.review(c, 1, t);
  assert.ok(lapsed.s <= before, 'stability should not grow after forgetting');
  assert.equal(lapsed.lapses, 1);
  assert.equal(lapsed.state, 'relearning');
});

test('review() does not mutate its input', () => {
  const c = F.review(undefined, 3, T0);
  const copy = JSON.parse(JSON.stringify(c));
  F.review(c, 4, T0 + 3 * DAY);
  assert.deepEqual(c, copy);
});

test('rating previews are ordered Again < Hard < Good < Easy for a review card', () => {
  const c = F.review(undefined, 3, T0);
  const p = F.preview(c, c.due);
  assert.ok(p[1] < p[2] && p[2] <= p[3] && p[3] < p[4], JSON.stringify(p));
});

test('difficulty stays within [1, 10] under extreme grading', () => {
  let c = F.review(undefined, 1, T0);
  let t = T0;
  for (let i = 0; i < 30; i++) { t += 2 * DAY; c = F.review(c, 1, t); }
  assert.ok(c.d <= 10 && c.d >= 1);
  for (let i = 0; i < 30; i++) { t = c.due; c = F.review(c, 4, t); }
  assert.ok(c.d <= 10 && c.d >= 1);
});

test('retrievabilityAt predicts recall on a future date and is 0 for unseen cards', () => {
  assert.equal(F.retrievabilityAt(undefined, T0), 0);
  const c = F.review(undefined, 3, T0);
  const r4 = F.retrievabilityAt(c, T0 + 4 * DAY);
  const r1 = F.retrievabilityAt(c, T0 + 1 * DAY);
  assert.ok(r1 > r4 && r4 > 0.8 && r4 < 0.95, `${r1} ${r4}`);
});

test('invalid grades are rejected', () => {
  assert.throws(() => F.review(undefined, 5, T0));
});
