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
    stamps: {},                 // when each hand-edited field last changed: JSON path -> time (see updateAt)
    settings: {
      theme: 'system',          // system | light | dark
      textSize: 'm',            // s | m | l | xl
      motion: 'system',         // system | reduce
      examId: 'auto',           // auto = next upcoming exam
      finalScope: 'cumulative', // new | cumulative (the final covers the whole course)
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
    // Nothing saved yet: tabs opened before the first save must share a generation, or the first save
    // would make the other tab throw away its own unsaved progress.
    if (!saved || typeof saved !== 'object') { base.gen = 'initial'; return base; }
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
      lastSeen = rawText;
    } catch (e) {
      console.warn('Could not read saved progress; starting fresh.', e);
      state = defaults();
    }
    return state;
  }

  /*
   * Several tabs can be open at once (e.g. a term page opened from a flashcard). To never let one tab
   * overwrite another's progress: (1) a tab only writes when it has unsaved changes ("dirty");
   * (2) a clean tab adopts whatever another tab saved; (3) just before writing, a tab reads what is
   * stored now and merges in anything another tab saved since it last looked. Step 3 does not rely on
   * the browser's "storage" event, which can arrive late; hand-edited fields merge by edit time.
   */
  let dirty = false;
  let lastSeen = null; // the stored text this tab last wrote, loaded or took in from another tab

  function writeNow() { return persist(false); }
  /** Write now. force = this tab's state replaces whatever is stored (reset and import only). */
  function persist(force) {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!persistent || !dirty) return false;
    try {
      if (!force) {
        const raw = root.localStorage.getItem(KEY);
        if (raw != null && raw !== lastSeen) {
          let inc = null;
          try { inc = hydrate(JSON.parse(raw)); } catch (e) { inc = null; }
          if (inc && inc.gen !== state.gen) {
            // Another tab reset or imported since: our unsaved edits belong to the replaced data.
            state = inc; lastSeen = raw; dirty = false; notify();
            return false;
          }
          if (inc) { state = merge(state, inc); notify(); }
        }
      }
      // Keep logs bounded so storage never fills up.
      if (state.log.length > 6000) state.log = state.log.slice(-6000);
      if (state.calib.length > 3000) state.calib = state.calib.slice(-3000);
      // Forget deletion markers after two weeks, and edit times for past days' plans (never edited again).
      const cutoff = Date.now() - 14 * 86400000;
      for (const [k, d] of Object.entries(state.drafts || {})) if (d && d.deleted && d.t < cutoff) delete state.drafts[k];
      const oldDay = new Date(cutoff).toISOString().slice(0, 10);
      for (const k of Object.keys(state.stamps || {})) if (k.startsWith('["plan","') && k.slice(9, 19) < oldDay) delete state.stamps[k];
      const text = JSON.stringify(state);
      root.localStorage.setItem(KEY, text);
      lastSeen = text;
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
  // ---- hand-edited fields: per-field edit times ----
  // Settings, grades, reading-guide answers and the day's plan are merged field by field: the tab that
  // edited a field last wins it. Edit times live in state.stamps, keyed by the field's path (as JSON).
  // Arrays are never stamped; they are merged as unions below.
  const pathKey = (path) => JSON.stringify(path);
  const isPlain = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  function getAt(obj, path) {
    let o = obj;
    for (const k of path) { if (!isPlain(o)) return undefined; o = o[k]; }
    return o;
  }
  function setAt(obj, path, val) {
    let o = obj;
    for (const k of path.slice(0, -1)) {
      if (!isPlain(o[k])) { if (val === undefined) return; o[k] = {}; } // nothing to delete
      o = o[k];
    }
    const last = path[path.length - 1];
    if (val === undefined) delete o[last]; else o[last] = val;
  }
  /** Paths of the leaf values (not arrays) that differ between two versions of an object. */
  function changedLeaves(before, after, base, out = []) {
    const b0 = isPlain(before) ? before : {};
    const a0 = isPlain(after) ? after : {};
    for (const k of new Set(Object.keys(b0).concat(Object.keys(a0)))) {
      const b = b0[k];
      const a = a0[k];
      if (Array.isArray(a) || Array.isArray(b)) continue;
      if (isPlain(a) || isPlain(b)) changedLeaves(b, a, base.concat(k), out);
      else if (a !== b) out.push(base.concat(k));
    }
    return out;
  }
  /** Edit the object at `path` (created if missing); every field that changes is stamped with the time. */
  function updateAt(path, fn) {
    if (!isPlain(getAt(state, path))) setAt(state, path, {});
    const target = getAt(state, path);
    const before = JSON.parse(JSON.stringify(target));
    fn(target);
    const t = Date.now();
    state.stamps = state.stamps || {};
    for (const leaf of changedLeaves(before, target, path)) state.stamps[pathKey(leaf)] = t;
    save();
  }

  function merge(cur, inc) {
    // Decide every hand-edited field from the untouched inputs first; apply the winners at the end.
    const cs = cur.stamps || {};
    const is = inc.stamps || {};
    const decided = [];
    for (const k of new Set(Object.keys(cs).concat(Object.keys(is)))) {
      let path;
      try { path = JSON.parse(k); } catch (e) { continue; }
      if (!Array.isArray(path) || !path.length) continue;
      const fromInc = (is[k] || 0) > (cs[k] || 0);
      decided.push([k, path, fromInc ? getAt(inc, path) : getAt(cur, path), Math.max(cs[k] || 0, is[k] || 0)]);
    }
    const out = cur;
    // A card's version is its last review or its last flag ("due now"), whichever is later.
    const ver = (c) => Math.max(c.last || 0, c.updated || 0);
    for (const [id, c] of Object.entries(inc.cards || {})) {
      if (!out.cards[id] || ver(c) > ver(out.cards[id])) out.cards[id] = c;
    }
    out.log = unionBy(out.log, inc.log, (x) => `${x.t}|${x.c}|${x.g}`).sort((a, b) => a.t - b.t);
    out.calib = unionBy(out.calib, inc.calib, (x) => `${x.t}|${x.conf}|${x.ok}`).sort((a, b) => a.t - b.t);
    for (const [id, q] of Object.entries(inc.quiz || {})) {
      const mine = out.quiz[id];
      if (!mine || q.n > mine.n || (q.n === mine.n && (q.last || 0) > (mine.last || 0))) out.quiz[id] = q;
    }
    // Attempts: one per time stamp. When both tabs have one, the later edit wins, and a scored copy beats
    // an unscored one, so a score saved in one tab is never reverted by the other tab's older copy.
    const newer = (a, b) => (b.updated || 0) > (a.updated || 0) || ((b.updated || 0) === (a.updated || 0) && b.score != null && a.score == null);
    for (const field of ['idgym', 'essays']) {
      for (const [id, list] of Object.entries(inc[field] || {})) {
        const byT = new Map((out[field][id] || []).map((x) => [`${x.t}`, x]));
        for (const x of list || []) { const k = `${x.t}`; const m = byT.get(k); if (!m || newer(m, x)) byT.set(k, x); }
        out[field][id] = Array.from(byT.values()).sort((a, b) => a.t - b.t);
      }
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
    for (const [k, v] of Object.entries(inc.drafts || {})) if (!out.drafts[k] || (v.t || 0) > (out.drafts[k].t || 0)) out.drafts[k] = v;
    out.flags = Object.assign({}, inc.flags, out.flags);
    out.lastBackup = Math.max(out.lastBackup || 0, inc.lastBackup || 0);
    out.stamps = {};
    for (const [k, path, val, t] of decided) { setAt(out, path, val); out.stamps[k] = t; }
    return out;
  }

  function onStorage(e) {
    if (e.key !== KEY || e.storageArea !== root.localStorage) return;
    // Read what is stored now: an event can arrive late, after newer writes (including our own).
    const raw = root.localStorage.getItem(KEY);
    if (raw == null) { if (!dirty) { state = defaults(); lastSeen = null; notify(); } return; } // storage cleared
    if (raw === lastSeen) return;
    let incoming;
    try { incoming = hydrate(JSON.parse(raw)); } catch (err) { return; }
    lastSeen = raw;
    if (incoming.gen !== state.gen) {
      // Another tab reset or imported: its data replaces ours outright (merging would resurrect it).
      clearTimeout(saveTimer); dirty = false; state = incoming; notify(); return;
    }
    if (dirty) { state = merge(state, incoming); save(); } else { state = incoming; notify(); }
  }

  function update(fn) { fn(state); save(); }
  /** Change settings / grades: each changed field is stamped, so two tabs' edits combine field by field. */
  const updateSettings = (fn) => updateAt(['settings'], fn);
  const updateGrades = (fn) => updateAt(['grades'], fn);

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
    persist(true);
    notify();
    return state;
  }

  function reset() {
    state = defaults();
    dirty = true;
    persist(true);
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
    updateAt,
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
