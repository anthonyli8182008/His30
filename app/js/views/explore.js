/*
 * Explore — timeline (+ chronology game), themes (cross-week evidence banks for essays), search.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  const ERAS = [
    { to: -323, label: 'Archaic & Classical Greece' },
    { to: -31, label: 'Hellenistic world' },
    { to: 500, label: 'Rome & late antiquity' },
    { to: 1000, label: 'Early Middle Ages & the Islamic world' },
    { to: 1400, label: 'High & late Middle Ages' },
    { to: 1542, label: 'Renaissance' },
    { to: 1700, label: 'The Scientific Revolution' },
    { to: 1800, label: 'Enlightenment' },
    { to: 99999, label: 'Modern scholarship' },
  ];
  const eraOf = (y) => ERAS.find((e) => y <= e.to).label;

  // ---------- Timeline ----------
  V.timeline = function (main, { query }) {
    if (query.game) return game(main, query);
    const scope = query.scope || 'exam';
    const weeks = scope === 'all' ? null : S.scopeWeeks();
    const events = C.timeline.filter((e) => !weeks || weeks.includes(e.week));
    let lastEra = null;
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Timeline', sub: 'Every dated event from the readings. Dates anchor the “when” of an identification — and chronology is often what makes a Y surprising.',
        actions: html`<a class="btn btn-primary" href="#/timeline?game=1">${ui.icon('shuffle')} Chronology challenge</a>` })}
      <div class="filters">${ui.segmented('tscope', [{ value: 'exam', label: `${S.activeExam().name}` }, { value: 'all', label: 'Whole course' }], scope, { label: 'Timeline scope' })}</div>
      <div class="tl">${events.map((e) => {
        const era = eraOf(e.year);
        const head = era !== lastEra ? html`<div class="tl-era">${era}</div>` : '';
        lastEra = era;
        const t = e.termId && C.term(e.termId);
        const r = C.reading(e.reading);
        return html`${head}<div class="tl-item"><div class="tl-date">${e.date}</div>
          <div class="tl-event">${U.md(e.event)}</div>
          <div class="small muted">${t ? html`<a href="#/terms/${t.id}">${U.md(t.term)}</a> · ` : ''}Week ${e.week} · ${r ? r.authorShort : ''}${r && r.medium !== 'audio' && e.pages ? html`, p. ${e.pages}` : ''}</div></div>`;
      })}</div>
      ${events.length ? '' : ui.emptyState({ title: 'No dated events in this scope yet' })}
    `);
    // Filter in place: new address, same page, focus stays on the radio (arrow keys move through the
    // options without throwing the student back to the page heading — WCAG 3.2.2).
    main.addEventListener('change', (e) => {
      if (e.target.name !== 'tscope') return;
      const value = e.target.value;
      H30.router.setHash(`#/timeline${value === 'all' ? '?scope=all' : ''}`);
      H30.router.refresh({ keepFocus: true });
      const radio = main.ownerDocument.querySelector(`#main input[name="tscope"][value="${value}"]`);
      if (radio) radio.focus();
    });
  };

  function game(main, query) {
    const scope = query.scope || 'exam';
    const weeks = scope === 'all' ? null : S.scopeWeeks();
    const pool = C.timeline.filter((e) => !weeks || weeks.includes(e.week));
    const rand = U.rng(Date.now() % 1e9);
    let items = [];
    for (let tries = 0; tries < 60 && items.length < 5; tries++) {
      items = [];
      for (const e of U.shuffle(pool, rand)) {
        if (items.every((x) => Math.abs(x.year - e.year) >= 2 && x.event !== e.event)) items.push(e);
        if (items.length === 5) break;
      }
    }
    if (items.length < 3) { ui.setHTML(main, ui.emptyState({ title: 'Not enough dated events in this scope', action: html`<a class="btn" href="#/timeline?game=1&scope=all">Use the whole course</a>` })); return; }
    let order = U.shuffle(items, rand);
    let checked = false;
    function render() {
      ui.setHTML(main, html`
        ${ui.pageHeader({ kicker: 'Chronology challenge', title: 'Put these in order', sub: 'Earliest at the top. Drag, or use the arrow buttons.' })}
        <ol class="order-list" id="ol">${order.map((e, k) => html`<li class="order-item ${checked ? (e === items.slice().sort((a, b) => a.year - b.year)[k] ? 'ok' : 'no') : ''}" draggable="${checked ? 'false' : 'true'}" data-k="${k}">
          <span class="badge">${k + 1}</span><span class="oi-text">${U.md(e.event)}${checked ? html` <strong class="tl-date">(${e.date})</strong>` : ''}</span>
          ${checked ? '' : html`<button class="icon-btn" data-up="${k}" aria-label="Move up" ${k === 0 ? U.raw('disabled') : ''}>${ui.icon('arrowUp')}</button>
          <button class="icon-btn" data-down="${k}" aria-label="Move down" ${k === order.length - 1 ? U.raw('disabled') : ''}>${ui.icon('arrowDown')}</button>`}</li>`)}</ol>
        <div class="btn-row">${checked ? html`<a class="btn btn-primary" href="#/timeline?game=1&r=${Date.now()}${scope === 'all' ? '&scope=all' : ''}">New round</a>` : html`<button class="btn btn-primary" id="check">${ui.icon('check')} Check order</button>`}
          <a class="btn" href="#/timeline">Full timeline</a></div>
        <div id="gres" aria-live="polite"></div>
      `);
    }
    render();
    main.addEventListener('click', (e) => {
      const up = e.target.closest('[data-up]'); const dn = e.target.closest('[data-down]');
      if (up || dn) {
        const k = +(up ? up.dataset.up : dn.dataset.down); const j = up ? k - 1 : k + 1;
        [order[k], order[j]] = [order[j], order[k]];
        render();
        // Keep focus on the moved item: the same arrow if it can still move, otherwise the other one
        // (a disabled button can't take focus, which would drop keyboard users back to the page top).
        const same = main.querySelector(`[data-${up ? 'up' : 'down'}="${j}"]`);
        const other = main.querySelector(`[data-${up ? 'down' : 'up'}="${j}"]`);
        const btn = same && !same.disabled ? same : other;
        if (btn) btn.focus();
        ui.announce(`Moved to position ${j + 1} of ${order.length}.`);
      }
      if (e.target.closest('#check')) {
        checked = true;
        const correct = items.slice().sort((a, b) => a.year - b.year);
        const right = order.filter((x, k) => x === correct[k]).length;
        render();
        ui.setHTML(main.querySelector('#gres'), html`<div class="callout ${right === order.length ? 'good' : 'warn'}" style="margin-top:1rem" tabindex="-1" id="gres-box">${ui.icon(right === order.length ? 'check' : 'info')}<div><strong>${right} of ${order.length} in the right position.</strong>
          <ol class="mb0">${correct.map((x) => html`<li><strong>${x.date}</strong> — ${U.md(x.event)}</li>`)}</ol></div></div>`);
        main.querySelector('#gres-box').focus(); // the Check button is gone; land on the result
      }
    });
    // Drag and drop (pointer users); arrow buttons remain for keyboard/touch (WCAG 2.5.7).
    let dragK = null;
    main.addEventListener('dragstart', (e) => { const li = e.target.closest('[data-k]'); if (li) { dragK = +li.dataset.k; li.classList.add('dragging'); } });
    main.addEventListener('dragover', (e) => { if (dragK != null) e.preventDefault(); });
    main.addEventListener('drop', (e) => {
      const li = e.target.closest('[data-k]');
      if (li == null || dragK == null) return;
      e.preventDefault();
      const to = +li.dataset.k;
      const [m] = order.splice(dragK, 1); order.splice(to, 0, m);
      dragK = null; render();
    });
    main.addEventListener('dragend', () => { dragK = null; });
  }

  // ---------- Themes ----------
  V.themes = function (main) {
    const exam = S.activeExam();
    const scope = S.scopeWeeks(exam);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Themes', sub: 'The big questions the course keeps returning to. Essays reward connecting evidence across weeks; Z statements reward connecting a term to one of these questions.' })}
      <div class="grid">${C.themes.map((th) => {
        const n = C.terms.filter((t) => (t.themes || []).includes(th.id)).length;
        const ns = C.terms.filter((t) => (t.themes || []).includes(th.id) && t.weeks.some((w) => scope.includes(w))).length;
        return html`<a class="card" href="#/themes/${th.id}"><h3>${th.title}</h3><p class="small muted">${th.question}</p><span class="small">${ns} terms for ${exam.short || exam.name} · ${n} overall →</span></a>`;
      })}</div>
    `);
  };

  V.theme = function (main, { params }) {
    const th = C.theme(params.id);
    if (!th) { ui.setHTML(main, ui.emptyState({ title: 'Theme not found', level: 1, action: html`<a class="btn" href="#/themes">All themes</a>` })); return; }
    const terms = C.terms.filter((t) => (t.themes || []).includes(th.id));
    const weeks = U.uniq(terms.flatMap((t) => t.weeks)).sort((a, b) => a - b);
    const essays = C.essays.filter((e) => (e.themes || []).includes(th.id));
    function connectPair() {
      const byWeek = weeks.map((w) => terms.filter((t) => t.weeks.includes(w) && t.importance >= 2)).filter((a) => a.length);
      if (byWeek.length < 2) return null;
      const [a, b] = U.sample(byWeek, 2);
      return [U.sample(a, 1)[0], U.sample(b, 1)[0]];
    }
    const pair = connectPair();
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: 'Theme', title: th.title, sub: th.question })}
      <section class="card"><p class="prose mb0" style="max-width:none">${U.md(th.description)}</p></section>
      ${pair ? html`<section class="card" style="margin-top:1rem"><h2>Make a connection</h2>
        <p>How do <a href="#/terms/${pair[0].id}">${U.md(pair[0].term)}</a> (week ${pair[0].weeks[0]}) and <a href="#/terms/${pair[1].id}">${U.md(pair[1].term)}</a> (week ${pair[1].weeks[0]}) each help answer: <em>${th.question}</em></p>
        <textarea rows="4" aria-label="Your connection" placeholder="Both show that… / Unlike…, …"></textarea>
        <div class="btn-row" style="margin-top:.6rem"><a class="btn" href="#/themes/${th.id}?r=${Date.now()}">Another pair</a></div>
        <p class="small muted mt1 mb0">Explaining how two pieces of evidence relate is exactly what an essay body paragraph does.</p></section>` : ''}
      ${essays.length ? html`<section class="card" style="margin-top:1rem"><h2>Essay prompts on this theme</h2><ul>${essays.map((e) => html`<li><a href="#/essays/${e.id}">${U.md(e.title)}</a> <span class="small muted">(${C.exam(e.exam).name})</span></li>`)}</ul></section>` : ''}
      <h2 class="section-title">Evidence across the course</h2>
      ${weeks.map((w) => { const wk = C.week(w); const list = C.sortTerms(terms.filter((t) => t.weeks.includes(w))); return html`
        <details class="disclosure" ${S.scopeWeeks().includes(w) ? U.raw('open') : ''}><summary>Week ${w} · ${wk ? wk.title : ''} <span class="small muted" style="font-weight:500">(${list.length})</span></summary>
          <div class="disclosure-body"><ul>${list.map((t) => html`<li><a href="#/terms/${t.id}"><strong>${U.md(t.term)}</strong></a> ${ui.stars(t.importance)} — <span class="small">${U.md(t.identification)}</span></li>`)}</ul></div></details>`; })}
    `);
  };

  // ---------- Search ----------
  V.search = function (main, { query }) {
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Search' })}
      <div class="search-input">${ui.icon('search')}<input type="search" id="sq" value="${query.q || ''}" placeholder="People, works, ideas, dates — e.g. “Medici”, “1543”, “handmaiden”" aria-label="Search everything" autofocus></div>
      <div class="search-results" id="sres" aria-live="polite"></div>
    `);
    const input = main.querySelector('#sq');
    const out = main.querySelector('#sres');
    const index = [].concat(
      C.terms.map((t) => ({ kind: 'Term', title: U.plain(t.term), sub: U.plain(t.identification), href: `#/terms/${t.id}`, hay: U.normalize([t.term, ...(t.aka || []), t.when, t.identification, ...(t.keyFacts || [])].join(' ')), name: U.normalize([t.term, ...(t.aka || [])].join(' ')), w: t.importance })),
      C.readings.map((r) => ({ kind: `Reading · Week ${r.week}`, title: `${r.authorShort}: ${U.plain(r.shortTitle)}`, sub: U.plain(r.guide.oneLiner), href: `#/learn/${r.id}`, hay: U.normalize([r.author, r.title, r.chapter, r.guide.oneLiner, r.guide.thesis].join(' ')), name: U.normalize(r.author + ' ' + r.title), w: 3 })),
      C.themes.map((th) => ({ kind: 'Theme', title: th.title, sub: th.question, href: `#/themes/${th.id}`, hay: U.normalize([th.title, th.question, th.description].join(' ')), name: U.normalize(th.title), w: 2 })),
      C.essays.map((e) => ({ kind: 'Essay prompt', title: U.plain(e.title), sub: U.plain(e.prompt), href: `#/essays/${e.id}`, hay: U.normalize([e.title, e.prompt].join(' ')), name: U.normalize(e.title), w: 2 })),
    );
    function run() {
      const q = U.normalize(input.value);
      history.replaceState(null, '', `#/search${q ? '?q=' + encodeURIComponent(input.value) : ''}`);
      if (q.length < 2) { ui.setHTML(out, html`<p class="muted">Type at least two characters.</p>`); return; }
      const words = q.split(' ');
      const hits = index.map((it) => {
        if (!words.every((w) => it.hay.includes(w))) return null;
        const score = (it.name.includes(q) ? 10 : 0) + (it.name.startsWith(q) ? 5 : 0) + it.w;
        return { it, score };
      }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 40);
      // Highlight on the raw text, escaping each piece separately (never split an HTML entity).
      const mark = (s) => {
        const q = input.value.trim();
        if (q.length < 2) return U.esc(s);
        const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
        let out2 = ''; let last = 0; let m;
        while ((m = re.exec(s)) && m[0]) { out2 += U.esc(s.slice(last, m.index)) + '<mark>' + U.esc(m[0]) + '</mark>'; last = m.index + m[0].length; }
        return U.raw(out2 + U.esc(s.slice(last)));
      };
      ui.setHTML(out, hits.length ? hits.map(({ it }) => html`<a href="${it.href}"><div class="kind">${it.kind}</div><strong>${mark(it.title)}</strong><div class="small muted">${mark(it.sub.slice(0, 180))}${it.sub.length > 180 ? '…' : ''}</div></a>`)
        : html`<p class="muted break-any">No results for “${input.value}”.</p>`);
    }
    input.addEventListener('input', U.debounce(run, 120));
    run();
    setTimeout(() => input.focus(), 30);
  };
})(typeof self !== 'undefined' ? self : this);
