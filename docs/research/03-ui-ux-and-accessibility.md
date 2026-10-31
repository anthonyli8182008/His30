# 3 · UI/UX and accessibility

A study tool competes with fatigue, phones and deadlines. Every unnecessary decision or distraction spends the
attention the student needs for retrieval. This document lists the interface principles we applied.

---

## 3.1 Reduce decisions: one clear next step

- **Hick–Hyman law** — decision time grows with the number of choices. **Nielsen's heuristics** — "aesthetic and
  minimalist design", "visibility of system status".
- **Decision:** the Today page answers *"What should I do right now?"* with one primary button computed from the
  student's state (due cards → unlearned high-priority terms → weakest skill → mock exam). Everything else is
  secondary and visually quieter.

## 3.2 Cognitive load and progressive disclosure

- Sweller's cognitive load theory and Mayer's multimedia principles (coherence, signaling, segmenting): remove
  decorative material; signal structure; present content in learner-paced segments.
- **Decisions:** term pages show the identification first, with significance, key facts, pitfalls and sources
  in labeled, collapsible sections. Reading guides are segmented by section with page numbers. No decorative
  imagery, autoplay, or animation that carries no information.

## 3.3 Recognition in the interface, recall in the content

Nielsen's "recognition rather than recall" applies to the **interface** (navigation is always visible, labeled
and consistent). The **content** deliberately does the opposite: answers are hidden until the student recalls.
Keeping the two separate means effort goes into history, not into finding buttons.

## 3.4 Mobile-first, thumb-friendly, offline

- Students study in short windows (BART, lines, between classes). The layout is designed at phone width first,
  with a bottom navigation bar on small screens and a sidebar on large ones.
- **Fitts's law / WCAG 2.5.8 (Target Size, AA):** interactive targets are at least 44×44 px (exceeding the 24×24
  AA minimum).
- The app is a static site with no account, no server and no network dependency: it works offline, and as an
  installable PWA when served over HTTPS. Data lives on the device, with **export/import** so students own their
  progress and can move it between devices.

## 3.5 Keyboard-first for power users

Flashcard apps like Anki set the expectation: `Space` reveals, `1–4` rates. The app supports these plus `/` or
`Ctrl/⌘ K` for search, `?` for a shortcut sheet, and `Esc` to leave a session. All shortcuts have on-screen
equivalents.

## 3.6 Typography for reading

- Body text 17–18 px, line height ≈ 1.6, measure capped at ~70 characters (Baymard Institute: 50–75 characters
  optimal; WCAG 1.4.8 suggests ≤ 80).
- **Positive polarity (dark text on light background) is the default**, because it supports reading and
  proofreading performance (Piepenbrock, Mayr, Mund & Buchner, 2013). A dark theme is available — and follows
  the operating system by default — for night study and preference.
- A system font stack (no web-font download): fast, offline, and familiar on every platform.

## 3.7 Accessibility (WCAG 2.2 AA)

| Requirement | Implementation |
| --- | --- |
| 1.4.3 Contrast ≥ 4.5:1 | Colour tokens checked in both themes; colour is never the only signal (icons + text labels on right/wrong) |
| 2.1.1 Keyboard | Every control is a native `<button>`/`<a>`/`<input>`; no keyboard traps |
| 2.4.7 / 2.4.11 Focus visible, not obscured | Strong focus ring; sticky header height accounted for with `scroll-padding` |
| 2.5.7 Dragging movements | The chronology game supports drag *and* "move up/down" buttons |
| 2.5.8 Target size | ≥ 44 px targets |
| 2.3.3 / `prefers-reduced-motion` | Card flips and transitions are disabled when the OS asks for reduced motion |
| 4.1.2 Name, role, value | ARIA labels on icon buttons; `aria-live` regions announce quiz feedback and timers |
| 1.4.4 Resize text | Rem-based type; adjustable text size in Settings |
| Language & structure | Semantic landmarks (`header`, `nav`, `main`), one `h1` per view, skip link |

## 3.8 Feedback and system status

- Responses under ~100 ms feel instant (Nielsen) and keep flow; everything is client-side, so interactions never
  wait for a network.
- Timers are always visible during timed practice and announce milestones (halfway, 5 minutes left) through an
  `aria-live` region.
- Saving is automatic and silent; a small "Saved on this device" indicator appears in Settings with the last
  backup date, because invisible local storage is otherwise a hidden risk (a cleared browser = lost progress).

## 3.9 Honest design — no dark patterns

No guilt-tripping notifications, no fake urgency, no artificial scarcity, no infinite feeds. The only urgency the
app shows is real: the exam date.

## References

- Baymard Institute. *Readability: The Optimal Line Length.* baymard.com.
- Fitts, P. M. (1954). The information capacity of the human motor system in controlling the amplitude of movement. *Journal of Experimental Psychology, 47*(6), 381–391.
- Hick, W. E. (1952). On the rate of gain of information. *Quarterly Journal of Experimental Psychology, 4*(1), 11–26.
- Mayer, R. E. (2009). *Multimedia Learning* (2nd ed.). Cambridge University Press.
- Nielsen, J. (1994/2020). *10 Usability Heuristics for User Interface Design.* Nielsen Norman Group.
- Piepenbrock, C., Mayr, S., Mund, I., & Buchner, A. (2013). Positive display polarity is advantageous for both younger and older adults. *Ergonomics, 56*(7), 1116–1124.
- Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. *Cognitive Science, 12*(2), 257–285.
- W3C (2023). *Web Content Accessibility Guidelines (WCAG) 2.2.* w3.org/TR/WCAG22.
