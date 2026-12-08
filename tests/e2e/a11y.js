#!/usr/bin/env node
/*
 * Accessibility audit (axe-core + Playwright) of every view, in light and dark themes, against
 * WCAG 2.2 A/AA rules. Optional: skipped when Playwright or axe-core is not installed.
 *
 *   AXE_PATH=/path/to/axe.min.js node tests/e2e/a11y.js
 *   (or `npm i -D axe-core` locally and run without AXE_PATH)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

let chromium;
let axeSource;
try {
  ({ chromium } = require('playwright'));
  const axePath = process.env.AXE_PATH || require.resolve('axe-core/axe.min.js');
  axeSource = fs.readFileSync(axePath, 'utf8');
} catch (e) {
  console.log('Playwright or axe-core not available — skipping accessibility audit.');
  process.exit(0);
}

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const ROUTES = ['#/today', '#/learn', '#/learn/week/9', '#/learn/w9-kuhn-a', '#/learn/w10-biagioli/dump', '#/terms', '#/terms/galileo', '#/review', '#/review?mode=new',
  '#/practice', '#/quiz', '#/idgym', '#/idgym/copernicus?level=1', '#/idgym/copernicus?level=2', '#/idgym/copernicus?level=3', '#/essays', '#/essays/mt2-galileo-affair',
  '#/essays/mt2-galileo-affair/write?mode=plan', '#/mock', '#/timeline', '#/timeline?game=1', '#/themes', '#/themes/patronage-and-institutions', '#/plan', '#/progress',
  '#/settings', '#/method', '#/method/exam-day', '#/search?q=kepler', '#/more', '#/final', '#/final/cards?mode=all',
  // Screens that need saved work: an unscored essay and IDs (re-opened for scoring), an unmarked mock.
  '#/essays/mt2-galileo-affair', '#/essays/mt2-galileo-affair/attempt/1793400000000', '#/idgym/kuhn',
  '#/idgym/kuhn/attempt/1793400000001', '#/idgym/galileo/attempt/1793400000002', '#/mock/a11ymock'];

const T0 = 1793400000000;
const MOCK_TERMS = ['kuhn', 'galileo', 'copernicus', 'tycho-brahe', 'kepler', 'bellarmine', 'clavius', 'whig-history', 'hobbes', 'boyle'];
const SEED = {
  settings: {}, cards: {}, flags: { welcomed: 1 },
  essays: { 'mt2-galileo-affair': [{ t: T0, kind: 'full', score: null, max: null, sec: 2300, words: 60, text: 'Although the Galileo affair is often told as science against religion, I argue it was about patronage. '.repeat(3) }] },
  idgym: {
    kuhn: [{ t: T0 + 1, level: 3, score: null, max: 0, sec: 420, words: 40, cov: 0.5, text: 'Thomas Kuhn published The Structure of Scientific Revolutions in 1962. By looking at normal science, we can see that revolutions are not cumulative, which is significant because progress is not linear.' }],
    galileo: [{ t: T0 + 2, level: 2, score: null, max: 0, sec: 200, sig: 0, text: 'Galileo built telescopes. By looking at X, we can see that he courted the Medici, which is significant because patronage shaped science.',
      parts: { id: 'Galileo Galilei built telescopes and published Sidereus Nuncius in 1610.', y: 'he turned discoveries into gifts for the Medici', z: 'patronage shaped science' } }],
  },
  mocks: [{ id: 'a11ymock', examId: 'mt2', format: 'full', startedAt: T0 - 6e6, updated: T0 - 5e6, durationSec: 5400, terms: MOCK_TERMS, prompts: ['mt2-galileo-affair', 'mt2-copernican-revolution'],
    chosen: MOCK_TERMS.slice(0, 5), answers: Object.fromEntries(MOCK_TERMS.slice(0, 5).map((t) => [t, 'A short answer.'])), essayId: null, essayText: 'An essay without a chosen prompt.',
    scores: { kuhn: { acc: 2 } }, finished: false, submittedAt: T0 - 5e6, durationUsed: 4000 }],
};

function serve() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/app/index.html?nosw=1&now=2026-10-31T15:00`;
  const browser = await chromium.launch();
  const found = new Map();
  const errors = [];
  for (const theme of ['light', 'dark']) {
    for (const vp of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: vp, colorScheme: theme });
      const page = await ctx.newPage();
      await page.addInitScript((seed) => { try { localStorage.setItem('his30.study.v1', JSON.stringify(seed)); } catch (e) { /* ignore */ } }, SEED);
      page.on('pageerror', (e) => errors.push(`${theme}/${vp.width}px: ${e.message}`));
      await page.goto(base + '#/today');
      await page.waitForSelector('main h1');
      for (const r of ROUTES) {
        await page.evaluate((h) => { location.hash = h; }, r);
        await page.waitForTimeout(150);
        await page.addScriptTag({ content: axeSource });
        const res = await page.evaluate(async () => {
          // Reveal hidden answer panels so their contrast is audited too.
          document.querySelectorAll('[hidden]').forEach((el) => { if (el.closest('main')) el.hidden = false; });
          document.querySelectorAll('details').forEach((d) => { d.open = true; });
          const out = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
          return out.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(0, 2).join(' ')) }));
        });
        for (const v of res) {
          const key = `${v.id}`;
          if (!found.has(key)) found.set(key, { help: v.help, impact: v.impact, where: [] });
          found.get(key).where.push(`${theme}/${vp.width}px ${r}: ${v.nodes[0]}`);
        }
      }
      await ctx.close();
    }
  }
  await browser.close();
  server.close();
  if (errors.length) { console.log('✗ Page errors while auditing:\n' + Array.from(new Set(errors)).join('\n')); process.exitCode = 1; }
  if (!found.size) { console.log(`✓ No WCAG 2.2 A/AA violations found by axe across ${ROUTES.length} views × 2 themes × 2 viewports.`); return; }
  console.log(`✗ ${found.size} kind(s) of violation:`);
  for (const [id, v] of found) {
    console.log(`\n[${v.impact}] ${id} — ${v.help} (${v.where.length} occurrence groups)`);
    v.where.slice(0, 6).forEach((w) => console.log('   ' + w));
  }
  process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
