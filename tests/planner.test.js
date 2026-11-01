'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../app/js/lib/planner.js');

const at = (y, m, d, h = 10) => new Date(y, m - 1, d, h, 0).getTime();
const base = { dailyMinutes: 90, newByImportance: { 3: 60, 2: 40, 1: 10 }, dueToday: 0, learned: 0, weeks: [{ week: 7, label: 'Medieval' }], essayPrompts: 3, mockDone: false };

test('four days out: learn, learn, mock, light, exam', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 10, 31), examTime: at(2026, 11, 4) }));
  assert.equal(p.daysLeft, 4);
  assert.deepEqual(p.days.map((d) => d.role), ['learn', 'learn', 'mock', 'light', 'exam']);
  assert.ok(p.days[0].isToday);
  assert.ok(p.days[2].tasks.some((t) => t.kind === 'mock'));
  assert.ok(p.days[3].tasks.some((t) => t.kind === 'sleep'));
});

test('new cards are spread over learning days, never all on the last day', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 10, 31), examTime: at(2026, 11, 7), dailyMinutes: 300 }));
  const newPerDay = p.days.map((d) => (d.tasks.find((t) => t.kind === 'new') || { title: '' }).title);
  const learnDays = p.days.filter((d) => d.role === 'learn');
  assert.ok(learnDays.length >= 3);
  assert.ok(learnDays.every((d) => d.tasks.some((t) => t.kind === 'new')), newPerDay.join(' | '));
  assert.ok(!p.days.find((d) => d.role === 'light').tasks.some((t) => t.kind === 'new'));
});

test('a small budget triggers a prioritisation warning that keeps ★★★ first', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 10, 31), examTime: at(2026, 11, 4), dailyMinutes: 20 }));
  assert.ok(p.warnings.length >= 1);
  assert.ok(p.plannedNew[3] >= p.plannedNew[2]);
  assert.ok(p.plannedNew[3] + p.plannedNew[2] + p.plannedNew[1] <= p.capacity);
});

test('exam today yields only exam-day tasks; past exams yield a warning', () => {
  const today = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 4, 7), examTime: at(2026, 11, 4, 10) }));
  assert.deepEqual(today.days.map((d) => d.role), ['exam']);
  const past = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 5), examTime: at(2026, 11, 4) }));
  assert.equal(past.days.length, 0);
  assert.ok(past.warnings[0].includes('over'));
  const examDayEarly = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 4, 1), examTime: at(2026, 11, 4, 10) }));
  assert.equal(examDayEarly.daysLeft, 0, '1am on the exam date is exam day');
  assert.deepEqual(examDayEarly.days.map((d) => d.role), ['exam']);
  const sameDayAfter = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 4, 13), examTime: at(2026, 11, 4, 10), examOver: true }));
  assert.equal(sameDayAfter.days.length, 0);
});

test('long horizons show 15 days but plan capacity over every day until the exam', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 5), examTime: at(2026, 12, 14), dailyMinutes: 60, newByImportance: { 3: 300, 2: 400, 1: 355 } }));
  assert.equal(p.days.length, 15);
  assert.ok(p.warnings.some((w) => w.includes('next 15 days')));
  assert.ok(p.capacity > 500, `capacity ${p.capacity} should reflect ~37 learning days`);
});

test('study days roll over at 4am: 1am Tuesday still plans Monday', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 3, 1), examTime: at(2026, 11, 4, 10) }));
  assert.equal(p.days[0].key, '2026-11-02');
  assert.equal(p.daysLeft, 2);
});

test('two days out, today is the mock day (with new cards, since no learning day is left)', () => {
  const p = P.buildPlan(Object.assign({}, base, { now: at(2026, 11, 2, 9), examTime: at(2026, 11, 4, 10) }));
  assert.equal(p.daysLeft, 2);
  assert.deepEqual(p.days.map((d) => d.role), ['mock', 'light', 'exam']);
  assert.ok(p.days[0].isToday);
  assert.ok(p.days[0].tasks.some((t) => t.kind === 'mock'));
  assert.ok(p.days[0].tasks.some((t) => t.kind === 'new'));
});
