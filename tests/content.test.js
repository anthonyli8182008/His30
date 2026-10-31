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
const { validateReading } = require('../scripts/lib/validate');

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
