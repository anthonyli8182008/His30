/*
 * Review — spaced-retrieval flashcards (FSRS-5 scheduling).
 * Loop: attempt (optionally type) → reveal → rate. "Again" cards are re-queued a few cards later and
 * must be recalled before the session ends (successive relearning: the app, not the student, decides
 * when an item is done for the day).
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, fsrs: F, grader: G } = H30;
  const { html } = U;
  const BATCH = 40;

  const KIND = {
    id: { label: 'Identify', prompt: 'Who or what, when, where — and why it matters?' },
    sig: { label: 'Significance', prompt: 'Why does it matter? By looking at X, we can see Y, which is significant because Z.' },
    rev: { label: 'Which term?', prompt: 'Name the term this describes.' },
    quote: { label: 'Quotation', prompt: 'Which reading is this from, and how would you use it?' },
    check: { label: 'Reading check', prompt: 'Answer from memory.' },
  };

  const maskNames = (text, term) => G.maskNames(text, term);

  function buildQueue(query) {
    const exam = S.activeExam();
    const types = store.state.settings.cardTypes;
    const limitNew = store.state.settings.newPerSession;
    const dueFirst = (cards) => {
      const due = cards.filter((c) => !S.isNew(c.id) && S.cardState(c.id).due <= U.studyDayEnd(S.now()));
      const fresh = cards.filter((c) => S.isNew(c.id)).sort(C.comparePriority).slice(0, limitNew);
      return { due, fresh };
    };
    if (query.final && C.finalVocab) {
      // The curated final-exam list (#/final/cards): the whole list or one unit, in the list's own order.
      const FV = C.finalVocab;
      const unit = query.final === 'all' ? null : FV.unit(query.final);
      const ids = (unit ? unit.terms : FV.units.flatMap((u) => u.terms)).map((e) => e.id);
      const pos = new Map(ids.map((id, n) => [id, n]));
      const label = unit ? `Final vocab: ${unit.title}` : 'Final vocab';
      const cards = C.deck().filter((c) => c.termId && pos.has(c.termId) && types[c.kind] !== false);
      // A complete ID per term (identification, then significance) in list order; the reverse
      // "which term?" cards come once those are started, when telling terms apart is the next skill.
      const KO = { id: 0, sig: 1, rev: 2 };
      const listOrder = (a, b) => ((a.kind === 'rev') - (b.kind === 'rev')) || (pos.get(a.termId) - pos.get(b.termId)) || (KO[a.kind] - KO[b.kind]);
      if (query.mode === 'all') return { title: `${label} · every card`, cards: cards.sort(listOrder) };
      const end = U.studyDayEnd(S.now());
      const due = cards.filter((c) => !S.isNew(c.id) && S.cardState(c.id).due <= end).sort((a, b) => S.cardState(a.id).due - S.cardState(b.id).due);
      // One unit (at most 27 cards) can be started in a sitting; the whole list is paced by "new cards per session".
      const fresh = cards.filter((c) => S.isNew(c.id)).sort(listOrder).slice(0, unit ? undefined : limitNew);
      if (query.mode === 'due') return { title: `${label} · due`, cards: due };
      if (query.mode === 'new') return { title: `${label} · new`, cards: fresh };
      return { title: label, cards: due.concat(fresh) };
    }
    if (query.terms) {
      const ids = query.terms.split(',');
      const cards = C.deck().filter((c) => c.termId && ids.includes(c.termId) && types[c.kind] !== false);
      return { title: ids.length === 1 && C.term(ids[0]) ? `Drill: ${U.plain(C.term(ids[0]).term)}` : `Drill: ${ids.length} terms`, cards: cards.sort(C.comparePriority) };
    }
    if (query.reading) {
      const r = C.reading(query.reading);
      if (r) {
        const cards = C.deck().filter((c) => types[c.kind] !== false && ((c.termId && r.termIds.includes(c.termId)) || c.readingId === r.id));
        const { due, fresh } = dueFirst(cards);
        return { title: `${r.authorShort}: ${U.plain(r.shortTitle)}`, cards: due.concat(fresh) };
      }
    }
    if (query.week) {
      const cards = C.cardsForWeeks([+query.week], types);
      const { due, fresh } = dueFirst(cards);
      return { title: `Week ${query.week}`, cards: due.concat(fresh) };
    }
    if (query.mode === 'new') return { title: `New cards · ${exam.name}`, cards: S.newCards(exam).slice(0, limitNew) };
    if (query.mode === 'boost') return { title: `Exam boost · ${exam.name}`, cards: S.boostCards(exam, S.BOOST_BATCH) };
    if (query.mode === 'all-due') {
      const end = U.studyDayEnd(S.now());
      const ids = Object.keys(store.state.cards).filter((id) => { const s = store.state.cards[id]; return s.state !== 'new' && s.due <= end; });
      const byId = new Map(C.deck().map((c) => [c.id, c]));
      return { title: 'All due cards (every exam)', cards: ids.map((id) => byId.get(id)).filter(Boolean) };
    }
    return { title: `Due today · ${exam.name}`, cards: S.dueCards(exam) };
  }

  function startScreen(main, exam) {
    const due = S.dueCards(exam).length;
    const fresh = S.newCards(exam).length;
    const boost = S.boostCards(exam).length;
    const allDue = S.dueAllCount();
    const days = S.daysUntil(exam);
    ui.setHTML(main, html`
      ${V.lateBanner ? V.lateBanner() : ''}
      ${ui.pageHeader({ title: 'Review cards', sub: html`Spaced retrieval for <strong>${exam.name}</strong>. Cards come back just before you'd forget them; “Again” cards repeat until you get them right.` })}
      ${due === 0 ? html`<div class="callout good">${ui.icon('check')}<div><strong>Nothing due right now.</strong> ${fresh ? 'Learn some new cards, or top up for the exam.' : 'You have studied every card in scope — try an ID or a mock exam.'}</div></div>` : ''}
      <div class="grid" style="margin-top:1rem">
        <a class="card" href="#/review?mode=due"><h3>${ui.icon('review')} Due today</h3><p class="score-big mb0">${due}</p><p class="small muted mb0">≈ ${Math.max(1, Math.round(due * 0.35))} min</p></a>
        <a class="card" href="#/review?mode=new"><h3>${ui.icon('star')} Learn new</h3><p class="score-big mb0">${Math.min(fresh, store.state.settings.newPerSession)}</p><p class="small muted mb0">${fresh} not started · ★★★ first</p></a>
        <a class="card" href="#/review?mode=boost"><h3>${ui.icon('bolt')} Exam boost</h3><p class="score-big mb0">${Math.min(boost, S.BOOST_BATCH)}</p><p class="small muted mb0">Lowest predicted recall on exam day${days != null && days >= 0 && days <= 2 && !S.examPast(exam) ? ' — use this now' : ''}</p></a>
      </div>
      ${allDue > due ? html`<p class="small muted mt1">${allDue - due} more cards from other exams are due. <a href="#/review?mode=all-due">Review all due cards</a></p>` : ''}
      <h2 class="section-title">By week</h2>
      <div class="chips">${S.scopeWeeks(exam).map((w) => C.week(w)).filter((w) => w && w.readings.length).map((w) => html`<a class="chip" href="#/review?week=${w.week}">Week ${w.week}: ${w.title}</a>`)}</div>
      <p class="small muted mt2">Shortcuts: <kbd>Space</kbd> show answer · <kbd>1</kbd> Again · <kbd>2</kbd> Hard · <kbd>3</kbd> Good · <kbd>4</kbd> Easy</p>
    `);
  }

  V.review = function (main, { query }) {
    const exam = S.activeExam();
    if (query.menu) { startScreen(main, exam); return; }
    const finalMode = !!(query.final && C.finalVocab);
    // Final-vocab sessions start from and return to the Final vocab page.
    const finalHref = (mode) => {
      const qs = new URLSearchParams();
      if (query.final !== 'all') qs.set('unit', query.final);
      if (mode) qs.set('mode', mode);
      return `#/final/cards${qs.toString() ? '?' + qs : ''}`;
    };
    const home = finalMode ? '#/final' : '#/review?menu=1';
    if (!finalMode && !query.mode && !query.week && !query.reading && !query.terms) query.mode = 'due';
    const { title, cards } = buildQueue(query);
    if (!cards.length) {
      if (finalMode) {
        ui.setHTML(main, html`${ui.pageHeader({ kicker: title, title: 'Nothing due right now',
          sub: 'Every card here is scheduled for later — coming back then is what makes it stick. To go over everything again anyway, take a full pass.' })}
          <div class="btn-row"><a class="btn btn-primary" href="${finalHref('all')}">${ui.icon('layers')} Go through every card</a><a class="btn" href="#/final">Back to Final vocab</a></div>`);
        return;
      }
      startScreen(main, exam); return;
    }

    const queue = cards.slice(0, query.terms || (finalMode && query.mode === 'all') ? 200 : BATCH);
    const total = queue.length;
    const results = new Map(); // cardId -> {first: g, final: g, tries}
    let i = 0;
    let revealed = false;
    let shownAt = Date.now();
    let unbind = null;

    function frontOf(card) {
      const t = C.cardTerm(card);
      if (card.kind === 'id' || card.kind === 'sig') return html`<div class="fc-front">${U.md(t.term)}</div>`;
      if (card.kind === 'rev') return html`<div class="fc-front small-front">${maskNames(t.identification, t)}</div>`;
      const r = C.reading(card.readingId);
      if (card.kind === 'quote') return html`<div class="fc-front small-front">“${U.md(r.guide.keyQuotes[card.index].quote)}”</div>`;
      return html`<div class="fc-front small-front">${U.md(r.guide.checkYourself[card.index].q)}</div>`;
    }
    // Final vocab: the near-duplicate terms folded into this pick — learning the pick means learning these too.
    function alsoCovers(t) {
      const p = finalMode && C.finalVocab.pick(t.id);
      const also = p ? p.entry.also.map(C.term).filter(Boolean) : [];
      if (!also.length) return '';
      return html`<section class="fv-also-box" aria-label="Also covers"><h3>Also covers</h3>
        <dl>${also.map((a) => html`<dt><a href="#/terms/${a.id}" target="_blank">${U.md(a.term)}</a></dt><dd>${U.md(a.identification)}</dd>`)}</dl></section>`;
    }
    function backOf(card, typed) {
      const t = C.cardTerm(card);
      const cov = t && typed && typed.trim() ? G.coverage(typed, t.keywords || []) : null;
      const covHTML = cov ? html`<div class="callout ${cov.ratio >= 0.6 ? 'good' : 'warn'}" style="margin-bottom:.8rem">${ui.icon('check')}<div><strong>You mentioned ${cov.found.length} of ${cov.found.length + cov.missing.length} key ideas.</strong>
        <div class="cov">${cov.found.map((g) => html`<span class="hit">✓ ${g[0]}</span>`)}${cov.missing.map((g) => html`<span class="miss">✗ ${g[0]}</span>`)}</div></div></div>` : '';
      if (card.kind === 'id') return html`${covHTML}<div class="prose"><p>${U.md(t.identification)}</p><ul>${(t.keyFacts || []).slice(0, 6).map((k) => html`<li>${U.md(k)}</li>`)}</ul></div>
        ${alsoCovers(t)}<p class="small"><a href="#/terms/${t.id}" target="_blank">Full term page</a></p>`;
      if (card.kind === 'sig') return html`${covHTML}${(t.significance || []).slice(0, 3).map((s) => ui.xyz(s, { labels: false }))}
        <p class="small mt1"><a href="#/terms/${t.id}" target="_blank">Full term page</a></p>`;
      if (card.kind === 'rev') return html`<div class="fc-front" style="font-size:1.4rem">${U.md(t.term)}</div><p class="small muted mb0">${C.CATEGORY_LABEL[t.category]} · ${U.md(t.when)}</p>`;
      const r = C.reading(card.readingId);
      if (card.kind === 'quote') {
        const q = r.guide.keyQuotes[card.index];
        return html`<p><strong>${r.authorShort}, <em>${U.plain(r.shortTitle)}</em>${r.medium === 'audio' ? '' : html`, p. ${q.page}`}</strong> ${r.medium === 'audio' ? '' : ui.pdfLink(r.id, q.page, 'PDF')}</p>
          <p class="small">${U.md(q.context)}</p><p><strong>Use it:</strong> ${U.md(q.whyItMatters)}</p>`;
      }
      const c = r.guide.checkYourself[card.index];
      return html`${covHTML}<div class="prose"><p>${U.md(c.a)}</p></div><p class="small muted">${r.authorShort}${r.medium === 'audio' ? '' : `, p. ${c.pages}`}</p>`;
    }

    function render() {
      if (i >= queue.length) return finish();
      const card = queue[i];
      revealed = false;
      shownAt = Date.now();
      const st = S.cardState(card.id);
      const isNewCard = !st || st.state === 'new';
      const t = C.cardTerm(card);
      const r = card.readingId ? C.reading(card.readingId) : null;
      const done = Array.from(results.values()).filter((x) => x.final >= 2).length;
      const meta = t
        ? html`<span class="badge info">${KIND[card.kind].label}</span>${isNewCard ? html`<span class="badge warn">New</span>` : ''}<span>Week ${t.weeks.join(', ')}</span>${ui.stars(t.importance)}`
        : html`<span class="badge info">${KIND[card.kind].label}</span>${isNewCard ? html`<span class="badge warn">New</span>` : ''}<span>Week ${r.week} · ${r.authorShort}</span>`;
      ui.setHTML(main, html`
        <div class="session-top">
          <a class="icon-btn" href="${home}" aria-label="End session">${ui.icon('x')}</a>
          ${ui.progressBar(done / total, { label: 'Session progress' })}
          <span class="small muted" aria-live="polite">${queue.length - i} left</span>
        </div>
        <h1 class="sr-only">${title}</h1>
        <article class="flashcard" aria-live="polite">
          <div class="fc-meta">${meta}</div>
          <div class="fc-prompt">${KIND[card.kind].prompt}</div>
          ${frontOf(card)}
          ${store.state.settings.typeAnswers && card.kind !== 'quote' ? html`<label class="sr-only" for="fc-type">Type your answer (optional)</label>
            <textarea id="fc-type" rows="3" placeholder="Type your answer (optional) — Ctrl/⌘+Enter to reveal"></textarea>` : ''}
          <div id="fc-back"></div>
          <div class="fc-actions" id="fc-actions">
            <button class="btn btn-primary btn-lg btn-block" id="show" autofocus>${ui.icon('eye')} Show answer <kbd>Space</kbd></button>
            <div class="row between" style="margin-top:.5rem"><button class="btn btn-ghost btn-sm" id="skip">Skip for now</button>
              <span class="tiny muted">${isNewCard ? 'First time: reveal, then rate honestly.' : ''}</span></div>
          </div>
        </article>
      `);
      main.querySelector('#show').addEventListener('click', reveal);
      // Keep keyboard focus on the card's main action after every re-render.
      main.querySelector('#show').focus({ preventScroll: true });
      main.querySelector('#skip').addEventListener('click', () => { queue.push(queue.splice(i, 1)[0]); render(); });
      const ta = main.querySelector('#fc-type');
      if (ta) ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); reveal(); } });
    }

    function reveal() {
      if (revealed) return;
      revealed = true;
      const card = queue[i];
      const typed = (main.querySelector('#fc-type') || {}).value || '';
      const ta = main.querySelector('#fc-type');
      if (ta) ta.readOnly = true;
      const back = main.querySelector('#fc-back');
      back.className = 'fc-back';
      ui.setHTML(back, backOf(card, typed));
      const pv = F.preview(S.cardState(card.id), S.now(), { retention: store.state.settings.retention });
      ui.setHTML(main.querySelector('#fc-actions'), html`
        <p class="small muted center" style="margin:0 0 .5rem">How well did you recall it?</p>
        <div class="rate" role="group" aria-label="Rate your recall">
          <button class="again" data-g="1">Again<small>${U.fmtInterval(pv[1])}</small><kbd>1</kbd></button>
          <button data-g="2">Hard<small>${U.fmtInterval(pv[2])}</small><kbd>2</kbd></button>
          <button class="good" data-g="3">Good<small>${U.fmtInterval(pv[3])}</small><kbd>3</kbd></button>
          <button data-g="4">Easy<small>${U.fmtInterval(pv[4])}</small><kbd>4</kbd></button>
        </div>`);
      main.querySelector('.rate').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) rate(+b.dataset.g); });
      const good = main.querySelector('[data-g="3"]');
      if (good) good.focus({ preventScroll: true });
    }

    function rate(g) {
      if (!revealed) return;
      const card = queue[i];
      S.grade(card.id, g, Math.min(180000, Date.now() - shownAt));
      const prev = results.get(card.id);
      results.set(card.id, { first: prev ? prev.first : g, final: g, tries: (prev ? prev.tries : 0) + 1 });
      if (g === 1) {
        // Re-queue a few cards later; it must be recalled before the session ends.
        const pos = Math.min(queue.length, i + 4);
        queue.splice(pos, 0, card);
      }
      i += 1;
      render();
    }

    // The next final-vocab session in the same scope (whole list or one unit): due cards first, then new.
    function finalNext() {
      const next = buildQueue({ final: query.final }).cards.length;
      if (!next) return '';
      return html`<a class="btn btn-primary" href="${finalHref()}">Next ${Math.min(next, BATCH)} final-vocab cards</a>`;
    }

    function finish() {
      if (unbind) unbind();
      H30.busy = false;
      const res = Array.from(results.entries());
      const firstTry = res.filter(([, r]) => r.first >= 3).length;
      const relearned = res.filter(([, r]) => r.first === 1).length;
      const upcoming = {};
      res.forEach(([id]) => {
        const st = S.cardState(id);
        const d = Math.max(0, U.calendarDaysBetween(S.now(), st.due));
        const k = d === 0 ? 'later today' : d === 1 ? 'tomorrow' : d <= 3 ? `in ${d} days` : d <= 7 ? 'within a week' : 'later';
        upcoming[k] = (upcoming[k] || 0) + 1;
      });
      const missedTerms = U.uniq(res.filter(([, r]) => r.first === 1).map(([id]) => (C.deck().find((c) => c.id === id) || {}).termId).filter(Boolean));
      const exam = S.activeExam();
      const moreDue = S.dueCards(exam).length;
      const moreNew = S.newCards(exam).length;
      ui.setHTML(main, html`
        ${V.lateBanner ? V.lateBanner() : ''}
        ${ui.pageHeader({ kicker: title, title: 'Session complete' })}
        <section class="card">
          <div class="row" style="gap:2rem">
            <div class="stat"><strong>${res.length}</strong><span>cards reviewed</span></div>
            <div class="stat"><strong>${res.length ? U.pct(firstTry / res.length) : '—'}</strong><span>recalled on the first try</span></div>
            <div class="stat"><strong>${relearned}</strong><span>relearned to criterion</span></div>
          </div>
          <h3 class="mt1">When they come back</h3>
          <div class="chips">${Object.entries(upcoming).map(([k, n]) => html`<span class="chip">${n} ${k}</span>`)}</div>
          <p class="small muted mt1 mb0">Each card returns just before you would be likely to forget it — and before the exam.</p>
        </section>
        ${missedTerms.length ? html`<section class="card"><h2>Turn misses into points</h2>
          <p>You struggled with these. Writing a full ID is the best next step:</p>
          <div class="chips">${missedTerms.slice(0, 8).map((id) => html`<a class="chip" href="#/idgym/${id}">${ui.icon('pen', { size: 14 })} ${U.md(C.term(id).term)}</a>`)}</div></section>` : ''}
        <div class="btn-row" style="margin-top:1rem">
          ${finalMode ? finalNext() : moreDue ? html`<a class="btn btn-primary" href="#/review?mode=due">Review ${Math.min(moreDue, BATCH)} more due</a>` : moreNew ? html`<a class="btn btn-primary" href="#/review?mode=new">Learn ${Math.min(moreNew, store.state.settings.newPerSession)} more new</a>` : ''}
          ${finalMode ? html`<a class="btn" href="#/final">Back to Final vocab</a>` : html`<a class="btn" href="#/today">Back to Today</a>`}
        </div>
      `);
      const h1 = main.querySelector('h1'); if (h1) h1.focus();
    }

    unbind = ui.bindKeys({
      Space: () => (revealed ? rate(3) : reveal()),
      Enter: () => { if (!revealed) reveal(); },
      1: () => rate(1), 2: () => rate(2), 3: () => rate(3), 4: () => rate(4),
    });
    H30.busy = true; // an exam switch mid-session must not throw the queue away
    render();
    return () => { if (unbind) unbind(); };
  };
})(typeof self !== 'undefined' ? self : this);
