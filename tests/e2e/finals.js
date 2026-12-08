#!/usr/bin/env node
/*
 * End-to-end test of the finals flashcard app (finals/index.html) with Playwright + Chromium, on desktop and
 * a 360px phone: flip, mark, move, reload (progress must survive), shuffle, the "Still learning" deck, the
 * end-of-deck screen, the term list (search, filter, open a card), no console errors, no sideways scrolling.
 * If axe-core is available it also audits both views in light and dark mode (WCAG 2.2 A/AA).
 *
 *   node tests/e2e/finals.js
 *   AXE_PATH=/path/to/axe.min.js node tests/e2e/finals.js
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.log('Playwright is not installed — skipping the finals app test.');
  process.exit(0);
}
let axeSource = null;
try { axeSource = fs.readFileSync(process.env.AXE_PATH || require.resolve('axe-core/axe.min.js'), 'utf8'); } catch (e) { /* audit skipped */ }

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const KEY = 'his30.finals.v1';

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

async function run() {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/finals/index.html?now=2026-12-07`;
  const browser = await chromium.launch();
  const problems = [];
  const expect = (ok, msg) => { if (!ok) problems.push(msg); };

  for (const vp of [{ name: 'desktop', width: 1280, height: 860 }, { name: 'phone', width: 360, height: 740, mobile: true }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
    const page = await ctx.newPage();
    const tag = (m) => `[${vp.name}] ${m}`;
    page.on('console', (m) => { if (m.type() === 'error') problems.push(tag(`console: ${m.text()}`)); });
    page.on('pageerror', (e) => problems.push(tag(`pageerror: ${e.message}`)));
    page.on('dialog', (d) => d.accept());
    const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
    const position = () => page.locator('#position').innerText();
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    // Opens straight onto the first card.
    await page.goto(base);
    await page.waitForSelector('.card-term');
    expect((await position()) === '1 of 59', tag(`first position: ${await position()}`));
    expect((await page.locator('.card-term').innerText()) === 'Whig history', tag('first card is not Whig history'));
    expect(/11 days/.test(await page.locator('#countdown').innerText()), tag('countdown should say 11 days on Dec 7'));
    expect((await overflow()) <= 1, tag(`front overflows by ${await overflow()}px`));

    // Flip: tap on the card, and Space.
    await page.locator('#card').click();
    await page.waitForSelector('.ident');
    expect(await page.locator('.xyz').count() >= 1, tag('back has no "why it matters" sentence'));
    expect((await page.locator('#btn-flip').innerText()) === 'Show term', tag('flip button label on the back'));
    await page.keyboard.press('Space');
    await page.waitForSelector('.card-term');
    await page.keyboard.press('Space');
    await page.waitForSelector('.ident');

    // Mark with the keyboard (2 = got it, 1 = still learning) and with the buttons; each mark moves on.
    await page.keyboard.press('2');
    expect((await position()) === '2 of 59', tag(`after "2": ${await position()}`));
    await page.locator('#btn-learning').click();
    expect((await position()) === '3 of 59', tag('Still learning button did not move on'));
    // A mouse press must not leave focus on the button: Space should flip, not mark another card.
    await page.keyboard.press('Space');
    expect(await page.locator('.ident').count() === 1, tag('Space after clicking a mark did not flip'));
    expect((await position()) === '3 of 59', tag('Space after clicking a mark changed cards'));
    await page.keyboard.press('ArrowLeft');
    expect((await position()) === '2 of 59', tag('ArrowLeft did not go back'));
    expect((await page.locator('#btn-learning').getAttribute('aria-pressed')) === 'true', tag('revisited card does not show its mark'));
    await page.keyboard.press('ArrowRight');

    let s = await saved();
    expect(s && s.marks['whig-history'] === 'got' && s.marks.paradigm === 'learning', tag(`saved marks: ${JSON.stringify(s && s.marks)}`));

    // Progress survives a reload.
    await page.reload();
    await page.waitForSelector('.card-term');
    expect((await position()) === '3 of 59', tag(`position after reload: ${await position()}`));
    expect(/1 got it/.test(await page.locator('#legend').innerText()), tag('legend after reload'));

    // Shuffle keeps the current card in front, then turning it off returns to course order at that card.
    const before = await page.locator('.card-term').innerText();
    await page.locator('#shuffle').click();
    expect((await page.locator('.card-term').innerText()) === before && (await position()) === '1 of 59', tag('shuffle moved away from the current card'));
    await page.locator('#shuffle').click();
    expect((await position()) === '3 of 59', tag(`unshuffle position: ${await position()}`));

    // "Still learning" deck holds just the one card; finishing it shows the end screen.
    await page.selectOption('#deck', 'learning');
    expect((await position()) === '1 of 1' && (await page.locator('.card-term').innerText()) === 'Paradigm', tag('still-learning deck'));
    await page.locator('#btn-got').click();
    await page.waitForSelector('.done-title');
    expect(await page.locator('#btn-next').isDisabled(), tag('Next enabled on the end screen'));
    await page.locator('[data-act="again"]').click();
    expect(await page.locator('.done-title').count() === 1, tag('an empty still-learning deck should explain itself'));

    // A topic deck.
    await page.selectOption('#deck', 'laura-bassi');
    expect((await position()) === '1 of 4', tag(`Laura Bassi deck: ${await position()}`));
    expect((await overflow()) <= 1, tag('topic deck overflows'));

    // The list: search, filter, open a card.
    await page.locator('#tab-list').click();
    await page.waitForSelector('.row');
    expect(await page.locator('.row').count() === 59, tag(`list rows: ${await page.locator('.row').count()}`));
    await page.fill('#search', 'parallax');
    const hits = await page.locator('.row-open').allInnerTexts();
    expect(hits.length === 1 && hits[0] === 'Tycho Brahe', tag(`search "parallax" (folded term) → ${hits}`));
    await page.fill('#search', '');
    await page.locator('[data-filter="got"]').click();
    expect(await page.locator('.row').count() === 2, tag(`"Got it" filter rows: ${await page.locator('.row').count()}`));
    await page.locator('[data-filter="all"]').click();
    expect((await overflow()) <= 1, tag(`list overflows by ${await overflow()}px`));
    await page.locator('.row-open', { hasText: 'Isaac Newton' }).click();
    await page.waitForSelector('.ident');
    expect((await page.locator('.back-term').innerText()) === 'Isaac Newton', tag('opening from the list'));
    expect(await page.locator('#view-list').isHidden(), tag('list still visible after opening a card'));

    // Clear marks.
    await page.locator('#tab-list').click();
    await page.locator('#btn-reset').click();
    s = await saved();
    expect(s && Object.keys(s.marks).length === 0, tag('reset did not clear marks'));

    // Accessibility audit of both views, light and dark.
    if (axeSource) {
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        for (const [hash, prep] of [['#cards', null], ['#cards', 'flip'], ['#list', null]]) {
          await page.evaluate((h) => { location.hash = h; }, hash);
          await page.waitForTimeout(100);
          if (prep === 'flip' && !(await page.locator('.ident').count())) await page.locator('#btn-flip').click();
          await page.waitForTimeout(250);
          await page.addScriptTag({ content: axeSource });
          const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
          for (const v of res.violations) problems.push(tag(`a11y ${scheme} ${hash}${prep ? ' (back)' : ''}: ${v.id} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`));
        }
      }
    }
    await ctx.close();
  }

  await browser.close();
  server.close();
  if (problems.length) {
    console.log(`✗ finals app: ${problems.length} problem(s)`);
    problems.forEach((p) => console.log('  ' + p));
    process.exit(1);
  }
  console.log(`✓ finals app: flows pass on desktop and phone${axeSource ? ', no axe violations (light + dark)' : ' (axe-core not found, audit skipped)'}`);
}

run().catch((e) => { console.error(e); process.exit(1); });
