/*
 * Mock exam — the real format under real time pressure (transfer-appropriate practice):
 * 10 ID terms (choose 5) + essay prompts (choose 1), 90 minutes. Work autosaves; the clock keeps
 * running if you leave. Afterwards, mark each answer against the model with the rubric.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, grader: G } = H30;
  const { html } = U;

  const active = () => store.state.mocks.find((m) => !m.submittedAt);
  const byId = (id) => store.state.mocks.find((m) => m.id === id);

  /** Pick 10 terms like a GSI would: mostly core terms, spread across readings. */
  function drawTerms(exam, n, rand) {
    const terms = S.scopeTerms(exam).filter((t) => t.significance && t.significance.length);
    const weight = (t) => ({ 3: 6, 2: 2.5, 1: 0.4 }[t.importance] || 1);
    const perReading = {};
    const chosen = [];
    const pool = terms.slice();
    while (chosen.length < n && pool.length) {
      const total = U.sum(pool.map(weight));
      let x = rand() * total;
      let k = pool.findIndex((t) => (x -= weight(t)) <= 0);
      if (k < 0) k = pool.length - 1;
      const t = pool.splice(k, 1)[0];
      const r = t.readings[0];
      if ((perReading[r] || 0) >= 3 && pool.some((p) => (perReading[p.readings[0]] || 0) < 3)) continue;
      perReading[r] = (perReading[r] || 0) + 1;
      chosen.push(t.id);
    }
    return chosen;
  }

  V.mockIndex = function (main) {
    const exam = S.activeExam();
    const cur = active();
    const done = store.state.mocks.filter((m) => m.finished).slice().reverse();
    const prompts = C.essays.filter((e) => e.exam === exam.id);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Mock exam', sub: html`Rehearse the real thing: <strong>10 terms — write 5 IDs</strong> (10 pts each) and <strong>1 essay</strong> (50 pts) in <strong>90 minutes</strong>. Treat it like the exam: no notes, phone away.` })}
      ${cur ? html`<div class="callout warn">${ui.icon('timer')}<div><strong>You have a mock exam in progress</strong> (${C.exam(cur.examId).name}, started ${U.fmtTime(cur.startedAt)} ${U.fmtDate(cur.startedAt)}).
        <div class="btn-row" style="margin-top:.6rem"><a class="btn btn-primary" href="#/mock/run">Resume</a><button class="btn btn-danger" id="discard">Discard it</button></div></div></div>` : ''}
      <form class="card" id="mform" style="margin-top:1rem">
        <h2>Start a new mock</h2>
        <label class="field"><span>Exam</span><select name="exam">${C.exams.map((e) => html`<option value="${e.id}" ${e.id === exam.id ? U.raw('selected') : ''}>${e.name} (weeks ${S.scopeWeeks(e).join(', ')})</option>`)}</select></label>
        <div class="field"><span class="field-label">Format</span>${ui.segmented('format', [{ value: 'full', label: 'Full · 90 min' }, { value: 'ids', label: 'IDs only · 40 min' }], 'full', { label: 'Format' })}</div>
        <label class="check"><input type="checkbox" name="worry"> Start with a 2-minute “worry write” (helps if exams make you anxious)</label>
        <button class="btn btn-primary btn-lg" type="submit" ${cur ? U.raw('disabled') : ''}>${ui.icon('play')} Start the clock</button>
        ${prompts.length ? '' : html`<p class="small muted mt1 mb0">No essay prompts are written for this exam yet; the essay part will use prompts from other exams.</p>`}
      </form>
      ${done.length ? html`<section class="card" style="margin-top:1rem"><h2>Past mock exams</h2>
        <table class="table"><thead><tr><th>Date</th><th>Exam</th><th>IDs</th><th>Essay</th><th>Total</th><th></th></tr></thead><tbody>
        ${done.map((m) => html`<tr><td>${U.fmtDate(m.startedAt)}</td><td>${C.exam(m.examId).short || C.exam(m.examId).name}</td><td>${m.idTotal}/50</td><td>${m.format === 'ids' ? '—' : `${m.essayTotal}/50`}</td><td><strong>${m.total}/${m.format === 'ids' ? 50 : 100}</strong></td><td><a href="#/mock/${m.id}">Review</a></td></tr>`)}
        </tbody></table></section>` : ''}
    `);
    const d = main.querySelector('#discard');
    if (d) d.addEventListener('click', async () => {
      if (await ui.confirm('Discard the mock exam in progress? Your answers will be lost.', { ok: 'Discard', danger: true })) {
        store.update((st) => { st.mocks = st.mocks.filter((m) => m.submittedAt); });
        H30.router.refresh();
      }
    });
    main.querySelector('#mform').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const ex = C.exam(fd.get('exam'));
      const format = fd.get('format');
      if (fd.get('worry')) {
        await ui.modal({ title: 'Worry write (2 minutes)', body: html`<p class="small muted">Write freely about how you feel about this exam. Nobody will read it — it is not saved. Putting worries on paper frees up working memory.</p><textarea rows="6" aria-label="Worry write"></textarea>`, actions: [{ label: 'Done — start the exam', value: true, primary: true }] });
      }
      const rand = U.rng(Date.now() % 1e9);
      const terms = drawTerms(ex, 10, rand);
      let prompts = C.essays.filter((p) => p.exam === ex.id);
      if (!prompts.length) prompts = C.essays.slice();
      const m = {
        id: U.uid(), examId: ex.id, format, startedAt: Date.now(), durationSec: format === 'ids' ? 40 * 60 : 90 * 60,
        terms, prompts: U.sample(prompts, Math.min(2, prompts.length), rand).map((p) => p.id),
        chosen: [], answers: {}, essayId: null, essayText: '', scores: {}, finished: false,
      };
      if (format === 'ids') m.prompts = [];
      store.update((st) => { st.mocks.push(m); });
      store.flush();
      H30.router.go('#/mock/run');
    });
  };

  V.mockRun = function (main) {
    const m = active();
    if (!m) { H30.router.go('#/mock'); return; }
    let unsaved = false;
    const save = U.debounce(() => { store.update(() => {}); unsaved = false; }, 800);
    const elapsed = () => (Date.now() - m.startedAt) / 1000;
    const left = () => m.durationSec - elapsed();

    function render() {
      ui.setHTML(main, html`
        <h1 class="sr-only">Mock exam in progress</h1>
        <div class="sticky-bar row between">
          <span class="timer-pill" id="tp" role="timer">${ui.icon('timer')} ${U.fmtDuration(Math.max(0, left()))}</span>
          <span class="small" id="chosen-count">${m.chosen.length}/5 IDs chosen</span>
          <button class="btn btn-primary btn-sm" id="submit">Submit exam</button>
        </div>
        <section class="card">
          <h2>Part I — Identifications <span class="muted small">(choose 5 of 10 · 10 points each)</span></h2>
          <p class="small muted">For each: 1–2 sentences identifying the term, then 2–3 sentences of analysis — <em>By looking at X, we can see Y, which is significant because Z.</em></p>
          <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:.5rem">
            ${m.terms.map((id) => { const t = C.term(id); const on = m.chosen.includes(id); return html`<label class="exam-term ${on ? 'chosen' : ''}"><input type="checkbox" data-choose="${id}" ${on ? U.raw('checked') : ''} ${!on && m.chosen.length >= 5 ? U.raw('disabled') : ''}> <span>${U.md(t.term)}</span></label>`; })}
          </div>
          <div class="stack" style="margin-top:1rem">${m.chosen.map((id, k) => html`<label class="field"><span>${k + 1}. ${U.md(C.term(id).term)}</span>
            <textarea rows="7" data-answer="${id}">${m.answers[id] || ''}</textarea><span class="wordcount" data-wc="${id}">${U.words(m.answers[id] || '')} words</span></label>`)}</div>
        </section>
        ${m.prompts.length ? html`<section class="card">
          <h2>Part II — Essay <span class="muted small">(choose 1 · 50 points)</span></h2>
          ${m.prompts.map((pid) => { const p = C.essay(pid); return html`<label class="check" style="align-items:flex-start"><input type="radio" name="essay" value="${pid}" ${m.essayId === pid ? U.raw('checked') : ''}><span class="prose" style="font-size:1rem">${U.md(p.prompt)}</span></label>`; })}
          <label class="sr-only" for="essay-text">Your essay</label>
          <textarea id="essay-text" class="essay" placeholder="Choose a prompt, plan for 5 minutes, then write…">${m.essayText || ''}</textarea>
          <div class="wordcount" id="essay-wc">${U.words(m.essayText || '')} words</div>
        </section>` : ''}
        <p class="small muted center">Your work saves automatically on this device. The clock keeps running if you leave this page.</p>
      `);
    }
    render();

    main.addEventListener('change', (e) => {
      const c = e.target.closest('[data-choose]');
      if (c) {
        const id = c.dataset.choose;
        if (c.checked && m.chosen.length < 5) m.chosen.push(id);
        if (!c.checked) {
          if ((m.answers[id] || '').trim() && !confirm('Unselect this term? What you wrote for it will be kept but not marked.')) { c.checked = true; return; }
          m.chosen = m.chosen.filter((x) => x !== id);
        }
        save(); render();
        const ta = main.querySelector(`[data-answer="${id}"]`); if (ta) ta.focus();
      }
      if (e.target.name === 'essay') { m.essayId = e.target.value; save(); }
    });
    main.addEventListener('input', (e) => {
      const a = e.target.closest('[data-answer]');
      if (a) { m.answers[a.dataset.answer] = a.value; main.querySelector(`[data-wc="${a.dataset.answer}"]`).textContent = `${U.words(a.value)} words`; unsaved = true; save(); }
      if (e.target.id === 'essay-text') { m.essayText = e.target.value; main.querySelector('#essay-wc').textContent = `${U.words(e.target.value)} words`; unsaved = true; save(); }
    });
    const tp = () => main.querySelector('#tp');
    const announced = {};
    const tick = setInterval(() => {
      const l = left();
      const el = tp(); if (!el) return;
      el.innerHTML = String(html`${ui.icon('timer')} ${l > 0 ? U.fmtDuration(l) : 'Time is up'}`);
      el.classList.toggle('low', l < 300);
      [[m.durationSec / 2, 'Halfway point.'], [600, 'Ten minutes left.'], [300, 'Five minutes left — finish your sentences.'], [0, 'Time is up. Submit your exam.']].forEach(([at, say]) => {
        if (l <= at && !announced[at] && elapsed() > 2) { announced[at] = true; ui.announce(say); if (at <= 300) ui.toast(say, at === 0 ? 'danger' : 'info', 4000); }
      });
    }, 500);
    main.addEventListener('click', async (e) => {
      if (!e.target.closest('#submit')) return;
      if ((m.essayText || '').trim() && !m.essayId && m.prompts.length) {
        if (m.prompts.length === 1) m.essayId = m.prompts[0];
        else {
          ui.toast('Tick which essay prompt you answered before submitting.', 'danger', 4000);
          const r = main.querySelector('input[name="essay"]'); if (r) r.focus();
          return;
        }
      }
      const remaining = left();
      if (remaining > 60 && !(await ui.confirm(`You still have ${U.fmtDuration(remaining)} left. Submit now?`, { ok: 'Submit' }))) return;
      m.submittedAt = Date.now();
      m.durationUsed = Math.round(Math.min(elapsed(), m.durationSec * 2));
      store.update(() => {});
      store.flush();
      H30.router.go(`#/mock/${m.id}`);
    });
    const beforeUnload = (e) => { if (unsaved) { store.flush(); } };
    root.addEventListener('beforeunload', beforeUnload);
    return () => { clearInterval(tick); root.removeEventListener('beforeunload', beforeUnload); store.flush(); };
  };

  V.mockReview = function (main, { params }) {
    const m = byId(params.id);
    if (!m) { ui.setHTML(main, ui.emptyState({ title: 'Mock exam not found', action: html`<a class="btn" href="#/mock">Mock exams</a>` })); return; }
    if (!m.submittedAt) { H30.router.go('#/mock/run'); return; }
    const RUB = V.ID_RUBRIC;
    const ERUB = V.ESSAY_RUBRIC;
    m.scores = m.scores || {};
    const essay = m.essayId ? C.essay(m.essayId) : null;
    const skipped = m.terms.filter((id) => !m.chosen.includes(id));

    function totals() {
      const idTotal = U.sum(m.chosen.map((id) => U.sum(Object.values(m.scores[id] || {}))));
      const essayTotal = U.sum(Object.values(m.scores.__essay || {}));
      const idsDone = m.chosen.every((id) => RUB.every((r) => (m.scores[id] || {})[r.id] != null));
      const essayDone = m.format === 'ids' || !essay || ERUB.every((r) => (m.scores.__essay || {})[r.id] != null);
      return { idTotal, essayTotal, idsDone, essayDone };
    }

    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `${C.exam(m.examId).name} · ${U.fmtDate(m.startedAt)} · ${U.fmtDuration(m.durationUsed || 0)} used`, title: m.finished ? `Mock exam: ${m.total}/${m.format === 'ids' ? 50 : 100}` : 'Mark your mock exam',
        sub: m.finished ? '' : 'Compare each answer with the model and score it with the rubric. Be as strict as your GSI would be.' })}
      ${m.chosen.length < 5 ? html`<div class="callout bad">${ui.icon('flag')}<div>You answered ${m.chosen.length} of 5 IDs. On the real exam, an unanswered ID is 10 points lost — always write something.</div></div>` : ''}
      ${m.chosen.map((id, k) => { const t = C.term(id); const ans = m.answers[id] || ''; const chk = G.checkId(ans, t); return html`
        <section class="card" style="margin-top:1rem">
          <h2>ID ${k + 1}: ${U.md(t.term)}</h2>
          <div class="split">
            <div><h3>Your answer</h3><p class="answer-text">${ans || '(blank)'}</p>
              <ul class="checks small">${chk.checks.map((c) => html`<li><span class="${c.ok ? 'ok' : 'no'}">${ui.icon(c.ok ? 'check' : 'x', { size: 16 })}</span><span>${c.label} — <span class="muted">${c.detail}</span></span></li>`)}</ul></div>
            <div><h3>Model</h3><p class="prose" style="max-width:none;font-size:1rem">${U.md(t.identification)}</p>${(t.significance || []).slice(0, 2).map((s) => ui.xyz(s, { labels: false }))}</div>
          </div>
          <table class="rubric" style="margin-top:.8rem"><tbody>${RUB.map((r) => html`<tr><td><strong>${r.label}</strong> <span class="small muted">/ ${r.max}</span></td>
            <td><div class="pts" role="group" aria-label="${r.label}">${Array.from({ length: r.max + 1 }, (_, v) => html`<button data-t="${id}" data-r="${r.id}" data-v="${v}" aria-pressed="${String((m.scores[id] || {})[r.id] === v)}">${v}</button>`)}</div></td></tr>`)}</tbody></table>
        </section>`; })}
      ${m.format !== 'ids' && essay ? html`<section class="card" style="margin-top:1rem">
        <h2>Essay</h2><p class="small muted">${U.md(essay.prompt)}</p>
        <div class="split"><div><h3>Your essay</h3><p class="answer-text">${m.essayText || '(blank)'}</p></div>
          <div><h3>Model plan</h3>${(essay.thesisOptions || []).slice(0, 1).map((t) => html`<p>${U.md(t.thesis)}</p>`)}<ol class="small">${(essay.outline || []).map((p) => html`<li><strong>${U.md(p.claim)}</strong><ul>${(p.evidence || []).map((ev) => html`<li>${U.md(ev)}</li>`)}</ul></li>`)}</ol></div></div>
        <table class="rubric" style="margin-top:.8rem"><tbody>${ERUB.map((r) => html`<tr><td><strong>${r.label}</strong> <span class="small muted">/ ${r.max}</span><div class="small muted">${r.hint}</div></td>
          <td style="width:7rem"><select data-er="${r.id}" aria-label="${r.label}"><option value="">–</option>${Array.from({ length: r.max + 1 }, (_, v) => html`<option value="${v}" ${(m.scores.__essay || {})[r.id] === v ? U.raw('selected') : ''}>${v}</option>`)}</select></td></tr>`)}</tbody></table>
      </section>` : m.format !== 'ids' && (m.essayText || '').trim() ? html`<section class="card" style="margin-top:1rem">
        <h2>Essay</h2><p class="answer-text">${m.essayText}</p>
        <p class="small">Which prompt did you answer? Choose it to compare with the model and score it.</p>
        <div class="btn-row">${m.prompts.map((pid) => html`<button class="btn btn-sm" data-pick-essay="${pid}">${U.md(C.essay(pid).title)}</button>`)}</div>
      </section>` : m.format !== 'ids' ? html`<div class="callout warn" style="margin-top:1rem">${ui.icon('info')}<div>No essay was written — that is 50 points on the real exam.</div></div>` : ''}
      ${skipped.length ? html`<section class="card" style="margin-top:1rem"><h2>The 5 you skipped</h2>
        <p class="small muted">If you skipped a term because you couldn't identify it, that is a gap the real exam could expose.</p>
        <div class="chips">${skipped.map((id) => html`<a class="chip" href="#/terms/${id}">${U.md(C.term(id).term)}</a>`)}</div>
        <div class="btn-row" style="margin-top:.8rem"><a class="btn" href="#/review?terms=${skipped.join(',')}">Drill the skipped terms</a></div></section>` : ''}
      <section class="card" style="margin-top:1rem"><div class="row between"><span class="score-big" id="tot"></span><button class="btn btn-primary" id="finish">Save results</button></div></section>
    `);
    function updateTotal() {
      const t = totals();
      main.querySelector('#tot').textContent = `${t.idTotal + (m.format === 'ids' ? 0 : t.essayTotal)} / ${m.format === 'ids' ? 50 : 100}`;
      main.querySelector('#finish').disabled = !(t.idsDone && t.essayDone);
      main.querySelector('#finish').textContent = t.idsDone && t.essayDone ? (m.finished ? 'Update results' : 'Save results') : 'Score every criterion to save';
    }
    main.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) {
        const s = (m.scores[b.dataset.t] = m.scores[b.dataset.t] || {});
        s[b.dataset.r] = +b.dataset.v;
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        updateTotal();
      }
      const pick = e.target.closest('[data-pick-essay]');
      if (pick) { m.essayId = pick.dataset.pickEssay; store.update(() => {}); H30.router.refresh(); return; }
      if (e.target.closest('#finish')) {
        const t = totals();
        const firstSave = !m.finished;
        m.idTotal = t.idTotal; m.essayTotal = m.format === 'ids' ? 0 : t.essayTotal; m.total = m.idTotal + m.essayTotal; m.finished = true;
        store.update((st) => {
          // Re-saving updates the attempts this mock already recorded instead of adding new ones.
          for (const id of m.chosen) {
            const score = U.sum(Object.values(m.scores[id] || {}));
            const list = (st.idgym[id] = st.idgym[id] || []);
            const prev = list.find((x) => x.mock === m.id);
            if (prev) prev.score = score;
            else list.push({ t: S.now(), level: 3, score, max: 10, sec: 0, mock: m.id });
          }
        });
        const weak = m.chosen.filter((id) => U.sum(Object.values(m.scores[id] || {})) < 7).concat(skipped);
        S.flagForReview(weak);
        if (firstSave) S.logMinutes((m.durationUsed || 0) / 60);
        ui.toast(`Saved: ${m.total}/${m.format === 'ids' ? 50 : 100}. Weak and skipped terms are due for review.`, 'good', 3500);
        H30.router.refresh();
      }
    });
    main.addEventListener('change', (e) => {
      const s = e.target.closest('[data-er]');
      if (s) { (m.scores.__essay = m.scores.__essay || {})[s.dataset.er] = s.value === '' ? null : +s.value; updateTotal(); }
    });
    updateTotal();
  };
})(typeof self !== 'undefined' ? self : this);
