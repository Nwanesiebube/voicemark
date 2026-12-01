# PROMPT FOR GOOGLE AI STUDIO — "VoiceMark" Objective Marking Caller

Paste everything below this line into Google AI Studio (Build mode).

---

## 1. What to build

Build a complete, working, production-quality web application called **VoiceMark**. It is a marking assistant for teachers. The teacher imports an objective-question answer key, selects a class (for example JSS1, JSS2 or JSS3), and the app **speaks the correct option for each question aloud, in order**, so the teacher can look at a student's script and mark quickly without glancing back and forth at a key.

Core promise: *import key → pick class → press Play → hear "Question 1, Bee. Question 2, Bee. Question 3, Bee or Cee…" at the speed and in the voice I choose.*

**Technical requirements**
- React + TypeScript + Tailwind CSS (or CSS variables for all theming). Single-page app, no backend, **no API key needed**.
- Voice comes from the browser's built-in **Web Speech API (`speechSynthesis`)**. Everything runs on the user's device; no file is uploaded anywhere.
- Persist all settings, imported keys and the last position in `localStorage`, wrapped in try/catch so the app still works if storage is blocked.
- Write complete code. No placeholders, no "TODO", no pseudo-code. Every button, slider and setting described below must actually work.
- If the output limit is reached, deliver in the phases listed in Section 12 and wait for me to say "continue".

---

## 2. Importing the answer key (must accept almost any format)

Provide a large drag-and-drop zone, a "Choose file" button, and a "Paste text" box. Accept **multiple files at once**. Supported inputs:

| Input | Handling |
|---|---|
| `.md`, `.txt` | Parse as text |
| `.csv`, `.tsv` | Parse rows; recognise columns such as Class, Question/No/Number/Q, Answer/Ans/Correct |
| `.json` | Accept `{"JSS1": {"1":"A","3":"B or C"}}`, `{"JSS1": ["A","B"]}`, or `[{"class":"JSS1","question":1,"answer":"A"}]` |
| `.docx` | Extract text (use `mammoth`, loaded only when needed) |
| text-based `.pdf` | Extract text (use `pdfjs-dist`, loaded only when needed). If a PDF has no selectable text (a scan or photo), show a friendly message: "This looks like a scanned image. Please type or paste the answers, or use a text-based file." |

### Universal parsing rules (write one robust tokeniser, not a pile of special cases)
Normalise the text first (remove BOM, normalise line endings, convert en/em dashes to `-`, convert full-width brackets, uppercase letters). Then process line by line (and table row by table row):

1. A **question number** is an integer, optionally written as `Q1`, `Q.1`, `Q 1`, `1.`, `1)`, `(1)`, `[1]`, `No. 1`, or inside a table cell.
2. After the number, collect the **option letters** (A–E, standalone single letters only, never letters inside words) until the next number or end of line. Ignore filler such as `:`, `-`, `=`, `→`, `.`, `)`, "Ans", "Answer", "Option", "Correct".
3. **Two or more correct options** are indicated by `or`, `and`, `/`, `,`, `&`, `|` between letters, for example `B or C`, `B/C`, `B, C`, `B & C`. Store them as an array, e.g. `["B","C"]`. Both are correct.
4. Several questions on one line are allowed: `1-A 2-B 3-C` or `1.A, 2.B, 3.C` must parse into three questions.
5. The words `ANY`, `ALL` or `BONUS` as an answer mean "any option accepted". Store as a special value and speak it as "any option is accepted".
6. Lines that do not start with a number (headings, notes, "Total questions: 30") are ignored for questions.
7. **Class detection:** read class labels from headings or lines such as `## JSS1`, `Class: JSS 2`, `JSS3 OBJECTIVES`, `SS1`, `SSS 2`, `Primary 5`, `Basic 7`, `Year 9`, `Grade 4`. Normalise to a clean label (`JSS 2` → `JSS2`). If a file contains several classes, split them automatically. If a file has no class label, try the **file name** (for example `JSS2_MATHS_OBJECTIVES.pdf` → `JSS2`); if that fails, ask me to name the class before saving.
8. Optionally detect a subject line (for example `Subject: Mathematics`) and show it as a subtitle. If one class has more than one subject, show a second small selector.
9. Re-importing a class replaces it only after I confirm ("Replace", "Merge" or "Cancel").

