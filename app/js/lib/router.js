/*
 * router.js — hash-based router (works from file:// and any static host).
 * Views are functions (main, ctx) => optional cleanup(). ctx = { params, query, path }.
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

  function parse(hash) {
    const h = (hash || '').replace(/^#/, '') || '/today';
    const [path, qs] = h.split('?');
    const query = {};
    new URLSearchParams(qs || '').forEach((v, k) => { query[k] = v; });
    return { path: path || '/today', query };
  }

  function resolve() {
    const { path, query } = parse(root.location.hash);
    for (const r of routes) {
      const m = r.re.exec(path);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, ctx: { params, query, path } };
      }
    }
    return null;
  }

  function render() {
    if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
    H30.ui.clearKeys();
    // Views attach event listeners to <main>; give every view a fresh element so listeners from
    // previously visited views can never pile up or fire on the wrong page.
    const old = root.document.getElementById('main');
    const main = old.cloneNode(false);
    old.replaceWith(main);
    const found = resolve() || { route: routes.find((r) => r.pattern === '/today'), ctx: { params: {}, query: {}, path: '/today' } };
    current = found;
    const { route, ctx } = found;
    main.innerHTML = '';
    main.className = `view view-${route.name || 'page'}`;
    try {
      const ret = route.view(main, ctx);
      if (typeof ret === 'function') cleanup = ret;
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
    if (render.count++ > 0) {
      root.scrollTo(0, 0);
      if (h1 && !main.querySelector('[autofocus]')) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    }
  }
  render.count = 0;

  function go(hash) {
    if (root.location.hash === hash) render(); else root.location.hash = hash;
  }

  H30.router = {
    add,
    go,
    refresh: render,
    start() { root.addEventListener('hashchange', render); render(); },
    get current() { return current; },
    setCleanup(fn) { cleanup = fn; },
  };
})(typeof self !== 'undefined' ? self : this);
