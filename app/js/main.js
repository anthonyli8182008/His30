/*
 * main.js — boots the app: loads saved progress, applies settings, builds navigation, registers routes.
 */
(function (root) {
  'use strict';
  const H30 = root.H30;
  const { util: U, ui, store, study: S, catalog: C, router: R, views: V } = H30;
  const { html } = U;
  const doc = root.document;

  store.load();

  // ---------- settings → document ----------
  function applySettings() {
    const s = store.state.settings;
    const de = doc.documentElement;
    if (s.theme === 'system') delete de.dataset.theme; else de.dataset.theme = s.theme;
    de.dataset.text = s.textSize || 'm';
    if (s.motion === 'reduce') de.dataset.motion = 'reduce'; else delete de.dataset.motion;
    const meta = doc.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(de).getPropertyValue('--surface').trim() || '#2e4ea6';
  }
  H30.applySettings = applySettings;
  applySettings();

  if (!C.hasContent) {
    // Without compiled content there is nothing to study; explain instead of showing a blank page, and
    // register nothing else (no routes, no shortcuts) so the explanation stays on screen.
    ui.setHTML(doc.getElementById('main'), html`<div class="empty"><h1>Study content is missing</h1>
      <p>The file <code>app/data/content.js</code> was not found or is empty. From the repository folder run <code>npm run build</code>, then reload this page.</p></div>`);
    return;
  }

  // ---------- navigation ----------
  const NAV = [
    { group: 'Study' },
    { id: 'today', label: 'Today', icon: 'today', href: '#/today' },
    { id: 'final', label: 'Final vocab', icon: 'flag', href: '#/final' },
    { id: 'learn', label: 'Readings', icon: 'learn', href: '#/learn' },
    { id: 'terms', label: 'ID terms', icon: 'terms', href: '#/terms' },
    { id: 'review', label: 'Review cards', icon: 'review', href: '#/review', count: true },
    { group: 'Practice' },
    { id: 'quiz', label: 'Quiz', icon: 'quiz', href: '#/quiz' },
    { id: 'idgym', label: 'ID Gym', icon: 'pen', href: '#/idgym' },
    { id: 'essays', label: 'Essay Lab', icon: 'essay', href: '#/essays' },
    { id: 'mock', label: 'Mock exam', icon: 'mock', href: '#/mock' },
    { group: 'Explore' },
    { id: 'timeline', label: 'Timeline', icon: 'timeline', href: '#/timeline' },
    { id: 'themes', label: 'Themes', icon: 'themes', href: '#/themes' },
    { group: 'You' },
    { id: 'plan', label: 'Plan & grades', icon: 'plan', href: '#/plan' },
    { id: 'progress', label: 'Progress', icon: 'progress', href: '#/progress' },
    { id: 'settings', label: 'Settings', icon: 'settings', href: '#/settings' },
    { id: 'method', label: 'How it works', icon: 'method', href: '#/method' },
  ];
  const BOTTOM = [
    { id: 'today', label: 'Today', icon: 'today', href: '#/today' },
    { id: 'learn', label: 'Readings', icon: 'learn', href: '#/learn' },
    { id: 'review', label: 'Review', icon: 'review', href: '#/review', count: true },
    { id: 'practice', label: 'Practice', icon: 'practice', href: '#/practice' },
    { id: 'more', label: 'More', icon: 'more', href: '#/more' },
  ];
  const PRACTICE = ['practice', 'quiz', 'idgym', 'essays', 'mock'];
  const MORE = ['more', 'final', 'terms','timeline', 'themes', 'plan', 'progress', 'settings', 'method', 'search'];

  function renderNav() {
    const due = C.hasContent ? S.dueCards().length : 0;
    ui.setHTML(doc.getElementById('side-nav'), NAV.map((n) => n.group
      ? html`<div class="nav-group">${n.group}</div>`
      : html`<a href="${n.href}" data-nav="${n.id}">${ui.icon(n.icon)}<span>${n.label}</span>${n.count && due ? html`<span class="count" aria-label="${due} due">${due}</span>` : ''}</a>`));
    ui.setHTML(doc.getElementById('bottom-nav'), BOTTOM.map((n) =>
      html`<a href="${n.href}" data-bnav="${n.id}">${ui.icon(n.icon, { size: 22 })}<span>${n.label}</span>${n.count && due ? html`<span class="dot" aria-label="${due} due">${due > 99 ? '99+' : due}</span>` : ''}</a>`));
    highlightNav();
    const foot = doc.getElementById('side-foot');
    ui.setHTML(foot, html`<p class="mb0">${store.persistent ? 'Progress is saved on this device.' : 'Storage is blocked — progress will not be saved.'}</p>
      <p class="mb0"><a href="#/search">Search</a> · <kbd>/</kbd> · <a href="#" data-shortcuts>Shortcuts</a> <kbd>?</kbd></p>`);
  }
  function highlightNav() {
    const cur = R.current;
    const name = cur ? cur.route.name : 'today';
    doc.querySelectorAll('[data-nav]').forEach((a) => {
      const on = a.dataset.nav === name;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const b = PRACTICE.includes(name) ? 'practice' : MORE.includes(name) ? 'more' : name;
    doc.querySelectorAll('[data-bnav]').forEach((a) => {
      const on = a.dataset.bnav === b;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // Arrowing through the menu changes the value on every key press: save each change at once, but
  // re-render the page and announce it only once the student pauses.
  let examChangedOn = null; // the page the menu was changed on
  const applyExamChange = U.debounce(() => {
    if (H30.busy) ui.toast(`Now studying for ${S.activeExam().name} — your current session continues.`, 'info', 2500);
    else {
      // If the student has already moved to another page, that page was drawn with the new exam; and a page
      // they are typing in is not redrawn (it would lose the text). Either way the next page uses the new exam.
      const a = doc.activeElement;
      const typing = a && doc.getElementById('main').contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
      if (examChangedOn === root.location.hash && !typing) R.refresh({ keepFocus: true });
      ui.toast(`Now studying for ${S.activeExam().name}`, 'info', 2000);
    }
  }, 400);

  function renderExamSelect() {
    const sel = store.state.settings.examId;
    const auto = S.autoExam();
    const autoLabel = S.allExamsOver() ? 'All exams over (auto)' : `${auto.name} (auto)`;
    const opts = [html`<option value="auto" ${sel === 'auto' ? U.raw('selected') : ''}>${autoLabel}</option>`].concat(C.exams.map((e) => {
      const t = S.examTime(e);
      const past = S.examPast(e);
      const label = `${e.name} · ${t ? U.fmtDate(t, { weekday: false }) : 'TBA'}${S.examDateIsEstimate(e) ? ' (est.)' : ''}${past ? ' — past' : ''}`;
      return html`<option value="${e.id}" ${sel === e.id ? U.raw('selected') : ''}>${label}</option>`;
    }));
    for (const id of ['exam-select', 'exam-select-m']) {
      const el = doc.getElementById(id);
      if (!el) continue;
      ui.setHTML(el, opts);
      if (id === 'exam-select-m') {
        // compact labels on mobile
        Array.from(el.options).forEach((o) => {
          if (o.value === 'auto') o.textContent = S.allExamsOver() ? 'All over' : `Next: ${auto.short || auto.name}`;
          else o.textContent = `${C.exam(o.value).short || o.textContent}${S.examPast(C.exam(o.value)) ? ' (past)' : ''}`;
        });
      }
      // WCAG 3.2.2: changing the menu (even with arrow keys) must not yank the student out of a session
      // or move their focus. Mid-session, the new exam applies from the next page instead.
      el.onchange = () => {
        store.updateSettings((st) => { st.examId = el.value; });
        renderExamSelect();
        renderNav();
        examChangedOn = root.location.hash;
        applyExamChange();
      };
    }
  }
  H30.renderChrome = () => { renderNav(); renderExamSelect(); };

  // ---------- routes ----------
  const routes = [
    ['/today', V.today, 'today'],
    ['/final', V.final, 'final'],
    ['/final/cards', V.finalCards, 'final'],
    ['/learn', V.learnIndex, 'learn'],
    ['/learn/week/:week', V.learnWeek, 'learn'],
    ['/learn/:id', V.reading, 'learn'],
    ['/learn/:id/dump', V.brainDump, 'learn'],
    ['/terms', V.terms, 'terms'],
    ['/terms/:id', V.term, 'terms'],
    ['/review', V.review, 'review'],
    ['/practice', V.practice, 'practice'],
    ['/quiz', V.quiz, 'quiz'],
    ['/idgym', V.idgymIndex, 'idgym'],
    ['/idgym/:id', V.idgym, 'idgym'],
    ['/idgym/:id/attempt/:t', V.idgymAttempt, 'idgym'],
    ['/essays', V.essays, 'essays'],
    ['/essays/:id', V.essay, 'essays'],
    ['/essays/:id/write', V.essayWrite, 'essays'],
    ['/essays/:id/attempt/:t', V.essayAttempt, 'essays'],
    ['/mock', V.mockIndex, 'mock'],
    ['/mock/run', V.mockRun, 'mock'],
    ['/mock/:id', V.mockReview, 'mock'],
    ['/timeline', V.timeline, 'timeline'],
    ['/themes', V.themes, 'themes'],
    ['/themes/:id', V.theme, 'themes'],
    ['/plan', V.plan, 'plan'],
    ['/progress', V.progress, 'progress'],
    ['/settings', V.settings, 'settings'],
    ['/method', V.method, 'method'],
    ['/method/exam-day', V.examDay, 'method'],
    ['/search', V.search, 'search'],
    ['/more', V.more, 'more'],
  ];
  routes.forEach(([p, view, name]) => {
    if (typeof view !== 'function') { console.error('Missing view for', p); return; }
    R.add(p, view, { name });
  });

  // ---------- global shortcuts ----------
  function showShortcuts() {
    ui.modal({
      title: 'Keyboard shortcuts',
      body: html`<table class="table"><tbody>
        <tr><td><kbd>/</kbd></td><td>Search terms, readings and themes</td></tr>
        <tr><td><kbd>Space</kbd></td><td>Flashcards: show answer</td></tr>
        <tr><td><kbd>1</kbd>–<kbd>4</kbd></td><td>Flashcards: Again · Hard · Good · Easy</td></tr>
        <tr><td><kbd>A</kbd>–<kbd>D</kbd></td><td>Quiz: choose an answer</td></tr>
        <tr><td><kbd>Enter</kbd></td><td>Quiz: next question</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Close dialogs</td></tr>
        <tr><td><kbd>?</kbd></td><td>This list</td></tr>
      </tbody></table>`,
    });
  }
  doc.addEventListener('keydown', (e) => {
    // Never steal keys from text fields: Ctrl+K deletes to end of line on macOS, and leaving a page
    // mid-essay must be a deliberate act.
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable)) return;
    if (e.key && e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey) { e.preventDefault(); R.go('#/search'); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); R.go('#/search'); }
    else if (e.key === '?') { e.preventDefault(); showShortcuts(); }
  });
  // Skip link: move focus to the main content without changing the route.
  doc.addEventListener('click', (e) => {
    const skip = e.target.closest && e.target.closest('.skip');
    if (!skip) return;
    e.preventDefault();
    const main = doc.getElementById('main');
    if (main) { main.setAttribute('tabindex', '-1'); main.focus(); }
  });
  doc.addEventListener('click', (e) => {
    const a = e.target.closest('[data-shortcuts]');
    if (a) { e.preventDefault(); showShortcuts(); }
  });

  // Re-render navigation after each route change and whenever progress changes.
  // Each page change also redraws the exam menu: its "(auto)" label and "past" tags follow the clock.
  root.addEventListener('hashchange', () => setTimeout(() => {
    highlightNav();
    const a = doc.activeElement;
    if (!a || !/^exam-select/.test(a.id || '')) renderExamSelect();
  }, 0));
  // Another tab's save (adopted by the store) can change the exam, theme or text size: refresh the chrome,
  // but leave the exam menu alone while the student is using it.
  store.onChange(U.debounce(() => {
    renderNav();
    applySettings();
    const a = doc.activeElement;
    if (!a || !/^exam-select/.test(a.id || '')) renderExamSelect();
  }, 300));

  // ---------- first visit ----------
  function welcome() {
    // Only on Today: a deep link (e.g. a brain dump with a running timer) must not be interrupted.
    if (store.state.flags.welcomed || !R.current || R.current.route.name !== 'today' || welcome.shown) return;
    welcome.shown = true;
    ui.modal({
      title: 'Welcome to His30 Study',
      body: html`<p>This app is built on the study techniques with the strongest evidence behind them:</p>
        <ol>
          <li><strong>Test yourself before you look.</strong> Answers stay hidden until you try to recall them — that effort is what makes memories stick.</li>
          <li><strong>Spread it out.</strong> The scheduler brings each card back right before you would forget it, and makes sure everything is fresh on exam day.</li>
          <li><strong>Practice the real format.</strong> Timed IDs in the course's “By looking at X…” framework, essay plans, and full 90-minute mock exams.</li>
        </ol>
        <p class="small muted">Your progress is stored only on this device. Use Settings → Export to back it up or move it to another device.</p>`,
      actions: [{ label: 'Why this works', value: 'method' }, { label: 'Start studying', value: 'go', primary: true }],
    }).then((v) => {
      store.update((st) => { st.flags.welcomed = Date.now(); });
      if (v === 'method') R.go('#/method');
    });
  }

  // ---------- offline support (only when served over http/https) ----------
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/[?&]nosw/.test(location.search)) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker not registered', e));
  }

  // ---------- go ----------
  renderNav();
  renderExamSelect();
  R.start();
  highlightNav();
  if (!store.persistent) ui.toast('Your browser is blocking storage, so progress will not be saved.', 'danger', 6000);
  welcome();
  root.addEventListener('hashchange', () => setTimeout(welcome, 0));
})(typeof self !== 'undefined' ? self : this);
