'use strict';
/*
 * Content integrity: every reading validates, the compiled app/data/content.js is up to date,
 * cross-references resolve, and book-page → PDF-page maps land inside each PDF.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const vm = require('vm');
const { validateReading, validateFinalVocab, FINAL_VOCAB_MAX } = require('../scripts/lib/validate');

const ROOT = path.resolve(__dirname, '..');
const course = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/course.json'), 'utf8'));
const dir = path.join(ROOT, 'content/readings');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));

function loadBuilt() {
  const src = fs.readFileSync(path.join(ROOT, 'app/data/content.js'), 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(src, sandbox);
  return sandbox.window.H30_CONTENT;
}

test('every reading file passes schema validation', () => {
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const r = validateReading(data);
    assert.deepEqual(r.errors, [], `${f}:\n${r.errors.join('\n')}`);
  }
});

test('every assigned reading in the syllabus has a content file', () => {
  const assigned = course.weeks.flatMap((w) => w.readings);
  const missing = assigned.filter((id) => !files.includes(`${id}.json`));
  assert.deepEqual(missing, [], `missing content for: ${missing.join(', ')}`);
});

test('app/data/content.js is in sync with /content (run npm run build)', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-content.js'), '--check'], { stdio: 'pipe' });
});

test('compiled content: unique ids, resolvable links, sane questions', () => {
  const c = loadBuilt();
  const ids = new Set();
  for (const t of c.terms) {
    assert.ok(!ids.has(t.id), `duplicate term ${t.id}`);
    ids.add(t.id);
  }
  for (const t of c.terms) {
    for (const r of t.related) assert.ok(ids.has(r), `${t.id} → unknown related ${r}`);
    assert.ok(t.weeks.length >= 1 && t.readings.length >= 1);
    assert.ok(t.significance.every((s) => s.reading), `${t.id} significance without reading`);
  }
  for (const q of c.questions) {
    assert.equal(q.choices.length, 4, q.id);
    assert.ok(q.answer >= 0 && q.answer < 4, q.id);
  }
  for (const e of c.essays) {
    assert.ok(c.course.exams.some((x) => x.id === e.exam), `essay ${e.id} exam`);
    for (const id of e.keyTerms) assert.ok(ids.has(id), `essay ${e.id} → ${id}`);
  }
});

test('book page → PDF page maps fall inside each PDF', () => {
  const c = loadBuilt();
  for (const r of c.readings) {
    if (!r.book) continue;
    const b = course.books[r.book];
    const [lo, hi] = String(r.pages).split(/[–-]/).map((x) => parseInt(x, 10));
    for (const p of [lo, hi]) {
      const pdf = b.map.kind === 'offset' ? p + b.map.k : Math.floor((p - b.map.k) / 2);
      assert.ok(pdf >= 1 && pdf <= b.pdfPages, `${r.id} p.${p} → pdf ${pdf} outside 1..${b.pdfPages}`);
    }
  }
});

test('final vocab: capped list, real terms, nothing listed twice, picks match their unit\'s weeks', () => {
  const c = loadBuilt();
  assert.ok(c.finalVocab, 'finalVocab missing from content.js (content/final-vocab.json)');
  const byId = new Map(c.terms.map((t) => [t.id, t]));
  assert.deepEqual(validateFinalVocab(c.finalVocab, byId), []);
  const picks = c.finalVocab.units.flatMap((u) => u.terms);
  assert.ok(picks.length > 0 && picks.length <= FINAL_VOCAB_MAX, `${picks.length} picks`);
  for (const u of c.finalVocab.units) {
    for (const e of u.terms) {
      const t = byId.get(e.id);
      assert.ok(t.weeks.some((w) => u.weeks.includes(w)), `${e.id} (weeks ${t.weeks}) is filed under ${u.id} (weeks ${u.weeks})`);
    }
  }
});

test('finals app deck (finals/data.js): one card per pick, each complete, on the final\'s date', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'finals/data.js'), 'utf8'), sandbox);
  const F = sandbox.window.FINALS;
  const c = loadBuilt();
  const picks = c.finalVocab.units.flatMap((u) => u.terms);
  // (join: the two arrays come from different vm realms, so deepStrictEqual would compare prototypes)
  assert.equal(F.cards.map((x) => x.id).join(), picks.map((e) => e.id).join(), 'cards must follow the list order');
  const units = new Set(F.units.map((u) => u.id));
  const ids = new Set();
  for (const card of F.cards) {
    assert.ok(!ids.has(card.id), `duplicate card ${card.id}`);
    ids.add(card.id);
    assert.ok(units.has(card.unit), `${card.id}: unknown unit ${card.unit}`);
    assert.ok(card.term && card.ident && card.why, `${card.id}: missing term, identification or why`);
    assert.ok(card.sig.length >= 1 && card.sig.every((s) => s.x && s.y && s.z && s.by), `${card.id}: needs a complete significance statement`);
    assert.ok(card.facts.length <= 4 && card.watch.length <= 2 && card.sig.length <= 2, `${card.id}: card back is over its limits`);
    const pick = picks.find((e) => e.id === card.id);
    assert.equal(card.also.length, (pick.also || []).length, `${card.id}: also-covers terms missing`);
    assert.ok(card.also.every((a) => a.term && a.ident), `${card.id}: incomplete also-covers term`);
  }
  const finalExam = course.exams.find((e) => e.id === 'final');
  assert.equal(F.exam.date, finalExam.date.slice(0, 10));
});

test('final vocab validator rejects unknown ids, duplicates and an over-long list', () => {
  const known = new Set(['a', 'b', 'c']);
  const list = (terms) => ({ title: 'T', intro: 'I', units: [{ id: 'u', title: 'U', weeks: [1], terms }] });
  assert.deepEqual(validateFinalVocab(list([{ id: 'a', why: 'w', also: ['b'] }]), known), []);
  assert.match(validateFinalVocab(list([{ id: 'zz', why: 'w' }]), known).join(), /unknown term id/);
  assert.match(validateFinalVocab(list([{ id: 'a', why: 'w' }, { id: 'b', why: 'w', also: ['a'] }]), known).join(), /already listed/);
  assert.match(validateFinalVocab(list([{ id: 'a' }]), known).join(), /why missing/);
  const many = Array.from({ length: FINAL_VOCAB_MAX + 1 }, (_, i) => `t${i}`);
  const big = list(many.map((id) => ({ id, why: 'w' })));
  assert.match(validateFinalVocab(big, new Set(many)).join(), /capped at 90/);
});
