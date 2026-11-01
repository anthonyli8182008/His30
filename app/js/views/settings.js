/*
 * Settings — appearance, study preferences, and data ownership (export / import / reset).
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const V = (H30.views = H30.views || {});
  const { util: U, ui, store, study: S, catalog: C } = H30;
  const { html } = U;

  V.settings = function (main) {
    const s = store.state.settings;
    const types = [['id', 'Identify (term → who/what/when/where)'], ['sig', 'Significance (term → X, Y, Z)'], ['rev', 'Reverse (description → which term?)'], ['quote', 'Quotations (which reading? how to use it?)'], ['check', 'Reading checks (questions from each guide)']];
    ui.setHTML(main, html`
      ${ui.pageHeader({ title: 'Settings' })}
      <section class="card"><h2>Appearance</h2>
        <div class="field"><span class="field-label">Theme</span>${ui.segmented('theme', [{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], s.theme, { label: 'Theme' })}
          <p class="hint">Dark text on a light background is easiest for long reading; dark mode is there for late nights.</p></div>
        <div class="field"><span class="field-label">Text size</span>${ui.segmented('textSize', [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }, { value: 'xl', label: 'Extra large' }], s.textSize, { label: 'Text size' })}</div>
        <div class="field"><span class="field-label">Motion</span>${ui.segmented('motion', [{ value: 'system', label: 'Follow system' }, { value: 'reduce', label: 'Reduce motion' }], s.motion, { label: 'Motion' })}</div>
      </section>

      <section class="card"><h2>Studying</h2>
        <div class="grid-2">
          <label class="field"><span>New cards per session</span><select id="newPer">${[10, 15, 20, 30, 40, 60].map((n) => html`<option value="${n}" ${s.newPerSession === n ? U.raw('selected') : ''}>${n}</option>`)}</select></label>
          <label class="field"><span>Daily study budget (minutes)</span><input type="number" id="mins" min="15" max="300" step="5" value="${s.dailyMinutes}"></label>
        </div>
        <label class="field"><span>Target recall when a card comes back</span>
          <select id="retention">${[[0.85, '85% — fewer reviews, more forgetting'], [0.9, '90% — recommended balance'], [0.95, '95% — more reviews, highest retention (good right before exams)']].map(([v, l]) => html`<option value="${v}" ${s.retention === v ? U.raw('selected') : ''}>${l}</option>`)}</select>
          <span class="hint">The scheduler brings each card back when your predicted chance of recalling it falls to this level.</span></label>
        <fieldset style="border:0;padding:0;margin:0 0 1rem"><legend class="field-label">Card types</legend>
          ${types.map(([k, l]) => html`<label class="check"><input type="checkbox" data-type="${k}" ${s.cardTypes[k] !== false ? U.raw('checked') : ''}> ${l}</label>`)}</fieldset>
        <label class="check"><input type="checkbox" id="typeAnswers" ${s.typeAnswers ? U.raw('checked') : ''}> Show an answer box on flashcards (typing makes you commit, and lets the app check key ideas)</label>
        <label class="check"><input type="checkbox" id="hideTerm" ${s.hideTermAnswers ? U.raw('checked') : ''}> Hide answers on term pages until I try to recall them</label>
        <label class="check"><input type="checkbox" id="pdfLinks" ${s.pdfLinks !== false ? U.raw('checked') : ''}> <span>Show “open the PDF at this page” links (needs the <code>readings</code> folder next to <code>app</code>)</span></label>
      </section>

      <section class="card"><h2>Exams</h2><p class="mb0">Exam dates and final-exam scope are on the <a href="#/plan">Plan page</a>.</p></section>

      <section class="card"><h2>Your data</h2>
        <p>Everything is stored only in this browser on this device (${store.persistent ? 'saving normally' : html`<strong>storage is blocked — nothing is being saved</strong>`}). Clearing site data deletes it. Export a backup regularly, or to move to another device.</p>
        <p class="small muted">${store.state.lastBackup ? `Last backup: ${U.fmtDate(store.state.lastBackup)}.` : 'No backup yet.'} ${Object.keys(store.state.cards).length} cards with history.</p>
        <div class="btn-row">
          <button class="btn btn-primary" id="export">${ui.icon('download')} Export backup</button>
          <input type="file" id="import-file" accept="application/json,.json" class="sr-only file-proxy"><label class="btn" for="import-file">${ui.icon('upload')} Import backup</label>
          <button class="btn btn-danger" id="reset">${ui.icon('trash')} Reset all progress</button>
        </div>
      </section>

      <section class="card"><h2>About</h2>
        <p class="small">${C.course.title} · ${C.course.term}. ${U.md(C.course.note || '')}</p>
        <p class="small">Content: ${C.readings.length} reading guides, ${C.terms.length} ID terms, ${C.questions.length} reading questions, ${C.essays.length} essay prompts${C.generated ? ` (built ${C.generated})` : ''}.</p>
        <p class="small mb0">The research behind the design is in the repository's <code>docs/research</code> folder. See also <a href="#/method">How it works</a>.</p>
      </section>
    `);

    const set = (fn, rerender = false) => { store.updateSettings(fn); H30.applySettings(); if (rerender) H30.router.refresh(); };
    main.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'theme') set((x) => { x.theme = t.value; });
      if (t.name === 'textSize') set((x) => { x.textSize = t.value; });
      if (t.name === 'motion') set((x) => { x.motion = t.value; });
      if (t.id === 'newPer') set((x) => { x.newPerSession = +t.value; });
      if (t.id === 'mins') set((x) => { x.dailyMinutes = U.clamp(+t.value || 60, 15, 300); });
      if (t.id === 'retention') set((x) => { x.retention = +t.value; });
      if (t.dataset.type) set((x) => { x.cardTypes[t.dataset.type] = t.checked; });
      if (t.id === 'typeAnswers') set((x) => { x.typeAnswers = t.checked; });
      if (t.id === 'hideTerm') set((x) => { x.hideTermAnswers = t.checked; });
      if (t.id === 'pdfLinks') set((x) => { x.pdfLinks = t.checked; });
      if (t.id === 'import-file' && t.files && t.files[0]) {
        const reader = new FileReader();
        reader.onload = async () => {
          if (!(await ui.confirm('Replace your current progress with this backup?', { ok: 'Import', danger: true }))) return;
          try { store.importJSON(reader.result); H30.applySettings(); H30.renderChrome(); ui.toast('Backup imported.', 'good'); H30.router.refresh(); }
          catch (err) { ui.toast(`Import failed: ${err.message}`, 'danger', 5000); }
        };
        reader.readAsText(t.files[0]);
        t.value = ''; // so choosing the same file again (after Cancel or a failed import) still works
      }
    });
    main.querySelector('#export').addEventListener('click', () => {
      store.update((st) => { st.lastBackup = Date.now(); });
      const blob = new Blob([store.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `his30-study-backup-${U.dayKey(Date.now())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      ui.toast('Backup downloaded.', 'good');
    });
    main.querySelector('#reset').addEventListener('click', async () => {
      if (await ui.confirm('This permanently deletes all your reviews, scores, notes and settings on this device. Export a backup first if you might want them.', { title: 'Reset all progress?', ok: 'Delete everything', danger: true })) {
        store.reset(); H30.applySettings(); H30.renderChrome(); ui.toast('Progress reset.'); H30.router.go('#/today');
      }
    });
  };
})(typeof self !== 'undefined' ? self : this);
