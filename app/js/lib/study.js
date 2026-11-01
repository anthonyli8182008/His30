/*
 * study.js — the study engine: combines the catalog (what to learn), the store (what the student
 * has done) and FSRS (the memory model) to answer:
 *   - which exam are we preparing for, and which weeks does it cover?
 *   - which cards are due / new / at risk on exam day?
 *   - how "exam-ready" is each term, week and exam (predicted recall on exam day)?
 *   - what is the single best next step right now?
 */
(function (root) {
  'use strict';
  const BOOST_BATCH = 40; // cards per exam-boost session (review.js uses the same number)
  const H30 = (root.H30 = root.H30 || {});
  const U = H30.util;
  const C = H30.catalog;
  const F = H30.fsrs;
  const store = H30.store;

  const READY = 0.85; // predicted recall on exam day that counts as "exam-ready"

  // ---------- clock (overridable for demos/tests: ?now=2026-11-03T10:00) ----------
  const bootTime = Date.now();
  let nowOverride = null;
  try {
    const q = new URLSearchParams(root.location ? root.location.search : '');
    if (q.get('now')) nowOverride = U.parseLocal(q.get('now'));
  } catch (e) { /* ignore */ }
  const now = () => (nowOverride != null ? nowOverride + (Date.now() - bootTime) : Date.now());

  // ---------- exams ----------
  function examTime(exam) {
    if (!exam) return null;
    const override = store.state.settings.examDates[exam.id];
    return U.parseLocal(override || exam.date);
  }
  const examDateIsEstimate = (exam) => !store.state.settings.examDates[exam.id] && !!exam.dateEstimated;
  // An exam lasts 90 minutes; once it has ended it is "past" even if it is still the same day.
  const EXAM_MS = 90 * 60 * 1000;
  function examPast(exam) {
    const t = examTime(exam);
    return t != null && now() > t + EXAM_MS;
  }
  /** The exam "auto" would pick: the next one that has not ended (or the last exam if all are over). */
  function autoExam() {
    const upcoming = C.exams
      .map((e) => ({ e, t: examTime(e) }))
      .filter((x) => x.t && !examPast(x.e))
      .sort((a, b) => a.t - b.t);
    return upcoming.length ? upcoming[0].e : C.exams[C.exams.length - 1];
  }
  const allExamsOver = () => C.exams.every((e) => examPast(e));
  function activeExam() {
    const sel = store.state.settings.examId;
    if (sel && sel !== 'auto' && C.exam(sel)) return C.exam(sel);
    return autoExam();
  }
  const scopeWeeks = (exam = activeExam()) => C.examWeeks(exam, store.state.settings.finalScope);
  /** Whole study days until the exam: 0 = exam day, negative = the exam is over. */
  function daysUntil(exam = activeExam()) {
    const t = examTime(exam);
    if (t == null) return null;
    if (examPast(exam)) return Math.min(-1, U.calendarDaysBetween(U.studyDayStart(now()), t));
    if (U.calendarDaysBetween(now(), t) === 0) return 0; // the exam's own calendar day is exam day, even before 4 am
    return U.calendarDaysBetween(U.studyDayStart(now()), t);
  }

  // ---------- cards ----------
  const cardState = (id) => store.state.cards[id];
  const isNew = (id) => { const s = store.state.cards[id]; return !s || s.state === 'new'; };
  const scopeCards = (exam = activeExam()) => C.cardsForWeeks(scopeWeeks(exam), store.state.settings.cardTypes);

  function dueCards(exam = activeExam(), t = now()) {
    const end = U.studyDayEnd(t);
    return scopeCards(exam)
      .filter((c) => { const s = cardState(c.id); return s && s.state !== 'new' && s.due <= end; })
      .sort((a, b) => cardState(a.id).due - cardState(b.id).due);
  }
  // Due anywhere in the course (reviews should not be lost when the active exam changes)
  function dueAllCount(t = now()) {
    const end = U.studyDayEnd(t);
    let n = 0;
    for (const id in store.state.cards) { const s = store.state.cards[id]; if (s.state !== 'new' && s.due <= end) n++; }
    return n;
  }
  const newCards = (exam = activeExam()) => scopeCards(exam).filter((c) => isNew(c.id)).sort(C.comparePriorityFor(scopeWeeks(exam)));

  /** Cards to "top up" before the exam: lowest predicted recall on exam day first. */
  function boostCards(exam = activeExam(), limit = 40) {
    const et = examTime(exam) || now();
    const t = Math.max(et, now());
    return scopeCards(exam)
      .filter((c) => !isNew(c.id))
      .map((c) => ({ c, r: F.retrievabilityAt(cardState(c.id), t) }))
      .filter((x) => x.r < 0.92)
      .sort((a, b) => (a.r - (a.c.importance - 2) * 0.05) - (b.r - (b.c.importance - 2) * 0.05))
      .slice(0, limit)
      .map((x) => x.c);
  }

  function grade(cardId, g, ms) {
    const t = now();
    const next = F.review(cardState(cardId), g, t, { retention: store.state.settings.retention });
    store.update((st) => {
      st.cards[cardId] = next;
      st.log.push({ t, c: cardId, g, ms: ms || 0 });
      const k = U.dayKey(t);
      const a = (st.activity[k] = st.activity[k] || { reviews: 0, minutes: 0 });
      a.reviews += 1;
      a.minutes += Math.min(3, (ms || 20000) / 60000);
    });
    return next;
  }
  function logMinutes(minutes) {
    const k = U.dayKey(now());
    store.update((st) => {
      const a = (st.activity[k] = st.activity[k] || { reviews: 0, minutes: 0 });
      a.minutes += minutes;
    });
  }
  /** Make cards due now (e.g. after missing a quiz question or a mock-exam ID). */
  function flagForReview(termIds) {
    const t = now();
    store.update((st) => {
      for (const id of termIds) {
        const cid = `id:${id}`;
        const s = st.cards[cid];
        if (s && s.state !== 'new') st.cards[cid] = Object.assign({}, s, { due: Math.min(s.due, t), updated: t });
      }
    });
  }

  // ---------- readiness ----------
  function termReadiness(termId, exam = activeExam()) {
    const et = Math.max(examTime(exam) || now(), now());
    // Readiness = the weakest of the term's identification and significance cards (whichever card
    // types are enabled; if both are switched off, both still count).
    const exists = [`id:${termId}`, `sig:${termId}`].filter((id) => C.hasCard(id));
    let ids = exists.filter((id) => store.state.settings.cardTypes[id.split(':')[0]] !== false);
    if (!ids.length) ids = exists; // the term's enabled card types don't exist for it: use what it has
    const states = ids.map(cardState).filter((s) => s && s.state !== 'new');
    if (!states.length || (ids.includes(`id:${termId}`) && isNew(`id:${termId}`))) return { studied: false, r: 0, ready: false };
    const r = Math.min(...states.map((s) => F.retrievabilityAt(s, et)));
    // A term whose significance card hasn't been started yet isn't exam-ready, however well its ID is known.
    const partial = states.length < ids.length;
    return { studied: true, r, ready: r >= READY && !partial, partial };
  }
  function readinessFor(terms, exam = activeExam()) {
    const rs = terms.map((t) => termReadiness(t.id, exam));
    return {
      total: terms.length,
      studied: rs.filter((x) => x.studied).length,
      ready: rs.filter((x) => x.ready).length,
      mean: terms.length ? U.mean(rs.map((x) => x.r)) : 0,
    };
  }
  const scopeTerms = (exam = activeExam()) => C.termsForWeeks(scopeWeeks(exam));
  const examReadiness = (exam = activeExam()) => readinessFor(scopeTerms(exam), exam);
  const weekReadiness = (week, exam = activeExam()) => readinessFor(C.termsForWeeks([week]), exam);

  // ---------- ID Gym ----------
  const idAttempts = (termId) => store.state.idgym[termId] || [];
  function idBest(termId) {
    const a = idAttempts(termId).filter((x) => x.max);
    return a.length ? Math.max(...a.map((x) => x.score / x.max)) : null;
  }
  function recommendLevel(termId) {
    const a = idAttempts(termId);
    if (!a.length) return isNew(`id:${termId}`) ? 1 : 2;
    const last = a[a.length - 1];
    if (last.level === 1) return 2;
    // An answer that was never scored says nothing about how it went: judge by the last scored one.
    const scored = a.filter((x) => x.max && x.level >= 2);
    const ref = scored[scored.length - 1];
    if (!ref) return last.level;
    const ratio = ref.score / ref.max;
    if (ref.level === 2) return ratio >= 0.7 ? 3 : 2;
    return ratio >= 0.6 ? 3 : 2;
  }
  function recordId(termId, attempt) {
    store.update((st) => { (st.idgym[termId] = st.idgym[termId] || []).push(Object.assign({ t: now() }, attempt)); });
  }

  /** Terms most worth practising: important, weakly remembered, never written. */
  function weakTerms(exam = activeExam(), n = 6) {
    return scopeTerms(exam)
      .map((t) => {
        const rd = termReadiness(t.id, exam);
        const best = idBest(t.id);
        const score = (rd.studied ? rd.r : 0.3) + (best == null ? 0 : best * 0.5) - t.importance * 0.15;
        return { t, rd, best, score };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, n);
  }

  // ---------- quizzes & calibration ----------
  function recordQuiz(qid, ok, conf) {
    store.update((st) => {
      const q = (st.quiz[qid] = st.quiz[qid] || { n: 0, ok: 0 });
      q.n += 1; if (ok) q.ok += 1; q.last = now(); q.lastOk = ok;
      if (conf) st.calib.push({ t: now(), conf, ok });
    });
  }

  // ---------- activity ----------
  function daysStudiedThisWeek() {
    const out = [];
    const t = now();
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(t, -i);
      const k = U.dayKey(d);
      const a = store.state.activity[k];
      out.push({ key: k, t: d, active: !!(a && (a.reviews > 0 || a.minutes >= 5)), minutes: a ? a.minutes : 0, reviews: a ? a.reviews : 0 });
    }
    return out;
  }

  // ---------- next best action ----------
  function nextAction(exam = activeExam()) {
    const due = dueCards(exam).length;
    const fresh = newCards(exam);
    const days = daysUntil(exam);
    const mocks = store.state.mocks.filter((m) => m.examId === exam.id && m.finished && !m.discarded);
    if (!C.hasContent) return { title: 'Content not built yet', detail: 'Run npm run build to compile the study content.', route: '#/settings', minutes: 0 };
    if (days != null && days < 0) {
      // The exam is over: keep reviewing (long-term retention), but don't plan new learning for it.
      const where = allExamsOver() ? 'All of this course’s exams are over — keep reviewing to retain what you learned.' : `${exam.name} is over — choose the next exam in the “Studying for” menu.`;
      if (due > 0) return { title: `Review ${due} due card${due === 1 ? '' : 's'}`, detail: where, route: '#/review', minutes: Math.max(2, Math.round(due * 0.35)) };
      return { title: `${exam.name} is over`, detail: where, route: '#/terms', minutes: 0 };
    }
    if (days != null && days >= 0 && days <= 1 && boostCards(exam).length > 0) {
      const n = Math.min(BOOST_BATCH, boostCards(exam).length); // the boost session's own size
      return { title: `Exam boost: ${n} cards most at risk`, detail: 'Lowest predicted recall on exam day first.', route: '#/review?mode=boost', minutes: Math.round(n * 0.4) };
    }
    // Marking comes first only while its exam is still ahead; older ones stay listed on Mock exam and Progress.
    const unmarked = store.state.mocks.filter((m) => !m.discarded && m.submittedAt && !m.finished && C.exam(m.examId) && !examPast(C.exam(m.examId))).pop();
    if (unmarked) return { title: 'Mark your mock exam', detail: 'Score each answer against the model — the comparison is where most of the learning happens.', route: `#/mock/${unmarked.id}`, minutes: 20 };
    if (due > 0) return { title: `Review ${due} due card${due === 1 ? '' : 's'}`, detail: 'Spaced retrieval keeps what you learned.', route: '#/review', minutes: Math.max(2, Math.round(due * 0.35)) };
    if (days === 2 && !mocks.length) return { title: 'Take a timed mock exam', detail: '10 terms → write 5 IDs, plus 1 essay, in 90 minutes.', route: '#/mock', minutes: 105 };
    if (fresh.length > 0) {
      const n = Math.min(store.state.settings.newPerSession, fresh.length);
      const stars = fresh[0].importance === 3 ? '★★★ ' : '';
      return { title: `Learn ${n} new ${stars}card${n === 1 ? '' : 's'}`, detail: `${fresh.length} not yet studied for ${exam.name}.`, route: '#/review?mode=new', minutes: Math.round(n * 1.0) };
    }
    const weak = weakTerms(exam, 1)[0];
    if (weak) return { title: `Write a timed ID: ${U.plain(weak.t.term)}`, detail: 'Your weakest term right now.', route: `#/idgym/${weak.t.id}`, minutes: 8 };
    return { title: 'Plan an essay', detail: 'Five-minute outline, then compare with the model.', route: '#/essays', minutes: 10 };
  }

  H30.study = {
    READY, now, examTime, examDateIsEstimate, examPast, autoExam, allExamsOver, activeExam, scopeWeeks, daysUntil,
    cardState, isNew, scopeCards, dueCards, dueAllCount, newCards, boostCards, grade, logMinutes, flagForReview,
    BOOST_BATCH, termReadiness, readinessFor, scopeTerms, examReadiness, weekReadiness,
    idAttempts, idBest, recommendLevel, recordId, weakTerms,
    recordQuiz, daysStudiedThisWeek, nextAction,
  };
})(typeof self !== 'undefined' ? self : this);