### Review step after every import
Show a **Review screen** per class: total questions found, first–last question number, **missing numbers**, **duplicate numbers** (let me choose which to keep), and a list of **lines the parser could not understand** (so nothing is silently lost). Let me **edit any answer inline**, add or delete a question, and then "Save class". Provide "Download corrected key" as `.md` (same format as the sample in Section 13) and as `.json`.

---

## 3. Class selection

- Show classes as large tappable chips (for example **JSS1 · JSS2 · JSS3**) built dynamically from whatever was imported. Show the question count on each chip.
- Remember the last-used class and the last position in each class. Offer "Resume from question N" or "Start from 1".
- Let me play **the whole class**, or a **range** ("from question 11 to 20"), or a **single question**.
- Let me rename, hide or delete a class from a Data/Manage panel.

---

## 4. The voice call-out (the heart of the app)

### Call-out behaviour
- **Play / Pause / Resume**, **Next**, **Previous**, **Repeat current**, **Stop/Restart**, and **Jump to question number** (a number input and tapping any tile in the answer grid).
- Optional modes (a segmented control):
  1. **Auto-run:** calls every question in order with a pause between calls that I control.
  2. **Step mode:** speaks one question, then waits for me to press Next (button, Space, → key, or a headset button).
  3. **Loop range:** repeats a chosen range until stopped (useful for re-checking a block).
- Optional **countdown** before starting ("3… 2… 1…", on/off) so I can get my hands on the script.
- Optional **checkpoint announcements**: every 5th or 10th question the voice also says the number (useful in "letters only" style so I never lose my place).
- When a question has two correct options, speak both: "Three. Bee or Cee." The connector word is editable (or / and / either). Optional "repeat each call 1×, 2× or 3×".
- Use the Media Session API so Bluetooth headset and lock-screen play, pause, next and previous buttons control marking where the browser supports it.
- Offer a **Keep screen awake** toggle using the Screen Wake Lock API (with a graceful message if unsupported).

### Call-out style (editable templates)
Provide presets and a custom template using tokens `{n}` (number) and `{answer}`:
- **Full:** "Question {n}. {answer}."
- **Short:** "{n}. {answer}."
- **Letters only:** "{answer}." (fastest; pair with checkpoint announcements)
- **Custom:** my own template.

### Pronunciation fix (important)
Text-to-speech engines often mispronounce a lone letter ("A" as the word "uh"). Provide an editable **pronunciation map**, default: A → "Ay", B → "Bee", C → "See", D → "Dee", E → "Ee". Spoken text uses the map, while the screen shows the real letters. Add a "Test pronunciation" button.

---

## 5. Voices and voice variations

- Load voices with `speechSynthesis.getVoices()` and also listen to the `voiceschanged` event; retry for a few seconds because many browsers load voices late. If no voices appear, show clear troubleshooting help instead of an empty list.
- **Voice picker:** list available voices grouped by language/accent (Nigerian English `en-NG`, British `en-GB`, American `en-US`, Australian, Indian, South African, then others). Default filter: English voices, with a "Show all languages" toggle. Show each voice's name, language and whether it is local or online. Add a **Preview** button next to every voice, and a **Favourite ⭐** toggle so favourites float to the top.
- **Voice profiles:** ship these presets, each of which sets voice (best available match), rate and pitch: **Teacher (clear and steady)**, **Newsreader (crisp)**, **Calm (slow and low)**, **Energetic (fast and bright)**. Let me edit and **save my own profiles** (name, voice, rate, pitch, volume) and switch between them **mid-marking without losing my place**.
- **Voice rotation (optional):** alternate between two chosen voices every question, or every N questions, to keep attention sharp.
- Controls for **pitch (0.5–2)** and **volume (0–100%)**. Note in a small help tip that some online voices ignore pitch.
- Handle platform quirks: iOS/Safari and some Android browsers need a user tap before speech works (the Play button must be that tap); cancel any queued speech before speaking a new line; treat `interrupted` and `canceled` errors as normal, not as failures; never let the queue pile up.

