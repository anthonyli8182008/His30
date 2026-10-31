/*
 * How it works + Exam day — explains the evidence behind the app (students who know WHY retrieval and
 * spacing work are more likely to keep using them, because they feel harder than rereading).
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, study: S, catalog: C } = H30;
  const { html } = U;

  const PRINCIPLES = [
    { icon: 'review', title: 'Test yourself instead of rereading', body: 'Pulling information out of memory strengthens it far more than reading it again. Across hundreds of classroom studies, quizzing beats restudying — even though rereading feels more productive. That is why answers here stay hidden until you try.', cite: 'Roediger & Karpicke 2006; Karpicke & Blunt 2011; Yang et al. 2021' },
    { icon: 'plan', title: 'Space it out', body: 'The same hours spread over several days produce much longer-lasting memory than one cram session. The scheduler brings each card back just before you would forget it — and makes sure it is fresh on exam day.', cite: 'Cepeda et al. 2006, 2008; Dunlosky et al. 2013' },
    { icon: 'refresh', title: 'Relearn to criterion', body: 'Keep going until you recall each item correctly, then come back on later days and do it again. In real courses this “successive relearning” raised exam scores by about a letter grade.', cite: 'Rawson, Dunlosky & Sciartelli 2013' },
    { icon: 'pen', title: 'Practise the real task', body: 'The exam asks you to write IDs and an essay under time pressure, so that is what you practise: timed IDs in the course framework, essay plans, and full 90-minute mock exams.', cite: 'Morris, Bransford & Franks 1977' },
    { icon: 'layers', title: 'Learn from models, then fade them', body: 'Beginners learn fastest from worked examples; as you improve, the scaffolding should disappear. The ID Gym goes from an annotated model, to a sentence frame, to a blank page.', cite: 'Renkl & Atkinson 2003; Kalyuga et al. 2003' },
    { icon: 'quiz', title: 'Guess first, then learn', body: 'Trying to answer before you study — even wrongly — makes the later explanation stick. Reading guides open with questions to guess at.', cite: 'Richland, Kornell & Kao 2009' },
    { icon: 'flag', title: 'Confident mistakes are gold', body: 'Errors you were sure about are the ones you are most likely to correct for good once you see the answer. Quizzes ask for confidence first, and track your calibration.', cite: 'Butterfield & Metcalfe 2001' },
    { icon: 'shuffle', title: 'Mix confusable topics', body: 'Interleaving similar items (Ptolemy vs. Copernicus vs. Tycho) teaches you to tell them apart. The evidence is strongest for confusable categories, so that is where the app uses it.', cite: 'Brunmair & Richter 2019' },
    { icon: 'moon', title: 'Sleep is part of studying', body: 'Sleep consolidates what you learned that day, and sleep in the weeks before an exam predicts grades. The plan keeps the last day light; the app nudges you after 11 pm.', cite: 'Diekelmann & Born 2010; Okano et al. 2019' },
  ];

  V.method = function (main) {
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'How it works', sub: 'Everything in this app is chosen because research on learning says it raises exam performance. Here is the short version — the full research notes are in the repository’s docs/research folder.' })}
      <div class="callout warn">${ui.icon('info')}<div><strong>Heads-up:</strong> effective studying feels harder than rereading and highlighting. That difficulty is the point — it is what makes memories durable. Rereading feels fluent, and that fluency is easy to mistake for knowing.</div></div>
      <div class="grid" style="margin-top:1rem">${PRINCIPLES.map((p) => html`<section class="card"><h2>${ui.icon(p.icon)} ${p.title}</h2><p>${p.body}</p><p class="tiny muted mb0">${p.cite}</p></section>`)}</div>
      <section class="card" style="margin-top:1rem"><h2>What the app deliberately does not do</h2>
        <ul><li>No points, coins or leaderboards: rewards for activity can crowd out real learning. Feedback tells you what you got right and wrong.</li>
          <li>No unbroken streak counter: missing a day costs nothing. Habits form over weeks and survive the odd missed day.</li>
          <li>No “pages viewed” progress: progress is what you can recall and write.</li></ul>
      </section>
      <div class="btn-row" style="margin-top:1rem"><a class="btn btn-primary" href="#/method/exam-day">${ui.icon('mock')} Exam-day strategy</a><a class="btn" href="#/today">Back to Today</a></div>
    `);
  };

  V.examDay = function (main) {
    const exam = S.activeExam();
    const t = S.examTime(exam);
    ui.setHTML(main, html`
      ${ui.pageHeader({ kicker: `${exam.name}${t ? ' · ' + U.fmtDate(t) : ''}`, title: 'Exam-day strategy', sub: '90 minutes · 5 IDs chosen from 10 (10 points each) · 1 essay (50 points).' })}
      <div class="grid-2">
        <section class="card"><h2>The night before</h2><ul>
          <li>Light review only: exam-boost cards and re-planning two essays from memory.</li>
          <li>Stop by 10:30–11 pm. Sleep consolidates what you studied; an all-nighter costs more than it gains.</li>
          <li>Pack pens and a watch; know the room.</li></ul></section>
        <section class="card"><h2>The morning of</h2><ul>
          <li>15 minutes of retrieval on ★★★ terms — not rereading.</li>
          <li>If you feel anxious, spend 10 minutes writing freely about your worries right before the exam. For anxious students this has improved scores.</li>
          <li>Eat something.</li></ul></section>
      </div>
      <section class="card" style="margin-top:1rem"><h2>Time plan for the 90 minutes</h2>
        <table class="table"><tbody>
          <tr><td><strong>0–3 min</strong></td><td>Read all 10 terms. Pick the 5 where you can write the most <em>specific</em> identification <em>and</em> a surprising Y — not just the ones that feel familiar.</td></tr>
          <tr><td><strong>3–43 min</strong></td><td>Five IDs at ~8 minutes each. Never leave one blank: a partial ID still earns identification points.</td></tr>
          <tr><td><strong>43–48 min</strong></td><td>Essay plan: thesis, three claims, the evidence for each (readings, names, dates), one complication.</td></tr>
          <tr><td><strong>48–85 min</strong></td><td>Write the essay. Thesis in the first paragraph; one claim per body paragraph; explain how each piece of evidence supports the claim.</td></tr>
          <tr><td><strong>85–90 min</strong></td><td>Proofread names, dates and titles. Add a missing Z if an ID lacks one.</td></tr>
        </tbody></table></section>
      <section class="card" style="margin-top:1rem"><h2>Writing a full-credit ID</h2>
        <ol><li><strong>Identify (1–2 sentences):</strong> who/what, when, where, and the core content. Specific details prove you did the reading.</li>
          <li><strong>Analyse (2–3 sentences):</strong> <em>By looking at X, we can see Y, which is significant because Z.</em> Y should be surprising and specific; Z ties it to a course question.</li></ol>
        ${V.movesHTML ? V.movesHTML() : ''}
      </section>
      <section class="card" style="margin-top:1rem"><h2>Avoid these point-losers</h2><ul>
        <li><strong>Whig history:</strong> judging the past by who turned out “right”. Explain why ideas made sense at the time.</li>
        <li><strong>The conflict cliché:</strong> “science vs. religion” is almost always too simple for this course.</li>
        <li><strong>Vague Ys:</strong> “this was important because it changed science” earns nothing. Say exactly what changed and why it is surprising.</li>
        <li><strong>Unanswered questions:</strong> five IDs and an essay, always — partial credit adds up.</li></ul></section>
    `);
  };
})(typeof self !== 'undefined' ? self : this);
