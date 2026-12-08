/*
 * ID terms — the term bank (filterable list) and the term page.
 * Retrieval first: by default the identification and significance stay hidden until the student
 * tries to recall them (Settings → "Hide answers on term pages" turns this into reference mode).
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  function scopeTerms(scope) {
    if (scope === 'all') return C.terms.slice();
    if (scope && scope.startsWith('week:')) return C.termsForWeeks([+scope.slice(5)]);
    return S.scopeTerms();
  }

  V.terms = function (main, { query }) {
    const exam = S.activeExam();
    const f = {
      q: query.q || '', scope: query.scope || 'exam', cat: query.cat || '', imp: query.imp || '',
      sort: query.sort || 'priority', show: query.show === '1',
    };
    const weekOpts = C.weeks.filter((w) => w.readings.length);

    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'ID terms', sub: html`Every identifiable term from the readings, with the identification, “By looking at X…” significance statements, key facts and page references. <strong>Try to identify each term before you open it.</strong>`,
        actions: html`<a class="btn btn-primary" href="#/review">${ui.icon('review')} Review as cards</a>` })}
      <div class="search-input">${ui.icon('search')}<input type="search" id="tq" placeholder="Search terms, e.g. “1277” or “Medici”" value="${f.q}" aria-label="Search terms"></div>
      <div class="filters" role="group" aria-label="Filters">
        <select id="tscope" aria-label="Scope">
          <option value="exam" ${f.scope === 'exam' ? U.raw('selected') : ''}>${exam.name} (weeks ${S.scopeWeeks(exam).join(', ')})</option>
          <option value="all" ${f.scope === 'all' ? U.raw('selected') : ''}>All weeks</option>
          ${weekOpts.map((w) => html`<option value="week:${w.week}" ${f.scope === 'week:' + w.week ? U.raw('selected') : ''}>Week ${w.week}: ${w.title}</option>`)}
        </select>
        <select id="tcat" aria-label="Category"><option value="">All types</option>${Object.entries(C.CATEGORY_LABEL).map(([k, v]) => html`<option value="${k}" ${f.cat === k ? U.raw('selected') : ''}>${v}s</option>`)}</select>
        <select id="timp" aria-label="Priority"><option value="">All priorities</option><option value="3" ${f.imp === '3' ? U.raw('selected') : ''}>★★★ core only</option><option value="2" ${f.imp === '2' ? U.raw('selected') : ''}>★★ and up</option></select>
        <select id="tsort" aria-label="Sort"><option value="priority" ${f.sort === 'priority' ? U.raw('selected') : ''}>Sort: priority</option><option value="weak" ${f.sort === 'weak' ? U.raw('selected') : ''}>Sort: weakest first</option><option value="chrono" ${f.sort === 'chrono' ? U.raw('selected') : ''}>Sort: chronological</option><option value="alpha" ${f.sort === 'alpha' ? U.raw('selected') : ''}>Sort: A–Z</option></select>
        <label class="check" style="min-height:auto"><input type="checkbox" id="tshow" ${f.show ? U.raw('checked') : ''}> Show identifications</label>
      </div>
      <p class="small muted" id="tcount" aria-live="polite"></p>
      <div class="term-list" id="tlist"></div>
    `);

    const list = main.querySelector('#tlist');
    function render() {
      const q = U.normalize(f.q);
      let terms = scopeTerms(f.scope);
      if (f.cat) terms = terms.filter((t) => t.category === f.cat);
      if (f.imp) terms = terms.filter((t) => t.importance >= +f.imp);
      if (q) {
        terms = terms.filter((t) => U.normalize([t.term, ...(t.aka || []), t.when, t.identification, ...(t.keyFacts || [])].join(' ')).includes(q));
      }
      if (f.sort === 'weak') {
        terms = terms.map((t) => ({ t, r: S.termReadiness(t.id) })).sort((a, b) => (a.r.r - b.r.r) || (b.t.importance - a.t.importance)).map((x) => x.t);
      } else terms = C.sortTerms(terms, f.sort);
      main.querySelector('#tcount').textContent = `${terms.length} term${terms.length === 1 ? '' : 's'}`;
      ui.setHTML(list, terms.length ? terms.map((t) => html`<a class="term-row" href="#/terms/${t.id}">
        <span class="t-name">${U.md(t.term)}</span>${ui.stars(t.importance)}
        <span class="t-meta">${V.masteryDot(t.id)} ${C.CATEGORY_LABEL[t.category]} · ${U.md(t.when)} · Week ${t.weeks.join(', ')}</span>
        ${f.show ? html`<span class="t-id">${U.md(t.identification)}</span>` : ''}
      </a>`) : ui.emptyState({ iconName: 'search', title: 'No matching terms', text: 'Try a different search or widen the scope.' }));
    }
    function sync() {
      const qs = new URLSearchParams();
      if (f.q) qs.set('q', f.q);
      if (f.scope !== 'exam') qs.set('scope', f.scope);
      if (f.cat) qs.set('cat', f.cat);
      if (f.imp) qs.set('imp', f.imp);
      if (f.sort !== 'priority') qs.set('sort', f.sort);
      if (f.show) qs.set('show', '1');
      history.replaceState(null, '', `#/terms${qs.toString() ? '?' + qs : ''}`);
      render();
    }
    main.querySelector('#tq').addEventListener('input', U.debounce((e) => { f.q = e.target.value; sync(); }, 150));
    main.querySelector('#tscope').addEventListener('change', (e) => { f.scope = e.target.value; sync(); });
    main.querySelector('#tcat').addEventListener('change', (e) => { f.cat = e.target.value; sync(); });
    main.querySelector('#timp').addEventListener('change', (e) => { f.imp = e.target.value; sync(); });
    main.querySelector('#tsort').addEventListener('change', (e) => { f.sort = e.target.value; sync(); });
    main.querySelector('#tshow').addEventListener('change', (e) => { f.show = e.target.checked; sync(); });
    render();
  };

  function cardStatus(t) {
    // Same rule as every readiness number in the app: the term's existing, enabled ID/significance cards.
    const r = S.termReadiness(t.id);
    if (!r.studied) return html`<span class="badge">Not studied yet</span>`;
    const dues = [`id:${t.id}`, `sig:${t.id}`].filter((id) => C.hasCard(id)).map((id) => S.cardState(id))
      .filter((st) => st && st.state !== 'new').map((st) => st.due);
    const dueIn = dues.length ? (Math.min(...dues) - S.now()) / U.DAY_MS : 0;
    return html`<span class="badge ${r.ready ? 'good' : 'warn'}">${Math.round(r.r * 100)}% predicted recall on exam day</span>
      ${r.partial ? html`<span class="badge">Significance card not started</span>` : ''}
      <span class="small muted">Next review ${dueIn <= 0 ? 'now' : 'in ' + U.fmtInterval(dueIn)}</span>`;
  }

  // Whether the term is on the final vocab list — as a pick, or folded in under one.
  function finalMark(t) {
    const FV = C.finalVocab;
    if (!FV) return '';
    if (FV.pick(t.id)) return html`<a class="chip" href="#/final">${ui.icon('flag', { size: 14 })} On your final vocab list</a>`;
    const parent = FV.coveredBy(t.id) && C.term(FV.coveredBy(t.id));
    return parent ? html`<a class="chip" href="#/terms/${parent.id}">${ui.icon('flag', { size: 14 })} Final vocab: covered under ${U.md(parent.term)}</a>` : '';
  }

  function sigBlock(t) {
    const exam = S.activeExam();
    const scope = S.scopeWeeks(exam);
    const sigs = (t.significance || []).slice().sort((a, b) => {
      const ra = C.reading(a.reading); const rb = C.reading(b.reading);
      return (scope.includes(rb && rb.week) ? 1 : 0) - (scope.includes(ra && ra.week) ? 1 : 0);
    });
    return sigs.map((s) => {
      const r = C.reading(s.reading);
      return html`<div style="margin-bottom:1.1rem">${ui.xyz(s)}
        <p class="small muted" style="margin:.35rem 0 0">From ${r ? r.authorShort : ''}${r && r.medium !== 'audio' ? html`, p. ${s.pages} ${ui.pdfLink(s.reading, s.pages, 'PDF')}` : ''}</p></div>`;
    });
  }

  V.term = function (main, { params }) {
    const t = C.term(params.id);
    if (!t) { ui.setHTML(main, ui.emptyState({ title: 'Term not found', level: 1, action: html`<a class="btn" href="#/terms">All terms</a>` })); return; }
    const hide = store.state.settings.hideTermAnswers;
    const related = (t.related || []).map(C.term).filter(Boolean);
    const relatedBy = (t.relatedBy || []).filter((id) => !(t.related || []).includes(id)).map(C.term).filter(Boolean);
    const events = C.timeline.filter((e) => e.termId === t.id);
    const essays = C.essays.filter((e) => (e.keyTerms || []).includes(t.id));
    const themes = (t.themes || []).map(C.theme).filter(Boolean);

    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: html`${C.CATEGORY_LABEL[t.category]} · ${U.md(t.when)} · Week ${t.weeks.join(', ')}`, title: U.md(t.term),
        sub: t.aka && t.aka.length ? html`Also: ${U.md(t.aka.join(' · '))}` : '',
        actions: html`<a class="btn btn-primary" href="#/idgym/${t.id}">${ui.icon('pen')} Write this ID</a><a class="btn" href="#/review?terms=${t.id}">${ui.icon('review')} Drill</a>` })}
      <div class="row" style="margin-bottom:1rem">${ui.stars(t.importance)} ${cardStatus(t)} ${finalMark(t)}</div>

      ${hide ? html`<section class="card" id="try-first">
        <h2>Try it first</h2>
        <p class="small muted">Out loud or in writing: who/what, when, where — and why it matters (X → Y → Z). Then reveal.</p>
        <textarea id="term-try" rows="4" placeholder="Identify ${U.plain(t.term)}…"></textarea>
        <div class="btn-row" style="margin-top:.6rem"><button class="btn btn-primary" id="reveal-term">${ui.icon('eye')} Reveal</button>
          <button class="btn btn-ghost" id="reveal-skip">Just show me</button></div>
      </section>` : ''}

      <div id="term-body" ${hide ? U.raw('hidden') : ''}>
        <section class="card">
          <h2>Identification</h2>
          <p class="prose" style="max-width:none">${U.md(t.identification)}</p>
          ${t.identifications && t.identifications.length > 1 ? html`<details class="disclosure"><summary>How other readings describe it</summary><div class="disclosure-body">
            ${t.identifications.filter((x) => x.text !== t.identification).map((x) => html`<p><strong>${(C.reading(x.reading) || {}).authorShort}:</strong> ${U.md(x.text)}</p>`)}</div></details>` : ''}
        </section>
        <section class="card">
          <div class="card-head"><h2>Significance</h2><span class="legend-xyz" aria-hidden="true"><span class="part-x">X lens</span><span class="part-y">Y insight</span><span class="part-z">Z why it matters</span></span></div>
          ${sigBlock(t)}
        </section>
        <div class="grid-2" style="margin-top:1rem">
          <section class="card"><h2>Key facts to drop into an ID</h2><ul>${(t.keyFacts || []).map((k) => html`<li>${U.md(k)}</li>`)}</ul></section>
          <section class="card"><h2>Sources</h2><ul class="small">${(t.sources || []).map((s) => html`<li>${ui.sourceLine(s)}</li>`)}</ul>
            ${themes.length ? html`<h3 class="mt1">Themes</h3><div class="chips">${themes.map((th) => html`<a class="chip" href="#/themes/${th.id}">${th.title}</a>`)}</div>` : ''}</section>
        </div>
        ${(t.pitfalls || []).length ? html`<div class="callout warn" style="margin-top:1rem">${ui.icon('flag')}<div><strong>Avoid these mistakes</strong><ul class="mb0">${t.pitfalls.map((p) => html`<li>${U.md(p)}</li>`)}</ul></div></div>` : ''}
        ${related.length || relatedBy.length ? html`<section class="card" style="margin-top:1rem"><h2>Connected terms</h2>
          <div class="chips">${related.concat(relatedBy).map((r) => html`<a class="chip" href="#/terms/${r.id}">${V.masteryDot(r.id)} ${U.md(r.term)}</a>`)}</div>
          <p class="small muted mt1 mb0">Connections are what turn IDs into essay evidence: try explaining how each one relates to ${U.plain(t.term)}.</p></section>` : ''}
        ${events.length ? html`<section class="card" style="margin-top:1rem"><h2>On the timeline</h2><ul>${events.map((e) => html`<li><strong>${e.date}</strong> — ${U.md(e.event)}</li>`)}</ul></section>` : ''}
        ${essays.length ? html`<section class="card" style="margin-top:1rem"><h2>Useful for these essay prompts</h2><ul>${essays.map((e) => html`<li><a href="#/essays/${e.id}">${U.md(e.title || e.prompt)}</a></li>`)}</ul></section>` : ''}
      </div>
    `);

    const reveal = () => {
      main.querySelector('#term-body').hidden = false;
      const tf = main.querySelector('#try-first');
      const text = (main.querySelector('#term-try') || {}).value || '';
      if (tf && text.trim()) {
        const cov = H30.grader.coverage(text, t.keywords || []);
        ui.setHTML(tf, html`<h2>Your attempt</h2><p class="answer-text">${text}</p>
          <p class="small"><strong>${cov.found.length} of ${cov.found.length + cov.missing.length}</strong> key ideas mentioned.</p>
          <div class="cov">${cov.found.map((g) => html`<span class="hit">✓ ${g[0]}</span>`)}${cov.missing.map((g) => html`<span class="miss">✗ ${g[0]}</span>`)}</div>`);
      } else if (tf) tf.remove();
      const h = main.querySelector('#term-body h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    };
    const rb = main.querySelector('#reveal-term');
    if (rb) rb.addEventListener('click', reveal);
    const sk = main.querySelector('#reveal-skip');
    if (sk) sk.addEventListener('click', reveal);
  };
})(typeof self !== 'undefined' ? self : this);