---

## 6. Speed and pace control (must be obvious and always reachable)

Keep a compact **Speed panel visible on the main screen** (not buried in Settings):
- **Voice speed** slider: 0.5× to 2.5×, step 0.05, with a live label ("1.25×") and one-tap presets 0.75× · 1× · 1.25× · 1.5× · 2×.
- **Gap between calls** slider: 0.2 s to 10 s, step 0.1 s (the silent pause after each call before the next begins).
- **Pace presets** that set both sliders together: **Slow**, **Normal**, **Fast**, **Rapid**, and **Custom**.
- Changes must apply **immediately** to the next call, without restarting the session. If the voice is speaking when I change the speed, apply it from the next call (or offer "apply now" which repeats the current call).
- Show an **estimated time to finish** the class at the current settings.

---

## 7. Main screen layout

1. **Top bar:** app name, class chips, Import button, Settings (gear), quick theme toggle.
2. **Empty state** (before any import): large drop zone, paste box, "Load sample key" button and a short "Supported formats" guide.
3. **Call-out stage (the hero):** a very large display of the current **question number** and the **correct option letter(s)**, each letter colour-coded if enabled. Show status text ("Speaking…", "Paused", "Waiting for Next") and a progress bar with "12 / 30".
4. **Transport controls:** big, thumb-friendly Play/Pause, Previous, Next, Repeat, Restart, with the Speed panel directly under them.
5. **Answer grid:** every question as a tile showing number and answer(s); the current tile is highlighted, completed tiles are dimmed; tapping a tile jumps and speaks it.
6. **Display options:** "Show answers on screen", "Hide answers (voice only)", or "Show after spoken". Also let me toggle the answer grid on or off.
7. **Optional marking tally** (off by default, enable in Settings): ✓ / ✗ buttons per question for the current script, a running score "Correct: 24 / 30", and a "Next script" reset button.

---

## 8. Theme and colour implementation (user-selectable)

Everything is built on CSS custom properties (tokens) so changes apply instantly and are saved. Apply the saved theme **before first paint** to avoid a flash.

**Theme mode:** Light · Dark · System (follows device) · High-contrast.

**Colour schemes (presets):** Ocean Blue, Forest Green, Sunset Orange, Royal Purple, Rose, Slate, Teal, Gold on Charcoal, Classic Black and White, and a "Nigeria Green & White" scheme. Show each as a small clickable swatch card with a live preview.

**Custom colours:** colour pickers plus hex input for **primary, accent, background, surface and text**, with a "Reset to preset" button. Warn me if a chosen text/background pair fails **WCAG AA contrast (4.5:1)**, and suggest an automatic fix.

**Colour implementation style** (how colours are applied across the app): choose one of
1. **Solid** — flat colour fills on buttons and highlights,
2. **Soft tint** — light tinted surfaces with coloured borders,
3. **Gradient** — gradient accents on the stage, buttons and progress bar,
4. **Minimal outline** — neutral surfaces with coloured outlines only.

Also provide an **"Answer-letter colour coding"** toggle (A, B, C, D, E each get a distinct, accessible colour) and a **font size / UI scale** control (80%–160%) and a **density** control (Comfortable, Compact). Respect `prefers-reduced-motion` and give a "Reduce animations" toggle.

---

## 9. Responsive design (mandatory)

The app must work well on **any screen type and aspect ratio**: small phones (320 px wide), large phones, foldables, tablets, laptops, desktops, ultra-wide monitors and TV-sized screens, in both **portrait and landscape**, and must adapt live when the device is rotated or the window is resized.

- Mobile-first. Use fluid sizing (`clamp()`, `rem`, `dvh`/`svh` instead of `vh`), CSS Grid and Flexbox, and container queries where helpful. **No horizontal scrolling at any size.**
- **Phone portrait:** stage on top, transport controls in a thumb-reachable sticky bar at the bottom, speed panel and answer grid below.
- **Short landscape (phones on their side):** two columns: stage and controls on the left, answer grid on the right; reduce padding so nothing is cut off.
- **Tablet:** two columns, comfortable spacing.
- **Desktop / ultra-wide / TV:** centred layout with a sensible maximum width, three zones (stage, controls, grid), larger type scaled up with the screen, and the answer grid using `repeat(auto-fill, minmax(...))`.
- Respect safe-area insets (`env(safe-area-inset-*)`) for notched phones.
- Touch targets at least 44×44 px; full keyboard support; visible focus rings; correct ARIA labels and live regions so the current call is announced to screen readers without double-speaking.

