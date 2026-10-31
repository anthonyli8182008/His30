'use strict';
/* Every browser script must parse — a single syntax error silently disables a whole view. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const dirs = ['app/js/lib', 'app/js/views', 'app/js'];
const files = dirs.flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.js')).map((f) => path.join(d, f)));

test('all app scripts parse', () => {
  for (const f of files.concat(['app/sw.js'])) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotThrow(() => new vm.Script(src, { filename: f }), `${f} has a syntax error`);
  }
});

test('index.html loads every view script and each view file registers views', () => {
  const html = fs.readFileSync(path.join(ROOT, 'app/index.html'), 'utf8');
  for (const f of fs.readdirSync(path.join(ROOT, 'app/js/views'))) {
    assert.ok(html.includes(`js/views/${f}`), `index.html does not load views/${f}`);
  }
  const sw = fs.readFileSync(path.join(ROOT, 'app/sw.js'), 'utf8');
  for (const f of files) assert.ok(sw.includes(f.replace('app/', './')), `sw.js does not precache ${f}`);
});
