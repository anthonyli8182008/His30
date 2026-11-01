/*
 * ID Gym — deliberate practice for the exam's ID questions (10 points each).
 * Faded worked examples (Renkl & Atkinson): Level 1 study an annotated model and self-explain →
 * Level 2 complete a sentence frame → Level 3 write it cold under the exam's time budget (8 min).
 * Feedback = transparent structure/coverage checks + the model answer + rubric self-scoring.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, grader: G } = H30;
  const { html } = U;
  const SECONDS = 8 * 60;

  const RUBRIC = [
    { id: 'acc', label: 'Identification is accurate', max: 2, hint: 'Who/what, when, where — no factual errors.' },
    { id: 'spec', label: 'Specific details', max: 2, hint: 'Dates, titles, places, names: proof you did the reading.' },
    { id: 'x', label: 'X — a precise lens', max: 1, hint: 'A concrete aspect to examine, not just “the term”.' },
    { id: 'y', label: 'Y — a surprising, specific insight', max: 3, hint: 'Non-obvious and accurate; ideally the author’s argument.' },
    { id: 'z', label: 'Z — why it matters for the course', max: 2, hint: 'Connects to a big question or theme.' },
  ];
  V.ID_RUBRIC = RUBRIC;

  const modelText = (t, k = 0) => `${U.plain(t.identification)} ${t.significance && t.significance[k] ? ui.xyzText(t.significance[k]) : ''}`;
  V.modelText = modelText;

  function movesHTML() {
    return html`<details class="disclosure"><summary>${ui.icon('method')} 8 moves that make Y surprising</summary><div class="disclosure-body">
      <table class="table"><thead><tr><th>Move</th><th>The textbook story</th><th>The surprising Y</th></tr></thead><tbody>
      ${C.moves.map((m) => html`<tr><td><strong>${m.title}</strong></td><td>${m.story}</td><td>${m.twist}<br><span class="small muted">e.g. ${U.md(m.example)}</span></td></tr>`)}
      </tbody></table></div></details>`;
  }
  V.movesHTML = movesHTML;

  function bestBadge(id) {
    const b = S.idBest(id);
    if (b == null) return html`<span class="badge">not written</span>`;
    return html`<span class="badge ${b >= 0.8 ? 'good' : b >= 0.6 ? 'warn' : 'bad'}">best ${Math.round(b * 10)}/10</span>`;
  }

  V.idgymIndex = function (main) {
    const exam = S.activeExam();
    const weak = S.weakTerms(exam, 8);
    const all = C.sortTerms(S.scopeTerms(exam)).filter((t) => t.significance && t.significance.length);
    const ex = C.term('copernicus') || C.term('de-revolutionibus');
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'ID Gym', sub: html`Each ID is worth 10 points: <strong>1–2 sentences identifying</strong> the term, then <strong>2–3 sentences of analysis</strong>: <em>By looking at X, we can see Y, which is significant because Z.</em> Y should be surprising, specific and concise.`,
        actions: html`<button class="btn btn-primary" id="draw">${ui.icon('shuffle')} Draw a term</button>` })}
      <section class="card">
        <h2>The instructor's model (Copernicus)</h2>
        <p class="xyz"><span class="xyz-tag">X</span>By looking at <span class="part-x">the technical content of <em>De Revolutionibus</em> in the context of preceding astronomical traditions</span>, <span class="xyz-tag">Y</span>we can see that <span class="part-y">the Copernican model is surprisingly more similar to prior work than to what followed it</span>, <span class="xyz-tag">Z</span>which is significant because <span class="part-z">it tells us that scientific revolutions are not instantaneous and do not happen in straightforward ways</span>.</p>
        <p class="small muted mt1 mb0">Time budget on the exam: about 8 minutes per ID (5 IDs ≈ 40 min), leaving ~45 minutes for the essay.</p>
      </section>
      <div style="margin-top:1rem">${movesHTML()}</div>
      <h2 class="section-title">Recommended now</h2>
      <div class="term-list">${weak.map((w) => html`<a class="term-row" href="#/idgym/${w.t.id}">
        <span class="t-name">${U.md(w.t.term)}</span><span class="row" style="gap:.4rem">${ui.stars(w.t.importance)} ${bestBadge(w.t.id)}</span>
        <span class="t-meta">Level ${S.recommendLevel(w.t.id)} recommended · ${w.rd.studied ? `${Math.round(w.rd.r * 100)}% predicted recall` : 'not reviewed yet'} · Week ${w.t.weeks.join(', ')}</span></a>`)}</div>
      <h2 class="section-title">All ${exam.name} terms</h2>
      <div class="chips">${all.map((t) => html`<a class="chip" href="#/idgym/${t.id}">${U.md(t.term)} ${S.idBest(t.id) != null ? html`<span class="tiny">· ${Math.round(S.idBest(t.id) * 10)}</span>` : ''}</a>`)}</div>
    `);
    main.querySelector('#draw').addEventListener('click', () => {
      // Weighted draw: important and weak terms are more likely, like a GSI picking likely IDs.
      const pool = all.map((t) => { const b = S.idBest(t.id); return { t, w: t.importance * t.importance * (b == null ? 1.5 : 1.2 - b) }; });
      let x = Math.random() * U.sum(pool.map((p) => p.w));
      const pick = pool.find((p) => (x -= p.w) <= 0) || pool[0];
      if (pick) H30.router.go(`#/idgym/${pick.t.id}?level=3`);
    });
  };

  V.idgym = function (main, { params, query }) {
    const t = C.term(params.id);
    if (!t) { ui.setHTML(main, ui.emptyState({ title: 'Term not found', level: 1, action: html`<a class="btn" href="#/idgym">ID Gym</a>` })); return; }
    const drafts = store.state.drafts || {};
    const hasDraft = (lv) => drafts[`id:${t.id}:${lv}`] && !drafts[`id:${t.id}:${lv}`].deleted;
    const level = U.clamp(+(query.level || (hasDraft(3) ? 3 : hasDraft(2) ? 2 : S.recommendLevel(t.id))), 1, 3);
    // Record the level shown in the address, so Back later returns to this level (not today's recommendation).
    if (!query.level) H30.router.setHash(`#/idgym/${t.id}?level=${level}`);
    // A restored draft keeps the significance statement (X) it was written against.
    const draftKey = `id:${t.id}:${level}`;
    const prior = (store.state.drafts || {})[draftKey];
    const nSig = (t.significance || []).length;
    const sigIndex = prior && prior.meta && prior.meta.sig < nSig ? prior.meta.sig : nSig ? Math.floor(Math.random() * nSig) : 0;
    const sig = (t.significance || [])[sigIndex];
    let timer = null;
    const started = Date.now();
    const steps = html`<nav class="level-steps" aria-label="Practice level">${[[1, 'Study the model'], [2, 'Complete the frame'], [3, 'Write it cold (8 min)']].map(([n, l]) =>
      n === level ? html`<span class="cur" aria-current="step">${n} · ${l}</span>` : html`<a href="#/idgym/${t.id}?level=${n}">${n} · ${l}</a>`)}</nav>`;
    const pending = unscoredAttempt(t.id);
    const header = html`${ui.pageHeader({ kicker: html`ID Gym · ${C.CATEGORY_LABEL[t.category]} · Week ${t.weeks.join(', ')}`, title: U.md(t.term), sub: steps })}
      ${pending ? html`<div class="callout warn" style="margin-bottom:1rem">${ui.icon('pen')}<div>Your answer from ${U.fmtDate(pending.t, { weekday: false })}, ${U.fmtTime(pending.t)} hasn’t been scored yet.
        <a class="btn btn-sm btn-primary" href="#/idgym/${t.id}/attempt/${pending.t}">Score it</a></div></div>` : ''}`;

    if (level === 1) {
      ui.setHTML(main, html`${header}
        <section class="card">
          <h2>A full-credit model</h2>
          <p class="small muted">Read it actively: find the who/what/when/where, then the lens (X), the insight (Y) and the payoff (Z).</p>
          <p class="prose" style="max-width:none"><span class="xyz-tag">ID</span>${U.md(t.identification)}</p>
          ${(t.significance || []).map((s) => ui.xyz(s))}
          <h3 class="mt1">Key facts that earn the “specific details” points</h3>
          <ul>${(t.keyFacts || []).map((k) => html`<li>${U.md(k)}</li>`)}</ul>
        </section>
        <section class="card">
          <h2>Explain it to yourself</h2>
          <label class="field"><span>Why is the Y above surprising? What would someone who skipped the reading have said instead?</span><textarea id="se1" rows="3"></textarea></label>
          <label class="field"><span>Which move does it use?</span>
            <select id="se2"><option value="">Choose…</option>${C.moves.map((m) => html`<option value="${m.id}">${m.title}</option>`)}</select></label>
          ${(t.pitfalls || []).length ? html`<div class="callout warn">${ui.icon('flag')}<div><strong>Common mistakes:</strong> ${U.md(t.pitfalls.join(' '))}</div></div>` : ''}
          <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="to2">Hide it — now complete the frame ${ui.icon('arrowR')}</button><a class="btn" href="#/idgym/${t.id}?level=3">Skip to writing it cold</a></div>
        </section>`);
      main.querySelector('#to2').addEventListener('click', () => {
        S.recordId(t.id, { level: 1, score: 0, max: 0, sec: Math.round((Date.now() - started) / 1000), move: main.querySelector('#se2').value });
        H30.router.go(`#/idgym/${t.id}?level=2`);
      });
      return;
    }

    if (level === 2) {
      ui.setHTML(main, html`${header}
        <section class="card">
          <h2>Complete the ID</h2>
          <div class="frame">
            <label class="field"><span>Identification (1–2 sentences): who/what, when, where</span><textarea id="f-id" rows="3" placeholder="${U.plain(t.term)} was…"></textarea></label>
            <p class="mb0">By looking at <span class="part-x">${sig ? U.md(sig.x) : 'X'}</span>, we can see that…</p>
            <textarea id="f-y" class="slot" rows="2" aria-label="Y: what we can see" placeholder="Y — something surprising and specific"></textarea>
            <p class="mb0">…which is significant because…</p>
            <textarea id="f-z" class="slot" rows="2" aria-label="Z: why it is significant" placeholder="Z — connect to a course theme"></textarea>
          </div>
          ${movesHTML()}
          <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="submit">${ui.icon('check')} Check my answer</button></div>
        </section>`);
      const watch = new ui.Stopwatch();
      const draft2 = ui.draftBinder(main, draftKey, ['f-id', 'f-y', 'f-z'], watch, { sig: sigIndex });
      if (draft2.notice) main.querySelector('section.card').insertAdjacentHTML('afterbegin', String(draft2.notice));
      main.querySelector('#submit').addEventListener('click', () => {
        const parts = { id: main.querySelector('#f-id').value.trim(), y: main.querySelector('#f-y').value.trim(), z: main.querySelector('#f-z').value.trim() };
        if (U.words(parts.id + ' ' + parts.y + ' ' + parts.z) < 5) { ui.toast('Fill in the frame first — even a rough attempt helps you learn.', 'danger'); return; }
        const text = `${parts.id} By looking at ${sig ? U.plain(sig.x) : ''}, we can see that ${parts.y}, which is significant because ${parts.z}.`;
        draft2.clear();
        H30.busy = false;
        feedback(main, t, text, 2, Math.round(watch.elapsed), sigIndex, false, parts);
      });
      setTimeout(() => main.querySelector('#f-id').focus(), 50);
      H30.busy = true;
      return () => draft2.stop();
    }

    // Level 3 — cold and timed
    ui.setHTML(main, html`${header}
      <div class="sticky-bar row between"><span class="timer-pill" id="tp">${ui.icon('timer')} 8:00</span>
        <span class="small muted" id="wc">0 words</span></div>
      <section class="card">
        <label class="field"><span>Write a full ID for <strong>${U.md(t.term)}</strong></span>
          <textarea id="answer" class="tall" placeholder="Identify the term in 1–2 sentences. Then: By looking at…, we can see that…, which is significant because…"></textarea></label>
        ${movesHTML()}
        <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="submit">${ui.icon('check')} Submit</button><span class="small muted">You can keep writing after time runs out — it will be marked as overtime.</span></div>
      </section>`);
    const ta = main.querySelector('#answer');
    const tp = main.querySelector('#tp');
    let overtime = false;
    timer = new ui.Timer(SECONDS, {
      onTick: (left) => { tp.innerHTML = String(html`${ui.icon('timer')} ${U.fmtDuration(left)}`); tp.classList.toggle('low', left < 60); },
      onDone: () => { overtime = true; tp.innerHTML = String(html`${ui.icon('timer')} Time — overtime`); ui.announce('Eight minutes are up. On the exam you would move on now.'); },
      milestones: [{ at: 120, say: 'Two minutes left — make sure your Z is written.' }],
    });
    const draft3 = ui.draftBinder(main, draftKey, ['answer'], timer, { sig: sigIndex });
    if (draft3.notice) main.querySelector('section.card').insertAdjacentHTML('afterbegin', String(draft3.notice));
    if (draft3.restored && timer.left <= 0) overtime = true;
    timer.start();
    const countWords = () => { main.querySelector('#wc').textContent = `${U.words(ta.value)} words`; };
    ta.addEventListener('input', countWords);
    countWords();
    setTimeout(() => ta.focus(), 50);
    main.querySelector('#submit').addEventListener('click', () => {
      if (U.words(ta.value) < 5) { ui.toast('Write your answer first — even a rough attempt helps you learn.', 'danger'); return; }
      timer.stop();
      draft3.clear();
      H30.busy = false;
      feedback(main, t, ta.value, 3, Math.round(timer.elapsed), sigIndex, overtime || timer.overtime);
    });
    H30.busy = true;
    return () => { draft3.stop(); if (timer) timer.stop(); };
  };

  function feedback(main, t, text, level, sec, sigIndex, overtime, parts, existingT) {
    // Level 2 is checked on what the student wrote, never on the app's own sentence frame.
    const chk = parts ? G.checkFrame(parts, t) : G.checkId(text, t);
    // Record the attempt now (unscored) so the answer is kept even if the rubric is never filled in.
    // Re-opening a stored attempt (existingT) records nothing new.
    const attemptT = existingT || S.now();
    if (!existingT) {
      S.recordId(t.id, { t: attemptT, level, score: null, max: 0, sec, words: chk.words, cov: Math.round(chk.coverage.ratio * 100) / 100,
        text: text.slice(0, 2000), parts: parts || undefined, sig: sigIndex, overtime: !!overtime });
      S.logMinutes(sec / 60);
      H30.router.setHash(`#/idgym/${t.id}/attempt/${attemptT}`); // reload / exam switch come back here
    }
    const scores = {};
    let saved = false; // one attempt is recorded once, even if rubric buttons are clicked again
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `ID Gym · Level ${level} · ${U.fmtDuration(sec)}${overtime ? ' (overtime)' : ''}`, title: html`Feedback: ${U.md(t.term)}` })}
      <div class="split">
        <section class="card"><h2>Your answer</h2><p class="answer-text">${text}</p>
          <h3 class="mt1">Structure checks</h3>
          <ul class="checks">${chk.checks.map((c) => html`<li><span class="${c.ok ? 'ok' : 'no'}">${ui.icon(c.ok ? 'check' : 'x', { label: c.ok ? 'passed' : 'missing' })}</span><div><strong>${c.label}</strong><div class="small muted">${c.detail}</div></div></li>`)}</ul>
          <h3 class="mt1">Key ideas</h3>
          <div class="cov">${chk.coverage.found.map((g) => html`<span class="hit">✓ ${g[0]}</span>`)}${chk.coverage.missing.map((g) => html`<span class="miss">✗ ${g[0]}</span>`)}</div>
          <p class="tiny muted mt1 mb0">Checks are mechanical (keyword and phrase matching). They catch omissions; they can't judge insight — that's what the rubric is for.</p>
        </section>
        <section class="card"><h2>Model answer</h2>
          <p class="prose" style="max-width:none">${U.md(t.identification)}</p>
          ${(t.significance || []).map((s, k) => html`<div>${k === sigIndex && level === 2 && (t.significance || []).length > 1 ? html`<span class="badge info">The lens you practised</span>` : ''}${ui.xyz(s)}</div>`)}
          <details class="disclosure mt1"><summary>Key facts</summary><div class="disclosure-body"><ul>${(t.keyFacts || []).map((k) => html`<li>${U.md(k)}</li>`)}</ul></div></details>
        </section>
      </div>
      <section class="card" style="margin-top:1rem">
        <h2>Score yourself honestly</h2>
        <p class="small muted">Compare with the model. Self-assessment against a rubric is a skill — it is how you learn what graders look for.</p>
        <table class="rubric"><thead><tr><th>Criterion</th><th>Points</th></tr></thead><tbody>
          ${RUBRIC.map((r) => html`<tr><td><strong>${r.label}</strong><div class="small muted">${r.hint}</div></td>
            <td><div class="pts" role="group" aria-label="${r.label}">${Array.from({ length: r.max + 1 }, (_, k) => html`<button data-r="${r.id}" data-v="${k}" aria-pressed="false">${k}</button>`)}</div></td></tr>`)}
        </tbody></table>
        <div class="row between" style="margin-top:1rem"><span class="score-big" id="total">– / 10</span>
          <button class="btn btn-primary" id="save" disabled>${ui.icon('check')} Save score</button></div>
      </section>
      <div id="after"></div>
    `);
    main.querySelector('.rubric').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      scores[b.dataset.r] = +b.dataset.v;
      b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      const done = RUBRIC.every((r) => scores[r.id] != null);
      main.querySelector('#total').textContent = `${U.sum(Object.values(scores))} / 10`;
      main.querySelector('#save').disabled = saved || !done;
    });
    main.querySelector('#save').addEventListener('click', () => {
      if (saved) return;
      saved = true;
      const score = U.sum(Object.values(scores));
      store.update((st) => {
        const a = (st.idgym[t.id] || []).find((x) => x.t === attemptT);
        if (a) { a.score = score; a.max = 10; a.updated = Date.now(); } else (st.idgym[t.id] = st.idgym[t.id] || []).push({ t: attemptT, level, score, max: 10, sec, text: text.slice(0, 2000), updated: Date.now() });
      });
      H30.busy = false;
      if (score < 7) S.flagForReview([t.id]);
      main.querySelector('#save').disabled = true;
      main.querySelector('#save').textContent = 'Saved';
      const next = S.weakTerms(S.activeExam(), 3).find((w) => w.t.id !== t.id);
      ui.setHTML(main.querySelector('#after'), html`<section class="card" style="margin-top:1rem" aria-live="polite">
        <h2>${score >= 9 ? 'Exam-ready.' : score >= 7 ? 'Solid — tighten the Y.' : 'Worth another round.'}</h2>
        <p>${score >= 9 ? 'Move on to a weaker term; this one will come back in your reviews.' : score >= 7 ? 'Most lost points are in Y: make it more surprising and more specific to the reading.' : 'Study the model again, then rewrite it cold. The flashcard for this term is due again now.'}</p>
        <div class="btn-row">${next ? html`<a class="btn btn-primary" href="#/idgym/${next.t.id}">Next: ${U.md(next.t.term)}</a>` : ''}
          <a class="btn" href="#/idgym/${t.id}?level=${score >= 7 ? 3 : 1}">${score >= 7 ? 'Write it cold again' : 'Study the model'}</a><a class="btn" href="#/idgym">ID Gym</a></div>
      </section>`);
      // The Save button is now disabled: move focus to the result instead of letting it drop to the page.
      const h = main.querySelector('#after h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    });
    // Unscored, this screen is a session (an exam switch must not wipe the rubric choices).
    H30.busy = true;
    if (!existingT) { const h1 = main.querySelector('h1'); if (h1) h1.focus(); }
  }
  V.idFeedback = feedback;

  V.idgymAttempt = function (main, { params }) {
    const t = C.term(params.id);
    const a = t && S.idAttempts(t.id).find((x) => String(x.t) === String(params.t));
    if (!t || !a || !(a.text || '').trim()) { ui.setHTML(main, ui.emptyState({ title: 'Answer not found', level: 1, action: html`<a class="btn" href="#/idgym${t ? '/' + t.id : ''}">ID Gym</a>` })); return; }
    feedback(main, t, a.text, a.level || 3, a.sec || 0, a.sig || 0, !!a.overtime, a.parts || null, a.t);
  };
  /** A written answer that was never scored (e.g. the page was reloaded on the feedback screen). */
  const unscoredAttempt = (termId) => S.idAttempts(termId).slice().reverse().find((x) => x.level >= 2 && x.score == null && (x.text || '').trim());
})(typeof self !== 'undefined' ? self : this);
