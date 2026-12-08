# Editing and adding content

All study content lives in `/content` as JSON. The app reads a compiled copy (`app/data/content.js`), so after
any edit run:

```bash
npm run build
```

```bash
npm test
```

The build validates every file and refuses to compile if something is wrong; `npm test` also fails if you forgot
to rebuild.

## Files

| File | Contents |
| --- | --- |
| `content/course.json` | Weeks (lectures, assigned reading ids), exams (dates, weeks covered), grading weights, letter-grade thresholds, books (PDF file name and page map), reading metadata (`assignments`), name aliases, and the eight significance "moves" |
| `content/themes.json` | The course's big questions (`id`, `title`, `question`, `description`) |
| `content/essays.json` | Essay prompts (see below) |
| `content/readings/<id>.json` | One file per assigned reading. The file name must equal its `id`, and the id must be listed in `course.json` under the right week |

## Reading file schema (abridged)

```jsonc
{
  "id": "w9-kuhn-a", "week": 9, "author": "Thomas S. Kuhn", "title": "The Copernican Revolution",
  "chapter": "Ch. 5, …", "pages": "134–184",
  "themes": ["continuity-vs-revolution"],            // slugs from themes.json
  "guide": {
    "oneLiner": "…", "thesis": "…", "context": "…",
    "sections": [{ "title": "…", "pages": "134–139", "summary": "…", "points": ["…"] }],
    "keyQuotes": [{ "quote": "verbatim ≤ 40 words", "page": "137", "context": "…", "whyItMatters": "…" }],
    "beforeYouRead": ["…"],
    "checkYourself": [{ "q": "…", "a": "…", "pages": "140" }],
    "bigPicture": ["…"], "examAngles": ["…"]
  },
  "terms": [{
    "id": "de-revolutionibus", "term": "De Revolutionibus", "aka": ["…"],
    "category": "text",                               // person|concept|text|event|institution|place|object|method|group
    "when": "1543", "year": 1543, "importance": 3,    // 3 = very likely exam ID
    "themes": ["continuity-vs-revolution"],
    "identification": "1–2 sentences: who/what, when, where.",
    "significance": [{ "x": "lens", "y": "surprising insight", "z": "why it matters", "pages": "143" }],
    "keyFacts": ["…"],
    "keywords": [["1543"], ["heliocentric", "sun-centered"]],   // synonym groups used to check written answers
    "related": ["copernicus"], "pitfalls": ["…"],
    "sources": [{ "reading": "w9-kuhn-a", "pages": "134–144" }]
  }],
  "questions": [{ "id": "w9-kuhn-a-q1", "type": "mcq", "prompt": "…", "choices": ["…","…","…","…"], "answer": 2, "explanation": "…", "terms": ["…"], "pages": "150" }],
  "timeline": [{ "year": 1543, "date": "1543", "event": "…", "termId": "de-revolutionibus", "pages": "134" }]
}
```

Rules that matter:

- **Page numbers are printed book pages**, not PDF pages. The app converts them using the page map in
  `course.json` (`offset`: pdf = page + k; `spread`: two book pages per PDF page, left page = 2·pdf + k).
- **Significance statements** must read as one sentence: *By looking at {x}, we can see that {y}, which is
  significant because {z}.* Start x/y/z lowercase, no final period. Y must be something a student would not guess
  without the reading.
- **Term ids are shared across readings.** If a term appears in several readings (e.g. `galileo`), use the same
  id: the build merges the entries, keeping every reading's significance statements and sources. If two readings
  mean *different* things by the same word, give them different ids (e.g. `kuhnian-revolution` vs.
  `scientific-revolution`).
- Quotations must be verbatim. Never invent facts; when the reading is wrong or ambiguous, say so in `pitfalls`.

## Essay prompt schema

```jsonc
{
  "id": "mt2-galileo-affair", "exam": "mt2", "title": "Short title", "prompt": "Full prompt text",
  "themes": ["science-and-religion"],
  "decode": "What the prompt is really asking (markdown paragraphs allowed)",
  "thesisOptions": [{ "stance": "Complicate", "thesis": "…" }],
  "outline": [{ "claim": "…", "evidence": ["… (Author p. N)"], "analysis": "…", "terms": ["galileo"] }],
  "counterarguments": ["…"], "pitfalls": ["…"], "keyTerms": ["galileo", "…"]
}
```

## Final vocab schema

```jsonc
{
  "title": "Final exam vocab", "intro": "Why these terms (markdown)",
  "units": [{
    "id": "copernican-revolution", "title": "Copernicus, Tycho and Kepler", "weeks": [9],
    "terms": [{ "id": "tycho-brahe", "also": ["tychonic-system", "nova-of-1572"], "why": "One line: why it made the list" }]
  }]
}
```

- Every `id` and `also` entry must be an existing term id, and each term may appear only once in the whole list
  (as a pick or folded in under one pick). The list is capped at 90 picks; the build refuses anything else.
- `also` holds near-duplicates the pick's flashcard should carry: they appear in an "Also covers" box on the
  identification card and as links on the list.
- Each pick must belong to one of its unit's `weeks` (`npm test` checks this).
- The same list drives the finals-only app (`finals/`): `npm run build` writes `finals/data.js`, one card per pick
  in list order, with up to 2 significance statements (from different readings where possible), 4 key facts,
  2 pitfalls, and the `also` terms. Rebuild after editing the list or any of its terms.
