/*
 * planner.js — turns "days until the exam" + workload into a day-by-day plan.
 *
 * Research basis (see docs/research/01-learning-science.md):
 *  - spacing: new material is spread over the available days, never crammed into the last one;
 *  - successive relearning: every learning day starts with due reviews;
 *  - transfer-appropriate practice: timed IDs daily, a full mock exam two days out;
 *  - sleep: the day before the exam is light (top-up review + outlines), with an explicit bedtime cue.
 * Pure function — no DOM, no storage — so it is unit-tested in tests/planner.test.js.
 */
(function (root, factory) {
  const mod = factory(typeof module === 'object' && module.exports ? require('./util.js') : root.H30.util);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.H30 = root.H30 || {}; root.H30.planner = mod; }
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const COST = { newCard: 1.0, review: 0.35, id: 10, essayPlan: 15, mock: 105, guide: 20, brainDump: 8, quiz: 10 };
  const HORIZON = 14;

  /**
   * @param {object} p
   * @param {number} p.now           ms
   * @param {number} p.examTime      ms (exam start)
   * @param {number} p.dailyMinutes  study budget per day
   * @param {{3:number,2:number,1:number}} p.newByImportance  unstudied cards in scope, by term importance
   * @param {number} p.dueToday      cards due today
   * @param {number} p.learned       cards already studied in scope
   * @param {Array<{week:number,label:string}>} p.weeks  weeks in scope (for rotating guide/brain-dump tasks)
   * @param {number} p.essayPrompts  essay prompts available for this exam
   * @param {boolean} p.mockDone     whether a mock exam has been completed for this exam
   */
  function buildPlan(p) {
    const now = p.now;
    // Days are "study days" (they roll over at 4 am), matching how progress and checkmarks are stored.
    const today = U.studyDayStart(now);
    // The exam's own calendar day is always exam day (even between midnight and 4 am).
    const examToday = U.calendarDaysBetween(now, p.examTime) === 0;
    const daysLeft = p.examOver ? -1 : examToday ? 0 : U.calendarDaysBetween(today, p.examTime); // 0 = exam is today
    const firstDay = examToday ? U.startOfDay(now) : U.startOfDay(today);
    const budget = Math.max(15, p.dailyMinutes || 60);
    const nb = Object.assign({ 3: 0, 2: 0, 1: 0 }, p.newByImportance || {});
    const totalNew = nb[3] + nb[2] + nb[1];
    const weeks = p.weeks || [];
    const warnings = [];

    if (daysLeft < 0) return { daysLeft, days: [], warnings: ['This exam is over.'], totalNew, over: true };

    // Day roles for every day until the exam (capacity uses all of them; only the first HORIZON+1 are shown)
    const roles = [];
    for (let i = 0; i <= Math.min(daysLeft, 400); i++) {
      const left = daysLeft - i;
      let role = 'learn';
      if (left === 0) role = 'exam';
      else if (left === 1) role = 'light';
      else if (left === 2) role = 'mock'; // also when that day is today
      roles.push(role);
    }
    const learnDays = roles.filter((r) => r === 'learn').length;
    // If there are no pure learning days (exam in ≤ 2 days) new material goes on the first available day(s).
    const newDays = learnDays || roles.filter((r) => r === 'mock' || r === 'light').length || 1;

    // How many new cards fit in the budget? Each new card costs its first exposure (incl. in-session
    // relearning) plus about one spaced review before the exam. Learning days also carry fixed practice
    // (an ID, a brain dump, an essay plan every other day).
    const PER_NEW = COST.newCard + COST.review;
    const FIXED_LEARN = COST.id + COST.brainDump + 7 + COST.essayPlan / 2;
    const reviewToday = (p.dueToday || 0) * COST.review;
    const perDay = (mins) => Math.max(0, Math.floor((mins - FIXED_LEARN) / PER_NEW));
    const capacity = Math.max(0, perDay(budget) * newDays - Math.ceil(reviewToday / PER_NEW));
    const minutesFor = (n) => Math.ceil((FIXED_LEARN + (n / newDays) * PER_NEW + reviewToday / newDays) / 5) * 5;
    let plannedNew = { 3: nb[3], 2: nb[2], 1: nb[1] };
    if (capacity < totalNew) {
      plannedNew = { 3: Math.min(nb[3], capacity), 2: 0, 1: 0 };
      plannedNew[2] = Math.min(nb[2], capacity - plannedNew[3]);
      plannedNew[1] = Math.min(nb[1], capacity - plannedNew[3] - plannedNew[2]);
      const dropped = totalNew - (plannedNew[3] + plannedNew[2] + plannedNew[1]);
      const need3 = minutesFor(nb[3]);
      const need32 = minutesFor(nb[3] + nb[2]);
      if (plannedNew[3] === nb[3] && plannedNew[2] === nb[2]) {
        warnings.push(`At ${budget} min/day every ★★★ and ★★ card fits before the exam; ${dropped} ★ supporting-detail cards wait until you have spare time.`);
      } else {
        warnings.push(`At ${budget} min/day you can learn about ${capacity} of ${totalNew} new cards well before the exam, so the plan starts with complete IDs ` +
          `(identification + significance) for the ★★★ terms of every week${plannedNew[2] ? ', then ★★ terms' : ''}, and leaves ${dropped} lower-priority cards for later. ` +
          (nb[3] > capacity ? `Covering every ★★★ ID would take about ${need3} min/day` : `Covering all ★★★ and ★★ IDs would take about ${need32} min/day`) +
          ' — raise your daily minutes on the Plan page if you can.');
      }
    }
    const plannedTotal = plannedNew[3] + plannedNew[2] + plannedNew[1];
    const newPerDay = Math.ceil(plannedTotal / newDays);
    // Expected reviews on a future day: cards learned in the previous few days come back once.
    const reviewLoadGuess = Math.round((p.learned || 0) * 0.15 + Math.min(plannedTotal, newPerDay * 2) * 0.5);

    const days = [];
    let remainingNew = plannedTotal;
    let weekIdx = 0;
    let essayCount = 0;
    roles.slice(0, HORIZON + 1).forEach((role, i) => {
      const t = U.addDays(firstDay, i);
      const tasks = [];
      const add = (kind, title, minutes, detail, route) => tasks.push({ kind, title, minutes: Math.round(minutes), detail, route });
      const isToday = i === 0;
      const dueGuess = isToday ? (p.dueToday || 0) : Math.round(reviewLoadGuess * (role === 'light' ? 1.4 : 1));

      if (role === 'exam') {
        add('boost', 'Morning top-up: 15 minutes on ★★★ cards most at risk', 15, 'Retrieval, not rereading. Stop 30 min before the exam.', '#/review?mode=boost');
        add('calm', 'Optional: 10-minute “worry write” right before the exam', 10, 'Helps anxious test-takers (Ramirez & Beilock, 2011).', '#/method/exam-day');
        add('exam', 'Exam: 5 IDs (choose from 10) + 1 essay in 90 minutes', 90, 'Budget ≈ 8 min per ID, 5 min essay plan, 35 min writing.', '#/method/exam-day');
      } else if (role === 'light') {
        if (remainingNew > 0 && learnDays === 0) {
          const n = Math.min(remainingNew, newPerDay); remainingNew -= n;
          add('new', `Learn ${n} new cards (★★★ first)`, n * COST.newCard, 'Only the highest-priority terms — keep the evening free.', '#/review?mode=new');
        }
        add('boost', 'Exam-boost review: cards with the lowest predicted recall on exam day', Math.max(15, dueGuess * COST.review), 'Includes cards not yet due.', '#/review?mode=boost');
        add('essay', 'Re-plan 2 likely essay prompts from memory (5 min each), then compare', 15, null, '#/essays');
        add('id', 'One timed ID on a weak term (8 min)', COST.id, null, '#/idgym');
        add('sleep', 'Stop by 10:30–11 pm. Sleep consolidates what you studied.', 0, 'Sleep across the weeks before an exam predicts grades (Okano et al., 2019).', null);
      } else if (role === 'mock') {
        if (!(isToday && dueGuess === 0)) add('review', `Review due cards (≈ ${dueGuess})`, Math.max(5, dueGuess * COST.review), null, '#/review');
        if (p.mockDone) add('mock', 'Second mock exam (fresh terms) — or 3 timed IDs + 1 essay plan', 60, null, '#/mock');
        else add('mock', 'Full timed mock exam (90 min) + 15 min marking with the rubric', COST.mock, 'The best rehearsal for the real format.', '#/mock');
        if (remainingNew > 0 && learnDays === 0) {
          const n = Math.min(remainingNew, newPerDay); remainingNew -= n;
          add('new', `Learn ${n} new cards (★★★ first)`, n * COST.newCard, null, '#/review?mode=new');
        }
      } else {
        if (!(isToday && dueGuess === 0)) add('review', `Review due cards (≈ ${dueGuess})`, Math.max(5, dueGuess * COST.review), 'Again-cards repeat until you get them right (successive relearning).', '#/review');
        if (remainingNew > 0) {
          const n = Math.min(remainingNew, newPerDay); remainingNew -= n;
          add('new', `Learn ${n} new cards (★★★ first)`, n * COST.newCard, null, '#/review?mode=new');
        }
        if (weeks.length) {
          const w = weeks[weekIdx % weeks.length]; weekIdx++;
          add('guide', `Week ${w.week} — ${w.label}: brain dump, then check against the reading guide`, COST.brainDump + 7, 'Write everything you remember first; then read only what you missed.', `#/learn/week/${w.week}`);
        }
        add('id', 'ID Gym: 1–2 timed IDs on your weakest terms', COST.id, null, '#/idgym');
        if (p.essayPrompts && essayCount < p.essayPrompts && i % 2 === 0) {
          essayCount++;
          add('essay', 'Essay Lab: plan one prompt in 5 minutes, compare with the model outline', COST.essayPlan, null, '#/essays');
        }
      }
      const minutes = U.sum(tasks.map((x) => x.minutes));
      days.push({ t, key: U.dayKey(t + 5 * 3600000), role, isToday, tasks, minutes, overBudget: role !== 'exam' && minutes > budget * 1.15 });
    });

    if (daysLeft > HORIZON) warnings.push(`Showing the next ${HORIZON + 1} days. The plan updates every day as you study.`);
    if (daysLeft <= 1 && totalNew > 40) warnings.push('Very little time left: skip new ★ cards entirely and spend your time on ★★★ terms and essay outlines.');
    return { daysLeft, days, warnings, totalNew, plannedNew, newPerDay, capacity };
  }

  return { buildPlan, COST };
});
