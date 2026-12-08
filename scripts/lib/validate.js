'use strict';
/*
 * validate.js — schema validation for /content/readings/*.json (one file per assigned reading).
 * Used by scripts/build-content.js and the test suite. See docs/content-authoring.md for the schema.
 */

const CATEGORIES = ['person', 'concept', 'text', 'event', 'institution', 'place', 'object', 'method', 'group'];
const THEMES = ['what-is-science', 'historiography', 'continuity-vs-revolution', 'science-and-religion',
  'mathematics-and-nature', 'patronage-and-institutions', 'experiment-and-evidence', 'transmission-and-translation',
  'authority-and-credibility', 'craft-and-practical-knowledge', 'magic-and-the-occult', 'gender-and-access', 'cosmology'];
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PAGES_RE = /^[0-9ivxlc]+(?:\s*[–-]\s*[0-9ivxlc]+)?(?:,\s*[0-9ivxlc]+(?:\s*[–-]\s*[0-9ivxlc]+)?)*$/i;

let errors = [];
let warns = [];
let audio = false;
const err = (p, m) => errors.push(`${p}: ${m}`);
const warn = (p, m) => warns.push(`${p}: ${m}`);
const words = (s) => (s || '').trim().split(/\s+/).filter(Boolean).length;

function str(obj, key, path, { min = 1, maxWords = Infinity, optional = false } = {}) {
  const v = obj ? obj[key] : undefined;
  if (v === undefined || v === null) { if (!optional) err(path + '.' + key, 'missing'); return; }
  if (typeof v !== 'string') { err(path + '.' + key, 'must be a string'); return; }
  if (v.trim().length < min) err(path + '.' + key, 'empty');
  if (words(v) > maxWords) warn(path + '.' + key, `long (${words(v)} words > ${maxWords})`);
  if (/<[a-z][^>]*>/i.test(v)) err(path + '.' + key, 'contains HTML');
}
function arr(obj, key, path, { min = 0, max = Infinity, optional = false } = {}) {
  const v = obj ? obj[key] : undefined;
  if (v === undefined) { if (!optional) err(path + '.' + key, 'missing'); return []; }
  if (!Array.isArray(v)) { err(path + '.' + key, 'must be an array'); return []; }
  if (v.length < min) err(path + '.' + key, `needs at least ${min} items (has ${v.length})`);
  if (v.length > max) warn(path + '.' + key, `has ${v.length} items (suggested max ${max})`);
  return v;
}
function pages(v, path) {
  if (audio) return; // audio sources (the CBC episode) have no page numbers
  if (typeof v !== 'string' || !PAGES_RE.test(v.trim())) err(path, `bad page reference ${JSON.stringify(v)} (use "138" or "138–139")`);
}

