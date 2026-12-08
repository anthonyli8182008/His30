/*
 * Service worker — makes the app work offline once it has been opened over http(s).
 * Strategy: precache the app shell; network-first for HTML/JS/CSS (so updates arrive), falling back to
 * cache when offline. The reading PDFs are NOT cached (hundreds of MB) — they open from the network/disk.
 */
const CACHE = 'his30-study-v2';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icons/icon.svg', './css/app.css', './data/content.js',
  './js/lib/util.js', './js/lib/fsrs.js', './js/lib/grader.js', './js/lib/planner.js', './js/lib/store.js',
  './js/lib/catalog.js', './js/lib/study.js', './js/lib/ui.js', './js/lib/router.js',
  './js/views/today.js', './js/views/learn.js', './js/views/terms.js', './js/views/review.js', './js/views/practice.js',
  './js/views/quiz.js', './js/views/idgym.js', './js/views/essays.js', './js/views/mock.js', './js/views/explore.js',
  './js/views/plan.js', './js/views/progress.js', './js/views/settings.js', './js/views/method.js', './js/views/final.js', './js/main.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('.pdf')) return; // never cache the readings
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
  );
});
