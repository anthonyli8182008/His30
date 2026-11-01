/*
 * Progress — honest metrics only: predicted recall from performance (never "pages viewed"),
 * review history, upcoming workload, calibration (confidence vs accuracy), ID and mock-exam trends.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  function bars(values, labels, { title }) {
    const max = Math.max(1, ...values);
    return html`<div role="img" aria-label="${title}: ${values.map((v, i) => `${labels[i]} ${v}`).join(', ')}">
      <div class="bars">${values.map((v) => html`<div class="bar ${v ? '' : 'zero'}" style="height:${Math.max(2, (v / max) * 100)}%" title="${v}"></div>`)}</div>
      <div class="bars-labels" aria-hidden="true">${labels.map((l) => html`<span>${l}</span>`)}</div></div>`;
  }

  V.progress = function (main) {
    const st = store.state;
    const now = S.now();
    const allCards = Object.values(st.cards);
    const studied = allCards.filter((c) => c.state !== 'new').length;
    const totalCards = C.deck().length;
    const minutes = U.sum(Object.values(st.activity).map((a) => a.minutes || 0));
    const daysActive = Object.values(st.activity).filter((a) => a.reviews > 0 || a.minutes >= 5).length;

    const last14 = Array.from({ length: 14 }, (_, k) => U.addDays(now, k - 13));
    const reviews14 = last14.map((t) => (st.activity[U.dayKey(t)] || {}).reviews || 0);
    const next7 = Array.from({ length: 7 }, (_, k) => U.addDays(now, k));
    const forecast = next7.map((t, k) => {
      const end = U.studyDayEnd(t); const start = k === 0 ? -Infinity : U.studyDayStart(t);
      return allCards.filter((c) => c.state !== 'new' && c.due < end && c.due >= start).length;
    });

    const calib = [1, 2, 3].map((c) => { const xs = st.calib.filter((x) => x.conf === c); return { c, n: xs.length, acc: xs.length ? xs.filter((x) => x.ok).length / xs.length : null }; });
    const calLabel = { 1: 'Guessing', 2: 'Fairly sure', 3: 'Certain' };
    const ids = Object.entries(st.idgym).flatMap(([id, a]) => a.filter((x) => x.max).map((x) => Object.assign({ id }, x))).sort((a, b) => a.t - b.t);
    const mocks = st.mocks.filter((m) => m.finished && !m.discarded);
    const unmarked = st.mocks.filter((m) => m.submittedAt && !m.finished && !m.discarded);
    const examShort = (m) => (C.exam(m.examId) ? C.exam(m.examId).short || C.exam(m.examId).name : 'Mock');

    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Progress', sub: 'Measured by what you can recall and write — not by time spent or pages viewed.' })}
      <div class="grid">
        <div class="card stat"><strong>${studied}/${totalCards}</strong><span>cards studied</span></div>
        <div class="card stat"><strong>${st.log.length}</strong><span>reviews</span></div>
        <div class="card stat"><strong>${Math.round(minutes)}</strong><span>minutes of practice</span></div>
        <div class="card stat"><strong>${daysActive}</strong><span>days studied</span></div>
      </div>

      <section class="card" style="margin-top:1rem"><h2>Predicted recall by exam</h2>
        ${C.exams.map((e) => { const r = S.examReadiness(e); const past = S.examPast(e); return html`
          <div class="meter-row"><span>${e.name} ${past ? html`<span class="badge">past</span>` : ''}</span><span class="small muted">${U.pct(r.mean)} · ${r.ready}/${r.total} ready</span>
          ${ui.progressBar(r.mean, { label: `${e.name} predicted recall` })}</div>`; })}
        <p class="small muted mt1 mb0">Predicted recall on exam day is computed from the memory model (FSRS) using your actual review history. Unstudied terms count as zero.</p>
      </section>

      <div class="grid-2" style="margin-top:1rem">
        <section class="card"><h2>Reviews, last 14 days</h2>${bars(reviews14, last14.map((t) => 'SMTWTFS'[new Date(U.studyDayStart(t)).getDay()]), { title: 'Reviews per day' })}</section>
        <section class="card"><h2>Due, next 7 days</h2>${bars(forecast, next7.map((t, k) => k === 0 ? 'Now' : 'SMTWTFS'[new Date(U.studyDayStart(t)).getDay()]), { title: 'Cards due per day' })}
          <p class="small muted mt1 mb0">Short daily sessions keep this flat. Skipped days pile up.</p></section>
      </div>

      <section class="card" style="margin-top:1rem"><h2>Calibration</h2>
        <p class="small muted">From your quiz answers. Well-calibrated students are right about 90%+ of the time when “certain”. If your “certain” accuracy is low, you are overconfident — the most dangerous state before an exam.</p>
        ${st.calib.length ? html`<table class="table"><thead><tr><th>When you felt…</th><th>Answers</th><th>You were right</th><th></th></tr></thead><tbody>
          ${calib.map((x) => html`<tr><td>${calLabel[x.c]}</td><td>${x.n}</td><td>${x.acc == null ? '—' : U.pct(x.acc)}</td><td style="width:40%">${x.acc == null ? '' : ui.progressBar(x.acc, { label: `${calLabel[x.c]} accuracy` })}</td></tr>`)}
        </tbody></table>${calib[2].n >= 5 && calib[2].acc < 0.8 ? html`<div class="callout warn">${ui.icon('flag')}<div>When you feel certain you are right only ${U.pct(calib[2].acc)} of the time. Slow down on “easy” questions and test yourself on the terms you think you know.</div></div>` : ''}`
          : html`<p class="muted mb0">Take a <a href="#/quiz">quiz</a> to see your calibration.</p>`}
      </section>

      <div class="grid-2" style="margin-top:1rem">
        <section class="card"><h2>ID Gym</h2>
          ${ids.length ? html`<p>${ids.length} scored IDs · average of last 10: <strong>${(U.mean(ids.slice(-10).map((x) => x.score)) || 0).toFixed(1)}/10</strong></p>
            ${bars(ids.slice(-14).map((x) => x.score), ids.slice(-14).map(() => ''), { title: 'Recent ID scores out of 10' })}`
            : html`<p class="muted mb0">No scored IDs yet. <a href="#/idgym">Write one</a> — 8 minutes.</p>`}
        </section>
        <section class="card"><h2>Mock exams</h2>
          ${mocks.length || unmarked.length ? html`<table class="table"><tbody>
            ${unmarked.slice().reverse().map((m) => html`<tr><td>${U.fmtDate(m.startedAt)}</td><td>${examShort(m)}</td><td><span class="badge warn">Not marked yet</span></td><td><a href="#/mock/${m.id}">Mark it</a></td></tr>`)}
            ${mocks.slice(-6).reverse().map((m) => html`<tr><td>${U.fmtDate(m.startedAt)}</td><td>${examShort(m)}</td><td><strong>${m.total}/${m.format === 'ids' ? 50 : 100}</strong></td><td><a href="#/mock/${m.id}">Review</a></td></tr>`)}</tbody></table>`
            : html`<p class="muted mb0">No mock exams yet. <a href="#/mock">Take one</a> two days before the exam.</p>`}
        </section>
      </div>

      <section class="card" style="margin-top:1rem"><h2>Weakest terms right now</h2>
        <div class="chips">${S.weakTerms(S.activeExam(), 12).map((w) => html`<a class="chip" href="#/terms/${w.t.id}">${V.masteryDot(w.t.id)} ${U.md(w.t.term)}</a>`)}</div>
        <div class="btn-row" style="margin-top:.8rem"><a class="btn" href="#/review?terms=${S.weakTerms(S.activeExam(), 12).map((w) => w.t.id).join(',')}">Drill these</a></div>
      </section>
    `);
  };
})(typeof self !== 'undefined' ? self : this);
