#!/usr/bin/env node
/*
 * build-content.js — compiles the study content in /content into app/data/content.js, plus the
 * finals-only flashcard app's deck (finals/data.js, built from content/final-vocab.json).
 *
 *   node scripts/build-content.js           validate + write app/data/content.js and finals/data.js
 *   node scripts/build-content.js --check   validate + fail if either generated file is out of date
 *
 * Why a generated .js file instead of fetching JSON? The app must work when opened straight from disk
 * (file://), where browsers block fetch(); a script tag that sets window.H30_CONTENT always works.
 *
 * Terms that appear in several readings (e.g. Galileo in Kuhn, Dear, Shapin and Biagioli) are merged
 * into one entry that keeps every reading's significance statements and sources.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { validateReading, validateFinalVocab } = require('./lib/validate');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'app', 'data', 'content.js');
const FINALS_OUT = path.join(ROOT, 'finals', 'data.js');
const check = process.argv.includes('--check');

const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const errors = [];
const warnings = [];

function build() {
  const course = readJSON(path.join(CONTENT, 'course.json'));
  const themes = readJSON(path.join(CONTENT, 'themes.json'));
  const essaysPath = path.join(CONTENT, 'essays.json');
  const essays = fs.existsSync(essaysPath) ? readJSON(essaysPath) : [];

  const weekOf = {};
  course.weeks.forEach((w) => w.readings.forEach((r) => { weekOf[r] = w.week; }));

  const dir = path.join(CONTENT, 'readings');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  const readings = [];
  for (const f of files) {
    let data;
    try { data = readJSON(path.join(dir, f)); } catch (e) { errors.push(`${f}: invalid JSON — ${e.message}`); continue; }
    const v = validateReading(data);
    v.errors.forEach((e) => errors.push(`${f}: ${e}`));
    v.warnings.forEach((w) => warnings.push(`${f}: ${w}`));
    if (data.id + '.json' !== f) errors.push(`${f}: id "${data.id}" must match the file name`);
    if (weekOf[data.id] === undefined) errors.push(`${f}: "${data.id}" is not listed in course.json weeks[].readings`);
    else if (weekOf[data.id] !== data.week) errors.push(`${f}: week ${data.week} but course.json lists it in week ${weekOf[data.id]}`);
    readings.push(data);
  }
  readings.sort((a, b) => a.week - b.week || a.id.localeCompare(b.id));

  // ---- merge terms across readings ----
  const terms = new Map();
  const uniqBy = (arr, key) => { const seen = new Set(); return arr.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };
  const lc = (s) => String(s).toLowerCase();
  for (const r of readings) {
    for (const t of r.terms || []) {
      const occ = Object.assign({}, t, {
        significance: (t.significance || []).map((s) => Object.assign({}, s, { reading: r.id })),
        weeks: [r.week],
        readings: [r.id],
        identifications: [{ reading: r.id, text: t.identification }],
      });
      const prev = terms.get(t.id);
      if (!prev) { terms.set(t.id, occ); continue; }
      const primary = (occ.importance > prev.importance) ? occ : prev;
      const merged = Object.assign({}, prev, {
        term: primary.term,
        category: prev.category,
        when: primary.when,
        year: primary.year,
        importance: Math.max(prev.importance, occ.importance),
        identification: primary.identification,
        aka: uniqBy([...(prev.aka || []), ...(occ.aka || [])], lc),
        themes: [...new Set([...(prev.themes || []), ...(occ.themes || [])])],
        significance: [...prev.significance, ...occ.significance],
        keyFacts: uniqBy([...(prev.keyFacts || []), ...(occ.keyFacts || [])], lc),
        keywords: uniqBy([...(prev.keywords || []), ...(occ.keywords || [])], (g) => JSON.stringify(g.slice().sort())),
        related: [...new Set([...(prev.related || []), ...(occ.related || [])])],
        pitfalls: uniqBy([...(prev.pitfalls || []), ...(occ.pitfalls || [])], lc),
        sources: uniqBy([...(prev.sources || []), ...(occ.sources || [])], (s) => s.reading + s.pages),
        weeks: [...new Set([...prev.weeks, ...occ.weeks])].sort((a, b) => a - b),
        readings: [...new Set([...prev.readings, ...occ.readings])],
        identifications: [...prev.identifications, ...occ.identifications],
      });
      if (prev.category !== occ.category) warnings.push(`term ${t.id}: category differs between readings (${prev.category} vs ${occ.category})`);
      terms.set(t.id, merged);
    }
  }
  // Aliases (short names students actually write, e.g. "Tycho", "Galileo")
  for (const [id, al] of Object.entries(course.aliases || {})) {
    const t = terms.get(id);
    if (t) t.aka = [...new Set([...(t.aka || []), ...al])].filter((a) => a.toLowerCase() !== t.term.toLowerCase());
  }
  // Redirect ids for entities covered under another term (e.g. "eccentric" → "epicycle"), then drop
  // dangling cross-references and warn about likely duplicate entities.
  const redirects = course.redirects || {};
  const resolveId = (id) => (terms.has(id) ? id : redirects[id] && terms.has(redirects[id]) ? redirects[id] : id);
  const byName = new Map();
  for (const t of terms.values()) {
    t.related = [...new Set((t.related || []).map(resolveId))];
    const missing = t.related.filter((id) => !terms.has(id));
    t.related = t.related.filter((id) => terms.has(id) && id !== t.id);
    if (missing.length) warnings.push(`term ${t.id}: dropped unknown related ids ${missing.join(', ')}`);
    const key = t.term.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (byName.has(key)) warnings.push(`possible duplicate terms: ${byName.get(key)} / ${t.id}`);
    byName.set(key, t.id);
    if (t.identifications.length < 2) delete t.identifications;
  }
  // Backlinks: terms that point to this one
  for (const t of terms.values()) for (const rid of t.related) {
    const o = terms.get(rid);
    o.relatedBy = [...new Set([...(o.relatedBy || []), t.id])];
  }

  // ---- questions & timeline ----
  const questions = [];
  const timeline = [];
  for (const r of readings) {
    for (const q of r.questions || []) {
      questions.push(Object.assign({}, q, { reading: r.id, week: r.week, terms: [...new Set((q.terms || []).map(resolveId))].filter((id) => terms.has(id)) }));
    }
    for (const e of r.timeline || []) {
      const tid = e.termId && resolveId(e.termId);
      timeline.push(Object.assign({}, e, { reading: r.id, week: r.week, termId: tid && terms.has(tid) ? tid : undefined }));
    }
  }
  timeline.sort((a, b) => a.year - b.year);

  // ---- readings (guides) ----
  const outReadings = readings.map((r) => {
    const meta = course.assignments[r.id] || {};
    if (!course.assignments[r.id]) errors.push(`course.json assignments is missing "${r.id}"`);
    return {
      id: r.id, week: r.week, author: r.author, title: r.title, chapter: r.chapter, pages: r.pages, medium: r.medium || 'text',
      note: r.note, book: meta.book || null, authorShort: meta.authorShort || r.author, shortTitle: meta.shortTitle || r.title,
      themes: r.themes, guide: r.guide, termIds: (r.terms || []).map((t) => t.id),
    };
  });

  // ---- essays ----
  for (const e of essays) {
    for (const id of e.keyTerms || []) if (!terms.has(resolveId(id))) errors.push(`essay ${e.id}: unknown key term ${id}`);
    if (!course.exams.some((x) => x.id === e.exam)) errors.push(`essay ${e.id}: unknown exam ${e.exam}`);
    e.keyTerms = [...new Set((e.keyTerms || []).map(resolveId))].filter((id) => terms.has(id));
    (e.outline || []).forEach((p) => {
      for (const id of p.terms || []) if (!terms.has(resolveId(id))) errors.push(`essay ${e.id}: unknown outline term ${id}`);
      p.terms = [...new Set((p.terms || []).map(resolveId))].filter((id) => terms.has(id));
    });
  }

  // Centrality: how much of the course a term connects to (readings, essays, cross-links). Used to decide
  // which terms to learn first within a priority tier.
  const essayUses = {};
  for (const e of essays) for (const id of new Set([...(e.keyTerms || []), ...(e.outline || []).flatMap((p) => p.terms || [])])) essayUses[id] = (essayUses[id] || 0) + 1;
  for (const t of terms.values()) {
    t.centrality = t.readings.length * 3 + (essayUses[t.id] || 0) * 2 + (t.relatedBy || []).length + t.significance.length;
  }
  const order = (t) => Math.min(...t.weeks) * 1000 - t.importance * 100;
  const allTerms = [...terms.values()].sort((a, b) => order(a) - order(b) || b.centrality - a.centrality || a.term.localeCompare(b.term));

  // ---- final exam vocab (a curated list of term ids; optional) ----
  const finalPath = path.join(CONTENT, 'final-vocab.json');
  let finalVocab = null;
  if (fs.existsSync(finalPath)) {
    try { finalVocab = readJSON(finalPath); } catch (e) { errors.push(`final-vocab.json: invalid JSON — ${e.message}`); }
    if (finalVocab) validateFinalVocab(finalVocab, terms).forEach((e) => errors.push(`final-vocab.json: ${e}`));
  }

  return {
    generated: new Date().toISOString().slice(0, 10),
    course: { title: course.title, subtitle: course.subtitle, term: course.term, note: course.note, weeks: course.weeks, exams: course.exams, grading: course.grading, letterGrades: course.letterGrades, books: course.books },
    moves: course.moves,
    themes,
    readings: outReadings,
    terms: allTerms,
    questions,
    timeline,
    essays,
    finalVocab,
  };
}

/*
 * The finals app gets a small, self-contained deck: one card per final-vocab pick, carrying only what a
 * flashcard back needs (identification, a couple of significance statements from different readings, a few
 * key facts and pitfalls) plus the terms folded into that pick.
 */
