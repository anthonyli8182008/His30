'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../app/js/lib/util.js');

test('html`` escapes interpolated values but not nested html``', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const out = String(U.html`<p>${evil}</p>${U.html`<b>${'&'}</b>`}`);
  assert.equal(out, '<p>&lt;img src=x onerror=alert(1)&gt;</p><b>&amp;</b>');
  assert.equal(String(U.html`${[1, 2, null, false]}`), '12');
});

test('md() renders a safe subset only', () => {
  assert.equal(String(U.md('*De Revolutionibus* and **bold**')), '<em>De Revolutionibus</em> and <strong>bold</strong>');
  assert.equal(String(U.md('<script>x</script>')), '&lt;script&gt;x&lt;/script&gt;');
  assert.equal(String(U.md('a\n\nb', { block: true })), '<p>a</p><p>b</p>');
});

test('calendar arithmetic: Saturday Oct 31 → Wednesday Nov 4 is 4 days', () => {
  const sat = new Date(2026, 9, 31, 22, 0).getTime();
  const wed = U.parseLocal('2026-11-04T10:00');
  assert.equal(U.calendarDaysBetween(sat, wed), 4);
  assert.equal(new Date(wed).getHours(), 10);
});

test('study day rolls over at 4am', () => {
  const lateNight = new Date(2026, 10, 1, 2, 30).getTime(); // 2:30am Nov 1 belongs to Oct 31
  assert.equal(U.dayKey(lateNight), '2026-10-31');
  assert.equal(U.dayKey(new Date(2026, 10, 1, 5, 0).getTime()), '2026-11-01');
});

test('normalize strips accents, case and punctuation', () => {
  assert.equal(U.normalize('Ibn Sīnā’s CANON!'), 'ibn sinas canon');
});

test('seeded shuffle is deterministic', () => {
  const a = U.shuffle([1, 2, 3, 4, 5, 6], U.rng(42));
  const b = U.shuffle([1, 2, 3, 4, 5, 6], U.rng(42));
  assert.deepEqual(a, b);
  assert.deepEqual(a.slice().sort(), [1, 2, 3, 4, 5, 6]);
});

test('sentence counter ignores common abbreviations', () => {
  assert.equal(U.sentences('Born c. 1473 in Toruń. He died in 1543.'), 2);
  assert.equal(U.sentences('See pp. 134–139 for details. Then stop'), 2);
});
