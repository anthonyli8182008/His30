/*
 * Practice hub — the writing-focused practice modes that mirror the real exam
 * (transfer-appropriate processing), plus quick discrimination quizzes.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  V.practice = function (main) {
    const exam = S.activeExam();
    const mocks = store.state.mocks.filter((m) => m.finished && !m.discarded);
    const idCount = Object.values(store.state.idgym).reduce((s, a) => s + a.length, 0);
    const essays = C.essays.filter((e) => e.exam === exam.id);
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Practice', sub: html`The exam is <strong>written</strong>: 5 IDs from a list of 10, plus one essay, in 90 minutes. Practise exactly that.` })}
      <div class="grid">
        <a class="card" href="#/idgym"><h2>${ui.icon('pen')} ID Gym</h2>
          <p class="small muted">Write IDs in the course framework — identification, then <em>By looking at X, we can see Y, which is significant because Z</em>. Three levels: study a model → complete a frame → write it cold, timed.</p>
          <span class="small">${idCount} IDs written so far →</span></a>
        <a class="card" href="#/essays"><h2>${ui.icon('essay')} Essay Lab</h2>
          <p class="small muted">Likely essay prompts with thesis options, evidence banks and model outlines. Practise a 5-minute plan or a full timed essay.</p>
          <span class="small">${essays.length} prompts for ${exam.name} →</span></a>
        <a class="card" href="#/mock"><h2>${ui.icon('mock')} Mock exam</h2>
          <p class="small muted">The full format under time pressure: choose 5 of 10 terms, then 1 essay, 90 minutes. Mark it with the rubric afterwards.</p>
          <span class="small">${mocks.length} completed →</span></a>
        <a class="card" href="#/quiz"><h2>${ui.icon('quiz')} Quiz</h2>
          <p class="small muted">Fast multiple-choice rounds that train you to tell confusable people, ideas and dates apart. Rate your confidence to calibrate.</p>
          <span class="small">Start a 10-question round →</span></a>
        <a class="card" href="#/terms"><h2>${ui.icon('terms')} Term bank</h2>
          <p class="small muted">Every ID term with model answers, key facts and page references.</p>
          <span class="small">${S.scopeTerms(exam).length} terms for ${exam.name} →</span></a>
        <a class="card" href="#/timeline?game=1"><h2>${ui.icon('timeline')} Chronology challenge</h2>
          <p class="small muted">Put events in order. Chronology anchors the “when” in every identification.</p>
          <span class="small">Play a round →</span></a>
      </div>
    `);
  };
})(typeof self !== 'undefined' ? self : this);
