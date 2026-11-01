/*
 * ui.js — shared interface components. Every component returns escaped HTML (via util.html) or
 * manipulates the DOM directly for interactive widgets (modal, toast, timer).
 */
(function (root) {
  'use strict';
  const H30 = (root.H30 = root.H30 || {});
  const U = H30.util;
  const { html, raw } = U;
  const doc = root.document;

  // ---------- icons (24×24, stroke-based, drawn for this app) ----------
  const P = {
    today: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    learn: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
    terms: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>',
    review: '<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
    practice: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.3-2.4 3.8M12 17h.01"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    essay: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    mock: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
    timeline: '<path d="M12 3v18"/><circle cx="12" cy="7" r="2"/><circle cx="12" cy="17" r="2"/><path d="M14 7h6M4 17h6"/>',
    themes: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    progress: '<path d="M4 20V11M10 20V5M16 20v-7M21 20H3"/>',
    settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    method: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    chevR: '<path d="M9 6l6 6-6 6"/>',
    chevL: '<path d="M15 6l-6 6 6 6"/>',
    arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
    shuffle: '<path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.5 0 2.7-1.4 3.8-3M14.2 10c1-1.6 2.3-3 3.8-3h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    play: '<path d="M7 4.5l12.5 7.5L7 19.5z"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    quote: '<path d="M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  };
  function icon(name, { size = 20, label = null, cls = '' } = {}) {
    const a11y = label ? `role="img" aria-label="${U.esc(label)}"` : 'aria-hidden="true" focusable="false"';
    return raw(`<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${P[name] || P.info}</svg>`);
  }

  const stars = (n) => html`<span class="stars" title="${['', 'Supporting detail', 'Important', 'Core term — very likely on the exam'][n] || ''}" aria-label="Priority ${n} of 3">${'★'.repeat(n)}<span class="stars-off">${'★'.repeat(3 - n)}</span></span>`;

  function pageHeader({ kicker, title, sub, actions }) {
    return html`<header class="page-head">
      <div class="page-head-text">
        ${kicker ? html`<p class="kicker">${kicker}</p>` : ''}
        <h1 tabindex="-1">${title}</h1>
        ${sub ? html`<p class="sub">${sub}</p>` : ''}
      </div>
      ${actions ? html`<div class="page-head-actions">${actions}</div>` : ''}
    </header>`;
  }

  function progressBar(value, { label = '', tone = '', showPct = true } = {}) {
    const v = U.clamp(value || 0, 0, 1);
    return html`<div class="pbar ${tone}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}" ${label ? raw(`aria-label="${U.esc(label)}"`) : ''}>
      <div class="pbar-fill" style="width:${(v * 100).toFixed(1)}%"></div>
    </div>${showPct ? '' : ''}`;
  }

  function ring(value, { size = 120, stroke = 11, label = '', sub = '' } = {}) {
    const v = U.clamp(value || 0, 0, 1);
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    return html`<div class="ring" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--primary)" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${(c * v).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>
      <div class="ring-label"><strong>${label}</strong>${sub ? html`<span>${sub}</span>` : ''}</div>
    </div>`;
  }

  /** "By looking at X, we can see that Y, which is significant because Z." with labeled parts. */
  function xyz(sig, { labels = true } = {}) {
    if (!sig) return '';
    const y = String(sig.y || '').replace(/^that\s+/i, '');
    return html`<p class="xyz">${labels ? html`<span class="xyz-tag">X</span>` : ''}By looking at <span class="part-x">${U.md(sig.x)}</span>, ${labels ? html`<span class="xyz-tag">Y</span>` : ''}we can see that <span class="part-y">${U.md(y)}</span>, ${labels ? html`<span class="xyz-tag">Z</span>` : ''}which is significant because <span class="part-z">${U.md(sig.z)}</span>.</p>`;
  }
  const xyzText = (sig) => `By looking at ${U.plain(sig.x)}, we can see that ${U.plain(String(sig.y).replace(/^that\s+/i, ''))}, which is significant because ${U.plain(sig.z)}.`;

  function termLink(t, { cls = 'chip' } = {}) {
    if (!t) return '';
    return html`<a class="${cls}" href="#/terms/${t.id}">${U.md(t.term)}</a>`;
  }
  function pdfLink(readingId, pages, label) {
    if (H30.store && H30.store.state.settings.pdfLinks === false) return '';
    const href = H30.catalog.pdfHref(readingId, pages);
    if (!href) return '';
    return html`<a class="pdf-link" href="${href}" target="_blank" rel="noopener" title="Open the PDF at this page">${icon('file', { size: 15 })}${label || `p. ${pages}`}</a>`;
  }
  function sourceLine(src) {
    const r = H30.catalog.reading(src.reading);
    if (!r) return '';
    if (r.medium === 'audio') return html`<span class="source">${r.authorShort || r.author}, <em>${U.plain(r.shortTitle || r.title)}</em> (radio episode — no page numbers)</span>`;
    return html`<span class="source">${r.authorShort || r.author}, <em>${U.plain(r.shortTitle || r.title)}</em>, p. ${src.pages} ${pdfLink(src.reading, src.pages, 'PDF')}</span>`;
  }

  function emptyState({ iconName = 'info', title, text, action, level = 2 }) {
    const heading = level === 1 ? html`<h1 tabindex="-1">${title}</h1>` : html`<h2>${title}</h2>`;
    return html`<div class="empty">${icon(iconName, { size: 36 })}${heading}${text ? html`<p>${text}</p>` : ''}${action || ''}</div>`;
  }

  // ---------- toast ----------
  function toast(msg, tone = 'info', ms = 3200) {
    const host = doc.getElementById('toasts');
    if (!host) return;
    const el = doc.createElement('div');
    el.className = `toast toast-${tone}`;
    el.setAttribute('role', tone === 'danger' ? 'alert' : 'status');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  }
  H30.toast = toast;

  // ---------- live announcements for screen readers ----------
  function announce(msg) {
    const el = doc.getElementById('sr-live');
    if (!el) return;
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 30);
  }

  // ---------- modal (focus-trapped dialog) ----------
  function modal({ title, body, actions = [{ label: 'Close', value: null, primary: true }], wide = false }) {
    return new Promise((resolve) => {
      const rootEl = doc.getElementById('modal-root');
      const prev = doc.activeElement;
      const wrap = doc.createElement('div');
      wrap.className = 'modal-backdrop';
      wrap.innerHTML = String(html`<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head"><h2 id="modal-title">${title}</h2>
          <button class="icon-btn" data-close aria-label="Close dialog">${icon('x')}</button></div>
        <div class="modal-body">${body}</div>
        <div class="modal-actions">${actions.map((a, i) => html`<button class="btn ${a.primary ? 'btn-primary' : ''} ${a.danger ? 'btn-danger' : ''}" data-i="${i}">${a.label}</button>`)}</div>
      </div>`);
      rootEl.appendChild(wrap);
      wrapTables(wrap);
      const dialog = wrap.querySelector('.modal');
      const focusables = () => Array.from(dialog.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')).filter((e) => !e.disabled);
      const close = (v) => {
        doc.removeEventListener('keydown', onKey, true);
        wrap.remove();
        if (prev && prev.focus) prev.focus();
        resolve(v);
      };
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); }
        if (e.key === 'Tab') {
          const f = focusables();
          if (!f.length) return;
          const first = f[0]; const last = f[f.length - 1];
          if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        e.stopPropagation();
      }
      doc.addEventListener('keydown', onKey, true);
      wrap.addEventListener('click', (e) => {
        if (e.target === wrap || e.target.closest('[data-close]')) return close(null);
        const b = e.target.closest('[data-i]');
        if (b) close(actions[+b.dataset.i].value);
      });
      const primary = dialog.querySelector('.btn-primary') || focusables()[0];
      setTimeout(() => primary && primary.focus(), 20);
    });
  }
  const confirmDialog = (text, { title = 'Are you sure?', ok = 'Confirm', danger = false } = {}) =>
    modal({ title, body: html`<p>${text}</p>`, actions: [{ label: 'Cancel', value: false }, { label: ok, value: true, primary: !danger, danger }] }).then((v) => !!v);

  // ---------- countdown timer ----------
  class Timer {
    constructor(seconds, { onTick, onDone, milestones = [] } = {}) {
      this.total = seconds; this.left = seconds; this.onTick = onTick; this.onDone = onDone;
      this.milestones = milestones; this.running = false; this.id = null; this.last = 0;
      this.extra = 0;   // overtime carried over from a restored draft (seconds)
      this.doneAt = 0;  // when the countdown reached zero; time keeps counting as overtime after that
    }
    start() {
      if (this.running) return this;
      // Milestones already passed (e.g. when resuming a restored draft) should not fire again.
      for (const m of this.milestones) if (this.left <= m.at) m.done = true;
      this.running = true; this.last = Date.now();
      this.id = setInterval(() => this._tick(), 250);
      this._emit();
      return this;
    }
    _tick() {
      const t = Date.now();
      this.left -= (t - this.last) / 1000; this.last = t;
      for (const m of this.milestones) {
        if (!m.done && this.left <= m.at) { m.done = true; announce(m.say); m.toast && toast(m.say, 'info'); }
      }
      if (this.left <= 0) { this.left = 0; this.doneAt = this.doneAt || t; this.stop(); this._emit(); this.onDone && this.onDone(); return; }
      this._emit();
    }
    _emit() { this.onTick && this.onTick(this.left, this.total - this.left); }
    pause() { if (!this.running) return; this._tick(); this.running = false; clearInterval(this.id); }
    resume() { this.start(); }
    stop() { this.running = false; clearInterval(this.id); }
    /** Seconds used so far, including overtime after the countdown ended. */
    get elapsed() { return this.total - this.left + this.extra + (this.doneAt ? (Date.now() - this.doneAt) / 1000 : 0); }
    get overtime() { return this.elapsed > this.total; }
  }
  /** Counts up (for untimed exercises) with the same interface draftBinder uses for timers. */
  // Time on a timed task is capped at 30 minutes past its countdown, so a page left open for hours (or a
  // stopwatch with no countdown) doesn't record hours of "practice".
  const MAX_OVERTIME = 30 * 60;
  const cappedSeconds = (timer) => Math.round(Math.min(timer.elapsed, (timer.total || 0) + MAX_OVERTIME));

  class Stopwatch {
    constructor() { this.total = 0; this.left = 0; this.extra = 0; this.started = Date.now(); }
    get elapsed() { return this.extra + (Date.now() - this.started) / 1000; }
  }

  // ---------- drafts: autosave unsubmitted writing so navigating away never loses it ----------
  /**
   * Binds text fields (by element id) inside `main` to store.state.drafts[key]. Restores a saved draft
   * (and the time already used, if a timer is given), saves on input, and on navigation away.
   * Call .clear() when the work is submitted.
   */
  function draftBinder(main, key, ids, timer, meta) {
    const store = H30.store;
    const el = (id) => main.querySelector('#' + id);
    const fields = () => { const o = {}; ids.forEach((id) => { o[id] = (el(id) || {}).value || ''; }); return o; };
    const hasText = () => ids.some((id) => ((el(id) || {}).value || '').trim());
    const spent = () => (timer ? cappedSeconds(timer) : 0);
    let cleared = false;
    // What this page last saved or restored. The page writes only when its text has changed since then, so
    // an idle tab (left open, hidden or closed) can never overwrite a newer draft from another tab, bring a
    // submitted draft back, or undo a reset.
    let lastText = null;
    let lastT = null; // edit time of the draft this page last saved or restored
    // Deleting is recorded as a timestamped marker (not removal) so other open tabs can't bring it back.
    const tombstone = (s) => { s.drafts = s.drafts || {}; s.drafts[key] = { t: Date.now(), deleted: true }; };
    function save() {
      if (cleared) return;
      const cur = (store.state.drafts || {})[key];
      const mine = !!cur && !cur.deleted && lastT != null && cur.t === lastT; // still the draft this page knows
      const text = JSON.stringify(fields());
      if (text === lastText) {
        // Nothing new typed here: only record the time spent, and only on this page's own draft.
        if (mine && spent() > (cur.elapsed || 0)) store.update((s) => { s.drafts[key] = Object.assign({}, cur, { elapsed: spent() }); });
        return;
      }
      lastText = text;
      if (!hasText()) { if (mine) store.update(tombstone); lastT = null; return; } // erased → gone (never someone else's)
      const t = Date.now();
      store.update((s) => { s.drafts = s.drafts || {}; s.drafts[key] = { t, elapsed: spent(), fields: fields(), meta: meta || null }; });
      lastT = t;
    }
    function clear() { cleared = true; store.update(tombstone); }
    const d = (store.state.drafts || {})[key];
    let restored = null;
    if (d && d.fields && !d.deleted) {
      ids.forEach((id) => { if (el(id) && d.fields[id] != null) el(id).value = d.fields[id]; });
      if (timer && d.elapsed) {
        timer.left = Math.max(0, timer.total - d.elapsed);
        timer.extra = Math.max(0, d.elapsed - timer.total);
      }
      restored = d;
      lastT = d.t;
    }
    lastText = JSON.stringify(fields());
    const deb = U.debounce(save, 500);
    main.addEventListener('input', (e) => { if (ids.includes(e.target.id)) deb(); });
    // Closing or hiding the tab must not lose the last burst of typing (or the time used).
    const flush = () => { save(); store.flush(); };
    const onVis = () => { if (doc.visibilityState === 'hidden') flush(); };
    root.addEventListener('pagehide', flush);
    doc.addEventListener('visibilitychange', onVis);
    function stop() { save(); root.removeEventListener('pagehide', flush); doc.removeEventListener('visibilitychange', onVis); }
    const notice = restored ? html`<div class="callout" style="margin-bottom:1rem" id="draft-note">${icon('info')}<div>Restored your unsaved draft from ${U.fmtDate(restored.t, { weekday: false })}, ${U.fmtTime(restored.t)}.
      <button class="btn btn-sm btn-ghost" id="discard-draft">Discard draft</button></div></div>` : '';
    main.addEventListener('click', (e) => {
      if (!e.target.closest('#discard-draft')) return;
      clear(); // also blocks this binder's save-on-leave, so the draft cannot come back
      ids.forEach((id) => { if (el(id)) el(id).value = ''; });
      H30.router.refresh();
    });
    return { restored, notice, save, clear, stop };
  }

  // ---------- keyboard shortcuts (auto-cleared on navigation) ----------
  let keyMap = null;
  function bindKeys(map) { keyMap = map; return () => { if (keyMap === map) keyMap = null; }; }
  function clearKeys() { keyMap = null; }
  doc && doc.addEventListener('keydown', (e) => {
    if (!keyMap) return;
    const tag = (e.target && e.target.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key === ' ' ? 'Space' : e.key;
    const fn = keyMap[k];
    if (!fn) return;
    if (typing && !(fn.allowInInput)) return;
    // Let Enter/Space activate a focused button or link natively (keyboard users tab to controls).
    const onControl = e.target && e.target.closest && e.target.closest('button, a[href], [role="button"], summary, label');
    if (onControl && (k === 'Space' || k === 'Enter')) return;
    e.preventDefault();
    fn(e);
  });

  /** Segmented control (radio group) */
  function segmented(name, options, value, { label = '' } = {}) {
    return html`<div class="seg" role="radiogroup" ${label ? raw(`aria-label="${U.esc(label)}"`) : ''}>
      ${options.map((o) => html`<label class="seg-opt"><input type="radio" name="${name}" value="${o.value}" ${String(o.value) === String(value) ? raw('checked') : ''}><span>${o.label}</span></label>`)}
    </div>`;
  }

  // Arrays must be joined without separators (String([a, b]) would insert commas).
  /**
   * Wrap each data table in a region that scrolls sideways on its own (never the page) and can be reached
   * and scrolled with the keyboard. Labelled by the nearest heading.
   */
  function wrapTables(el) {
    el.querySelectorAll('table.table').forEach((t) => {
      if (t.parentElement && t.parentElement.classList.contains('table-scroll')) return;
      const box = t.closest('section, .disclosure, .modal, .card');
      const head = box && box.querySelector('h1, h2, h3, summary');
      const w = doc.createElement('div');
      w.className = 'table-scroll';
      w.setAttribute('role', 'region');
      w.setAttribute('tabindex', '0');
      w.setAttribute('aria-label', (head && head.textContent.trim()) || 'Table');
      t.parentNode.insertBefore(w, t);
      w.appendChild(t);
    });
    return el;
  }
  function setHTML(el, content) { el.innerHTML = String(html`${content}`); return wrapTables(el); }

  // Focused or scrolled-to elements must not hide under sticky bars (WCAG 2.4.11): the scroll padding at
  // the top covers the phone top bar plus a page's own sticky bar (e.g. a timer), whatever the text size.
  function syncScrollPadding() {
    const tb = doc.querySelector('.topbar');
    const tbH = tb && getComputedStyle(tb).display !== 'none' ? tb.offsetHeight : 0;
    const sb = doc.querySelector('#main .sticky-bar');
    doc.documentElement.style.scrollPaddingTop = sb ? `${tbH + sb.offsetHeight + 12}px` : '';
  }
  if (root.addEventListener) root.addEventListener('resize', U.debounce(syncScrollPadding, 200));
  const $ = (sel, el = doc) => el.querySelector(sel);
  const $$ = (sel, el = doc) => Array.from(el.querySelectorAll(sel));

  H30.ui = {
    icon, stars, pageHeader, progressBar, ring, xyz, xyzText, termLink, pdfLink, sourceLine, emptyState,
    toast, announce, modal, confirm: confirmDialog, Timer, Stopwatch, cappedSeconds, wrapTables, syncScrollPadding, bindKeys, clearKeys, segmented, setHTML, $, $$, draftBinder,
  };
})(typeof self !== 'undefined' ? self : this);