function validate(data) {
  if (typeof data !== 'object' || !data) { err('$', 'root must be an object'); return; }
  audio = data.medium === 'audio';
  str(data, 'id', '$');
  if (data.id && !ID_RE.test(data.id)) err('$.id', 'must be kebab-case');
  if (!Number.isInteger(data.week)) err('$.week', 'must be an integer');
  ['author', 'title', 'pages'].forEach((k) => str(data, k, '$'));
  str(data, 'chapter', '$', { optional: true });
  arr(data, 'themes', '$', { min: 1 }).forEach((t, i) => { if (!THEMES.includes(t)) err(`$.themes[${i}]`, `unknown theme ${t}`); });

  const g = data.guide;
  if (!g || typeof g !== 'object') err('$.guide', 'missing');
  else {
    str(g, 'oneLiner', '$.guide', { maxWords: 40 });
    str(g, 'thesis', '$.guide', { maxWords: 200 });
    str(g, 'context', '$.guide', { maxWords: 140 });
    arr(g, 'sections', '$.guide', { min: 2 }).forEach((s, i) => {
      const p = `$.guide.sections[${i}]`;
      str(s, 'title', p); str(s, 'summary', p, { maxWords: 110 }); pages(s.pages, p + '.pages');
      arr(s, 'points', p, { min: 1 }).forEach((pt, j) => { if (typeof pt !== 'string' || !pt.trim()) err(`${p}.points[${j}]`, 'must be non-empty string'); });
    });
    arr(g, 'keyQuotes', '$.guide', { min: 2, max: 10 }).forEach((q, i) => {
      const p = `$.guide.keyQuotes[${i}]`;
      str(q, 'quote', p, { maxWords: 48 }); pages(q.page, p + '.page'); str(q, 'context', p); str(q, 'whyItMatters', p, { maxWords: 60 });
    });
    arr(g, 'beforeYouRead', '$.guide', { min: 2, max: 7 });
    arr(g, 'checkYourself', '$.guide', { min: 3, max: 10 }).forEach((c, i) => {
      const p = `$.guide.checkYourself[${i}]`; str(c, 'q', p); str(c, 'a', p, { maxWords: 90 }); pages(c.pages, p + '.pages');
    });
    arr(g, 'bigPicture', '$.guide', { min: 1, max: 7 });
    arr(g, 'examAngles', '$.guide', { min: 1, max: 7 });
  }

  const ids = new Set();
  const terms = arr(data, 'terms', '$', { min: 5, max: 40 });
  terms.forEach((t, i) => {
    const p = `$.terms[${i}]${t && t.id ? '(' + t.id + ')' : ''}`;
    str(t, 'id', p);
    if (t.id && !ID_RE.test(t.id)) err(p + '.id', 'must be kebab-case');
    if (ids.has(t.id)) err(p + '.id', 'duplicate id'); ids.add(t.id);
    str(t, 'term', p); str(t, 'when', p);
    arr(t, 'aka', p, { optional: true });
    if (!CATEGORIES.includes(t.category)) err(p + '.category', `must be one of ${CATEGORIES.join('|')}`);
    if (!Number.isInteger(t.year)) err(p + '.year', 'must be an integer (negative for BCE)');
    if (![1, 2, 3].includes(t.importance)) err(p + '.importance', 'must be 1, 2 or 3');
    arr(t, 'themes', p, { min: 1 }).forEach((th, j) => { if (!THEMES.includes(th)) err(`${p}.themes[${j}]`, `unknown theme ${th}`); });
    str(t, 'identification', p, { maxWords: 65 });
    arr(t, 'significance', p, { min: 1, max: 3 }).forEach((s, j) => {
      const sp = `${p}.significance[${j}]`;
      ['x', 'y', 'z'].forEach((k) => {
        str(s, k, sp, { maxWords: 34 });
        if (typeof s[k] === 'string' && /\.\s*$/.test(s[k])) warn(`${sp}.${k}`, 'should not end with a period');
        if (typeof s[k] === 'string' && /^(by looking at|we can see|which is significant)/i.test(s[k].trim())) err(`${sp}.${k}`, 'must not repeat the framework words');
      });
      pages(s.pages, sp + '.pages');
    });
    arr(t, 'keyFacts', p, { min: 2, max: 10 });
    arr(t, 'keywords', p, { min: 3, max: 10 }).forEach((grp, j) => {
      if (!Array.isArray(grp) || !grp.length || grp.some((w) => typeof w !== 'string' || !w.trim())) err(`${p}.keywords[${j}]`, 'must be a non-empty array of strings');
      else grp.forEach((w) => { if (w !== w.toLowerCase()) err(`${p}.keywords[${j}]`, `"${w}" must be lowercase`); if (words(w) > 5) warn(`${p}.keywords[${j}]`, `"${w}" too long for matching`); });
    });
    arr(t, 'related', p).forEach((r, j) => { if (typeof r !== 'string' || !ID_RE.test(r)) err(`${p}.related[${j}]`, 'must be a kebab-case id'); });
    arr(t, 'pitfalls', p, { optional: true });
    arr(t, 'sources', p, { min: 1 }).forEach((s, j) => { str(s, 'reading', `${p}.sources[${j}]`); pages(s.pages, `${p}.sources[${j}].pages`); });
  });

  const qids = new Set();
  arr(data, 'questions', '$', { min: 5, max: 20 }).forEach((q, i) => {
    const p = `$.questions[${i}]`;
    str(q, 'id', p); if (qids.has(q.id)) err(p + '.id', 'duplicate'); qids.add(q.id);
    if (q.type !== 'mcq') err(p + '.type', 'must be "mcq"');
    str(q, 'prompt', p);
    const ch = arr(q, 'choices', p, { min: 4, max: 4 });
    if (new Set(ch).size !== ch.length) err(p + '.choices', 'duplicate choices');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= ch.length) err(p + '.answer', 'must be a valid index');
    str(q, 'explanation', p, { maxWords: 80 });
    arr(q, 'terms', p, { optional: true });
    pages(q.pages, p + '.pages');
  });
  const answers = (data.questions || []).map((q) => q.answer);
  if (answers.length >= 6) {
    const counts = [0, 1, 2, 3].map((k) => answers.filter((a) => a === k).length);
    if (Math.max(...counts) > answers.length * 0.5) warn('$.questions', `answer positions are unbalanced ${JSON.stringify(counts)}`);
  }
  arr(data, 'timeline', '$', { optional: true }).forEach((e, i) => {
    const p = `$.timeline[${i}]`;
    if (!Number.isInteger(e.year)) err(p + '.year', 'must be an integer'); str(e, 'date', p); str(e, 'event', p);
    if (e.pages !== undefined) pages(e.pages, p + '.pages');
  });

  // cross-checks
  const known = new Set(ids);
  terms.forEach((t) => (t.related || []).forEach((r) => { if (r === t.id) warn(`$.terms(${t.id}).related`, 'refers to itself'); }));
  (data.questions || []).forEach((q, i) => (q.terms || []).forEach((r) => { if (!known.has(r)) warn(`$.questions[${i}].terms`, `"${r}" is not a term in this file (ok if canonical elsewhere)`); }));
}

