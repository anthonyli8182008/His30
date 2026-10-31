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
  '#/settings', '#/method', '#/method/exam-day', '#/search?q=kepler', '#/more'];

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
  for (const theme of ['light', 'dark']) {
    for (const vp of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: vp, colorScheme: theme });
      const page = await ctx.newPage();
      await page.addInitScript(() => { try { localStorage.setItem('his30.study.v1', JSON.stringify({ settings: {}, cards: {}, flags: { welcomed: 1 } })); } catch (e) { /* ignore */ } });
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
  if (!found.size) { console.log(`✓ No WCAG 2.2 A/AA violations found by axe across ${ROUTES.length} views × 2 themes × 2 viewports.`); return; }
  console.log(`✗ ${found.size} kind(s) of violation:`);
  for (const [id, v] of found) {
    console.log(`\n[${v.impact}] ${id} — ${v.help} (${v.where.length} occurrence groups)`);
    v.where.slice(0, 6).forEach((w) => console.log('   ' + w));
  }
  process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
