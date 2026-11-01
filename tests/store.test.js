// Multi-tab behaviour of the store. Each "tab" is a separate JS context running app/js/lib/store.js
// against one shared localStorage. Storage events are delivered only when a test says so, because
// real browsers can deliver them late — the store must stay correct without them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '../app/js/lib/store.js'), 'utf8');
const KEY = 'his30.study.v1';

function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

/** Open a tab: its own context, its own clock, the shared storage. */
function openTab(ls, now = 1000) {
  const listeners = {};
  const ctx = {
    localStorage: ls,
    console,
    setTimeout: () => 0, // writes happen only when the test flushes
    clearTimeout: () => {},
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    document: { addEventListener() {}, visibilityState: 'visible' },
    __now: now,
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext('Date.now = () => globalThis.__now;', ctx);
  vm.runInContext(SRC, ctx);
  const store = ctx.H30.store;
  store.load();
  return {
    store,
    at(t) { ctx.__now = t; return this; },
    /** Deliver a storage event (as the browser eventually would). */
    hear() { (listeners.storage || []).forEach((fn) => fn({ key: KEY, storageArea: ls, newValue: ls.getItem(KEY) })); },
  };
}
const stored = (ls) => JSON.parse(ls.getItem(KEY));

test('edits to different fields in two tabs both survive when neither tab hears the other', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  A.at(2000).store.updateGrades((g) => { g.reading = 98; }); A.store.flush();
  B.at(3000).store.updateGrades((g) => { g.mt1 = 92; }); B.store.flush();
  assert.deepEqual([stored(ls).grades.reading, stored(ls).grades.mt1], [98, 92]);
  A.at(4000).store.updateGrades((g) => { g.final = 90; }); A.store.flush();
  const g = stored(ls).grades;
  assert.deepEqual([g.reading, g.mt1, g.final], [98, 92, 90]);
  assert.equal(A.store.state.grades.mt1, 92, 'the writing tab also takes in what it had missed');
});

test('the same field edited in two tabs: the later edit wins, whichever tab writes last', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  B.at(5000).store.updateSettings((s) => { s.theme = 'light'; });
  A.at(4000).store.updateSettings((s) => { s.theme = 'dark'; });
  B.store.flush();
  A.store.flush(); // A writes last, but B's edit is newer
  assert.equal(stored(ls).settings.theme, 'light');
  assert.equal(A.store.state.settings.theme, 'light');
});

test('reading-guide answers and the day plan combine field by field; a newer erase sticks', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  A.at(2000).store.updateAt(['readings', 'w4-lindberg'], (x) => { x.pre = { 0: 'guess in A' }; });
  A.store.updateAt(['plan', '2026-10-31'], (d) => { d.intention = 'Finish Lindberg'; });
  A.store.flush();
  B.at(3000).store.updateAt(['readings', 'w4-lindberg'], (x) => { x.thesisTry = 'thesis in B'; });
  B.store.flush();
  let r = stored(ls).readings['w4-lindberg'];
  assert.deepEqual([r.pre[0], r.thesisTry], ['guess in A', 'thesis in B']);
  assert.equal(stored(ls).plan['2026-10-31'].intention, 'Finish Lindberg');
  // B erases the intention (newer), then stale A saves something unrelated: the erase must stick.
  B.at(4000).store.updateAt(['plan', '2026-10-31'], (d) => { d.intention = ''; });
  B.store.flush();
  A.at(5000).store.updateAt(['plan', '2026-10-31'], (d) => { d.done = { 'mt2:review': true }; });
  A.store.flush();
  const p = stored(ls).plan['2026-10-31'];
  assert.equal(p.intention, '');
  assert.equal(p.done['mt2:review'], true);
  r = stored(ls).readings['w4-lindberg'];
  assert.equal(r.thesisTry, 'thesis in B');
});

test('arrays still merge as unions (brain dumps, reviews) alongside stamped fields', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  A.at(2000).store.updateAt(['readings', 'w2-arnold'], (x) => { (x.dumps = x.dumps || []).push({ t: 2000, ratio: 0.5 }); });
  A.store.flush();
  B.at(3000).store.updateAt(['readings', 'w2-arnold'], (x) => { (x.dumps = x.dumps || []).push({ t: 3000, ratio: 0.7 }); });
  B.store.update((st) => { st.log.push({ t: 3000, c: 'id:kuhn', g: 3 }); });
  B.store.flush();
  const r = stored(ls).readings['w2-arnold'];
  assert.deepEqual(r.dumps.map((d) => d.t).sort(), [2000, 3000]);
  assert.equal(stored(ls).log.length, 1);
});

