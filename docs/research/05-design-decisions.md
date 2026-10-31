# 5 · Design decisions: from research to features

This is the traceability matrix: every feature in the app exists because of a finding in documents 1–4.
If a feature cannot point to a reason here, it should not be in the app.

## 5.1 Feature ↔ evidence

| Feature | What it does | Why (evidence) |
| --- | --- | --- |
| **Hidden-answer default** (cards, term pages, guides) | Answers stay hidden until the student attempts recall | Retrieval practice/testing effect (§1.1); generation effect (§1.5) |
| **Spaced-repetition review** (FSRS-5) | Each card returns when predicted recall falls to the target (90% by default) | Distributed practice (§1.2); FSRS model (§1.11) |
| **Successive relearning loop** | "Again" cards re-queue until recalled; the app decides when an item is done | Rawson et al. 2013; student-controlled dropping fails (§1.3) |
| **Predicted recall on exam day** | Readiness = FSRS retrievability at the exam date, per term/week/exam | Honest competence feedback (§2.1); avoids fluency illusions (§1.8) |
| **Exam boost** | Queue of cards with the lowest predicted recall on exam day | Exam-deadline spacing (§1.2) |
| **Planner** | Learn → relearn → mock exam two days out → light last day | Spacing (§1.2), transfer-appropriate practice (§1.10), sleep (§1.12), implementation intentions (§2.4) |
| **Today: one primary action** | "Next best step" computed from due/new/weak items | Hick's law, minimal design (§3.1); procrastination & task size (§2.5) |
| **ID Gym, 3 levels** | Annotated model → sentence frame → cold, timed (8 min) | Worked examples & fading; expertise reversal (§1.9) |
| **X/Y/Z colour coding** | Lens, insight, payoff visually separated in every model statement | Signaling principle (§3.2); the course's own rubric (§4.2) |
| **8 "significance moves"** | Patterns that make Y surprising, with course examples | Analysis of the instructor's examples and the readings (§4.5) |
| **Structure & keyword checks** | Transparent checks for framework, length, key facts | Information-rich feedback (§1.7); rubric self-assessment (§4.2) |
| **Rubric self-scoring** | Students score IDs (10 pts) and essays (50 pts) against criteria | Self-assessment with rubrics (Panadero & Jonsson 2013) |
| **Essay Lab** | Prompt decoding, thesis options, model outlines; 5-minute plans and 40-minute essays | Strategy instruction for argumentative writing (De La Paz & Felton 2010; Graham & Perin 2007) |
| **Mock exam** | 10 terms → choose 5, essay → choose 1, 90-minute clock, then marking | Transfer-appropriate processing (§1.10); self-efficacy through mastery (§2.7) |
| **Quiz with confidence first** | Confidence rated before feedback; high-confidence misses flagged | Hypercorrection (§1.8); calibration |
| **Same-week distractors** | Auto-questions use confusable terms from the same week & category | Interleaving helps discrimination of similar categories (§1.4) |
| **Pre-questions in guides** | Guess before reading | Pretesting effect (§1.6) |
| **Brain dumps** | 5-minute free recall, then coverage check | Free recall as retrieval (§1.1); delayed self-monitoring (§1.8) |
| **Page-linked sources** | Every claim cites a page; links open the PDF at that page | Sourcing/close reading (Wineburg, §4.6); verifiability |
| **Timeline + chronology game** | Dated events, ordering challenge with keyboard alternative | "When" in every identification; WCAG 2.5.7 (§3.7) |
| **Themes** | Course-wide questions with cross-week evidence and "make a connection" prompts | Elaborative interrogation (§1.5); essay synthesis (§4.4) |
| **Grade calculator** | Exactly what is needed on remaining exams for A+/A/A- | Specific goals; the A+ line is 96.5% (§4.1) |
| **Days-studied-this-week (no streak)** | Gentle consistency signal; missing a day costs nothing | Habit formation research; streak anxiety (§2.3) |
| **No points/badges** | Feedback is informational | Overjustification risk (§2.2) |
| **Late-night banner** | Suggests sleep after 11 pm | Sleep consolidation (§1.12) |
| **Worry write option** | 2–10 minutes of expressive writing before timed practice/exams | Ramirez & Beilock 2011 (§1.13) |
| **Light/dark/system theme, text size, reduced motion** | User control over presentation | Positive polarity default; accessibility (§3.6–3.7) |
| **Offline, no account, export/import** | Static app; data on device; JSON backup | Study anywhere; data ownership (§3.4) |

## 5.2 Architecture decisions

| Decision | Alternatives considered | Reason |
| --- | --- | --- |
| **Static, dependency-free web app** (vanilla JS, no build step for the app) | React/Vite SPA; native app | Opens by double-clicking `app/index.html` (works from `file://`), deploys to any static host (e.g. GitHub Pages), nothing to install or break, fast on old phones |
| **Classic scripts + `window.H30` namespace** | ES modules | Browsers block module scripts on `file://`; classic scripts work everywhere |
| **Content authored as JSON in `/content`, compiled to `app/data/content.js`** | Fetching JSON at runtime; hand-written JS data | JSON is easy to edit and validate; a generated script works on `file://`; a test verifies the compiled file is current |
| **Schema validation + build-time merge** | Free-form content | Terms that appear in several readings (e.g. Galileo in four) merge into one entry while keeping every author's significance statement and page reference |
| **localStorage + export/import** | Accounts and a server | Privacy, zero cost, offline; export covers device moves |
| **FSRS-5 with default parameters** | SM-2 (classic Anki) | Better recall prediction; gives probability of recall on the exam date |
| **Rule-based answer checks, never "AI grading"** | LLM grading | Works offline, free, transparent; students still self-assess with the rubric, which is itself a learning activity |
| **Node built-in test runner + Playwright smoke test + axe-core audit** | Jest/Vitest; manual a11y review only | Zero dependencies; Playwright and axe-core are optional and skipped when absent. Verified: no WCAG 2.2 A/AA violations across all views in both themes and viewports |

## 5.3 Content pipeline

1. Readings were text-extracted from the PDFs (not committed — the PDFs remain the source of truth).
2. Each printed page was mapped to its PDF page (several PDFs are two-page scans), so page references and
   "open PDF at page" links are exact.
3. Each assigned reading was read in full and turned into a structured guide, ID terms, questions and timeline
   events, with every claim tied to a printed page, then validated against the schema
   (`scripts/lib/validate.js`) and checked for verbatim quotations.
4. Course-level content (themes, essay prompts, exam definitions, significance moves) was written on top of the
   reading content.
5. `npm run build` merges everything into `app/data/content.js`; `npm test` checks it.

Known limitations, stated honestly in the app:
- The Week 3 CBC radio episode is not in the readings folder; its guide summarizes the scholarship it discusses
  and is flagged as unverifiable against a page.
- The final exam's date and scope are not in the syllabus; the app uses an estimate and lets students set both.
- The rubrics are inferred from `exam-format.md`; GSIs may weight criteria differently.
