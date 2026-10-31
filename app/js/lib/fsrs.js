/*
 * fsrs.js — FSRS-5 spaced-repetition memory model (Free Spaced Repetition Scheduler).
 *
 * Each card carries:  d (difficulty 1–10), s (stability, days until recall prob. falls to 90%),
 *                     last (ms timestamp of last review), due (ms), reps, lapses, state.
 * Grades: 1 Again · 2 Hard · 3 Good · 4 Easy.
 *
 * Formulas and default parameters follow the open-spaced-repetition FSRS-5 specification:
 *   R(t,S)  = (1 + F·t/S)^C,  C = −0.5, F = 19/81           (so R(S,S) = 0.9)
 *   I(r,S)  = S/F · (r^(1/C) − 1)
 *   S0(G)   = w[G−1]
 *   D0(G)   = w4 − e^(w5·(G−1)) + 1
 *   D'      = D + ΔD·(10−D)/9, ΔD = −w6·(G−3);  D'' = w7·D0(4) + (1−w7)·D'
 *   S'r     = S·(e^w8·(11−D)·S^−w9·(e^(w10·(1−R))−1)·[w15 if Hard]·[w16 if Easy] + 1)
 *   S'f     = min(S, w11·D^−w12·((S+1)^w13 − 1)·e^(w14·(1−R)))
 *   same-day: S' = S·e^(w17·(G−3+w18))
 *
 * Exam awareness lives in study.js: it uses retrievabilityAt() to predict recall on exam day.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.H30 = root.H30 || {}; root.H30.fsrs = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
    1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
  const DECAY = -0.5;
  const FACTOR = 19 / 81;
  const DAY = 86400000;
  const MIN_S = 0.1;
  const MAX_INTERVAL_DAYS = 365;
  const RELEARN_MS = 60 * 1000; // "Again" cards come back within the same session

  const clampD = (d) => Math.min(10, Math.max(1, d));
  const retrievability = (elapsedDays, s) => (s > 0 ? Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / s, DECAY) : 0);
  const intervalDays = (s, r) => (s / FACTOR) * (Math.pow(r, 1 / DECAY) - 1);
  const initStability = (g) => Math.max(W[g - 1], MIN_S);
  const initDifficulty = (g) => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
  function nextDifficulty(d, g) {
    const delta = -W[6] * (g - 3);
    const damped = d + (delta * (10 - d)) / 9;
    return clampD(W[7] * initDifficulty(4) + (1 - W[7]) * damped);
  }
  function recallStability(d, s, r, g) {
    const hard = g === 2 ? W[15] : 1;
    const easy = g === 4 ? W[16] : 1;
    return s * (Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
  }
  function forgetStability(d, s, r) {
    const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
    return Math.max(MIN_S, Math.min(sf, s));
  }
  const shortTermStability = (s, g) => Math.max(MIN_S, s * Math.exp(W[17] * (g - 3 + W[18])));

  function newCard() {
    return { state: 'new', d: 0, s: 0, last: 0, due: 0, reps: 0, lapses: 0 };
  }

  /**
   * Apply a review. Returns a NEW card object (input is not mutated).
   * @param {object} card   current card state (or undefined for a brand-new card)
   * @param {1|2|3|4} g     grade
   * @param {number} now    ms timestamp
   * @param {object} [opt]  { retention = 0.9, maxIntervalDays = 365 }
   */
  function review(card, g, now, opt = {}) {
    const retention = opt.retention || 0.9;
    const maxIvl = opt.maxIntervalDays || MAX_INTERVAL_DAYS;
    const c = Object.assign(newCard(), card || {});
    if (![1, 2, 3, 4].includes(g)) throw new Error('grade must be 1-4');

    if (c.state === 'new' || !c.s) {
      c.s = initStability(g);
      c.d = initDifficulty(g);
    } else {
      const elapsed = (now - c.last) / DAY;
      if (elapsed < 1) {
        c.s = shortTermStability(c.s, g);
      } else {
        const r = retrievability(elapsed, c.s);
        if (g === 1) { c.s = forgetStability(c.d, c.s, r); c.lapses += 1; }
        else c.s = recallStability(c.d, c.s, r, g);
      }
      c.d = nextDifficulty(c.d, g);
    }
    c.reps += 1;
    c.last = now;
    if (g === 1) {
      c.state = c.reps === 1 ? 'learning' : 'relearning';
      c.due = now + RELEARN_MS;
    } else {
      c.state = 'review';
      const ivl = Math.min(maxIvl, Math.max(1, Math.round(intervalDays(c.s, retention))));
      c.due = now + ivl * DAY;
    }
    return c;
  }

  /** Preview the next interval (days) for each grade — shown on the rating buttons. */
  function preview(card, now, opt = {}) {
    const out = {};
    for (const g of [1, 2, 3, 4]) {
      const n = review(card, g, now, opt);
      out[g] = (n.due - now) / DAY;
    }
    return out;
  }

  /** Probability of recalling the card at time t (0 for never-studied cards). */
  function retrievabilityAt(card, t) {
    if (!card || card.state === 'new' || !card.s) return 0;
    return retrievability((t - card.last) / DAY, card.s);
  }

  return {
    W, DECAY, FACTOR, DAY, newCard, review, preview, retrievability, retrievabilityAt, intervalDays,
    initStability, initDifficulty, nextDifficulty, recallStability, forgetStability, shortTermStability,
  };
});