test('a late storage event never rolls a tab back to older data', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  A.at(2000).store.updateGrades((g) => { g.mt1 = 80; }); A.store.flush();
  B.at(3000).store.updateGrades((g) => { g.mt1 = 85; }); B.store.flush();
  B.hear(); // A's (older) save is announced only now; the stored value is already B's
  assert.equal(B.store.state.grades.mt1, 85);
  A.hear();
  assert.equal(A.store.state.grades.mt1, 85, 'a clean tab adopts the newest stored data');
});

test('reset and import in one tab are not undone by another tab’s unsaved edits', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  A.at(2000).store.update((st) => { st.cards['id:kuhn'] = { state: 'review', last: 2000, due: 9000 }; });
  A.store.flush();
  const B = openTab(ls);
  A.at(3000).store.updateGrades((g) => { g.mt1 = 88; }); // unsaved in A
  B.at(3500).store.reset();
  A.store.flush(); // A has not heard about the reset
  assert.deepEqual(Object.keys(stored(ls).cards), []);
  assert.equal(stored(ls).grades.mt1, null);
  assert.deepEqual(Object.keys(A.store.state.cards), [], 'A takes the reset data instead of merging');

  const backup = JSON.stringify({ app: 'his30-study', data: { settings: { dailyMinutes: 45 }, cards: {}, grades: { mt1: 91 } } });
  A.at(4000).store.updateSettings((s) => { s.theme = 'dark'; }); // unsaved in A
  B.at(4500).store.importJSON(backup);
  A.store.flush();
  assert.equal(stored(ls).settings.dailyMinutes, 45);
  assert.equal(stored(ls).grades.mt1, 91);
  assert.equal(stored(ls).settings.theme, 'system');
});

test('two tabs opened before anything was saved share data instead of discarding each other', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  const B = openTab(ls);
  A.at(2000).store.update((st) => { st.flags.welcomed = 2000; }); A.store.flush();
  B.at(3000).store.update((st) => { st.cards['id:kuhn'] = { state: 'review', last: 3000, due: 9000 }; });
  B.hear(); // B is dirty: it must merge A's save, not throw its own review away
  B.store.flush();
  assert.ok(stored(ls).cards['id:kuhn']);
  assert.equal(stored(ls).flags.welcomed, 2000);
});

test('a score saved in one tab is not reverted by another tab’s older, unscored copy of the attempt', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  A.at(2000).store.update((st) => { st.essays['mt2-galileo-affair'] = [{ t: 2000, kind: 'full', score: null, max: null, text: 'essay' }]; });
  A.store.flush();
  const B = openTab(ls); // has the unscored attempt
  A.at(3000).store.update((st) => { const a = st.essays['mt2-galileo-affair'][0]; a.score = 39; a.max = 50; a.updated = 3000; });
  B.at(3100).store.update((st) => { st.drafts['id:hobbes:3'] = { t: 3100, elapsed: 5, fields: { answer: 'typing' } }; }); // B is dirty
  A.store.flush();
  B.store.flush(); // B has not heard about A's save
  const a = stored(ls).essays['mt2-galileo-affair'];
  assert.equal(a.length, 1);
  assert.equal(a[0].score, 39);
  assert.ok(stored(ls).drafts['id:hobbes:3'], 'B’s own change is kept too');
  // Old data without edit times: a scored copy still beats an unscored one.
  B.at(4000).store.update((st) => { st.idgym.kuhn = [{ t: 10, level: 3, score: null, max: 0, text: 'x' }]; });
  B.store.flush();
  A.at(4100).store.update((st) => { st.idgym.kuhn = [{ t: 10, level: 3, score: 8, max: 10, text: 'x' }]; });
  A.store.flush();
  assert.equal(stored(ls).idgym.kuhn[0].score, 8);
});

test('a "due now" flag set in one tab survives another tab’s older copy of the card', () => {
  const ls = sharedStorage();
  const A = openTab(ls);
  A.at(2000).store.update((st) => { st.cards['id:kuhn'] = { state: 'review', last: 1000, due: 900000 }; });
  A.store.flush();
  const B = openTab(ls); // same card, not flagged
  A.at(3000).store.update((st) => { st.cards['id:kuhn'] = Object.assign({}, st.cards['id:kuhn'], { due: 3000, updated: 3000 }); });
  A.store.flush();
  B.at(3100).store.update((st) => { st.flags.seen = 1; }); // B writes without having heard A
  B.store.flush();
  assert.equal(stored(ls).cards['id:kuhn'].due, 3000);
  // A later review (newer `last`) still wins over the flag.
  B.at(4000).store.update((st) => { st.cards['id:kuhn'] = { state: 'review', last: 4000, due: 999999 }; });
  B.store.flush();
  assert.equal(stored(ls).cards['id:kuhn'].due, 999999);
});
