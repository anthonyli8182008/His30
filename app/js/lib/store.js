/*
 * store.js — all student data lives here, on the student's own device (localStorage).
 * No accounts, no server. Students can export/import a JSON backup (Settings) to move devices.
 * If localStorage is unavailable (private mode, blocked storage) the app still works in memory and
 * shows a warning that progress will not be kept.
 */
(function (root) {
  'use strict';
  const H30 = (root.H30 = root.H30 || {});
  const KEY = 'his30.study.v1';
  const VERSION = 1;

  const newGen = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const defaults = () => ({
    version: VERSION,
    gen: newGen(),              // "generation": changes on reset/import so other tabs replace, not merge
    created: Date.now(),
    settingsUpdated: 0,         // when settings were last changed (newest wins across tabs)
    gradesUpdated: 0,
    settings: {
      theme: 'system',          // system | light | dark
      textSize: 'm',            // s | m | l | xl
      motion: 'system',         // system | reduce
      examId: 'auto',           // auto = next upcoming exam
      finalScope: 'new',        // new | cumulative
      examDates: {},            // overrides, e.g. { final: '2026-12-14T08:00' }
      dailyMinutes: 60,
      newPerSession: 20,
      retention: 0.9,
      cardTypes: { id: true, sig: true, rev: true, quote: true, check: true },
      typeAnswers: true,        // show the optional answer box on flashcards
      hideTermAnswers: true,    // term pages: try to recall before the answer is shown
      pdfLinks: true,
    },
    cards: {},                  // cardId -> FSRS state
    log: [],                    // [{t, c: cardId, g, ms}] recent reviews (capped)
    quiz: {},                   // questionId -> {n, ok, last, conf}
    calib: [],                  // [{t, conf: 1..3, ok: bool}] (capped)
    idgym: {},                  // termId -> [{t, level, score, max, sec, words, cov, text}]
    essays: {},                 // promptId -> [{t, kind, plan, text, score, max, sec}]
    mocks: [],                  // full mock exams
    readings: {},               // readingId -> {pre: {i: text}, checks: {i: bool}, dumps: [{t, text, ratio}]}
    plan: {},                   // dayKey -> {intention, done: {taskIdx: true}}
    activity: {},               // dayKey -> {reviews, minutes}
    grades: { reading: null, participation: null, mt1: null, mt2: null, final: null },
    drafts: {},                 // autosaved unsubmitted writing: key -> {t, elapsed, fields, meta} or {t, deleted}
    flags: {},                  // one-off UI flags (welcome seen, etc.)
    lastBackup: 0,
  });

  let state = defaults();
  let persistent = true;
  let saveTimer = null;
  const listeners = new Set();

  function storageAvailable() {
    try {
      const k = '__his30_probe__';
      root.localStorage.setItem(k, '1');
      root.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  // Deep-merge saved data onto defaults so new settings keys appear after updates.
  function hydrate(saved) {
    const base = defaults();
    if (!saved || typeof saved !== 'object') return base;
    const out = Object.assign(base, saved);
    out.settings = Object.assign(defaults().settings, saved.settings || {});
    out.settings.cardTypes = Object.assign(defaults().settings.cardTypes, (saved.settings || {}).cardTypes || {});
    out.grades = Object.assign(defaults().grades, saved.grades || {});
    out.version = VERSION;
    if (!saved.gen) out.gen = 'legacy'; // same value in every tab, so legacy data still merges
    return out;
  }

  function load() {
    persistent = storageAvailable();
    if (!persistent) { state = defaults(); return state; }
    try {
      const rawText = root.localStorage.getItem(KEY);
      state = hydrate(rawText ? JSON.parse(rawText) : null);
    } catch (e) {
      console.warn('Could not read saved progress; starting fresh.', e);
      state = defaults();
    }
    return state;
  }

  /*
   * Several tabs can be open at once (e.g. a term page opened from a flashcard). To never let one tab
   * overwrite another's progress: (1) a tab only writes when it has unsaved changes ("dirty");
   * (2) a clean tab adopts whatever another tab saved; (3) if both have unsaved changes, the other
   * tab's data is merged into ours before we write.
   */
  let dirty = false;

  function writeNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!persistent || !dirty) return false;
    try {
      // Keep logs bounded so storage never fills up.
      if (state.log.length > 6000) state.log = state.log.slice(-6000);
      if (state.calib.length > 3000) state.calib = state.calib.slice(-3000);
      // Forget deletion markers after two weeks.
      const cutoff = Date.now() - 14 * 86400000;
      for (const [k, d] of Object.entries(state.drafts || {})) if (d && d.deleted && d.t < cutoff) delete state.drafts[k];
      root.localStorage.setItem(KEY, JSON.stringify(state));
      dirty = false;
      return true;
    } catch (e) {
      console.error('Saving failed', e);
      H30.toast && H30.toast('Could not save progress (storage full or blocked). Export a backup in Settings.', 'danger');
      return false;
    }
  }

  function notify() { listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } }); }

  function save() {
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 250);
    notify();
  }

  // ---- merging another tab's saved state into ours (used only when both have unsaved changes) ----
  const unionBy = (a, b, key) => {
    const seen = new Map();
    for (const x of (a || []).concat(b || [])) if (x && !seen.has(key(x))) seen.set(key(x), x);
    return Array.from(seen.values());
  };
  function merge(cur, inc) {
    const out = cur;
    for (const [id, c] of Object.entries(inc.cards || {})) {
      if (!out.cards[id] || (c.last || 0) > (out.cards[id].last || 0)) out.cards[id] = c;
    }
    out.log = unionBy(out.log, inc.log, (x) => `${x.t}|${x.c}|${x.g}`).sort((a, b) => a.t - b.t);
    out.calib = unionBy(out.calib, inc.calib, (x) => `${x.t}|${x.conf}|${x.ok}`).sort((a, b) => a.t - b.t);
    for (const [id, q] of Object.entries(inc.quiz || {})) {
      const mine = out.quiz[id];
      if (!mine || q.n > mine.n || (q.n === mine.n && (q.last || 0) > (mine.last || 0))) out.quiz[id] = q;
    }
    for (const field of ['idgym', 'essays']) {
      for (const [id, list] of Object.entries(inc[field] || {})) out[field][id] = unionBy(out[field][id], list, (x) => `${x.t}`).sort((a, b) => a.t - b.t);
    }
    const mocks = new Map(out.mocks.map((m) => [m.id, m]));
    for (const m of inc.mocks || []) {
      const mine = mocks.get(m.id);
      if (!mine || (m.updated || m.startedAt || 0) > (mine.updated || mine.startedAt || 0)) mocks.set(m.id, m);
    }
    out.mocks = Array.from(mocks.values()).sort((a, b) => a.startedAt - b.startedAt);
    for (const [id, r] of Object.entries(inc.readings || {})) {
      const mine = out.readings[id] || {};
      out.readings[id] = Object.assign({}, r, mine, {
        pre: Object.assign({}, r.pre, mine.pre),
        checks: Object.assign({}, r.checks, mine.checks),
        dumps: unionBy(mine.dumps, r.dumps, (x) => `${x.t}`),
      });
    }
    for (const [k, d] of Object.entries(inc.plan || {})) {
      const mine = out.plan[k] || {};
      out.plan[k] = { intention: mine.intention || d.intention, done: Object.assign({}, d.done, mine.done) };
    }
    for (const [k, a] of Object.entries(inc.activity || {})) {
      const mine = out.activity[k] || { reviews: 0, minutes: 0 };
      out.activity[k] = { reviews: Math.max(mine.reviews || 0, a.reviews || 0), minutes: Math.max(mine.minutes || 0, a.minutes || 0) };
    }
    if ((inc.settingsUpdated || 0) > (out.settingsUpdated || 0)) { out.settings = inc.settings; out.settingsUpdated = inc.settingsUpdated; }
    if ((inc.gradesUpdated || 0) > (out.gradesUpdated || 0)) { out.grades = inc.grades; out.gradesUpdated = inc.gradesUpdated; }
    for (const [k, v] of Object.entries(inc.drafts || {})) if (!out.drafts[k] || (v.t || 0) > (out.drafts[k].t || 0)) out.drafts[k] = v;
    out.flags = Object.assign({}, inc.flags, out.flags);
    out.lastBackup = Math.max(out.lastBackup || 0, inc.lastBackup || 0);
    return out;
  }

  function onStorage(e) {
    if (e.key !== KEY || e.storageArea !== root.localStorage) return;
    if (e.newValue == null) { if (!dirty) { state = defaults(); notify(); } return; } // reset in another tab
    let incoming;
    try { incoming = hydrate(JSON.parse(e.newValue)); } catch (err) { return; }
    if (incoming.gen !== state.gen) {
      // Another tab reset or imported: its data replaces ours outright (merging would resurrect it).
      clearTimeout(saveTimer); dirty = false; state = incoming; notify(); return;
    }
    if (dirty) { state = merge(state, incoming); save(); } else { state = incoming; notify(); }
  }

  function update(fn) { fn(state); save(); }
  /** Change settings (stamped so the newest settings win when two tabs both changed something). */
  function updateSettings(fn) { fn(state.settings); state.settingsUpdated = Date.now(); save(); }
  function updateGrades(fn) { fn(state.grades); state.gradesUpdated = Date.now(); save(); }

  function exportJSON() {
    return JSON.stringify({ app: 'his30-study', exported: new Date().toISOString(), data: state }, null, 1);
  }

  function importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.app === 'his30-study' ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || !data.settings || !data.cards) throw new Error('This file is not a His30 Study backup.');
    state = hydrate(data);
    state.gen = newGen();
    dirty = true;
    writeNow();
    notify();
    return state;
  }

  function reset() {
    state = defaults();
    dirty = true;
    writeNow();
    notify();
  }

  // Flush pending writes when the tab is hidden/closed (mobile browsers kill tabs aggressively).
  // writeNow() is a no-op unless this tab has unsaved changes, so a stale tab can't clobber newer data.
  if (root.addEventListener) {
    root.addEventListener('pagehide', writeNow);
    root.addEventListener('storage', onStorage);
    root.document && root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') writeNow(); });
  }

  H30.store = {
    KEY,
    load,
    save,
    flush: writeNow,
    update,
    updateSettings,
    updateGrades,
    get state() { return state; },
    get dirty() { return dirty; },
    merge,
    get persistent() { return persistent; },
    exportJSON,
    importJSON,
    reset,
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(typeof self !== 'undefined' ? self : this);
