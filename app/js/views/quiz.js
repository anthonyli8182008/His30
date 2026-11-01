/*
 * Quiz — fast multiple-choice rounds for discriminating confusable terms.
 *  - Authored questions from each reading + auto-generated ones:
 *      "which term fits this description?" (distractors from the same week/category — interleaving
 *       works best for similar, confusable items), "which happened first?", "which reading is this from?"
 *  - Confidence is collected BEFORE feedback: high-confidence errors are flagged (hypercorrection effect)
 *    and feed a calibration chart on the Progress page.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C, grader: G } = H30;
  const { html } = U;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const CONF = [{ v: 1, label: 'Guessing' }, { v: 2, label: 'Fairly sure' }, { v: 3, label: 'Certain' }];

  const mask = (text, term) => G.maskNames(text, term);

  // ---------- generators ----------
  function genWhichTerm(terms, pool, rand) {
    const out = [];
    for (const t of terms) {
      const sameCat = pool.filter((x) => x.id !== t.id && x.category === t.category);
      const near = sameCat.filter((x) => x.weeks.some((w) => t.weeks.includes(w)));
      const distract = U.shuffle(near, rand).concat(U.shuffle(sameCat, rand)).concat(U.shuffle(pool.filter((x) => x.id !== t.id), rand));
      const ds = [];
      for (const d of distract) { if (ds.length === 3) break; if (!ds.some((x) => x.id === d.id) && U.plain(d.term) !== U.plain(t.term)) ds.push(d); }
      if (ds.length < 3) continue;
      const opts = U.shuffle([t, ...ds], rand);
      out.push({
        id: `auto:which:${t.id}`, kind: 'Which term?', prompt: `Which term fits this identification?\n\n“${mask(t.identification, t)}”`,
        choices: opts.map((o) => U.plain(o.term)), answer: opts.indexOf(t),
        explanation: `It's ${U.plain(t.term)} (${U.plain(t.when)}). ${ds[0] ? `Don't confuse it with ${U.plain(ds[0].term)}: ${U.plain(ds[0].identification).split('. ')[0].replace(/\.?$/, '.')}` : ''}`,
        terms: [t.id], source: t.sources && t.sources[0],
      });
    }
    return out;
  }
  function genChronology(events, rand, n) {
    const out = [];
    const ev = events.filter((e) => Number.isFinite(e.year));
    for (let k = 0; k < n * 3 && out.length < n; k++) {
      const pick = U.sample(ev, 4, rand);
      if (pick.length < 4) break;
      const years = pick.map((e) => e.year);
      if (new Set(years).size < 4) continue;
      const sorted = pick.slice().sort((a, b) => a.year - b.year);
      if (sorted[1].year - sorted[0].year < 2) continue;
      const key = sorted.map((e) => e.year).join('-');
      if (out.some((q) => q.key === key)) continue;
      out.push({
        id: `auto:first:${key}`, key, kind: 'Chronology', prompt: 'Which of these came first?',
        choices: pick.map((e) => U.plain(e.event)), answer: pick.indexOf(sorted[0]),
        explanation: sorted.map((e) => `${e.date}: ${U.plain(e.event)}`).join(' → '),
        terms: pick.map((e) => e.termId).filter(Boolean), source: { reading: sorted[0].reading, pages: sorted[0].pages },
      });
    }
    return out;
  }
  function genQuoteSource(readings, rand) {
    const out = [];
    const all = C.readings.filter((r) => r.medium !== 'audio');
    for (const r of readings) {
      (r.guide.keyQuotes || []).forEach((q, i) => {
        const others = U.shuffle(all.filter((x) => x.authorShort !== r.authorShort), rand).filter((x, j, arr) => arr.findIndex((y) => y.authorShort === x.authorShort) === j).slice(0, 3);
        if (others.length < 3) return;
        const opts = U.shuffle([r, ...others], rand);
        out.push({
          id: `auto:quote:${r.id}:${i}`, kind: 'Who wrote it?', prompt: `Which reading is this quotation from?\n\n“${U.plain(q.quote)}”`,
          choices: opts.map((o) => `${o.authorShort}, ${U.plain(o.shortTitle)}`), answer: opts.indexOf(r),
          explanation: `${r.authorShort}${r.medium === 'audio' ? '' : `, p. ${q.page}`}. ${U.plain(q.whyItMatters)}`,
          terms: [], source: { reading: r.id, pages: q.page },
        });
      });
    }
    return out;
  }

  function buildQuiz(opts) {
    const rand = U.rng(opts.seed);
    let weeks = S.scopeWeeks();
    let readings;
    if (opts.week) weeks = [+opts.week];
    if (opts.reading) { readings = [C.reading(opts.reading)].filter(Boolean); weeks = readings.map((r) => r.week); }
    readings = readings || C.readingsForWeeks(weeks);
    const rids = readings.map((r) => r.id);
    const terms = opts.reading ? C.terms.filter((t) => t.readings.some((x) => rids.includes(x))) : C.termsForWeeks(weeks);
    const pool = C.termsForWeeks(weeks).length >= 8 ? C.termsForWeeks(weeks) : C.terms;
    let qs = [];
    if (opts.src.authored) qs = qs.concat(C.questions.filter((q) => rids.includes(q.reading)).map((q) => Object.assign({ kind: 'Reading', source: { reading: q.reading, pages: q.pages } }, q)));
    if (opts.src.which) qs = qs.concat(genWhichTerm(U.shuffle(terms.filter((t) => t.importance >= 2), rand).slice(0, opts.n), pool, rand));
    if (opts.src.chrono) qs = qs.concat(genChronology(C.timeline.filter((e) => weeks.includes(e.week)), rand, Math.ceil(opts.n / 4)));
    if (opts.src.quote) qs = qs.concat(genQuoteSource(readings, rand));
    // Prefer questions answered wrong before, then unseen, then the rest — then interleave.
    const seen = store.state.quiz;
    qs = U.shuffle(qs, rand).sort((a, b) => {
      const sa = seen[a.id]; const sb = seen[b.id];
      const pa = !sa ? 1 : sa.lastOk ? 2 : 0; const pb = !sb ? 1 : sb.lastOk ? 2 : 0;
      return pa - pb;
    }).slice(0, opts.n);
    if (opts.order === 'blocked') qs.sort((a, b) => (C.reading(a.source && a.source.reading) || {}).week - (C.reading(b.source && b.source.reading) || {}).week);
    else qs = U.shuffle(qs, rand);
    // Shuffle choice order for authored questions so position never gives the answer away.
    return qs.map((q) => {
      const idx = U.shuffle(q.choices.map((_, k) => k), rand);
      return Object.assign({}, q, { choices: idx.map((k) => q.choices[k]), answer: idx.indexOf(q.answer) });
    });
  }

  function setup(main, query) {
    const exam = S.activeExam();
    // Every week with readings is listed, so a link to a week outside the current exam still selects it.
    const weeks = C.weeks.filter((w) => (w.readings || []).length);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Quiz', sub: 'Quick rounds that train you to tell similar people, ideas and dates apart. You will rate your confidence before seeing each answer.' })}
      <form class="card" id="qform">
        <label class="field"><span>What to cover</span>
          <select name="scope">
            <option value="exam">${exam.name} — all weeks (${S.scopeWeeks(exam).join(', ')})</option>
            ${weeks.map((w) => html`<option value="week:${w.week}" ${query.week == w.week ? U.raw('selected') : ''}>Week ${w.week}: ${w.title}</option>`)}
            ${C.readings.map((r) => html`<option value="reading:${r.id}" ${query.reading === r.id ? U.raw('selected') : ''}>Reading: ${r.authorShort} — ${U.plain(r.shortTitle)} (wk ${r.week})</option>`)}
          </select></label>
        <div class="field"><span class="field-label">Number of questions</span>${ui.segmented('n', [{ value: 10, label: '10' }, { value: 20, label: '20' }, { value: 30, label: '30' }], 10, { label: 'Number of questions' })}</div>
        <fieldset class="field" style="border:0;padding:0;margin:0 0 .9rem"><legend class="field-label">Question types</legend>
          <label class="check"><input type="checkbox" name="authored" checked> Questions on each reading's argument</label>
          <label class="check"><input type="checkbox" name="which" checked> Which term fits this identification?</label>
          <label class="check"><input type="checkbox" name="chrono" checked> Which came first? (chronology)</label>
          <label class="check"><input type="checkbox" name="quote"> Which reading is this quotation from?</label>
        </fieldset>
        <div class="field"><span class="field-label">Order</span>${ui.segmented('order', [{ value: 'mixed', label: 'Mixed (recommended)' }, { value: 'blocked', label: 'By week' }], 'mixed', { label: 'Order' })}
          <p class="hint">Mixing topics makes each question a little harder now and helps you tell similar things apart later.</p></div>
        <button class="btn btn-primary btn-lg" type="submit">${ui.icon('play')} Start quiz</button>
      </form>
    `);
    main.querySelector('#qform').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const scope = fd.get('scope');
      const opts = {
        n: +fd.get('n'), order: fd.get('order'), seed: Date.now() % 1e9,
        src: { authored: !!fd.get('authored'), which: !!fd.get('which'), chrono: !!fd.get('chrono'), quote: !!fd.get('quote') },
      };
      if (scope.startsWith('week:')) opts.week = scope.slice(5);
      if (scope.startsWith('reading:')) opts.reading = scope.slice(8);
      run(main, opts);
    });
  }

  function run(main, opts) {
    const qs = buildQuiz(opts);
    if (!qs.length) { ui.toast('No questions match those settings yet.', 'danger'); return; }
    let i = 0;
    let picked = null;
    let answered = false;
    const log = [];
    let unbind = null;

    function render() {
      if (i >= qs.length) return summary();
      const q = qs[i];
      picked = null; answered = false;
      const [lead, ...rest] = q.prompt.split('\n\n');
      ui.setHTML(main, html`
        <div class="session-top">
          <a class="icon-btn" href="#/quiz" aria-label="Quit quiz">${ui.icon('x')}</a>
          ${ui.progressBar(i / qs.length, { label: 'Quiz progress' })}
          <span class="small muted">${i + 1} / ${qs.length}</span>
        </div>
        <article class="card" style="padding:1.4rem">
          <div class="fc-meta"><span class="badge info">${q.kind}</span>${q.source && C.reading(q.source.reading) ? html`<span>Week ${C.reading(q.source.reading).week} · ${C.reading(q.source.reading).authorShort}</span>` : ''}</div>
          <h1 style="font-size:1.25rem" class="prose" tabindex="-1" id="qhead">${U.md(lead)}</h1>
          ${rest.length ? html`<p class="prose" style="font-size:1.1rem">${U.md(rest.join('\n\n'))}</p>` : ''}
          <div class="choices" role="group" aria-label="Answer choices">${q.choices.map((c, k) => html`<button class="choice" data-k="${k}"><span class="letter">${LETTERS[k]}</span><span>${U.md(c)}</span></button>`)}</div>
          <div id="conf"></div>
          <div id="fb" aria-live="polite"></div>
        </article>
      `);
      main.querySelector('.choices').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) pick(+b.dataset.k); });
      // Move focus to the new question so keyboard and screen-reader users don't land on <body>.
      main.querySelector('#qhead').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    function pick(k) {
      if (answered) return;
      picked = k;
      main.querySelectorAll('.choice').forEach((b, j) => { b.classList.toggle('chip', false); b.style.outline = j === k ? '3px solid var(--primary)' : ''; b.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
      ui.setHTML(main.querySelector('#conf'), html`<div class="conf"><span class="small" style="font-weight:600">How sure are you?</span>
        ${CONF.map((c) => html`<button class="btn btn-sm" data-conf="${c.v}">${c.label} <kbd>${c.v}</kbd></button>`)}</div>`);
      main.querySelector('#conf').addEventListener('click', (e) => { const b = e.target.closest('[data-conf]'); if (b) answer(+b.dataset.conf); });
      const first = main.querySelector('[data-conf="2"]'); if (first) first.focus({ preventScroll: true });
      // On a phone the confidence row appears below the fold — bring it into view.
      main.querySelector('#conf').scrollIntoView({ block: 'nearest' });
    }
    // After answering, show the marked choices and the verdict. If they and the feedback don't all fit on
    // the screen, start at the choices: on phones the verdict and Next also sit in a bar above the bottom
    // navigation, so they are always visible.
    function revealFeedback() {
      const choices = main.querySelector('.choices');
      const fb = main.querySelector('#fb');
      if (!choices || !fb) return;
      const cs = getComputedStyle(document.documentElement);
      const room = window.innerHeight - (parseFloat(cs.scrollPaddingTop) || 0) - (parseFloat(cs.scrollPaddingBottom) || 0);
      const span = fb.getBoundingClientRect().bottom - choices.getBoundingClientRect().top;
      if (span <= room) { fb.scrollIntoView({ block: 'nearest' }); return; }
      choices.scrollIntoView({ block: 'start' });
      const correct = main.querySelector('.choice.correct'); // with large text it may be below the fold
      if (correct) correct.scrollIntoView({ block: 'nearest' });
    }
    function answer(conf) {
      if (picked == null || answered) return;
      answered = true;
      const q = qs[i];
      const ok = picked === q.answer;
      S.recordQuiz(q.id, ok, conf);
      log.push({ q, ok, conf, picked });
      if (!ok && q.terms && q.terms.length) S.flagForReview(q.terms);
      main.querySelectorAll('.choice').forEach((b, j) => {
        b.disabled = true; b.style.outline = '';
        if (j === q.answer) b.classList.add('correct');
        else if (j === picked) b.classList.add('wrong');
      });
      main.querySelector('#conf').innerHTML = '';
      const src = q.source && C.reading(q.source.reading);
      ui.setHTML(main.querySelector('#fb'), html`<div class="feedback">
        <div class="callout ${ok ? 'good' : 'bad'}">${ui.icon(ok ? 'check' : 'x')}<div>
          <strong>${ok ? 'Correct.' : `Not quite — the answer is ${LETTERS[q.answer]}.`}</strong>
          ${!ok && conf === 3 ? html` <span class="badge warn">High-confidence miss</span><br><span class="small">Confident mistakes are the ones you're most likely to fix for good — read this carefully.</span>` : ''}
          <p class="mb0" style="margin-top:.4rem">${U.md(q.explanation)}</p>
          ${src ? html`<p class="small muted mb0" style="margin-top:.3rem">${src.authorShort}${src.medium === 'audio' || !q.source.pages ? '' : `, p. ${q.source.pages}`} ${src.medium === 'audio' ? '' : ui.pdfLink(src.id, q.source.pages, 'PDF')}
            ${(q.terms || []).slice(0, 3).map((id) => C.term(id) ? html` · <a href="#/terms/${id}" target="_blank" rel="noopener">${U.md(C.term(id).term)}</a>` : '')}</p>` : ''}
        </div></div>
        <div class="btn-row end next-bar" style="margin-top:.8rem"><span class="fb-mini ${ok ? 'ok' : 'no'}" aria-hidden="true">${ok ? '✓ Correct' : `✗ Answer: ${LETTERS[q.answer]}`}</span>
          <button class="btn btn-primary" id="next">${i + 1 < qs.length ? 'Next question' : 'See results'} <kbd>Enter</kbd></button></div>
      </div>`);
      main.querySelector('#next').addEventListener('click', () => { i++; render(); });
      main.querySelector('#next').focus({ preventScroll: true });
      revealFeedback();
      ui.announce(ok ? 'Correct.' : `Incorrect. The answer is ${q.choices[q.answer]}.`);
    }
    function summary() {
      if (unbind) unbind();
      H30.busy = false;
      const right = log.filter((x) => x.ok).length;
      const byConf = CONF.map((c) => { const xs = log.filter((x) => x.conf === c.v); return { c, n: xs.length, acc: xs.length ? xs.filter((x) => x.ok).length / xs.length : null }; });
      const misses = log.filter((x) => !x.ok);
      ui.setHTML(main, html`
        ${ui.pageHeader({ kicker: 'Quiz results', title: `${right} / ${log.length} correct` })}
        <section class="card"><h2>Calibration</h2>
          <p class="small muted">Good calibration means your confidence matches your accuracy. Overconfidence is the bigger danger before exams.</p>
          <table class="table"><thead><tr><th>Confidence</th><th>Questions</th><th>Accuracy</th></tr></thead><tbody>
          ${byConf.map((b) => html`<tr><td>${b.c.label}</td><td>${b.n}</td><td>${b.acc == null ? '—' : U.pct(b.acc)}</td></tr>`)}</tbody></table>
        </section>
        ${misses.length ? html`<section class="card"><h2>Review your misses</h2>${misses.map((x) => html`<div style="padding:.6rem 0;border-top:1px solid var(--border)">
          <p class="mb0"><strong>${U.md(x.q.prompt.split('\n\n')[0])}</strong>${x.q.prompt.includes('\n\n') ? html`<br><span class="small">${U.md(x.q.prompt.split('\n\n').slice(1).join(' '))}</span>` : ''}</p>
          <p class="small mb0">Answer: <strong>${U.md(x.q.choices[x.q.answer])}</strong>${x.conf === 3 ? html` <span class="badge warn">confident miss</span>` : ''}</p>
          <p class="small muted mb0">${U.md(x.q.explanation)}</p></div>`)}
          <p class="small muted mt1 mb0">Related flashcards are now due again so you relearn them.</p></section>` : ''}
        <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="again">${ui.icon('refresh')} Another round</button><a class="btn" href="#/review">Review cards</a><a class="btn" href="#/today">Today</a></div>
      `);
      main.querySelector('#again').addEventListener('click', () => run(main, Object.assign({}, opts, { seed: Date.now() % 1e9 })));
      const h1 = main.querySelector('h1'); if (h1) h1.focus();
    }
    unbind = ui.bindKeys({
      a: () => pick(0), b: () => pick(1), c: () => pick(2), d: () => pick(3),
      A: () => pick(0), B: () => pick(1), C: () => pick(2), D: () => pick(3),
      1: () => picked != null && answer(1), 2: () => picked != null && answer(2), 3: () => picked != null && answer(3),
      Enter: () => { if (answered) { i++; render(); } },
    });
    render();
    H30.busy = true; // switching exams mid-quiz must not wipe the round
    H30.router.setCleanup(() => unbind && unbind());
  }

  V.quiz = function (main, { query }) { setup(main, query); };
})(typeof self !== 'undefined' ? self : this);
