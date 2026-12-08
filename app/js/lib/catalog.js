/*
 * catalog.js — read-only index over the course content in data/content.js (window.H30_CONTENT).
 * Content is authored as JSON in /content and compiled by scripts/build-content.js.
 *
 * Also generates the flashcard deck from the content:
 *   id:<term>    term → identification (who/what/when/where)
 *   sig:<term>   term → significance (X → Y → Z)            [importance ≥ 2]
 *   rev:<term>   description → which term?                  [importance 3]
 *   quote:<r>:<i> quotation → who/what/why it matters
 *   check:<r>:<i> reading check-yourself question → answer
 */
(function (root) {
  'use strict';
  const H30 = (root.H30 = root.H30 || {});
  const U = H30.util;
  // Tolerate missing, empty or partial content (the app then explains instead of crashing).
  const SRC = root.H30_CONTENT && typeof root.H30_CONTENT === 'object' ? root.H30_CONTENT : {};
  const arr = (x) => (Array.isArray(x) ? x : []);
  const RAW = Object.assign({}, SRC, {
    course: Object.assign({ books: {}, grading: [], letterGrades: [] }, SRC.course || {}, {
      weeks: arr((SRC.course || {}).weeks), exams: arr((SRC.course || {}).exams), books: (SRC.course || {}).books || {},
    }),
    readings: arr(SRC.readings), terms: arr(SRC.terms), questions: arr(SRC.questions), timeline: arr(SRC.timeline),
    themes: arr(SRC.themes), essays: arr(SRC.essays), moves: arr(SRC.moves),
  });

  const termsById = new Map(RAW.terms.map((t) => [t.id, t]));
  const readingsById = new Map(RAW.readings.map((r) => [r.id, r]));
  const weeksByNum = new Map(RAW.course.weeks.map((w) => [w.week, w]));
  const examsById = new Map(RAW.course.exams.map((e) => [e.id, e]));
  const themesById = new Map((RAW.themes || []).map((t) => [t.id, t]));
  const essaysById = new Map((RAW.essays || []).map((e) => [e.id, e]));
  const questionsById = new Map((RAW.questions || []).map((q) => [q.id, q]));

  const CATEGORY_LABEL = {
    person: 'Person', concept: 'Concept', text: 'Text', event: 'Event', institution: 'Institution',
    place: 'Place', object: 'Object', method: 'Method', group: 'Group',
  };

  // ---------- scope helpers ----------
  function examWeeks(exam, finalScope) {
    if (!exam) return [];
    if (exam.id === 'final' && finalScope === 'cumulative' && exam.cumulativeWeeks) return exam.cumulativeWeeks.slice();
    return exam.weeks.slice();
  }
  const inWeeks = (item, weeks) => (item.weeks || [item.week]).some((w) => weeks.includes(w));
  const termsForWeeks = (weeks) => RAW.terms.filter((t) => inWeeks(t, weeks));
  const readingsForWeeks = (weeks) => RAW.readings.filter((r) => weeks.includes(r.week));
  const questionsForWeeks = (weeks) => RAW.questions.filter((q) => weeks.includes(q.week));

  // ---------- PDF deep links ----------
  // Book page -> PDF page using the per-book map: offset (pdf = page + k) or spread (left page = 2*pdf + k)
  function pdfPage(book, page) {
    if (!book || !book.map) return null;
    const p = parseInt(page, 10);
    if (!Number.isFinite(p)) return null;
    return book.map.kind === 'offset' ? p + book.map.k : Math.floor((p - book.map.k) / 2);
  }
  function pdfHref(readingId, pages) {
    const r = readingsById.get(readingId);
    if (!r || !r.book) return null;
    const book = RAW.course.books[r.book];
    if (!book || !book.file) return null;
    const first = String(pages || r.pages || '').split(/[–\-,]/)[0];
    const pp = pdfPage(book, first);
    return `../readings/${encodeURIComponent(book.file)}${pp ? '#page=' + pp : ''}`;
  }

  // ---------- flashcards ----------
  const KIND_ORDER = { id: 0, sig: 1, rev: 2, check: 3, quote: 4 };
  let deckCache = null;
  function deck() {
    if (deckCache) return deckCache;
    const cards = [];
    RAW.terms.forEach((t, order) => {
      const base = { termId: t.id, weeks: t.weeks, importance: t.importance, order };
      cards.push(Object.assign({ id: `id:${t.id}`, kind: 'id' }, base));
      if (t.importance >= 2 && t.significance && t.significance.length) cards.push(Object.assign({ id: `sig:${t.id}`, kind: 'sig' }, base));
      if (t.importance >= 3) cards.push(Object.assign({ id: `rev:${t.id}`, kind: 'rev' }, base));
    });
    RAW.readings.forEach((r, ri) => {
      const g = r.guide || {};
      (g.keyQuotes || []).forEach((q, i) => cards.push({ id: `quote:${r.id}:${i}`, kind: 'quote', readingId: r.id, index: i, weeks: [r.week], importance: 2, order: 10000 + ri * 50 + i }));
      (g.checkYourself || []).forEach((q, i) => cards.push({ id: `check:${r.id}:${i}`, kind: 'check', readingId: r.id, index: i, weeks: [r.week], importance: 2, order: 20000 + ri * 50 + i }));
    });
    deckCache = cards;
    return cards;
  }
  function cardsForWeeks(weeks, types) {
    return deck().filter((c) => (!types || types[c.kind] !== false) && c.weeks.some((w) => weeks.includes(w)));
  }
  /*
   * New-card priority (what to learn first when time is short):
   *   tier 0  ★★★ terms: identification + significance together (a complete exam ID)
   *   tier 1  ★★ terms (identification + significance) and reading-check questions
   *   tier 2  reverse cards and quotations (discrimination and essay evidence)
   *   tier 3  ★ supporting details
   * Within a tier, terms are interleaved across weeks (each week's #1 term, then each week's #2…), so a
   * short sprint still covers every week of the exam.
   */
  function tierOf(c) {
    if (c.kind === 'id' || c.kind === 'sig') return c.importance >= 3 ? 0 : c.importance === 2 ? 1 : 3;
    if (c.kind === 'check') return 1;
    if (c.kind === 'rev' || c.kind === 'quote') return c.importance >= 2 ? 2 : 3;
    return 3;
  }
  // rank[w].get(termId) = position of the term among that week's terms (importance, then centrality)
  let rankByWeek = null;
  function weekRanks() {
    if (rankByWeek) return rankByWeek;
    rankByWeek = new Map();
    const sorted = RAW.terms.slice().sort((a, b) => (b.importance - a.importance) || ((b.centrality || 0) - (a.centrality || 0)));
    for (const t of sorted) for (const w of t.weeks) {
      if (!rankByWeek.has(w)) rankByWeek.set(w, new Map());
      const m = rankByWeek.get(w);
      m.set(t.id, m.size);
    }
    return rankByWeek;
  }
  /** Comparator for new cards within a scope (weeks): tier → rank within its in-scope week → week. */
  function comparePriorityFor(weeks) {
    const ranks = weekRanks();
    const key = (c) => {
      const ws = weeks ? c.weeks.filter((w) => weeks.includes(w)) : c.weeks;
      const use = ws.length ? ws : c.weeks;
      let rank = c.index || 0;
      let week = Math.min(...use);
      if (c.termId) {
        rank = Infinity;
        for (const w of use) { const r = ranks.get(w) && ranks.get(w).get(c.termId); if (r != null && r < rank) { rank = r; week = w; } }
        if (rank === Infinity) rank = 999;
      }
      return [tierOf(c), rank, week, KIND_ORDER[c.kind], c.order];
    };
    return (a, b) => {
      const x = key(a); const y = key(b);
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
      return 0;
    };
  }
  const comparePriority = comparePriorityFor(null);
  // The term a card is about (for quote/check cards: undefined)
  const cardTerm = (card) => (card.termId ? termsById.get(card.termId) : null);

  // ---------- final exam vocab (curated list in content/final-vocab.json) ----------
  // Units keep the authored order; each pick may fold in near-duplicate terms ("also covers").
  const FV = SRC.finalVocab && Array.isArray(SRC.finalVocab.units) ? SRC.finalVocab : null;
  const finalUnits = FV ? FV.units.map((u) => Object.assign({}, u, {
    terms: arr(u.terms).filter((e) => termsById.has(e.id)).map((e) => Object.assign({}, e, { also: arr(e.also).filter((id) => termsById.has(id)) })),
  })).filter((u) => u.terms.length) : [];
  const finalPick = new Map();   // pick id → { unit, entry, index }
  const finalParent = new Map(); // folded-in id → the pick that covers it
  finalUnits.forEach((u) => u.terms.forEach((e) => {
    finalPick.set(e.id, { unit: u, entry: e, index: finalPick.size });
    e.also.forEach((id) => finalParent.set(id, e.id));
  }));
  const finalVocab = finalUnits.length ? {
    title: FV.title || 'Final exam vocab',
    intro: FV.intro || '',
    units: finalUnits,
    termIds: () => [...finalPick.keys()],
    unit: (id) => finalUnits.find((u) => u.id === id) || null,
    pick: (id) => finalPick.get(id) || null,     // is this term one of the picks?
    coveredBy: (id) => finalParent.get(id) || null, // which pick folds this term in?
  } : null;

  H30.catalog = {
    raw: RAW,
    generated: RAW.generated,
    course: RAW.course,
    weeks: RAW.course.weeks,
    exams: RAW.course.exams,
    books: RAW.course.books,
    readings: RAW.readings,
    terms: RAW.terms,
    questions: RAW.questions,
    timeline: RAW.timeline || [],
    themes: RAW.themes || [],
    essays: RAW.essays || [],
    moves: RAW.moves || [],
    finalVocab,
    CATEGORY_LABEL,
    term: (id) => termsById.get(id),
    reading: (id) => readingsById.get(id),
    week: (n) => weeksByNum.get(Number(n)),
    exam: (id) => examsById.get(id),
    theme: (id) => themesById.get(id),
    essay: (id) => essaysById.get(id),
    question: (id) => questionsById.get(id),
    examWeeks,
    termsForWeeks,
    readingsForWeeks,
    questionsForWeeks,
    pdfHref,
    pdfPage,
    deck,
    cardsForWeeks,
    comparePriority,
    comparePriorityFor,
    tierOf,
    cardTerm,
    hasContent: RAW.terms.length > 0 && RAW.course.exams.length > 0,
    hasCard: (id) => { if (!H30.catalog._ids) H30.catalog._ids = new Set(deck().map((c) => c.id)); return H30.catalog._ids.has(id); },
    readingLabel: (r) => (r ? `${r.authorShort || r.author} ${r.pages}` : ''),
    sortTerms: (arr, mode) => {
      const a = arr.slice();
      // Alphabetise by the words themselves: "*Opticks*" files under O and "“Revolution”" under R.
      const key = (t) => U.plain(t.term).replace(/^[\s“”"‘’'(\[]+/, '').toLowerCase();
      if (mode === 'alpha') a.sort((x, y) => key(x).localeCompare(key(y)));
      else if (mode === 'chrono') a.sort(U.by((t) => t.year));
      else a.sort((x, y) => (y.importance - x.importance) || (Math.min(...x.weeks) - Math.min(...y.weeks)) || key(x).localeCompare(key(y)));
      return a;
    },
  };
})(typeof self !== 'undefined' ? self : this);
