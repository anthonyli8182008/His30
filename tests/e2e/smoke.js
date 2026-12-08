#!/usr/bin/env node
/*
 * End-to-end smoke test (Playwright + Chromium). Serves the repo with a tiny static server, opens the
 * app with a fixed clock (?now=…), visits every view on desktop and mobile, exercises the main study
 * flows, and fails on any console error or crashed view.
 *
 *   node tests/e2e/smoke.js                      # run
 *   SCREENSHOT_DIR=/tmp/shots node tests/e2e/smoke.js   # also save screenshots
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.log('Playwright is not installed — skipping E2E smoke test.');
  process.exit(0);
}

const ROOT = path.resolve(__dirname, '..', '..');
const SHOTS = process.env.SCREENSHOT_DIR || '';
const NOW = process.env.FAKE_NOW || '2026-10-31T21:00';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf' };

function serve() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const ROUTES = ['#/today', '#/learn', '#/learn/week/9', '#/learn/w9-kuhn-b', '#/learn/w10-shapin/dump', '#/terms', '#/terms?show=1&scope=all',
  '#/review', '#/practice', '#/quiz', '#/idgym', '#/essays', '#/mock', '#/timeline', '#/timeline?game=1', '#/themes',
  '#/themes/science-and-religion', '#/plan', '#/progress', '#/settings', '#/method', '#/method/exam-day', '#/search?q=medici', '#/more',
  '#/final', '#/final/cards?unit=laura-bassi', '#/terms/tychonic-system'];

async function run() {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/app/index.html?nosw=1&now=${encodeURIComponent(NOW)}`;
  const browser = await chromium.launch();
  const problems = [];
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

  for (const vp of [{ name: 'desktop', width: 1280, height: 860 }, { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${vp.name}] console: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`[${vp.name}] pageerror: ${e.message}`));
    page.on('dialog', (d) => d.accept());
    const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${vp.name}-${name}.png`), fullPage: false }); };

    await page.goto(base + '#/today');
    await page.waitForSelector('h1');
    // First-visit welcome dialog
    const welcome = await page.waitForSelector('.modal', { timeout: 3000 }).catch(() => null);
    if (welcome) { await shot('welcome'); await page.getByRole('button', { name: 'Start studying' }).click(); }

    // Visit every route
    for (const r of ROUTES) {
      await page.evaluate((h) => { location.hash = h; }, r);
      await page.waitForTimeout(120);
      const h1 = await page.locator('main h1').count();
      const crashed = await page.locator('text=Something went wrong').count();
      if (!h1) problems.push(`[${vp.name}] ${r}: no h1`);
      if (crashed) problems.push(`[${vp.name}] ${r}: view crashed — ${await page.locator('main').innerText()}`);
      if (vp.name === 'mobile') {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 2) problems.push(`[mobile] ${r}: horizontal overflow ${overflow}px`);
      }
      await shot(r.replace(/[#/?=&]+/g, '_').replace(/^_|_$/g, '') || 'root');
    }

    // Flashcards: learn a few new cards (reveal + rate, including an Again that must come back)
    await page.evaluate(() => { location.hash = '#/review?mode=new'; });
    await page.waitForSelector('.flashcard');
    await shot('flashcard-front');
    await page.keyboard.press('Space');
    await page.waitForSelector('.rate');
    await shot('flashcard-back');
    await page.keyboard.press('1');
    for (let k = 0; k < 6; k++) {
      if (!(await page.locator('#show').count())) break;
      await page.locator('#show').click();
      await page.locator('[data-g="3"]').click();
    }
    const reviewed = await page.evaluate(() => Object.keys(window.H30.store.state.cards).length);
    if (reviewed < 4) problems.push(`[${vp.name}] flashcards: only ${reviewed} cards recorded`);

    // Final vocab: a full pass starts with the first pick; its identification card shows what it folds in
    await page.evaluate(() => { location.hash = '#/final/cards?mode=all'; });
    await page.waitForSelector('.flashcard');
    await page.keyboard.press('Space');
    await page.waitForSelector('.rate');
    if (!(await page.locator('.fv-also-box dt').count())) problems.push(`[${vp.name}] final vocab: first card has no "Also covers" box`);
    await shot('final-card-back');
    const logBefore = await page.evaluate(() => window.H30.store.state.log.length);
    await page.locator('[data-g="3"]').click();
    const logged = await page.evaluate((n) => window.H30.store.state.log.length > n && window.H30.store.state.log.slice(-1)[0].c === 'id:whig-history', logBefore);
    if (!logged) problems.push(`[${vp.name}] final vocab: rating the first card (id:whig-history) was not recorded`);

    // Quiz: two questions
    await page.evaluate(() => { location.hash = '#/quiz'; });
    await page.locator('#qform button[type=submit]').click();
    for (let k = 0; k < 2; k++) {
      await page.locator('.choice').first().click();
      await page.locator('[data-conf="2"]').click();
      await page.waitForSelector('#next');
      if (k === 0) await shot('quiz-feedback');
      await page.locator('#next').click();
    }
    const calib = await page.evaluate(() => window.H30.store.state.calib.length);
    if (calib < 2) problems.push(`[${vp.name}] quiz: calibration not recorded`);

    // ID Gym level 3: write, submit, self-score, save
    const termId = await page.evaluate(() => window.H30.study.scopeTerms()[0].id);
    await page.evaluate((id) => { location.hash = `#/idgym/${id}?level=3`; }, termId);
    await page.waitForSelector('#answer');
    await page.fill('#answer', 'This term, from the 1540s, was a central development. By looking at its context, we can see that it built on older traditions. This is significant because change in science was gradual rather than sudden.');
    await page.locator('#submit').click();
    await page.waitForSelector('.rubric');
    for (const r of ['acc', 'spec', 'x', 'y', 'z']) await page.locator(`[data-r="${r}"][data-v="1"]`).click();
    await shot('idgym-feedback');
    await page.locator('#save').click();
    const ids = await page.evaluate((id) => (window.H30.store.state.idgym[id] || []).length, termId);
    if (!ids) problems.push(`[${vp.name}] ID Gym: attempt not saved`);

    // Mock exam: start, choose 5, write, submit, mark
    await page.evaluate(() => { location.hash = '#/mock'; });
    await page.locator('#mform button[type=submit]').click();
    await page.waitForSelector('[data-choose]');
    for (let k = 0; k < 10; k++) {
      const chosen = await page.evaluate(() => window.H30.store.state.mocks.find((m) => !m.submittedAt).chosen.length);
      if (chosen >= 5) break;
      await page.locator('[data-choose]:not(:checked):not([disabled])').first().click();
      await page.waitForFunction((n) => window.H30.store.state.mocks.find((m) => !m.submittedAt).chosen.length > n, chosen);
    }
    const tas = page.locator('[data-answer]');
    for (let k = 0; k < await tas.count(); k++) await tas.nth(k).fill('A short answer. By looking at X, we can see Y, which is significant because Z.');
    if (await page.locator('input[name="essay"]').count()) {
      await page.locator('input[name="essay"]').first().check();
      await page.fill('#essay-text', 'Thesis paragraph.\n\nBody paragraph one.');
    }
    await shot('mock-run');
    await page.locator('#submit').click();
    const ok = page.getByRole('button', { name: 'Submit' });
    if (await ok.count()) await ok.last().click();
    await page.waitForSelector('#finish');
    const btns = page.locator('.pts button[data-v="1"]');
    for (let k = 0; k < await btns.count(); k++) await btns.nth(k).click();
    for (const sel of await page.locator('select[data-er]').all()) await sel.selectOption('5');
    await page.locator('#finish').click();
    const finished = await page.evaluate(() => window.H30.store.state.mocks.filter((m) => m.finished).length);
    if (!finished) problems.push(`[${vp.name}] mock exam: not finished`);
    await shot('mock-marked');

    // Dark theme renders
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.locator('input[name="theme"][value="dark"]').check({ force: true });
    await page.evaluate(() => { location.hash = '#/today'; });
    await page.waitForTimeout(150);
    await shot('today-dark');
    await ctx.close();
  }

  await browser.close();
  server.close();
  if (problems.length) {
    console.log(`✗ ${problems.length} problem(s):\n` + problems.map((p) => '  - ' + p).join('\n'));
    process.exit(1);
  }
  console.log(`✓ E2E smoke test passed (${ROUTES.length} routes × 2 viewports + flashcards, quiz, ID Gym, mock exam, dark mode)${SHOTS ? ` — screenshots in ${SHOTS}` : ''}`);
}

run().catch((e) => { console.error(e); process.exit(1); });
