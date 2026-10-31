/*
 * util.js — small, dependency-free helpers shared by every part of the app.
 *  - html``  : tagged template that HTML-escapes every interpolated value (XSS-safe by default)
 *  - raw()   : mark a string as trusted HTML (only use on strings produced by html``/md())
 *  - md()    : tiny, safe Markdown subset for content strings (*italic*, **bold**, line breaks)
 *  - dates   : local-day arithmetic used by the scheduler and planner
 *  - normalize(): text normalisation for keyword matching
 * Works in the browser (attaches to window.H30.util) and in Node (module.exports) for tests.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.H30 = root.H30 || {}; root.H30.util = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- HTML templating ----------
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

  class Raw {
    constructor(s) { this.s = String(s); }
    toString() { return this.s; }
  }
  const raw = (s) => (s instanceof Raw ? s : new Raw(s == null ? '' : s));

  function renderValue(v) {
    if (v == null || v === false || v === true) return '';
    if (v instanceof Raw) return v.s;
    if (Array.isArray(v)) return v.map(renderValue).join('');
    return esc(v);
  }
  function html(strings, ...vals) {
    let out = strings[0];
    for (let i = 0; i < vals.length; i++) out += renderValue(vals[i]) + strings[i + 1];
    return new Raw(out);
  }

  // Minimal markdown: escape first, then apply a few inline rules. Never emits raw user HTML.
  function md(text, { block = false } = {}) {
    if (text == null) return raw('');
    let s = esc(text);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
    if (block) {
      s = s.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
    } else {
      s = s.replace(/\n/g, '<br>');
    }
    return raw(s);
  }
  // Strip markdown markers for plain-text contexts (search, aria labels).
  const plain = (text) => String(text == null ? '' : text).replace(/\*\*?|__?/g, '');

  // ---------- Text normalisation (keyword matching / search) ----------
  function normalize(s) {
    return String(s == null ? '' : s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '') // strip accents (Ibn Sīnā -> ibn sina)
      .toLowerCase()
      .replace(/[‘’ʼ`´]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[‐-―]/g, '-')
      .replace(/['’]s\b/g, 's') // possessives: galileo's -> galileos (applied to both sides)
      .replace(/[^a-z0-9\s'-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // ---------- Dates (local time; "study day" rolls over at 4am like Anki) ----------
  const DAY_MS = 86400000;
  const ROLLOVER_HOUR = 4;
  function startOfDay(t) {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  // The "study day" containing t: [today 04:00, tomorrow 04:00)
  function studyDayStart(t) {
    const d = new Date(t);
    if (d.getHours() < ROLLOVER_HOUR) d.setDate(d.getDate() - 1);
    d.setHours(ROLLOVER_HOUR, 0, 0, 0);
    return d.getTime();
  }
  const studyDayEnd = (t) => {
    const d = new Date(studyDayStart(t));
    d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  function dayKey(t) {
    const d = new Date(studyDayStart(t));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function parseLocal(iso) {
    // "2026-11-04" or "2026-11-04T09:00" interpreted in local time
    if (!iso) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[5] ? +m[5] : 0).getTime();
  }
  // Whole calendar days from a to b (local midnight to midnight), e.g. Sat -> Wed = 4
  function calendarDaysBetween(a, b) {
    return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
  }
  function addDays(t, n) {
    const d = new Date(t);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (t, { weekday = true } = {}) => {
    const d = new Date(t);
    return `${weekday ? WD[d.getDay()] + ', ' : ''}${MO[d.getMonth()]} ${d.getDate()}`;
  };
  const fmtTime = (t) => {
    const d = new Date(t);
    let h = d.getHours();
    const ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
  };
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  function fmtInterval(days) {
    if (days < 1 / 24) return `${Math.max(1, Math.round(days * 1440))}m`;
    if (days < 1) return `${Math.round(days * 24)}h`;
    if (days < 30) return `${Math.round(days)}d`;
    if (days < 365) return `${Math.round(days / 30)}mo`;
    return `${(days / 365).toFixed(1)}y`;
  }
  function fmtYear(y) {
    if (y == null) return '';
    return y < 0 ? `${-y} BCE` : y < 1000 ? `${y} CE` : String(y);
  }

  // ---------- Collections ----------
  // Deterministic PRNG (mulberry32) so mock exams / quizzes can be reproduced from a seed.
  function rng(seed) {
    let a = seed >>> 0 || 0x9e3779b9;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const sample = (arr, n, rand = Math.random) => shuffle(arr, rand).slice(0, n);
  const uniq = (arr) => Array.from(new Set(arr));
  const by = (fn, dir = 1) => (a, b) => {
    const x = fn(a); const y = fn(b);
    return x < y ? -dir : x > y ? dir : 0;
  };
  const sum = (arr) => arr.reduce((s, x) => s + x, 0);
  const mean = (arr) => (arr.length ? sum(arr) / arr.length : 0);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const pct = (x) => `${Math.round(x * 100)}%`;
  function debounce(fn, ms) {
    let t;
    return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
  }
  const plural = (n, word, pluralWord) => `${n} ${n === 1 ? word : pluralWord || word + 's'}`;
  const words = (s) => (String(s || '').trim().match(/\S+/g) || []).length;
  // Sentence count that ignores abbreviations like "c." "pp." and initials
  function sentences(s) {
    const t = String(s || '').replace(/\b(c|ca|pp|p|vol|ed|eds|St|Dr|Mr|Mrs|vs|e\.g|i\.e)\./gi, '$1')
      .replace(/\b([A-Z])\./g, '$1');
    return (t.match(/[^.!?]+[.!?]+(\s|$)/g) || []).length + (/[^.!?\s]\s*$/.test(t) ? 1 : 0);
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  return {
    esc, raw, html, md, plain, Raw, normalize,
    DAY_MS, startOfDay, studyDayStart, studyDayEnd, dayKey, parseLocal, calendarDaysBetween, addDays,
    fmtDate, fmtTime, fmtDuration, fmtInterval, fmtYear,
    rng, shuffle, sample, uniq, by, sum, mean, clamp, pct, debounce, plural, words, sentences, uid,
  };
});
