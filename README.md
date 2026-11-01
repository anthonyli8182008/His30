# His30 Study

An evidence-based study app for **UC Berkeley History 30** (history of science, from the Greek cosmos to the
Enlightenment), built from the course syllabus, the exam format, and the assigned readings in this repository.

**Goal:** help students earn an A+ by training exactly what the exams reward — precise identifications,
surprising-but-specific analysis in the course's *"By looking at X, we can see Y, which is significant because
Z"* framework, and essays built on specific evidence from several readings — using the study techniques with the
strongest research support (retrieval practice, spacing, successive relearning).

<p align="center">
  <img src="docs/screenshots/today-desktop.png" alt="Today page: exam countdown, predicted recall on exam day, the next recommended step and a day plan" width="640">
</p>
<p align="center">
  <img src="docs/screenshots/flashcard-mobile.png" alt="Flashcard on a phone with rating buttons" width="210">
  <img src="docs/screenshots/idgym-mobile.png" alt="ID Gym model answer with colour-coded X, Y and Z" width="210">
  <img src="docs/screenshots/term-desktop.png" alt="Term page with identification and significance statements" width="400">
</p>

## Open the app

- **Easiest:** open `app/index.html` in any modern browser (double-click it). No install, no account, no
  internet needed. Progress is saved in that browser.
- **Or serve it** (enables offline install as an app on phones):
  ```bash
  npm run serve
  ```
  then visit <http://localhost:8030/app/>.
- **GitHub Pages:** publish the repository root; `index.html` redirects to `app/`. Keep the `readings/` folder
  alongside `app/` so "open the PDF at this page" links work.

## Your data

Everything you do is saved only in this browser on this device — no account, no server, no tracking. You
can keep several tabs open; each tab merges in what the others saved before it writes, so they never erase
each other's work. To move to another device or browser, use **Settings → Export backup** and import the
file there. Clearing the browser's site data deletes your progress, so export a backup now and then.

## What's inside

| | |
| --- | --- |
| **Today** | Countdown to the next exam, predicted recall on exam day, one recommended next step, a day plan |
| **Readings** | A guide for every assigned reading: guess-first questions, the argument, section summaries with page links, key quotations, retrieval checks, brain dumps |
| **ID terms** | Every identifiable term with identification, X/Y/Z significance statements, key facts, pitfalls and page references |
| **Review cards** | Spaced-repetition flashcards (FSRS-5) that are exam-date aware; "Again" cards repeat until recalled |
| **Quiz** | Discrimination questions with confidence ratings and calibration |
| **ID Gym** | Model → sentence frame → timed cold write (8 min), with structure checks and rubric self-scoring |
| **Essay Lab** | Likely prompts with decoding, thesis options, model outlines; 5-minute plans and 40-minute essays |
| **Mock exam** | The real format: 10 terms → write 5 IDs, choose 1 essay, 90 minutes; then mark it |
| **Timeline, Themes** | Chronology (with an ordering game) and the course's big questions with cross-week evidence |
| **Plan & grades** | Day-by-day plan to the exam and a calculator for what you need for an A+ |

## Folder structure

```
His30/
├── README.md                 ← you are here
├── index.html                ← redirects to app/ (for GitHub Pages)
├── package.json              ← scripts only; no dependencies
├── course-information/       ← syllabus and exam format (unchanged, source material)
├── readings/                 ← assigned readings as PDFs (unchanged, source material)
├── app/                      ← the web app (static; open app/index.html)
│   ├── index.html
│   ├── css/app.css
│   ├── js/lib/               ← engine: util, fsrs (scheduler), grader, planner, store, catalog, study, ui, router
│   ├── js/views/             ← one file per screen
│   ├── js/main.js            ← boot, navigation, routes
│   ├── data/content.js       ← GENERATED from /content — do not edit by hand
│   ├── sw.js, manifest.webmanifest, icons/   ← offline/PWA support
├── content/                  ← study content source (JSON) — edit these
│   ├── course.json           ← weeks, lectures, exams, grading, PDF page maps, significance "moves"
│   ├── themes.json           ← the course's big questions
│   ├── essays.json           ← essay prompts per exam
│   └── readings/*.json       ← one file per assigned reading: guide, terms, questions, timeline
├── docs/
│   ├── research/             ← the research behind the design (learning science, motivation, UI/UX, exam analysis, decisions)
│   ├── screenshots/          ← images used in this README
│   └── content-authoring.md  ← how to edit or add content
├── scripts/
│   ├── build-content.js      ← validates /content and compiles app/data/content.js
│   └── lib/validate.js       ← content schema validator
└── tests/                    ← unit tests (node --test) and a Playwright end-to-end smoke test
```

## Develop

```bash
npm run build      # validate /content and regenerate app/data/content.js
```

```bash
npm test           # unit + content-integrity tests (Node ≥ 18, no dependencies)
```

```bash
npm run test:e2e   # end-to-end smoke test in Chromium (needs Playwright; skipped if absent)
```

```bash
npm run test:a11y  # WCAG 2.2 A/AA audit of every view with axe-core (needs Playwright + axe-core; skipped if absent)
```

Current status: 45 unit/content tests pass (including multi-tab storage tests: two open tabs never erase each
other's work); the end-to-end test drives 24 views on desktop and mobile plus the flashcard, quiz, ID Gym,
mock-exam and dark-mode flows with zero console errors; axe-core reports **no WCAG 2.2 A/AA violations** across
36 views (including marking and feedback screens) × light/dark × desktop/mobile.

## The research

The design is documented in [`docs/research/`](docs/research/):

1. [Learning science](docs/research/01-learning-science.md) — retrieval, spacing, successive relearning, interleaving, feedback, calibration, worked examples, sleep, test anxiety
2. [Motivation and behaviour](docs/research/02-motivation-and-behavior.md) — self-determination, rewards, streaks, implementation intentions
3. [UI/UX and accessibility](docs/research/03-ui-ux-and-accessibility.md) — decision load, typography, WCAG 2.2 AA, mobile, offline
4. [Course and exam analysis](docs/research/04-course-and-exam-analysis.md) — what an A+ requires, the ID/essay format, the eight "moves" behind a surprising Y
5. [Design decisions](docs/research/05-design-decisions.md) — every feature traced to its evidence

## Honest limitations

- The **Week 3 CBC radio episode** is not in `readings/`; its guide summarizes the scholarship it discusses and
  is flagged in the app.
- The **final exam** date and scope are not in the syllabus. The app uses an estimate (first day of finals week)
  and lets you set the real date and choose cumulative or not on the Plan page.
- The **rubrics are inferred** from `course-information/exam-format.md`. Your GSI's grading may differ.
- Content was written from the readings and checked against them, with page references so you can verify
  anything. If you find an error, fix it in `content/` and run `npm run build`.

This is an unofficial study aid, not affiliated with UC Berkeley or the course staff.