function buildFinals(d) {
  const fv = d.finalVocab;
  if (!fv) return null;
  const byId = new Map(d.terms.map((t) => [t.id, t]));
  const rd = new Map(d.readings.map((r) => [r.id, r]));
  const author = (rid) => (rd.get(rid) || {}).authorShort || rid;
  const exam = d.course.exams.find((e) => e.id === 'final') || {};
  // Round-robin over readings so two statements show two different readings' angles on the term.
  const pickSigs = (t, n) => {
    const groups = new Map();
    for (const sg of t.significance || []) { if (!groups.has(sg.reading)) groups.set(sg.reading, []); groups.get(sg.reading).push(sg); }
    const out = [];
    for (let i = 0; out.length < n && [...groups.values()].some((g) => g.length > i); i++) {
      for (const g of groups.values()) if (g[i] && out.length < n) out.push(g[i]);
    }
    return out;
  };
  const cards = [];
  for (const u of fv.units) {
    for (const e of u.terms) {
      const t = byId.get(e.id);
      if (!t) continue;
      cards.push({
        id: t.id,
        unit: u.id,
        term: t.term,
        aka: (t.aka || []).slice(0, 4),
        when: t.when || '',
        readings: [...new Set(t.readings.map(author))],
        why: e.why,
        ident: t.identification,
        sig: pickSigs(t, 2).map((sg) => ({ x: sg.x, y: sg.y, z: sg.z, by: author(sg.reading) })),
        facts: (t.keyFacts || []).slice(0, 4),
        watch: (t.pitfalls || []).slice(0, 2),
        also: (e.also || []).map((id) => byId.get(id)).filter(Boolean).map((a) => ({ term: a.term, when: a.when || '', ident: a.identification })),
      });
    }
  }
  return {
    course: d.course.title,
    exam: { name: exam.name || 'Final exam', date: String(exam.date || '').slice(0, 10) },
    intro: fv.intro,
    units: fv.units.map((u) => ({ id: u.id, title: u.title, weeks: u.weeks })),
    cards,
  };
}

