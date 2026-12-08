/*
 * Readings — week index, week pages, reading guides and brain dumps.
 * Guides are ordered for learning, not for skimming: pre-questions (pretesting effect) → predict the
 * thesis (generation) → sections with page links → quotes → check-yourself retrieval → connections.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, grader: G } = H30;
  const { html } = U;

  const readingState = (id) => store.state.readings[id] || {};
  // Stamped per field, so two tabs on the same reading combine their answers instead of overwriting.
  const saveReading = (id, fn) => store.updateAt(['readings', id], fn);

  function masteryDot(termId) {
    const r = S.termReadiness(termId);
    const cls = !r.studied ? '' : r.r >= S.READY ? 'r3' : r.r >= 0.6 ? 'r2' : 'r1';
    const label = !r.studied ? 'not studied' : `${Math.round(r.r * 100)}% predicted recall`;
    return html`<span class="mastery-dot ${cls}" title="${label}" aria-label="${label}"></span>`;
  }
  V.masteryDot = masteryDot;

  function readingCard(r) {
    const g = r.guide || {};
    return html`<a class="card" href="#/learn/${r.id}">
      <p class="kicker">${r.authorShort} · ${r.medium === 'audio' ? 'audio' : `pp. ${r.pages}`}</p>
      <h3>${U.md(r.shortTitle || r.title)}</h3>
      <p class="small muted">${U.md(g.oneLiner || '')}</p>
      <span class="small">${U.plural(r.termIds.length, 'term')} →</span>
    </a>`;
  }

  V.learnIndex = function (main) {
    const exam = S.activeExam();
    const scope = S.scopeWeeks(exam);
    const blocks = [];
    C.weeks.forEach((w) => {
      const examHere = C.exams.find((e) => e.name === w.title);
      if (examHere) {
        blocks.push(html`<div class="callout ${examHere.id === exam.id ? '' : 'warn'}" style="margin:1rem 0">${ui.icon('mock')}<div><strong>${examHere.name}</strong> — ${U.fmtDate(S.examTime(examHere))}. Covers weeks ${examHere.weeks.join(', ')}.</div></div>`);
        return;
      }
      if (!w.readings.length && !w.lectures.some((l) => l.title !== 'No class')) return;
      const inScope = scope.includes(w.week);
      blocks.push(html`<section class="card" aria-labelledby="w${w.week}" ${inScope ? '' : U.raw('style="opacity:.92"')}>
        <div class="card-head">
          <h2 id="w${w.week}"><a href="#/learn/week/${w.week}">Week ${w.week} · ${w.title}</a></h2>
          ${inScope ? html`<span class="badge info">${exam.short || exam.name}</span>` : ''}
        </div>
        <p class="small muted">${w.lectures.map((l) => `${U.fmtDate(U.parseLocal(l.date), { weekday: false })}: ${l.title}`).join(' · ')}</p>
        ${w.readings.length ? html`<div class="grid">${w.readings.map((id) => C.reading(id)).filter(Boolean).map(readingCard)}</div>` : html`<p class="muted mb0">${w.note || 'No assigned reading.'}</p>`}
      </section>`);
    });
    const fin = C.exam('final');
    if (fin) blocks.push(html`<div class="callout ${fin.id === exam.id ? '' : 'warn'}" style="margin:1rem 0">${ui.icon('mock')}<div><strong>${fin.name}</strong> — ${U.fmtDate(S.examTime(fin))}${S.examDateIsEstimate(fin) ? ' (estimated)' : ''}. Covers weeks ${fin.weeks.join(', ')}${store.state.settings.finalScope === 'cumulative' ? ' plus earlier weeks (cumulative setting)' : ''}.</div></div>`);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Readings', sub: 'Week-by-week guides to every assigned reading, with page numbers that open the PDF. Each guide starts with questions to try before you read and ends with retrieval checks.' })}
      <div class="stack">${blocks}</div>
    `);
  };

  V.learnWeek = function (main, { params }) {
    const w = C.week(params.week);
    if (!w) { ui.setHTML(main, ui.emptyState({ title: 'Week not found', level: 1 })); return; }
    const terms = C.sortTerms(C.termsForWeeks([w.week]).filter((t) => t.weeks.includes(w.week)));
    const rd = S.weekReadiness(w.week);
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `Week ${w.week}`, title: w.title, sub: w.lectures.map((l) => `${U.fmtDate(U.parseLocal(l.date))}: ${l.title}`).join(' · '),
        actions: html`<a class="btn btn-primary" href="#/review?week=${w.week}">${ui.icon('review')} Cards for this week</a><a class="btn" href="#/quiz?week=${w.week}">${ui.icon('quiz')} Quiz</a>` })}
      <div class="grid">${w.readings.map((id) => C.reading(id)).filter(Boolean).map(readingCard)}</div>
      <section class="card" style="margin-top:1rem">
        <div class="card-head"><h2>Terms this week</h2><span class="small muted">${rd.ready}/${rd.total} exam-ready</span></div>
        ${ui.progressBar(rd.total ? rd.ready / rd.total : 0, { label: 'Week readiness' })}
        <div class="chips" style="margin-top:1rem">${terms.map((t) => html`<a class="chip" href="#/terms/${t.id}">${masteryDot(t.id)} ${U.md(t.term)}</a>`)}</div>
      </section>
      ${w.readings.length ? html`<section class="card" style="margin-top:1rem">
        <h2>Brain dump</h2>
        <p>Before re-reading anything, write down everything you remember from this week. Free recall is one of the most powerful (and most honest) ways to find gaps.</p>
        <div class="btn-row">${w.readings.map((id) => C.reading(id)).filter(Boolean).map((r) => html`<a class="btn" href="#/learn/${r.id}/dump">${ui.icon('brain')} ${r.authorShort}</a>`)}</div>
      </section>` : ''}
    `);
  };

  V.reading = function (main, { params }) {
    const r = C.reading(params.id);
    if (!r) { ui.setHTML(main, ui.emptyState({ title: 'Reading not found', level: 1, action: html`<a class="btn" href="#/learn">All readings</a>` })); return; }
    const g = r.guide || {};
    const st = readingState(r.id);
    const terms = C.sortTerms(r.termIds.map(C.term).filter(Boolean));
    const audio = r.medium === 'audio';
    const pdf = audio ? '' : ui.pdfLink(r.id, r.pages, 'Open the PDF');

    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `Week ${r.week} · ${r.authorShort} · ${audio ? 'audio' : 'pp. ' + r.pages}`, title: U.md(r.title), sub: U.md(r.chapter || ''),
        actions: html`${pdf}<a class="btn" href="#/review?reading=${r.id}">${ui.icon('review')} Flashcards</a><a class="btn" href="#/quiz?reading=${r.id}">${ui.icon('quiz')} Quiz</a>` })}
      ${r.note ? html`<div class="callout warn" style="margin-bottom:1rem">${ui.icon('info')}<div>${U.md(r.note)}</div></div>` : ''}
      <p class="lede prose">${U.md(g.oneLiner)}</p>

      <section class="card" aria-labelledby="pre-h">
        <h2 id="pre-h">1 · Before you read: guess first</h2>
        <p class="small muted">Trying to answer before reading improves what you learn from the reading — even when the guesses are wrong.</p>
        ${(g.beforeYouRead || []).map((q, i) => html`<label class="field"><span>${U.md(q)}</span>
          <input type="text" data-pre="${i}" value="${(st.pre && st.pre[i]) || ''}" placeholder="Your guess"></label>`)}
      </section>

      <section class="card" aria-labelledby="arg-h">
        <h2 id="arg-h">2 · The argument</h2>
        <p class="small muted">Predict it first: in one or two sentences, what is ${r.authorShort} arguing?</p>
        <textarea id="thesis-try" rows="3" placeholder="${r.authorShort} argues that…">${st.thesisTry || ''}</textarea>
        <div class="btn-row" style="margin-top:.6rem"><button class="btn" data-reveal="thesis">${ui.icon('eye')} Compare with the guide</button></div>
        <div class="reveal-box prose" id="reveal-thesis" ${st.thesisSeen ? '' : U.raw('hidden')} style="margin-top:.8rem">
          <p>${U.md(g.thesis)}</p>
          ${g.context ? html`<p class="small" style="font-family:var(--font-ui)"><strong>Context.</strong> ${U.md(g.context)}</p>` : ''}
        </div>
      </section>

      <section class="card" aria-labelledby="sec-h">
        <h2 id="sec-h">3 · Section by section</h2>
        ${(g.sections || []).map((s) => html`<details class="disclosure">
          <summary><span>${U.md(s.title)}</span><span class="small muted" style="font-weight:500">${audio ? '' : 'pp. ' + s.pages}</span></summary>
          <div class="disclosure-body prose">
            <p>${U.md(s.summary)}</p>
            <ul>${(s.points || []).map((p) => html`<li>${U.md(p)}</li>`)}</ul>
            ${audio ? '' : html`<p class="small">${ui.pdfLink(r.id, s.pages, `Open pp. ${s.pages}`)}</p>`}
          </div>
        </details>`)}
      </section>

      ${(g.keyQuotes || []).length ? html`<section class="card" aria-labelledby="q-h">
        <h2 id="q-h">4 · Quotations worth knowing</h2>
        <div class="stack">${g.keyQuotes.map((q) => html`<blockquote class="quote">“${U.md(q.quote)}”
          <footer>${U.md(q.context)}${audio ? '' : html` — p. ${q.page} ${ui.pdfLink(r.id, q.page, 'PDF')}`}<br><strong>Use it:</strong> ${U.md(q.whyItMatters)}</footer></blockquote>`)}</div>
      </section>` : ''}

      <section class="card" aria-labelledby="c-h">
        <h2 id="c-h">5 · Check yourself</h2>
        <p class="small muted">Answer from memory (out loud or on paper), then reveal. Mark honestly — misses come back in your reviews.</p>
        ${(g.checkYourself || []).map((c, i) => html`<div class="card" style="background:var(--surface-2);box-shadow:none">
          <p class="mb0"><strong>${i + 1}.</strong> ${U.md(c.q)}</p>
          <div class="btn-row" style="margin-top:.5rem"><button class="btn btn-sm" data-reveal="check-${i}">Show answer</button>
            ${st.checks && st.checks[i] != null ? html`<span class="badge ${st.checks[i] ? 'good' : 'bad'}">${st.checks[i] ? 'Got it' : 'Missed'}</span>` : ''}</div>
          <div class="reveal-box" id="reveal-check-${i}" hidden style="margin-top:.6rem;background:var(--surface)">
            <p>${U.md(c.a)} ${audio ? '' : html`<span class="small muted">(p. ${c.pages})</span>`}</p>
            <div class="btn-row"><button class="btn btn-sm" data-check="${i}" data-ok="1">${ui.icon('check')} I got it</button><button class="btn btn-sm" data-check="${i}" data-ok="0">${ui.icon('x')} I missed it</button></div>
          </div>
        </div>`)}
      </section>

      <div class="grid-2" style="margin-top:1rem">
        <section class="card"><h2>Big picture</h2><ul class="prose" style="font-size:1rem">${(g.bigPicture || []).map((b) => html`<li>${U.md(b)}</li>`)}</ul></section>
        <section class="card"><h2>How it shows up on the exam</h2><ul class="prose" style="font-size:1rem">${(g.examAngles || []).map((b) => html`<li>${U.md(b)}</li>`)}</ul></section>
      </div>

      <section class="card" style="margin-top:1rem">
        <div class="card-head"><h2>Terms in this reading</h2><a class="btn btn-sm btn-primary" href="#/review?reading=${r.id}">Study as cards</a></div>
        <div class="chips">${terms.map((t) => html`<a class="chip" href="#/terms/${t.id}">${masteryDot(t.id)} ${U.md(t.term)}</a>`)}</div>
      </section>

      <section class="card" style="margin-top:1rem">
        <h2>6 · Brain dump</h2>
        <p class="mb0">Close this guide and write everything you remember. The app will show which terms you recalled and which you missed.</p>
        <div class="btn-row" style="margin-top:.8rem"><a class="btn btn-primary" href="#/learn/${r.id}/dump">${ui.icon('brain')} Start a 5-minute brain dump</a></div>
        ${(st.dumps || []).length ? html`<p class="small muted mt1 mb0">Last brain dump: recalled ${U.pct(st.dumps[st.dumps.length - 1].ratio)} of terms (${U.fmtDate(st.dumps[st.dumps.length - 1].t)}).</p>` : ''}
      </section>
    `);

    // Each guess field saves itself immediately (the store batches writes), so moving quickly between
    // fields never drops one and untouched fields never overwrite another tab's edits.
    main.addEventListener('input', (e) => {
      const pre = e.target.closest('[data-pre]');
      if (pre) saveReading(r.id, (x) => { x.pre = x.pre || {}; x.pre[pre.dataset.pre] = pre.value; });
      if (e.target.id === 'thesis-try') saveReading(r.id, (x) => { x.thesisTry = e.target.value; });
    });
    main.addEventListener('click', (e) => {
      const rv = e.target.closest('[data-reveal]');
      if (rv) {
        const box = main.querySelector(`#reveal-${rv.dataset.reveal}`);
        if (box) { box.hidden = !box.hidden; if (!box.hidden) box.setAttribute('tabindex', '-1'); }
        if (rv.dataset.reveal === 'thesis') saveReading(r.id, (x) => { x.thesisSeen = true; });
      }
      const ck = e.target.closest('[data-check]');
      if (ck) {
        const ok = ck.dataset.ok === '1';
        saveReading(r.id, (x) => { x.checks = x.checks || {}; x.checks[ck.dataset.check] = ok; });
        const card = ck.closest('.card');
        ui.toast(ok ? 'Nice — keep going.' : 'Marked. This question will come back in your reviews.', ok ? 'good' : 'info', 1600);
        if (!ok) {
          // Put the matching check card into the review queue now.
          const id = `check:${r.id}:${ck.dataset.check}`;
          if (S.isNew(id)) S.grade(id, 1); else store.update((stt) => { stt.cards[id].due = S.now(); stt.cards[id].updated = S.now(); });
        }
        const badge = card.querySelector('.badge');
        if (badge) { badge.className = `badge ${ok ? 'good' : 'bad'}`; badge.textContent = ok ? 'Got it' : 'Missed'; }
      }
    });
  };

  V.brainDump = function (main, { params }) {
    const r = C.reading(params.id);
    if (!r) { ui.setHTML(main, ui.emptyState({ title: 'Reading not found', level: 1 })); return; }
    const terms = r.termIds.map(C.term).filter(Boolean);
    let timer = null;
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `Brain dump · Week ${r.week}`, title: U.md(r.shortTitle || r.title), sub: `Write everything you can remember from ${r.authorShort}: people, dates, arguments, examples, quotes. Don't look anything up.` })}
      <div class="card">
        <div class="row between"><span class="timer-pill" id="dump-timer" aria-live="off">${ui.icon('timer')} 5:00</span>
          <span class="small muted">Tip: start with the author's main argument, then the evidence.</span></div>
        <textarea id="dump" class="tall" style="margin-top:.8rem" placeholder="Start typing…" autofocus></textarea>
        <div class="wordcount" id="dump-wc">0 words</div>
        <div class="btn-row end" style="margin-top:.6rem"><button class="btn btn-primary" id="dump-done">${ui.icon('check')} I'm done — check coverage</button></div>
      </div>
      <div id="dump-result"></div>
    `);
    const ta = main.querySelector('#dump');
    const pill = main.querySelector('#dump-timer');
    const started = Date.now();
    timer = new ui.Timer(300, {
      onTick: (left) => { pill.innerHTML = String(html`${ui.icon('timer')} ${U.fmtDuration(left)}`); pill.classList.toggle('low', left < 30); },
      onDone: () => ui.announce('Five minutes are up. Finish your sentence and check your coverage.'),
    });
    const draft = ui.draftBinder(main, `dump:${r.id}`, ['dump'], timer);
    if (draft.notice) main.querySelector('.card').insertAdjacentHTML('afterbegin', String(draft.notice));
    timer.start();
    const countWords = () => { main.querySelector('#dump-wc').textContent = `${U.words(ta.value)} words`; };
    ta.addEventListener('input', countWords);
    countWords();
    setTimeout(() => ta.focus(), 50);
    main.querySelector('#dump-done').addEventListener('click', (ev) => {
      if (ev.currentTarget.disabled) return;
      ev.currentTarget.disabled = true; // one brain dump per press — no duplicate records
      ta.readOnly = true;
      timer.stop();
      draft.clear();
      const res = G.mentionedTerms(ta.value, terms);
      S.logMinutes(Math.min(timer.elapsed, 3600) / 60);
      saveReading(r.id, (x) => { (x.dumps = x.dumps || []).push({ t: S.now(), ratio: res.ratio, words: U.words(ta.value) }); });
      const misses = C.sortTerms(res.misses);
      ui.setHTML(main.querySelector('#dump-result'), html`<section class="card" style="margin-top:1rem" aria-live="polite">
        <h2>You recalled ${res.hits.length} of ${terms.length} terms (${U.pct(res.ratio)})</h2>
        <p class="small muted">Matching is by name, so it can miss terms you described without naming. Being able to <em>name</em> a term is exactly what an ID requires, though.</p>
        ${res.hits.length ? html`<h3>Recalled</h3><div class="chips">${C.sortTerms(res.hits).map((t) => html`<a class="chip on" href="#/terms/${t.id}">${U.md(t.term)}</a>`)}</div>` : ''}
        ${misses.length ? html`<h3 class="mt1">Not mentioned — ★★★ first</h3><div class="chips">${misses.map((t) => html`<a class="chip" href="#/terms/${t.id}">${ui.stars(t.importance)} ${U.md(t.term)}</a>`)}</div>
          <div class="btn-row" style="margin-top:1rem"><a class="btn btn-primary" href="#/review?terms=${misses.slice(0, 25).map((t) => t.id).join(',')}">Study the missed terms now</a><a class="btn" href="#/learn/${r.id}">Back to the guide</a></div>` : html`<p class="mt1">Excellent — every term appeared. Now try writing a full ID for the hardest one in the <a href="#/idgym">ID Gym</a>.</p>`}
      </section>`);
      main.querySelector('#dump-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    H30.busy = true;
    return () => { draft.stop(); if (timer) timer.stop(); };
  };

  // "More" page (mobile navigation hub)
  V.more = function (main) {
    const items = [
      ...(C.finalVocab ? [['flag', 'Final vocab', `The ${C.finalVocab.termIds().length} terms to master for the final, with flashcards.`, '#/final']] : []),
      ['terms', 'ID terms','Every term with identification, significance and sources.', '#/terms'],
      ['timeline', 'Timeline', 'Chronology from the Greeks to the Enlightenment, plus an ordering game.', '#/timeline'],
      ['themes', 'Themes', 'The course\'s big questions with evidence across weeks — essay fuel.', '#/themes'],
      ['plan', 'Plan & grades', 'Day-by-day plan to the exam and an A+ grade calculator.', '#/plan'],
      ['progress', 'Progress', 'Readiness, review history and calibration.', '#/progress'],
      ['search', 'Search', 'Find any term, reading or theme.', '#/search'],
      ['settings', 'Settings', 'Theme, text size, exam dates, backup and restore.', '#/settings'],
      ['method', 'How it works', 'The learning science behind the app.', '#/method'],
    ];
    ui.setHTML(main, html`${ui.pageHeader({ title: 'More' })}
      <div class="grid">${items.map(([ic, t, d, href]) => html`<a class="card" href="${href}">${ui.icon(ic === 'search' ? 'search' : ic)} <strong>${t}</strong><p class="small muted mb0">${d}</p></a>`)}</div>`);
  };
})(typeof self !== 'undefined' ? self : this);
