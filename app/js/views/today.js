/*
 * Today — answers one question: "what should I do right now?" (Hick's law: one primary action).
 * Shows the exam countdown, predicted recall on exam day, today's plan, weekly consistency and weak spots.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, planner: P } = H30;
  const { html } = U;

  V.lateBanner = lateBanner;
  function lateBanner() {
    const h = new Date(S.now()).getHours();
    if (h >= 23 || h < 5) {
      return html`<div class="callout warn banner-late" role="note">${ui.icon('moon')}<div><strong>It's late.</strong> Sleep is when today's studying gets consolidated into memory. Finish this session and get some rest — your reviews will be waiting tomorrow.</div></div>`;
    }
    return '';
  }

  function planFor(exam) {
    const t = S.examTime(exam);
    if (!t) return null;
    const fresh = S.newCards(exam);
    // Planner buckets follow the new-card tiers: 3 = core (★★★ IDs), 2 = ★★ and reading checks, 1 = the rest.
    const nb = { 3: 0, 2: 0, 1: 0 };
    fresh.forEach((c) => { const tier = C.tierOf(c); nb[tier === 0 ? 3 : tier === 1 ? 2 : 1] += 1; });
    const weeks = S.scopeWeeks(exam).map((w) => C.week(w)).filter((w) => w && w.readings.length).map((w) => ({ week: w.week, label: w.title }));
    return P.buildPlan({
      now: S.now(), examTime: t, dailyMinutes: store.state.settings.dailyMinutes, newByImportance: nb,
      dueToday: S.dueCards(exam).length, learned: S.scopeCards(exam).length - fresh.length, weeks,
      essayPrompts: C.essays.filter((e) => e.exam === exam.id).length,
      mockDone: store.state.mocks.some((m) => m.examId === exam.id && m.finished && !m.discarded),
      examOver: S.examPast(exam),
    });
  }
  V.planFor = planFor;

  V.today = function (main) {
    const exam = S.activeExam();
    const t = S.examTime(exam);
    const days = S.daysUntil(exam);
    const rd = S.examReadiness(exam);
    const due = S.dueCards(exam).length;
    const fresh = S.newCards(exam).length;
    const next = S.nextAction(exam);
    const plan = planFor(exam);
    const today = plan && plan.days[0];
    // Checkmarks belong to the plan's day (study day; the exam's own date on exam day) and to this exam.
    const dayKey = today ? today.key : U.dayKey(S.now());
    const doneKey = (kind) => `${exam.id}:${kind}`;
    const dayState = store.state.plan[dayKey] || {};
    const week = S.daysStudiedThisWeek();
    const weak = S.weakTerms(exam, 5);
    const weeks = S.scopeWeeks(exam).map((w) => C.week(w)).filter((w) => w && w.readings.length);
    const estimate = S.examDateIsEstimate(exam);

    let countdown;
    if (days == null) countdown = html`<div class="countdown">TBA</div>`;
    else if (days < 0) countdown = html`<div class="countdown">Done<small>${exam.name} was ${U.fmtDate(t)}</small></div>`;
    else if (days === 0) countdown = html`<div class="countdown">Today<small>${exam.name}</small></div>`;
    else countdown = html`<div class="countdown">${days}<small>${days === 1 ? 'day' : 'days'} until ${exam.name}</small></div>`;

    ui.setHTML(main, html`
      ${lateBanner()}
      ${ui.pageHeader({ kicker: U.fmtDate(today ? today.t : U.studyDayStart(S.now())), title: 'Today', sub: html`Studying for <strong>${exam.name}</strong>${t ? html` — ${U.fmtDate(t)}${estimate ? html` <a href="#/plan" class="small">(estimated date — set it)</a>` : ''}` : ''}. Weeks ${S.scopeWeeks(exam).join(', ')}.` })}

      <a class="next-action" href="${next.route}" style="margin-bottom:1rem">
        ${ui.icon('play', { size: 26 })}
        <span class="na-text"><strong>${next.title}</strong><span>${next.detail}${next.minutes ? ` · about ${next.minutes} min` : ''}</span></span>
        ${ui.icon('arrowR')}
      </a>

      <section class="card hero" aria-label="Exam readiness">
        ${ui.ring(rd.mean, { size: 112, stroke: 10, label: U.pct(rd.mean), sub: 'predicted recall' })}
        <div>
          ${countdown}
          <p class="muted small mt1 mb0 explain">Predicted recall on exam day across ${rd.total} terms, from your review history (unstudied terms count as 0).</p>
          <div class="row mt1">
            <div class="stat"><strong>${rd.ready}/${rd.total}</strong><span>terms exam-ready</span></div>
            <div class="stat"><strong>${due}</strong><span>cards due</span></div>
            <div class="stat"><strong>${fresh}</strong><span>cards not started</span></div>
          </div>
        </div>
      </section>
      ${exam.id === 'final' && !S.examPast(exam) && V.finalTodayCard ? V.finalTodayCard() : ''}

      <div class="grid-2 mt1" style="margin-top:1rem">
        <section class="card" aria-labelledby="plan-h">
          <div class="card-head"><h2 id="plan-h">Today's plan</h2>${today ? html`<span class="muted small">≈ ${today.minutes} min</span>` : ''}</div>
          ${today ? html`
            <div class="tasks">${today.tasks.map((task, i) => html`
              <div class="task ${dayState.done && dayState.done[doneKey(task.kind)] ? 'done' : ''}">
                <input type="checkbox" id="task-${i}" data-task="${doneKey(task.kind)}" ${dayState.done && dayState.done[doneKey(task.kind)] ? U.raw('checked') : ''} aria-label="Mark done: ${task.title}">
                <div class="task-body">
                  <label for="task-${i}" class="task-title">${task.route ? html`<a href="${task.route}">${task.title}</a>` : task.title}</label>
                  ${task.detail ? html`<div class="small muted">${task.detail}</div>` : ''}
                </div>
                ${task.minutes ? html`<span class="task-min">${task.minutes} min</span>` : ''}
              </div>`)}
            </div>
            <label class="field mt1" style="margin-top:1rem"><span>When and where will you do this?</span>
              <input type="text" id="intention" placeholder="e.g. 4–5 pm at Moffitt, phone in my bag" value="${dayState.intention || ''}">
              <span class="hint">Specific if-then plans make follow-through much more likely.</span>
            </label>
            ${plan.warnings.length ? html`<div class="callout warn">${ui.icon('info')}<div class="small">${plan.warnings[0]}</div></div>` : ''}
            <p class="mb0 mt1"><a href="#/plan">See the full plan →</a></p>
          ` : plan && plan.over ? html`<p class="muted">${exam.name} is over. ${S.allExamsOver() ? 'All of this course’s exams are done — keep reviewing to retain what you learned.' : 'Choose the next exam in the “Studying for” menu.'}</p>` : html`<p class="muted">Set the exam date on the <a href="#/plan">Plan page</a> to get a day-by-day plan.</p>`}
        </section>

        <div class="stack">
          <section class="card" aria-labelledby="week-h">
            <div class="card-head"><h2 id="week-h">This week</h2><span class="muted small">${week.filter((d) => d.active).length} of 7 days</span></div>
            <div class="week-dots" role="list">${week.map((d, i) => html`<span role="listitem" class="d ${d.active ? 'on' : ''} ${i === 6 ? 'today' : ''}" title="${U.fmtDate(U.studyDayStart(d.t))}: ${d.reviews} reviews">${'SMTWTFS'[new Date(U.studyDayStart(d.t)).getDay()]}</span>`)}</div>
            <p class="small muted mt1 mb0">Short daily sessions beat one long cram. Missing a day costs nothing — just come back.</p>
          </section>
          <section class="card" aria-labelledby="weak-h">
            <div class="card-head"><h2 id="weak-h">Shore up</h2><a class="small" href="#/terms?sort=weak">All terms</a></div>
            ${weak.length ? html`<div class="stack-sm">${weak.map((w) => html`
              <div class="row between">
                <a href="#/terms/${w.t.id}">${U.md(w.t.term)}</a>
                <span class="row" style="gap:.4rem">${ui.stars(w.t.importance)}<a class="btn btn-sm" href="#/idgym/${w.t.id}">Write ID</a></span>
              </div>`)}</div>` : html`<p class="muted">Nothing yet — review some cards first.</p>`}
          </section>
        </div>
      </div>

      <section class="card" style="margin-top:1rem" aria-labelledby="weeks-h">
        <div class="card-head"><h2 id="weeks-h">Readiness by week</h2><span class="muted small">share of terms exam-ready</span></div>
        ${weeks.map((w) => { const r = S.weekReadiness(w.week, exam); return html`
          <div class="meter-row">
            <a href="#/learn/week/${w.week}">Week ${w.week} · ${w.title}</a><span class="small muted">${r.ready}/${r.total}</span>
            ${ui.progressBar(r.total ? r.ready / r.total : 0, { label: `Week ${w.week} readiness`, tone: r.ready === r.total && r.total ? 'good' : '' })}
          </div>`; })}
      </section>

      <h2 class="section-title">Jump in</h2>
      <div class="grid">
        <a class="card" href="#/review?mode=new">${ui.icon('review')} <strong>Learn new cards</strong><p class="small muted mb0">Highest-priority terms first.</p></a>
        <a class="card" href="#/idgym">${ui.icon('pen')} <strong>ID Gym</strong><p class="small muted mb0">Write IDs in the X → Y → Z framework.</p></a>
        <a class="card" href="#/essays">${ui.icon('essay')} <strong>Essay Lab</strong><p class="small muted mb0">Plan and write likely essays.</p></a>
        <a class="card" href="#/mock">${ui.icon('mock')} <strong>Mock exam</strong><p class="small muted mb0">The real format, timed: 90 minutes.</p></a>
      </div>
    `);

    main.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-task]');
      if (cb) {
        store.updateAt(['plan', dayKey], (d) => { d.done = d.done || {}; d.done[cb.dataset.task] = cb.checked; });
        cb.closest('.task').classList.toggle('done', cb.checked);
      }
    });
    const intention = main.querySelector('#intention');
    if (intention) intention.addEventListener('input', U.debounce(() => {
      store.updateAt(['plan', dayKey], (d) => { d.intention = intention.value; });
    }, 400));
  };
})(typeof self !== 'undefined' ? self : this);
