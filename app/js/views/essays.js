/*
 * Essay Lab — the 50-point essay. Practice planning (5 min) and full timed writing (40 min) on likely
 * prompts. Model material (thesis options, outline, evidence, counterarguments) stays collapsed until the
 * student has tried — generation first, comparison second.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, grader: G } = H30;
  const { html } = U;

  const RUBRIC = [
    { id: 'thesis', label: 'Thesis', max: 10, hint: 'Clear, arguable, answers the actual question in the first paragraph.' },
    { id: 'evidence', label: 'Evidence', max: 15, hint: 'Specific, accurate, from several readings and lectures (names, dates, titles, authors’ claims).' },
    { id: 'analysis', label: 'Analysis', max: 15, hint: 'Explains HOW each piece of evidence supports the thesis, using course concepts.' },
    { id: 'complexity', label: 'Complexity', max: 5, hint: 'Takes on counter-evidence or limits; avoids Whig/presentist judgments.' },
    { id: 'clarity', label: 'Organization & clarity', max: 5, hint: 'Topic sentences, logical order, a conclusion that answers “so what?”' },
  ];
  V.ESSAY_RUBRIC = RUBRIC;
  const attempts = (id) => store.state.essays[id] || [];

  V.essays = function (main) {
    const exam = S.activeExam();
    const order = [exam.id].concat(C.exams.map((e) => e.id).filter((id) => id !== exam.id));
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Essay Lab', sub: html`The essay is <strong>half the exam (50 points)</strong>. Strong essays take a clear position, use specific evidence from several readings, and explain how that evidence supports the argument.` })}
      <div class="callout">${ui.icon('timer')}<div><strong>Exam timing:</strong> ~5 minutes planning (thesis + 3 claims + evidence), ~35 minutes writing, a few minutes proofreading names and dates.</div></div>
      ${order.map((eid) => {
        const list = C.essays.filter((e) => e.exam === eid);
        if (!list.length) return '';
        return html`<h2 class="section-title">${C.exam(eid).name}</h2><div class="grid">${list.map((e) => {
          const a = attempts(e.id);
          // Only full, scored essays count toward "best N/50" (5-minute plans are rated on a different scale).
          const best = a.filter((x) => x.kind === 'full' && x.max).reduce((m, x) => Math.max(m, x.score / x.max), -1);
          return html`<a class="card" href="#/essays/${e.id}"><h3>${U.md(e.title)}</h3><p class="small muted">${U.md(e.prompt)}</p>
            <span class="small">${a.length ? `${a.length} attempt${a.length === 1 ? '' : 's'}${best >= 0 ? ` · best ${Math.round(best * 50)}/50` : ''}` : 'Not practised yet'} →</span></a>`;
        })}</div>`;
      })}
      ${C.essays.length ? '' : ui.emptyState({ title: 'No essay prompts yet', text: 'Run the content build to add them.' })}
    `);
  };

  V.essay = function (main, { params }) {
    const e = C.essay(params.id);
    if (!e) { ui.setHTML(main, ui.emptyState({ title: 'Prompt not found', level: 1, action: html`<a class="btn" href="#/essays">Essay Lab</a>` })); return; }
    const a = attempts(e.id);
    const tried = a.length > 0;
    const unscored = a.slice().reverse().find((x) => x.score == null && (x.text || '').trim());
    const keyTerms = (e.keyTerms || []).map(C.term).filter(Boolean);
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `${C.exam(e.exam).name} · Essay prompt`, title: U.md(e.title),
        actions: html`<a class="btn btn-primary" href="#/essays/${e.id}/write?mode=plan">${ui.icon('timer')} 5-minute plan</a><a class="btn" href="#/essays/${e.id}/write?mode=full">${ui.icon('pen')} Full timed essay</a>` })}
      <section class="card"><p class="prose" style="font-size:1.15rem;max-width:none">${U.md(e.prompt)}</p></section>
      ${unscored ? html`<div class="callout warn" style="margin-top:1rem">${ui.icon('pen')}<div>Your ${unscored.kind === 'plan' ? 'plan' : 'essay'} from ${U.fmtDate(unscored.t, { weekday: false })}, ${U.fmtTime(unscored.t)} hasn’t been compared with the model yet.
        <a class="btn btn-sm btn-primary" href="#/essays/${e.id}/attempt/${unscored.t}">Compare and score it</a></div></div>` : ''}
      ${tried ? '' : html`<div class="callout warn" style="margin-top:1rem">${ui.icon('info')}<div>Try a 5-minute plan <em>before</em> opening the model material below — generating your own argument first makes the comparison stick.</div></div>`}
      <div class="stack" style="margin-top:1rem">
        <details class="disclosure" ${tried ? U.raw('open') : ''}><summary>What the prompt is really asking</summary><div class="disclosure-body prose">${U.md(e.decode, { block: true })}</div></details>
        <details class="disclosure"><summary>Possible theses</summary><div class="disclosure-body">${(e.thesisOptions || []).map((t) => html`<div style="margin-bottom:.9rem"><span class="badge info">${t.stance}</span><p class="prose" style="margin-top:.3rem">${U.md(t.thesis)}</p></div>`)}</div></details>
        <details class="disclosure"><summary>Model outline with evidence</summary><div class="disclosure-body">
          ${(e.outline || []).map((p, i) => html`<div style="margin-bottom:1rem"><h3>${i + 1}. ${U.md(p.claim)}</h3>
            <ul>${(p.evidence || []).map((ev) => html`<li>${U.md(ev)}</li>`)}</ul>
            ${p.analysis ? html`<p class="small"><strong>Why it supports the thesis:</strong> ${U.md(p.analysis)}</p>` : ''}
            ${(p.terms || []).length ? html`<div class="chips">${p.terms.map((id) => ui.termLink(C.term(id)))}</div>` : ''}</div>`)}
        </div></details>
        <details class="disclosure"><summary>Counterarguments & complexity</summary><div class="disclosure-body"><ul>${(e.counterarguments || []).map((c) => html`<li>${U.md(c)}</li>`)}</ul></div></details>
        ${(e.pitfalls || []).length ? html`<details class="disclosure"><summary>Pitfalls that cost points</summary><div class="disclosure-body"><ul>${e.pitfalls.map((c) => html`<li>${U.md(c)}</li>`)}</ul></div></details>` : ''}
        <details class="disclosure"><summary>Terms to deploy (${keyTerms.length})</summary><div class="disclosure-body"><div class="chips">${keyTerms.map((t) => html`<a class="chip" href="#/terms/${t.id}">${V.masteryDot(t.id)} ${U.md(t.term)}</a>`)}</div></div></details>
      </div>
      ${a.length ? html`<section class="card" style="margin-top:1rem"><h2>Your attempts</h2><table class="table"><thead><tr><th>Date</th><th>Type</th><th>Score</th><th>Time</th><th><span class="sr-only">Open</span></th></tr></thead><tbody>
        ${a.slice().reverse().map((x) => html`<tr><td>${U.fmtDate(x.t)}</td><td>${x.kind === 'plan' ? '5-min plan' : 'Full essay'}</td><td>${x.max ? `${x.score}/${x.max}` : '—'}</td><td>${U.fmtDuration(x.sec || 0)}</td>
          <td>${(x.text || '').trim() ? html`<a href="#/essays/${e.id}/attempt/${x.t}">${x.max ? 'Review' : 'Score it'}</a>` : ''}</td></tr>`)}</tbody></table></section>` : ''}
    `);
  };

  V.essayWrite = function (main, { params, query }) {
    const e = C.essay(params.id);
    if (!e) { ui.setHTML(main, ui.emptyState({ title: 'Prompt not found', level: 1 })); return; }
    const mode = query.mode === 'full' ? 'full' : 'plan';
    const secs = mode === 'plan' ? 5 * 60 : 40 * 60;
    const started = Date.now();
    let overtime = false;
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: mode === 'plan' ? '5-minute plan' : 'Full essay · 40 minutes', title: U.md(e.title) })}
      <div class="sticky-bar row between"><span class="timer-pill" id="tp">${ui.icon('timer')} ${U.fmtDuration(secs)}</span><span class="small muted" id="wc"></span></div>
      <section class="card"><p class="prose mb0" style="max-width:none">${U.md(e.prompt)}</p></section>
      <section class="card">
        ${mode === 'plan' ? html`
          <label class="field"><span>Thesis — your answer to the question, in one or two sentences</span><textarea id="p-thesis" rows="3"></textarea></label>
          ${[1, 2, 3].map((n) => html`<label class="field"><span>Claim ${n} + the specific evidence you'll use (readings, names, dates)</span><textarea id="p-c${n}" rows="3"></textarea></label>`)}
          <label class="field"><span>Counterargument or complication you'll address</span><textarea id="p-counter" rows="2"></textarea></label>
        ` : html`
          <p class="small muted">Suggested: plan for 5 minutes (thesis + 3 claims), write for 30–35, proofread names and dates at the end.</p>
          <label class="sr-only" for="essay">Your essay</label>
          <textarea id="essay" class="essay" placeholder="Introduction with thesis…"></textarea>`}
        <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="submit">${ui.icon('check')} Submit and compare</button></div>
      </section>
    `);
    const tp = main.querySelector('#tp');
    const timer = new ui.Timer(secs, {
      onTick: (left) => { tp.innerHTML = String(html`${ui.icon('timer')} ${U.fmtDuration(left)}`); tp.classList.toggle('low', left < 60); },
      onDone: () => { overtime = true; tp.innerHTML = String(html`${ui.icon('timer')} Time — overtime`); ui.announce('Time is up.'); },
      milestones: mode === 'full' ? [{ at: 35 * 60, say: '5 minutes gone — you should have a plan and start writing now.', toast: true }, { at: 300, say: 'Five minutes left: write your conclusion.', toast: true }] : [{ at: 60, say: 'One minute left.' }],
    });
    const fieldIds = mode === 'plan' ? ['p-thesis', 'p-c1', 'p-c2', 'p-c3', 'p-counter'] : ['essay'];
    const draft = ui.draftBinder(main, `essay:${e.id}:${mode}`, fieldIds, timer);
    if (draft.notice) main.querySelector('.sticky-bar').insertAdjacentHTML('afterend', String(draft.notice));
    if (draft.restored && timer.left <= 0) overtime = true;
    timer.start();
    const val = (id) => { const f = main.querySelector('#' + id); return f ? f.value : ''; };
    const textOf = () => (mode === 'plan'
      ? ['p-thesis', 'p-c1', 'p-c2', 'p-c3', 'p-counter'].map(val).join('\n\n')
      : val('essay'));
    main.addEventListener('input', () => { const wc = main.querySelector('#wc'); if (wc) wc.textContent = `${U.words(textOf())} words`; });
    main.querySelector('#submit').addEventListener('click', () => {
      const text = textOf();
      if (U.words(text) < 10) { ui.toast('Write something first — even a rough plan.', 'danger'); return; }
      const sec = ui.cappedSeconds(timer); // restored time + overtime, capped so an idle tab can't add hours
      timer.stop();
      // Record the attempt now (unscored) so the text is safe even if the rubric is never filled in.
      const attemptT = S.now();
      store.update((st) => { (st.essays[e.id] = st.essays[e.id] || []).push({ t: attemptT, kind: mode, score: null, max: null, sec, words: U.words(text), text: text.slice(0, 12000), overtime: !!(overtime || sec > timer.total) }); });
      H30.router.setHash(`#/essays/${e.id}/attempt/${attemptT}`); // reload / exam switch come back to it
      draft.clear();
      S.logMinutes(sec / 60);
      H30.busy = false;
      result(main, e, mode, text, sec, overtime || sec > timer.total, attemptT, true);
    });
    main.querySelector('#wc').textContent = `${U.words(textOf())} words`;
    setTimeout(() => { const f = main.querySelector('textarea'); if (f) f.focus(); }, 50);
    H30.busy = true;
    return () => { draft.stop(); timer.stop(); };
  };

  // Re-open a stored attempt (e.g. one submitted but never scored before a reload) on the compare screen.
  V.essayAttempt = function (main, { params }) {
    const e = C.essay(params.id);
    const a = e && attempts(e.id).find((x) => String(x.t) === String(params.t));
    if (!e || !a) { ui.setHTML(main, ui.emptyState({ title: 'Attempt not found', level: 1, action: html`<a class="btn" href="#/essays${e ? '/' + e.id : ''}">Back to the prompt</a>` })); return; }
    result(main, e, a.kind === 'plan' ? 'plan' : 'full', a.text || '', a.sec || 0, !!a.overtime, a.t);
  };

  function result(main, e, mode, text, sec, overtime, attemptT, fromSubmit) {
    const keyTerms = (e.keyTerms || []).map(C.term).filter(Boolean);
    const chk = mode === 'full' ? G.checkEssay(text, keyTerms) : { terms: G.mentionedTerms(text, keyTerms), checks: [] };
    const used = chk.terms.hits;
    const unused = C.sortTerms(chk.terms.misses).slice(0, 14);
    const scores = {};
    let saved = false; // record the attempt once
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `${mode === 'plan' ? '5-minute plan' : 'Full essay'} · ${U.fmtDuration(sec)}${overtime ? ' (overtime)' : ''}`, title: 'Compare with the model' })}
      <div class="split">
        <section class="card"><h2>Your ${mode === 'plan' ? 'plan' : 'essay'}</h2><p class="answer-text">${text}</p>
          ${chk.checks.length ? html`<h3 class="mt1">Structure checks</h3><ul class="checks">${chk.checks.map((c) => html`<li><span class="${c.ok ? 'ok' : 'no'}">${ui.icon(c.ok ? 'check' : 'x', { label: c.ok ? 'passed' : 'missing' })}</span><div><strong>${c.label}</strong><div class="small muted">${c.detail}</div></div></li>`)}</ul>` : ''}
          <h3 class="mt1">Evidence you used (${used.length})</h3><div class="chips">${used.map((t) => html`<span class="chip on">${U.md(t.term)}</span>`)}</div>
          ${unused.length ? html`<h3 class="mt1">Strong evidence you could add</h3><div class="chips">${unused.map((t) => html`<a class="chip" href="#/terms/${t.id}" target="_blank">${ui.stars(t.importance)} ${U.md(t.term)}</a>`)}</div>` : ''}
        </section>
        <section class="card"><h2>Model plan</h2>
          ${(e.thesisOptions || []).slice(0, 2).map((t) => html`<p><span class="badge info">${t.stance}</span><br>${U.md(t.thesis)}</p>`)}
          <ol>${(e.outline || []).map((p) => html`<li><strong>${U.md(p.claim)}</strong><ul class="small">${(p.evidence || []).map((ev) => html`<li>${U.md(ev)}</li>`)}</ul></li>`)}</ol>
          ${(e.counterarguments || []).length ? html`<p class="small"><strong>Complication:</strong> ${U.md(e.counterarguments[0])}</p>` : ''}
        </section>
      </div>
      <section class="card" style="margin-top:1rem">
        ${mode === 'full' ? html`
          <h2>Score yourself (50 points)</h2>
          <table class="rubric"><tbody>${RUBRIC.map((r) => html`<tr><td><strong>${r.label}</strong> <span class="small muted">/ ${r.max}</span><div class="small muted">${r.hint}</div></td>
            <td style="width:7rem"><select data-r="${r.id}" aria-label="${r.label} points"><option value="">–</option>${Array.from({ length: r.max + 1 }, (_, k) => html`<option value="${k}">${k}</option>`)}</select></td></tr>`)}</tbody></table>
          <div class="row between" style="margin-top:1rem"><span class="score-big" id="total">– / 50</span><button class="btn btn-primary" id="save" disabled>Save score</button></div>
        ` : html`
          <h2>How did your plan compare?</h2>
          <div class="btn-row" role="group" aria-label="Rate your plan">${[['1', 'Missing a thesis or evidence'], ['2', 'Thesis but thin evidence'], ['3', 'Solid: thesis + 3 claims with evidence'], ['4', 'As good as the model']].map(([v, l]) => html`<button class="btn" data-plan="${v}">${l}</button>`)}</div>
          <p class="small muted mt1 mb0">Then write the full essay from this plan when you have 40 minutes.</p>`}
        <div id="after"></div>
      </section>
    `);
    const save = (score, max) => {
      store.update((st) => {
        const list = (st.essays[e.id] = st.essays[e.id] || []);
        const a = list.find((x) => x.t === attemptT);
        // `updated` lets a score saved here win over another tab's older, unscored copy (see store merge).
        if (a) { a.score = score; a.max = max; a.updated = Date.now(); } else list.push({ t: attemptT || S.now(), kind: mode, score, max, sec, words: U.words(text), text: text.slice(0, 12000), updated: Date.now() });
      });
      H30.busy = false;
      ui.setHTML(main.querySelector('#after'), html`<div class="btn-row" style="margin-top:1rem"><a class="btn btn-primary" href="#/essays/${e.id}/write?mode=${mode === 'plan' ? 'full' : 'plan'}">${mode === 'plan' ? 'Write the full essay' : 'Plan another prompt'}</a><a class="btn" href="#/essays">Essay Lab</a></div>`);
      ui.toast('Saved.', 'good', 1500);
      const next = main.querySelector('#after a'); if (next) next.focus(); // the pressed control is now disabled
    };
    if (mode === 'full') {
      main.querySelector('.rubric').addEventListener('change', (ev) => {
        const s = ev.target.closest('[data-r]'); if (!s) return;
        scores[s.dataset.r] = s.value === '' ? null : +s.value;
        const all = RUBRIC.every((r) => scores[r.id] != null);
        main.querySelector('#total').textContent = `${U.sum(Object.values(scores).filter((x) => x != null))} / 50`;
        main.querySelector('#save').disabled = saved || !all;
      });
      main.querySelector('#save').addEventListener('click', (ev) => { if (saved) return; saved = true; ev.target.disabled = true; ev.target.textContent = 'Saved'; save(U.sum(Object.values(scores)), 50); });
    } else {
      main.querySelector('[data-plan]').parentElement.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-plan]'); if (!b) return;
        main.querySelectorAll('[data-plan]').forEach((x) => { x.disabled = true; x.classList.toggle('btn-primary', x === b); });
        save(+b.dataset.plan, 4);
      });
    }
    // Until it is scored this screen is a session: switching exams must not re-render it (and lose the
    // rubric choices). Opened as its own page, the router already handles focus.
    H30.busy = true;
    if (fromSubmit) { const h1 = main.querySelector('h1'); if (h1) h1.focus(); }
  }
})(typeof self !== 'undefined' ? self : this);
