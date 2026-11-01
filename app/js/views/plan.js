/*
 * Plan & grades — exam dates, the day-by-day plan to the next exam, and a grade calculator that tells
 * the student exactly what they need on the remaining exams (specific goals beat "do your best").
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  function toInputValue(t) {
    const d = new Date(t);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function gradeCalc(grades) {
    const comps = C.course.grading;
    const known = comps.filter((c) => grades[c.id] != null && grades[c.id] !== '');
    const unknown = comps.filter((c) => !known.includes(c));
    const earned = U.sum(known.map((c) => (c.weight * +grades[c.id]) / 100));
    const wKnown = U.sum(known.map((c) => c.weight));
    const wUnknown = U.sum(unknown.map((c) => c.weight));
    const current = wKnown ? (earned / wKnown) * 100 : null;
    const targets = C.course.letterGrades.slice(0, 4).map((g) => {
      const need = wUnknown ? ((g.min - earned) / wUnknown) * 100 : null;
      return { letter: g.letter, min: g.min, need, feasible: need == null ? earned >= g.min : need <= 100, done: need != null && need <= 0 };
    });
    return { known, unknown, earned, current, targets, wUnknown };
  }
  V.gradeCalc = gradeCalc;

  V.plan = function (main) {
    const st = store.state;
    const g = gradeCalc(st.grades);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Plan & grades', sub: 'A day-by-day plan to your next exam, built on spacing and retrieval — plus exactly what you need on each exam for an A+.' })}

      <section class="card">
        <h2>Exam dates</h2>
        <div class="grid-3">${C.exams.map((e) => html`<label class="field"><span>${e.name}${S.examDateIsEstimate(e) ? html` <span class="badge warn">estimate</span>` : ''}</span>
          <input type="datetime-local" data-exam="${e.id}" value="${toInputValue(S.examTime(e))}"></label>`)}</div>
        ${(C.exam('final') || {}).note ? html`<p class="small muted">${C.exam('final').note}</p>` : ''}
        <div class="field"><span class="field-label">Final exam scope</span>
          ${ui.segmented('finalScope', [{ value: 'new', label: 'Weeks 12–15 only' }, { value: 'cumulative', label: 'Cumulative (whole course)' }], st.settings.finalScope, { label: 'Final exam scope' })}
          <p class="hint">The syllabus doesn't say whether the final is cumulative. Ask your GSI; switch this when you know.</p></div>
        <label class="field" style="max-width:16rem"><span>Daily study budget (minutes)</span><input type="number" id="mins" min="15" max="300" step="5" value="${st.settings.dailyMinutes}"></label>
      </section>

      <section class="card" style="margin-top:1rem" id="plan-card" aria-live="polite">${planCardHTML()}</section>

      <section class="card" style="margin-top:1rem">
        <h2>Grade calculator</h2>
        <p class="small muted">Enter what you know (percentages). Leave blank anything not graded yet. Weights from the syllabus; grades within 0.5% are bumped up, so the A+ line is 96.5%.</p>
        <div class="grid-3">${C.course.grading.map((c) => html`<label class="field"><span>${c.label} <span class="muted small">(${c.weight}%)</span></span>
          <input type="number" min="0" max="110" step="0.1" data-grade="${c.id}" value="${st.grades[c.id] == null ? '' : st.grades[c.id]}" placeholder="—"></label>`)}</div>
        <div id="gcalc" aria-live="polite">${calcHTML(g)}</div>
      </section>
    `);

    // Re-render only the plan card (never the inputs) so typing a date is not interrupted mid-entry.
    const refreshPlan = () => { ui.setHTML(main.querySelector('#plan-card'), planCardHTML()); H30.renderChrome(); };
    main.addEventListener('change', (e) => {
      const ex = e.target.closest('[data-exam]');
      if (ex && ex.value && U.parseLocal(ex.value)) {
        store.updateSettings((st) => { st.examDates[ex.dataset.exam] = ex.value; });
        refreshPlan();
      }
      if (e.target.name === 'finalScope') { store.updateSettings((st) => { st.finalScope = e.target.value; }); refreshPlan(); }
      if (e.target.id === 'mins') {
        const v = U.clamp(Math.round(+e.target.value) || 60, 15, 300);
        store.updateSettings((st) => { st.dailyMinutes = v; });
        refreshPlan();
      }
    });
    // Each grade field saves itself immediately (the store batches the write), so quick Tab-and-type
    // never drops a field, and untouched fields never overwrite values another tab saved.
    const recalc = U.debounce(() => ui.setHTML(main.querySelector('#gcalc'), calcHTML(gradeCalc(store.state.grades))), 200);
    main.addEventListener('input', (e) => {
      const gi = e.target.closest('[data-grade]');
      if (!gi) return;
      const v = gi.value === '' || !Number.isFinite(+gi.value) ? null : +gi.value;
      store.updateGrades((g) => { g[gi.dataset.grade] = v; });
      recalc();
    });
  };

  function planCardHTML() {
    const exam = S.activeExam();
    const plan = V.planFor(exam);
    return html`
        <div class="card-head"><h2>Your plan for ${exam.name}</h2>${plan && plan.daysLeft >= 0 ? html`<span class="badge info">${plan.daysLeft} day${plan.daysLeft === 1 ? '' : 's'} left</span>` : ''}</div>
        ${plan && plan.over ? html`<p class="muted">${exam.name} is over. ${S.allExamsOver() ? 'All of this course’s exams are done.' : 'Choose the next exam in the “Studying for” menu.'}</p>` : plan ? html`
          ${plan.warnings.map((w) => html`<div class="callout warn" style="margin-bottom:.8rem">${ui.icon('info')}<div class="small">${w}</div></div>`)}
          ${plan.days.map((d) => html`<details class="disclosure" ${d.isToday ? U.raw('open') : ''}>
            <summary><span>${d.isToday ? 'Today' : U.fmtDate(d.t)} · <span class="muted" style="font-weight:500">${{ learn: 'Learn & relearn', mock: 'Mock exam day', light: 'Light review + sleep', exam: 'Exam day' }[d.role]}</span></span>
              <span class="small muted" style="font-weight:500;margin-left:auto">${d.minutes} min${d.overBudget ? ' ⚠' : ''}</span></summary>
            <div class="disclosure-body"><ul>${d.tasks.map((t) => html`<li>${t.route ? html`<a href="${t.route}">${t.title}</a>` : t.title}${t.minutes ? html` <span class="small muted">(${t.minutes} min)</span>` : ''}${t.detail ? html`<br><span class="small muted">${t.detail}</span>` : ''}</li>`)}</ul></div>
          </details>`)}
        ` : html`<p class="muted">Set the exam date above to generate a plan.</p>`}
        <p class="small muted mt1 mb0">Why this shape? New material is spread across the early days (spacing), every day starts with due reviews (successive relearning), you rehearse the real format two days out (a mock exam), and the last day is light so you sleep well — sleep consolidates memory.</p>`;
  }

  function calcHTML(g) {
    if (!g.known.length) return html`<p class="muted mb0">Enter at least one grade to see what you need.</p>`;
    const remaining = g.unknown.map((c) => c.label.toLowerCase()).join(', ');
    return html`
      <p>Weighted average so far: <strong>${g.current.toFixed(1)}%</strong> on ${100 - g.wUnknown}% of the grade.</p>
      ${g.unknown.length ? html`<table class="table"><thead><tr><th>Target</th><th>You need on average on the remaining ${g.wUnknown}% (${remaining})</th></tr></thead><tbody>
        ${g.targets.map((t) => html`<tr><td><strong>${t.letter}</strong> (≥ ${t.min}%)</td><td>${t.done ? html`<span class="badge good">secured</span>` : t.feasible ? html`<strong>${t.need.toFixed(1)}%</strong>` : html`<span class="badge bad">not reachable (${t.need.toFixed(1)}% needed)</span>`}</td></tr>`)}
      </tbody></table>` : html`<p><strong>Final grade: ${g.current.toFixed(1)}%</strong> — ${((C.course.letterGrades.find((x) => g.current >= x.min)) || { letter: 'below C-' }).letter}</p>`}
      <p class="small muted mb0">On a 100-point exam, each ID is 10 points: the difference between a 94 and a 97 is often one sharper Y and a few more specific dates and names.</p>`;
  }
})(typeof self !== 'undefined' ? self : this);
