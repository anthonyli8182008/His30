/*
 * grader.js — transparent, rule-based feedback on written answers.
 *
 * This is NOT an AI grader and never pretends to be. It checks things a rubric can check mechanically:
 *   - which key facts/ideas (keyword groups) appear in the answer
 *   - whether an ID follows the course framework (identification + "By looking at X, we can see Y,
 *     which is significant because Z") and its length guidelines
 *   - which course terms a brain dump or essay mentions
 * The student still self-scores against the rubric; these checks make that self-assessment honest.
 */
(function (root, factory) {
  const mod = factory(typeof module === 'object' && module.exports ? require('./util.js') : root.H30.util);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.H30 = root.H30 || {}; root.H30.grader = mod; }
})(typeof self !== 'undefined' ? self : this, function (U) {
  'use strict';

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** true if `variant` occurs in normalized text `t` (word-boundary match for short tokens). */
  function containsVariant(t, variant) {
    const v = U.normalize(variant);
    if (!v) return false;
    if (v.length <= 4 || /^\d+$/.test(v)) {
      return new RegExp(`(^|[^a-z0-9])${escapeRe(v)}([^a-z0-9]|$)`).test(t);
    }
    return t.includes(v);
  }

  /**
   * Keyword coverage. groups = [["1543"], ["heliocentric","sun-centered"], ...]
   * Returns { found: [group], missing: [group], ratio }
   */
  function coverage(text, groups) {
    const t = U.normalize(text);
    const found = [];
    const missing = [];
    for (const g of groups || []) {
      (g.some((v) => containsVariant(t, v)) ? found : missing).push(g);
    }
    const n = found.length + missing.length;
    return { found, missing, ratio: n ? found.length / n : 0 };
  }

  // First names too common to identify one person on their own ("William" could be William Gilbert).
  const COMMON_FIRST = /^(william|nicholas|john|thomas|robert|peter|henry|richard|hugh|james|george|francis|charles|albert)$/i;

  /** Names a student might use for a term: display name, aliases, and a person's surname. */
  function nameVariants(term) {
    const names = [term.term].concat(term.aka || [])
      .map((n) => U.plain(n).replace(/\([^)]*\)/g, '').split(/[:;]/)[0]
        .replace(/\s+/g, ' ').trim().replace(/^[“"‘']+|[”"’']+$/g, '').trim())
      .filter(Boolean);
    // "The Roman court" is usually written "the Roman court" or just "Roman court".
    for (const n of names.slice()) if (/^the\s+\S/i.test(n)) names.push(n.replace(/^the\s+/i, ''));
    if (term.category === 'person') {
      // Surnames come from the display name only: aliases often name works ("On Floating Bodies").
      for (const n of names.slice(0, 1)) {
        // "Homer and Hesiod" names two people; "Thomas Burnet and the Sacred Theory…" a person and a book.
        const segs = n.split(/\s+(?:and|&)\s+/i);
        if (segs.length > 1) names.push(...segs);
        for (const seg of segs) {
          const tokens = seg.split(/\s+/);
          if (tokens.length < 2 || tokens.length > 4) continue; // not a personal name ("Duhem's thesis about…")
          const of = seg.match(/^(\S+)\s+of\s+\S/i); // "Adelard of Bath" is Adelard, not Bath
          if (of) { if (!COMMON_FIRST.test(of[1])) names.push(of[1]); continue; }
          const parts = tokens.filter((p) => !/^(of|de|da|di|du|von|van|the|al|ibn|bin|la|le|great|elder|younger)$/i.test(p) && !/^[IVXLC]+$/.test(p));
          const last = parts[parts.length - 1];
          // Only a capitalised final word is a surname ("Ptolemaic system" does not make "system" a name).
          if (parts.length > 1 && /^[A-Z\u00C0-\u024F]/.test(last)) names.push(last);
        }
      }
    }
    return Array.from(new Set(names.filter((n) => n.length > 2)));
  }

  const FRAME = {
    x: /\b(by|from|in|when)\s+(looking|examining|considering|analy[sz]ing|focusing)\s+(at|on)\b/i,
    y: /\b(we\s+(can|could)\s+see|we\s+see|this\s+shows|reveals?|we\s+learn|it\s+becomes\s+clear)\b/i,
    z: /\b(significant|important|matters|significance)\b[^.]*\bbecause\b|\bwhich\s+(is\s+)?significant\b/i,
  };

  /** Structural checks for an ID answer. */
  function checkId(text, term) {
    const w = U.words(text);
    const s = U.sentences(text);
    const has = { x: FRAME.x.test(text), y: FRAME.y.test(text), z: FRAME.z.test(text) };
    const cov = coverage(text, (term && term.keywords) || []);
    const nameHit = term ? nameVariants(term).some((n) => containsVariant(U.normalize(text), n)) : true;
    const checks = [
      { id: 'length', ok: w >= 45 && w <= 170, label: 'Length 45–170 words', detail: `${w} words — a full-credit ID is usually 3–5 sentences.` },
      { id: 'sentences', ok: s >= 3 && s <= 6, label: '3–5 sentences', detail: `${s} sentence${s === 1 ? '' : 's'} (1–2 identification + 2–3 analysis).` },
      { id: 'x', ok: has.x, label: 'States a lens: “By looking at X…”', detail: has.x ? 'Found.' : 'Name the specific aspect you are examining.' },
      { id: 'y', ok: has.y, label: 'States an insight: “…we can see Y…”', detail: has.y ? 'Found.' : 'Say what the evidence reveals — make it surprising and specific.' },
      { id: 'z', ok: has.z, label: 'Explains significance: “…significant because Z”', detail: has.z ? 'Found.' : 'Tie the insight to a course theme or big question.' },
      { id: 'facts', ok: cov.ratio >= 0.5, label: 'Includes key specifics', detail: `${cov.found.length} of ${cov.found.length + cov.missing.length} key ideas mentioned.` },
    ];
    if (term) checks.splice(2, 0, { id: 'name', ok: nameHit, label: 'Names the term', detail: nameHit ? 'Found.' : 'Open by naming the term exactly.' });
    return { words: w, sentences: s, framework: has, coverage: cov, checks, passed: checks.filter((c) => c.ok).length };
  }

  /**
   * Checks for a Level 2 (sentence-frame) ID. Only the parts the student wrote are checked: the app
   * supplies "By looking at X, we can see … which is significant because …", so those phrases must
   * never earn credit by themselves.  parts = { id, y, z }.
   */
  function checkFrame(parts, term) {
    const p = { id: String((parts && parts.id) || ''), y: String((parts && parts.y) || ''), z: String((parts && parts.z) || '') };
    const own = `${p.id} ${p.y} ${p.z}`;
    const w = { id: U.words(p.id), y: U.words(p.y), z: U.words(p.z) };
    const sId = U.sentences(p.id);
    const cov = coverage(own, (term && term.keywords) || []);
    const nameHit = term ? nameVariants(term).some((n) => containsVariant(U.normalize(p.id), n)) : true;
    const checks = [
      { id: 'idlen', ok: w.id >= 8 && sId <= 3, label: 'Identification: who/what, when, where', detail: `${w.id} word${w.id === 1 ? '' : 's'} in ${sId} sentence${sId === 1 ? '' : 's'} — aim for 1–2 full sentences.` },
      { id: 'y', ok: w.y >= 8, label: 'A specific Y (what we can see)', detail: w.y >= 8 ? `${w.y} words.` : `${w.y} word${w.y === 1 ? '' : 's'} — say what the evidence reveals, specifically.` },
      { id: 'z', ok: w.z >= 6, label: 'A real Z (why it matters)', detail: w.z >= 6 ? `${w.z} words.` : `${w.z} word${w.z === 1 ? '' : 's'} — tie it to a course theme or big question.` },
      { id: 'facts', ok: cov.ratio >= 0.5, label: 'Includes key specifics', detail: `${cov.found.length} of ${cov.found.length + cov.missing.length} key ideas mentioned.` },
    ];
    if (term) checks.splice(1, 0, { id: 'name', ok: nameHit, label: 'Names the term', detail: nameHit ? 'Found.' : 'Open the identification by naming the term exactly.' });
    return {
      words: w.id + w.y + w.z, sentences: sId, framework: { x: true, y: w.y > 0, z: w.z > 0 }, coverage: cov, checks,
      passed: checks.filter((c) => c.ok).length,
    };
  }

  /**
   * Hide a term's names in a text (for "which term is this?" prompts). Whole words only, so a short
   * name like "Dee" never blanks part of "indeed". Returns plain text (markdown stripped).
   */
  function maskNames(text, term, blank = '▁▁▁▁') {
    let out = U.plain(text);
    for (const n of nameVariants(term).sort((a, b) => b.length - a.length)) {
      // Whole words, plus plurals ("epicycles"), which would otherwise give the answer away.
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(n)}(?:e?s)?(?=$|[^\\p{L}\\p{N}])`, 'giu');
      out = out.replace(re, (m, pre) => pre + blank);
    }
    return out;
  }

  /** Which of the given terms (objects with term/aka) are mentioned in a free-recall text. */
  function mentionedTerms(text, terms) {
    const t = U.normalize(text);
    const hits = [];
    const misses = [];
    for (const term of terms) {
      (nameVariants(term).some((n) => containsVariant(t, n)) ? hits : misses).push(term);
    }
    return { hits, misses, ratio: terms.length ? hits.length / terms.length : 0 };
  }

  /** Essay heuristics: length, paragraphing, thesis signal, terms used. */
  function checkEssay(text, keyTerms) {
    const w = U.words(text);
    const paras = String(text || '').split(/\n\s*\n/).filter((p) => p.trim().length > 40).length;
    const firstPara = String(text || '').split(/\n\s*\n/)[0] || '';
    const thesis = /\b(I (will )?argue|this essay (argues|will argue)|I contend|ultimately|rather than|not simply|although|while)\b/i.test(firstPara);
    const mt = mentionedTerms(text, keyTerms || []);
    const checks = [
      { id: 'length', ok: w >= 500, label: 'Developed argument (≈ 600–1,000 words in 35–40 min)', detail: `${w} words.` },
      { id: 'paras', ok: paras >= 4, label: 'Intro, 2–3 body paragraphs, conclusion', detail: `${paras} substantial paragraph${paras === 1 ? '' : 's'}.` },
      { id: 'thesis', ok: thesis, label: 'Arguable thesis in the first paragraph', detail: thesis ? 'Thesis language found — check it answers the prompt.' : 'State a clear, arguable claim up front (e.g. “Although…, I argue…”).' },
      { id: 'evidence', ok: mt.hits.length >= 5, label: 'Specific evidence from several readings', detail: `${mt.hits.length} key terms used.` },
    ];
    return { words: w, paragraphs: paras, terms: mt, checks, passed: checks.filter((c) => c.ok).length };
  }

  return { coverage, checkId, checkFrame, mentionedTerms, checkEssay, containsVariant, nameVariants, maskNames };
});
