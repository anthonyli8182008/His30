/*
 * Final vocab — the curated final-exam list (content/final-vocab.json): every pick with the reason it made
 * the list, the near-duplicate terms it folds in, and how ready it is for exam day. Flashcards for the whole
 * list or one unit run in the review engine at #/final/cards (scheduling is shared with Review cards).
 * Retrieval first: the list shows names and reasons, never the identifications.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  const finalExam = () => C.exam('final') || S.activeExam();
  const enabled = (c) => store.state.settings.cardTypes[c.kind] !== false;

  /** Per-pick numbers for the final exam: readiness on exam day and cards due / not started. */
  function stats(ids, exam) {
    const set = new Set(ids);
    const cards = C.deck().filter((c) => c.termId && set.has(c.termId) && enabled(c));
    const end = U.studyDayEnd(S.now());
    const rd = ids.map((id) => S.termReadiness(id, exam));
    return {
      total: ids.length,
      ready: rd.filter((r) => r.ready).length,
      started: rd.filter((r) => r.studied).length,
      cards: cards.length,
      due: cards.filter((c) => !S.isNew(c.id) && S.cardState(c.id).due <= end).length,
      fresh: cards.filter((c) => S.isNew(c.id)).length,
    };
  }

  function statusBadge(id, exam) {
    const r = S.termReadiness(id, exam);
    if (!r.studied) return html`<span class="badge">Not started</span>`;
    const pct = Math.round(r.r * 100);
    if (r.ready) return html`<span class="badge good">Ready · ${pct}%</span>`;
    return html`<span class="badge warn">${r.partial ? 'Significance not started' : `${pct}% on exam day`}</span>`;
  }

  function readingsLine(t) {
    const names = U.uniq((t.readings || []).map((id) => (C.reading(id) || {}).authorShort).filter(Boolean));
    return names.length ? `${names.join(', ')}` : '';
  }

  function pickRow(e, exam) {
    const t = C.term(e.id);
    const also = e.also.map(C.term).filter(Boolean);
    return html`<li class="fv-row">
      <div class="fv-head"><a class="t-name" href="#/terms/${t.id}">${U.md(t.term)}</a>${statusBadge(t.id, exam)}</div>
      <p class="fv-why">${U.md(e.why)}</p>
      <p class="fv-meta">${C.CATEGORY_LABEL[t.category]} · ${U.md(t.when)} · Week ${t.weeks.join(', ')}${readingsLine(t) ? ` · ${readingsLine(t)}` : ''}</p>
      ${also.length ? html`<p class="fv-also"><span class="lbl">Also covers:</span>${also.map((a) => html`<a class="chip" href="#/terms/${a.id}">${U.md(a.term)}</a>`)}</p>` : ''}
    </li>`;
  }

  /** How many new terms a day finishes the list with the exam's eve left for review. */
  function paceLine(st, exam) {
    const notStarted = st.total - st.started;
    const days = S.daysUntil(exam);
    const perSession = Math.max(1, Math.floor(store.state.settings.newPerSession / 2));
    if (S.examPast(exam)) return 'The final is over — keep reviewing if you want to keep what you learned.';
    if (!notStarted) return 'Every term is started. Keep up with the due cards each day so they peak on exam day, and write timed IDs from the units you know least.';
    if (days != null && days >= 2) {
      const per = Math.ceil(notStarted / (days - 1));
      return `${notStarted} not started. Start about ${per} new term${per === 1 ? '' : 's'} a day to meet them all with the day before the exam left for review — one “Due + new” session starts up to ${perSession}.`;
    }
    return `${notStarted} not started and the exam is close: start with the units you know least, and give the rest one full pass.`;
  }

  function weakestStarted(ids, exam) {
    const rows = ids.map((id) => ({ id, r: S.termReadiness(id, exam) })).filter((x) => x.r.studied && !x.r.ready);
    rows.sort((a, b) => a.r.r - b.r.r);
    return rows.length ? rows[0].id : null;
  }

  V.final = function (main) {
    const FV = C.finalVocab;
    if (!FV) {
      ui.setHTML(main, ui.emptyState({ title: 'No final vocab list yet', level: 1, text: 'Add content/final-vocab.json and run npm run build.', action: html`<a class="btn" href="#/terms">All terms</a>` }));
      return;
    }
    const exam = finalExam();
    const ids = FV.termIds();
    const st = stats(ids, exam);
    const t = S.examTime(exam);
    const folded = FV.units.reduce((n, u) => n + u.terms.reduce((m, e) => m + e.also.length, 0), 0);
    const weak = weakestStarted(ids, exam);
    const scopeNew = store.state.settings.finalScope !== 'cumulative';

    ui.setHTML(main, html`
      ${V.lateBanner ? V.lateBanner() : ''}
      ${ui.pageHeader({
        kicker: html`${exam.name}${t ? html` · ${U.fmtDate(t)}${S.examDateIsEstimate(exam) ? html` <a href="#/plan">(estimated date — set it)</a>` : ''}` : ''}`,
        title: FV.title,
        sub: html`<strong>${st.total} terms</strong> (plus ${folded} folded in) chosen for depth across the whole course. Know each one well enough to write a full ID: who or what, when and where, then “By looking at X, we can see Y, which is significant because Z.”`,
        actions: html`<a class="btn btn-primary" href="#/final/cards">${ui.icon('review')} Study cards</a>`,
      })}

      ${scopeNew ? html`<div class="callout warn" style="margin-bottom:1rem">${ui.icon('info')}<div>
        <p>Your final is cumulative, but the rest of the app (Today, Review, readiness) still treats it as weeks 12–15 only.</p>
        <button class="btn btn-sm" id="fv-scope">Switch the app to cumulative</button></div></div>` : ''}

      <section class="card hero" aria-label="Final vocab readiness">
        ${ui.ring(st.total ? st.ready / st.total : 0, { size: 112, stroke: 10, label: `${st.ready}/${st.total}`, sub: 'exam-ready' })}
        <div>
          <div class="row">
            <div class="stat"><strong>${st.started}</strong><span>terms started</span></div>
            <div class="stat"><strong>${st.due}</strong><span>cards due</span></div>
            <div class="stat"><strong>${st.fresh}</strong><span>cards not started</span></div>
          </div>
          <p class="small muted mt1 mb0">${paceLine(st, exam)}</p>
        </div>
      </section>

      <div class="btn-row" style="margin-top:1rem">
        <a class="btn btn-primary" href="#/final/cards">${ui.icon('play')} Due + new</a>
        <a class="btn" href="#/final/cards?mode=all">${ui.icon('layers')} Every card (${st.cards})</a>
        ${weak ? html`<a class="btn" href="#/idgym/${weak}">${ui.icon('pen')} Write a timed ID: ${U.md(C.term(weak).term)}</a>` : ''}
      </div>

      <details class="disclosure" style="margin-top:1rem">
        <summary>${ui.icon('info')} Why these terms, and how to study them</summary>
        <div class="disclosure-body prose" style="max-width:none">
          <p>${U.md(FV.intro)}</p>
          <ol>
            <li><strong>Cards every day.</strong> “Due + new” brings back what is due, then starts new terms in list order: the identification card, then the significance card. “Which term?” cards come once every term is started.</li>
            <li><strong>Go deep, out loud.</strong> Before you reveal a card, say the whole ID. After you reveal it, read the <em>Also covers</em> box: those terms are part of the pick.</li>
            <li><strong>Write it.</strong> When a unit turns green, write one timed ID from it in the ID Gym. Writing is what the exam grades.</li>
          </ol>
        </div>
      </details>

      ${FV.units.map((u, n) => {
        const us = stats(u.terms.map((e) => e.id), exam);
        const next = us.due + us.fresh;
        return html`<section class="card fv-unit" style="margin-top:1rem" aria-labelledby="fvu-${u.id}">
          <div class="card-head"><h2 id="fvu-${u.id}">${n + 1}. ${u.title}</h2><span class="small muted">Week ${u.weeks.join(' & ')}</span></div>
          <div class="meter-row">
            <span class="small">${us.ready}/${us.total} exam-ready</span><span class="small muted">${us.due} due · ${us.fresh} not started</span>
            ${ui.progressBar(us.total ? us.ready / us.total : 0, { label: `${u.title}: share exam-ready`, tone: us.total && us.ready === us.total ? 'good' : '' })}
          </div>
          <div class="btn-row" style="margin:.6rem 0 .2rem">
            <a class="btn btn-sm ${next ? 'btn-primary' : ''}" href="#/final/cards?unit=${u.id}">${next ? `Study this unit (${next})` : 'Nothing due in this unit'}</a>
            <a class="btn btn-sm btn-ghost" href="#/final/cards?unit=${u.id}&amp;mode=all">Every card</a>
          </div>
          <ol class="fv-list">${u.terms.map((e) => pickRow(e, exam))}</ol>
        </section>`;
      })}
    `);

    const sw = main.querySelector('#fv-scope');
    if (sw) sw.addEventListener('click', () => {
      store.updateSettings((s) => { s.finalScope = 'cumulative'; });
      if (H30.renderChrome) H30.renderChrome();
      ui.toast('The app now treats the final as cumulative (change it on Plan & grades).', 'good');
      H30.router.refresh();
    });
  };

  /** Flashcards for the list (or one unit, ?unit=…) — the review engine in final-vocab mode. */
  V.finalCards = function (main, ctx) {
    const FV = C.finalVocab;
    if (!FV) { V.final(main, ctx); return undefined; }
    const unit = ctx.query.unit && FV.unit(ctx.query.unit) ? ctx.query.unit : 'all';
    return V.review(main, Object.assign({}, ctx, { query: Object.assign({}, ctx.query, { final: unit }) }));
  };

  /** A compact link card for Today while the final is the exam being studied for. */
  V.finalTodayCard = function () {
    const FV = C.finalVocab;
    if (!FV) return '';
    const st = stats(FV.termIds(), finalExam());
    return html`<a class="next-action fv-today" href="#/final" style="margin-top:1rem">
      ${ui.icon('flag', { size: 26 })}
      <span class="na-text"><strong>Final vocab: ${st.ready} of ${st.total} exam-ready</strong><span>${st.due} cards due · ${st.total - st.started} terms not started</span></span>
      ${ui.icon('arrowR')}
    </a>`;
  };
})(typeof self !== 'undefined' ? self : this);