**Keyboard shortcuts** (show a help overlay on `?`): Space = Play/Pause, → = Next, ← = Previous, R = Repeat, S = Stop, ↑/↓ = speed up/down, G = jump to question, T = toggle theme.

---

## 10. Settings panel (tabs)

1. **Voice** — voice picker, profiles, pitch, volume, rotation, pronunciation map.
2. **Speed & Pace** — rate, gap, presets, countdown, checkpoints, repeat count.
3. **Call-out Style** — templates, connector word, "any option" wording.
4. **Appearance** — theme mode, colour scheme, custom colours, implementation style, letter colour coding, UI scale, density, animations.
5. **Display & Behaviour** — answer visibility, keep screen awake, step vs auto mode, marking tally, headset controls.
6. **Data** — manage classes, export key as `.md` / `.json`, "Export / import all settings", and "Clear all data" with confirmation.

---

## 11. Quality and edge cases

- Friendly empty, loading and error states everywhere; never a blank screen.
- Handle questions numbered from any start (not always 1), gaps in numbering, and answers up to option E.
- If speech is unsupported in the browser, say so clearly and suggest a compatible browser (for example Chrome, Edge or Safari), while still letting me read the answers on screen.
- Long sessions must stay stable: no memory leaks, timers always cleaned up, no double-speaking after fast tapping on Next.
- Clean, modern, uncluttered interface. British English spelling throughout the interface text (colour, customise, favourite).
- Include an **About / Help** screen explaining the supported file formats, how "B or C" is treated, and how to get more voices (for example installing extra voices in the device's language settings).

---

## 12. Suggested build order (use if the output is too long for one response)

1. **Phase 1:** project structure, state management, the universal parser, import screen, Review screen, class chips, and `localStorage` persistence.
2. **Phase 2:** the speech engine (queue-safe), call-out stage, transport controls, Speed panel, pronunciation map, voice picker with preview.
3. **Phase 3:** voice profiles, rotation, call-out styles, checkpoints, step/loop modes, Media Session, wake lock, keyboard shortcuts.
4. **Phase 4:** theme system (modes, presets, custom colours, implementation styles, contrast check), full responsive polish, settings tabs, export, help screen, optional marking tally.

After each phase, tell me exactly what to test before I say "continue".

---

## 13. Sample answer key to test with (also add a "Load sample key" button using this)

```markdown
# Mathematics Objective Answer Key
Subject: Mathematics

## JSS1
Class: JSS1
Total questions: 5

| Question | Correct Option(s) |
|---:|---|
| 1 | B |
| 2 | B |
| 3 | B or C |
| 4 | C |
| 5 | B |

## JSS2
| Question | Correct Option(s) |
|---:|---|
| 1 | A |
| 2 | B |
| 3 | B |
```

The parser must also correctly read these alternative styles of the same data: `1. A`, `(2) B`, `Q3: B or C`, `4 - C`, and `1-A 2-B 3-C` on a single line.

---

## 14. Final checklist before you finish

- [ ] I can import `.md`, `.txt`, `.csv`, `.json` (and `.docx` / text `.pdf`), or paste text.
- [ ] Classes are detected automatically and shown as chips; the Review screen flags gaps, duplicates and unreadable lines.
- [ ] "B or C" is stored as two correct options and spoken as "Bee or See".
- [ ] Multiple voices are listed with previews, favourites, profiles and optional rotation.
- [ ] Voice speed and the gap between calls are adjustable live from the main screen.
- [ ] Themes, colour schemes, custom colours and colour implementation styles all work and persist.
- [ ] The layout is fully responsive in portrait and landscape from 320 px phones to ultra-wide screens.
- [ ] Nothing leaves the device; the app needs no API key.