const data = build();
const finals = buildFinals(data);
warnings.forEach((w) => console.log('warn  ' + w));
errors.forEach((e) => console.log('ERROR ' + e));
const body = JSON.stringify(Object.assign({}, data, { generated: 'GENERATED' }));
const out = `/* GENERATED by scripts/build-content.js from /content — do not edit by hand. Run: npm run build */\nwindow.H30_CONTENT = ${body.replace('"generated":"GENERATED"', `"generated":"${data.generated}"`)};\n`;
const finalPicks = data.finalVocab ? data.finalVocab.units.reduce((n, u) => n + u.terms.length, 0) : 0;
const stats = `${data.readings.length} readings · ${data.terms.length} terms · ${data.questions.length} questions · ${data.timeline.length} timeline events · ${data.essays.length} essay prompts${finalPicks ? ` · ${finalPicks} final-vocab picks` : ''}`;

if (errors.length) {
  console.log(`\n✗ ${errors.length} error(s). Fix them before building.`);
  process.exit(1);
}
const finalsOut = finals && `/* GENERATED by scripts/build-content.js from content/final-vocab.json — do not edit by hand. Run: npm run build */\nwindow.FINALS = ${JSON.stringify(finals)};\n`;
if (check) {
  // Compare with line endings normalised: a Windows checkout (core.autocrlf) turns the generated LF into CRLF.
  const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : '');
  const strip = (s) => s.replace(/"generated":"[^"]*"/, '');
  if (strip(read(OUT)) !== strip(out)) { console.log('\n✗ app/data/content.js is out of date. Run: npm run build'); process.exit(1); }
  if (finalsOut && read(FINALS_OUT) !== finalsOut) { console.log('\n✗ finals/data.js is out of date. Run: npm run build'); process.exit(1); }
  console.log(`✓ content.js${finalsOut ? ' and finals/data.js are' : ' is'} up to date (${stats})`);
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log(`✓ wrote app/data/content.js — ${stats} (${(out.length / 1024).toFixed(0)} KB)`);
  if (finalsOut) {
    fs.mkdirSync(path.dirname(FINALS_OUT), { recursive: true });
    fs.writeFileSync(FINALS_OUT, finalsOut);
    console.log(`✓ wrote finals/data.js — ${finals.cards.length} cards (${(finalsOut.length / 1024).toFixed(0)} KB)`);
  }
}
