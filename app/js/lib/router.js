/*
 * router.js — hash-based router (works from file:// and any static host).
 * Views are functions (main, ctx) => optional cleanup(). ctx = { params, query, path }.
 * Only hashes that start with "#/" are routes; others (e.g. the skip link's "#main") are left to the
 * browser so in-page anchors never navigate away from — and discard — the current view.
 */
(function (root) {
  'use strict';
  const H30 = (root.H30 = root.H30 || {});
  const routes = [];
  let cleanup = null;
  let current = null;

  function compile(pattern) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/\/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    return { re, keys };
  }
  function add(pattern, view, meta = {}) { routes.push(Object.assign({ pattern, view }, compile(pattern), meta)); }

  const isRoute = (hash) => !hash || hash === '#' || hash.startsWith('#/');
  const safeDecode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };

  function parse(hash) {
    const h = (hash || '').replace(/^#/, '') || '/today';
    const [path, qs] = h.split('?');
    const query = {};
    try { new URLSearchParams(qs || '').forEach((v, k) => { query[k] = v; }); } catch (e) { /* ignore malformed query */ }
    return { path: path || '/today', query };
  }

  function resolve() {
    const { path, query } = parse(root.location.hash);
    for (const r of routes) {
      const m = r.re.exec(path);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = safeDecode(m[i + 1]); });
        return { route: r, ctx: { params, query, path } };
      }
    }
    return null;
  }

  let renderSeq = 0;
  function render(opts) {
    const seq = ++renderSeq;
    if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
    H30.ui.clearKeys();
    H30.busy = false; // views in the middle of a session (cards, quiz, timed writing) set this again
    // Views attach event listeners to <main>; give every view a fresh element so listeners from
    // previously visited views can never pile up or fire on the wrong page.
    const old = root.document.getElementById('main');
    const main = old.cloneNode(false);
    old.replaceWith(main);
    let found;
    try { found = resolve(); } catch (e) { console.error(e); found = null; }
    found = found || { route: routes.find((r) => r.pattern === '/today'), ctx: { params: {}, query: {}, path: '/today' } };
    current = found;
    const { route, ctx } = found;
    main.innerHTML = '';
    main.className = `view view-${route.name || 'page'}`;
    try {
      const ret = route.view(main, ctx);
      // A view that redirected (router.replace) has already been replaced by a complete render: leave it be.
      if (seq !== renderSeq) return;
      if (typeof ret === 'function') cleanup = ret;
      H30.ui.syncScrollPadding();
    } catch (e) {
      console.error(e);
      main.innerHTML = `<div class="empty"><h1>Something went wrong</h1><p>${H30.util.esc(e.message)}</p><p><a class="btn" href="#/today">Back to Today</a></p></div>`;
    }
    // Navigation state + document title
    const section = route.section || route.name;
    root.document.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === section;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const h1 = main.querySelector('h1');
    root.document.title = (h1 ? h1.textContent.trim() + ' · ' : '') + 'His30 Study';
    // Move focus to the new page heading for keyboard and screen-reader users (not on first load).
    if (render.count++ > 0 && !(opts && opts.keepFocus)) {
      root.scrollTo(0, 0);
      if (h1 && !main.querySelector('[autofocus]')) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    }
  }
  render.count = 0;

  function onHashChange() { if (isRoute(root.location.hash)) render(); }

  function go(hash) {
    if (root.location.hash === hash) render(); else root.location.hash = hash;
  }
  /**
   * Give the page now on screen a new address without re-rendering or adding a history entry — e.g. a
   * submitted answer's own URL, so a reload, Back/Forward or an exam switch comes back to that answer.
   */
  function setHash(hash) {
    if (root.location.hash !== hash) root.history.replaceState(null, '', hash);
  }
  /** Navigate without adding a history entry (for redirects, so Back never loops into them). */
  function replace(hash) {
    if (root.location.hash !== hash) root.history.replaceState(null, '', hash);
    render();
  }

  // A link to the page you are already on (e.g. "End session", "Quit quiz", "Another round") would not
  // fire hashchange; re-render explicitly so such links always do something.
  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (!a || a.target === '_blank') return;
    if (a.getAttribute('href') === root.location.hash) { e.preventDefault(); render(); }
  }

  H30.router = {
    add,
    go,
    replace,
    setHash,
    refresh: render,
    start() {
      root.addEventListener('hashchange', onHashChange);
      root.document.addEventListener('click', onClick);
      render();
    },
    get current() { return current; },
    setCleanup(fn) { cleanup = fn; },
  };
})(typeof self !== 'undefined' ? self : this);
