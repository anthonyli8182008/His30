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

  const defaults = () => ({
    version: VERSION,
    created: Date.now(),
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

  function writeNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!persistent) return false;
    try {
      // Keep logs bounded so storage never fills up.
      if (state.log.length > 6000) state.log = state.log.slice(-6000);
      if (state.calib.length > 3000) state.calib = state.calib.slice(-3000);
      root.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.error('Saving failed', e);
      H30.toast && H30.toast('Could not save progress (storage full or blocked). Export a backup in Settings.', 'danger');
      return false;
    }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 250);
    listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } });
  }

  function update(fn) { fn(state); save(); }

  function exportJSON() {
    return JSON.stringify({ app: 'his30-study', exported: new Date().toISOString(), data: state }, null, 1);
  }

  function importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.app === 'his30-study' ? parsed.data : parsed;
    if (!data || typeof data !== 'object' || !data.settings || !data.cards) throw new Error('This file is not a His30 Study backup.');
    state = hydrate(data);
    writeNow();
    listeners.forEach((fn) => fn(state));
    return state;
  }

  function reset() {
    state = defaults();
    writeNow();
    listeners.forEach((fn) => fn(state));
  }

  // Flush pending writes when the tab is hidden/closed (mobile browsers kill tabs aggressively).
  if (root.addEventListener) {
    root.addEventListener('pagehide', writeNow);
    root.document && root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') writeNow(); });
  }

  H30.store = {
    KEY,
    load,
    save,
    flush: writeNow,
    update,
    get state() { return state; },
    get persistent() { return persistent; },
    exportJSON,
    importJSON,
    reset,
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(typeof self !== 'undefined' ? self : this);