function validateReading(data) {
  errors = []; warns = []; audio = false;
  validate(data);
  return { errors: errors.slice(), warnings: warns.slice() };
}

/*
 * The curated final-exam vocab list (content/final-vocab.json). `knownIds` is anything with has(id): the
 * compiled term ids. Every id must be a real term and may appear once in the whole list — either as a pick
 * or folded in under one pick's "also" — so no term is drilled twice or silently dropped.
 */
const FINAL_VOCAB_MAX = 90;
function validateFinalVocab(fv, knownIds) {
  const errs = [];
  if (!fv || typeof fv !== 'object') return ['root must be an object'];
  if (typeof fv.title !== 'string' || !fv.title.trim()) errs.push('title missing');
  if (typeof fv.intro !== 'string' || !fv.intro.trim()) errs.push('intro missing');
  if (!Array.isArray(fv.units) || !fv.units.length) return errs.concat('units must be a non-empty array');
  const where = new Map();
  const unitIds = new Set();
  let picks = 0;
  fv.units.forEach((u, i) => {
    const p = `units[${i}]${u && u.id ? `(${u.id})` : ''}`;
    if (!u || typeof u !== 'object') { errs.push(`${p}: must be an object`); return; }
    if (!ID_RE.test(u.id || '')) errs.push(`${p}.id must be kebab-case`);
    else if (unitIds.has(u.id)) errs.push(`${p}.id is used twice`);
    else unitIds.add(u.id);
    if (typeof u.title !== 'string' || !u.title.trim()) errs.push(`${p}.title missing`);
    if (!Array.isArray(u.weeks) || !u.weeks.length || !u.weeks.every(Number.isInteger)) errs.push(`${p}.weeks must be a non-empty array of week numbers`);
    if (!Array.isArray(u.terms) || !u.terms.length) { errs.push(`${p}.terms must be a non-empty array`); return; }
    u.terms.forEach((e, j) => {
      const q = `${p}.terms[${j}]${e && e.id ? `(${e.id})` : ''}`;
      if (!e || typeof e !== 'object') { errs.push(`${q}: must be an object`); return; }
      picks += 1;
      const claim = (id, role) => {
        if (typeof id !== 'string' || !knownIds.has(id)) { errs.push(`${q}: unknown term id ${JSON.stringify(id)}`); return; }
        if (where.has(id)) errs.push(`${q}: "${id}" is already listed (${where.get(id)})`);
        else where.set(id, role);
      };
      claim(e.id, `a pick in ${u.id}`);
      if (typeof e.why !== 'string' || !e.why.trim()) errs.push(`${q}.why missing`);
      else if (/<[a-z][^>]*>/i.test(e.why)) errs.push(`${q}.why contains HTML`);
      if (e.also !== undefined) {
        if (!Array.isArray(e.also)) errs.push(`${q}.also must be an array`);
        else e.also.forEach((id) => claim(id, `folded in under ${e.id}`));
      }
    });
  });
  if (picks > FINAL_VOCAB_MAX) errs.push(`${picks} picks — the list is capped at ${FINAL_VOCAB_MAX}`);
  return errs;
}

module.exports = { validateReading, validateFinalVocab, FINAL_VOCAB_MAX, THEMES, CATEGORIES, ID_RE };

if (require.main === module) {
  const fs = require('fs');
  const file = process.argv[2];
  if (!file) { console.error('usage: node scripts/lib/validate.js <reading.json>'); process.exit(2); }
  let data;
  try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('INVALID JSON: ' + e.message); process.exit(1); }
  const r = validateReading(data);
  r.warnings.forEach((w) => console.log('warn  ' + w));
  r.errors.forEach((e) => console.log('ERROR ' + e));
  if (r.errors.length) { console.log(`\n${r.errors.length} error(s), ${r.warnings.length} warning(s)`); process.exit(1); }
  console.log(`OK — ${(data.terms || []).length} terms, ${(data.questions || []).length} questions, ${r.warnings.length} warning(s)`);
}
