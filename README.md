# Math Drills — Phase 1

A buildless, browser-based mathematics practice app. All questions are generated locally. No API, account, backend, external fonts, or runtime dependencies.

## Run locally

Double-click `Start Math Drills.command` to start the server and open your browser. Keep its Terminal window open while practising. Alternatively, from this folder, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Use a local HTTP server rather than double-clicking index.html because the app uses JavaScript modules.

## Tests

With Node.js 18 or later:

```sh
npm test
```

## GitHub Pages

Commit these files to a GitHub repository. In Settings → Pages, deploy from the branch and root folder containing index.html. No build step is needed; all asset paths are relative. The live app is hosted at https://sylvestermarshall.github.io/math-drills/. Updates pushed to the main branch are published by GitHub Pages. Open the same link on a phone, tablet, or laptop; no local server is needed for the hosted version. Practice data stays in each browser and does not sync between devices.

## Phase 1 scope

Nine foundational skills; numeric, fill-in-the-blank, Yes/No, rapid recognition, single-choice, multiple-selection, and compatible mixed sessions. Matching, sorting, classification, odd-one-out, prime drills, and HCF/LCM drills remain for later phases. Basic activity, first-attempt statistics, summaries, and incorrect-question practice support the core loop; advanced history and review remain future work.

Each skill remembers settings. Review-only uses saved question objects exactly as originally practised, so the saved questions keep their original range and format. Retry from a summary runs 10 questions drawn from that session’s misses. Repeating misses adds them to the next-question queue, within the session’s question limit.

The number range applies to operands in multiplication/division/factor-pair drills, and to table/position in finding multiples. Products can be larger. For recognition and all-factors drills, it applies to the number being tested. Divisors are an independent selection. Number ranges are capped at 100 for operand drills, 500 for all-factors, and 9,999 for recognition drills and divisibility rules to keep exercises manageable.

## Scoring and timing

- First submission is recorded exactly once. A successful retry never changes a first-attempt error to a first-attempt success.
- Reveal and question timeout record an incorrect first attempt; skip records a skipped question unless a first attempt already exists.
- Accuracy is first-attempt correct divided by all recorded questions, including skips.
- Response time ends at the first submission, reveal, or skip; average response time excludes skips.
- Streak counts first-attempt successes and resets on a miss or skip.
- Elapsed practice time excludes pauses. Switching away from the tab pauses automatically.
- End-session and in-app navigation save recorded answers; untouched questions are not counted.
- Preferences, completed sessions, and missed questions live under `math-drills-v1` in localStorage. Data is specific to browser and origin; changing port, clearing browser data, or private browsing can affect persistence. Storage failures are reported in the UI.

## Keyboard

Enter submits numeric answers or selections. Y/N answers recognition drills. 1–9 selects the corresponding options when no numeric answer field is present. S skips, R reveals, Space advances after reveal, Escape pauses/resumes. More than nine options remain accessible with Tab and Enter or touch.

## Structure

- `js/math.js`: reusable mathematical utilities
- `js/skills.js`: skill registry, format compatibility, difficulty presets
- `js/generators.js`: question generation, validation, answer comparison
- `js/storage.js`: versioned browser storage and aggregate statistics
- `js/app.js`: navigation, settings, session lifecycle, format rendering
- `styles.css`: responsive light/dark interface

To add a skill, register its metadata and compatible formats in skills.js and add a generator in generators.js. The session engine consumes the same question contract (`skill`, `format`, `prompt`, `answer`, `options`, `key`).
