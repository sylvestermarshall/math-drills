# Math Drills — Phase 1

A buildless, browser-based mathematics practice app. All questions are generated locally. No backend, external fonts or runtime dependencies. An account is only needed for the optional sync.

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

Commit these files to a GitHub repository. In Settings → Pages, deploy from the branch and root folder containing index.html. No build step is needed; all asset paths are relative. The live app is hosted at https://sylvestermarshall.github.io/math-drills/. Updates pushed to the main branch are published by GitHub Pages. Open the same link on a phone, tablet, or laptop; no local server is needed for the hosted version. Practice data is stored in each browser, and can be synced between devices (see Sync).

## Phase 1 scope

Nine foundational skills that all drill one shared set of multiplication facts. Matching, sorting, classification, odd-one-out, prime drills and HCF/LCM drills remain for later phases, as does "Practise weak areas".

## Choosing facts

The panel above the exercise cards selects tables (1–999), an inclusive multiplier range, sequential or shuffled order and the number of rounds. It applies to every exercise and is saved. Each round asks every fact exactly once; a shuffled round never opens with the fact that closed the previous one, unless there is only one fact. A selection can hold up to 2,000 facts.

### Global and local settings

Every exercise has a **Use global settings** toggle on its setup screen, on by default. While it is on, the exercise practises the global facts and the screen shows them. Switch it off to give that exercise its own settings, which start from the current global values and are stored separately. Switching back and forth never discards them, and changing global settings never touches an exercise that has its own. Cards on the Practice page are marked Global or Custom.

Local settings depend on the exercise:

- **Multiplication recall, Division recall, Finding multiples, Factor pairs:** tables, multiplier range, order and rounds, as in the global panel.
- **Divisibility recognition, Factor recognition, Multiple recognition:** divisors (2–100), a number range (1–9,999), optional digit lengths, and a number of questions.
- **Divisibility rules:** divisors 2, 3, 4, 5, 6, 8, 9, 10 or 11, and one or more digit lengths from 2 to 6, independent of the multiplication tables.
- **Finding all factors:** a number range and a number of questions.

Questions from local number settings do not belong to a multiplication fact, so they count towards session statistics but not fact performance.

Exercise settings hold only what is specific to one exercise: format, time limit, question timer, repeating misses, review-only, and the direction of division and factor pairs. Rule steps are offered for tables 2, 3, 4, 5, 8, 9, 10 and 11.

- Repeated misses are asked at the end of the round, in addition to the scheduled questions. Skipped questions are not repeated.
- Review-only asks saved missed questions exactly as first practised, using the selection's order and rounds.
- Yes/No exercises ask about half of each round as true statements, and no fact gets the same answer more than twice running. False examples are small variations of the fact's own numbers.

## Scoring and timing

- First submission is recorded exactly once. A successful retry never changes a first-attempt error to a first-attempt success.
- Reveal and question timeout record an incorrect first attempt; skip records a skipped question unless a first attempt already exists.
- Accuracy is first-attempt correct divided by all recorded questions, including skips.
- Response time runs from the question appearing to the first submission and excludes pauses. Reveals and skips without a submission are not timed. Switching away from the tab pauses automatically.
- Ending a session or navigating away saves recorded answers; untouched questions are not counted.

## Fact performance

Each fact (`mul:9x17`) keeps separate statistics for every exercise and combines them on screen. 7 × 8 and 8 × 7 are separate facts. A fact is marked "Needs attention" below 80% accuracy and "Slow to recall" when the median correct recall takes over 4 seconds. Neither marker appears before 3 attempts, and missed false examples do not count towards them.

## Storage

Everything lives under `math-drills-v1` in localStorage, specific to the browser and origin. Changing port, clearing browser data or private browsing can affect it. Existing data from the earlier version is kept, and its multiplication, division, factor pair and finding multiples answers are imported into fact statistics once. Old records did not distinguish a reveal from a wrong answer, so imported reveals count as wrong answers.

Per fact and exercise, history is limited to the last 10 attempts and 30 correct response times. Sessions store totals, and missed questions for the last 30 sessions.

## Sync

Optional. Open **Sync** (footer or Activity) and paste a GitHub token with only the `gist` permission, once per device. Data goes to a private gist of its own, in `math-drills.json`; the app never reads or changes another gist, or another app's saved key.

Each device reads and combines before saving, so history from both is kept (`js/sync/merge.js`, a three-way merge against the last agreed copy). Totals add up, histories are joined, and for settings the newest change wins. Saves are batched, at most one a minute, then read back. A gist file that cannot be read is never overwritten. Syncing waits while a question or form is on screen. New saved fields need a rule in `merge.js` if both devices can add to them.

## Keyboard

A correct answer moves on immediately, without Enter: a typed number as soon as it matches, a multiple selection as soon as it is exactly right. A typed number that does not match is marked wrong once it has as many digits as the answer. Enter submits a shorter answer or an incomplete selection. In Yes/No questions, 1 is Yes and 2 is No. Otherwise 1–9 selects the corresponding options. S skips, R reveals, Space advances after reveal, Escape pauses/resumes. More than nine options remain accessible with Tab and Enter or touch.

## Structure

- `js/facts.js`: shared facts, selection validation and summary
- `js/config.js`: whether an exercise uses global or local settings, and the defaults for local ones
- `js/numbers.js`: local number settings, validation and sampling
- `js/scheduler.js`: rounds, repeats and true/false planning
- `js/skills.js`: skill registry and per-exercise settings
- `js/generators.js`: one question generator per exercise, answer comparison
- `js/practice.js`: session lifecycle, answering, timing and saving
- `js/stats.js`: per-fact and session statistics, import of earlier history
- `js/storage.js`: browser storage
- `js/app.js`, `js/views/`: pages, the facts and number editors, and fact performance
- `js/math.js`: reusable mathematical utilities

To add an exercise, register it in `skills.js` and add its generator in `generators.js`. Questions share one contract (`skill`, `factId`, `format`, `prompt`, `answer`, `options`, `key`). Facts and presentation are separate, and a selection may be an explicit list of `factIds`, which is the basis for practising an arbitrary collection later.

## Conceptual Learning

Short lessons and selectable-answer questions that explain *why* the mathematics works. Open it from **Learn** in the top bar or the Conceptual Learning card on the home page. Everything runs in the browser: no AI, no API, no account.

- **Guided learning** follows the curriculum one concept at a time: a short lesson, worked example, then questions, then the next concept. It resumes where you stopped.
- **Quick practice** asks one question straight away from concepts you have met, favouring those due for revision and weak ones. Choose 1–20 questions or continuous; every answer is saved immediately.
- **Custom practice** filters by concept, difficulty, question type and attempt history.

Progress is stored per concept (not per question) under `concepts` in the same browser storage as the rest of the app, by content id only. Thresholds, revision intervals (1, 3, 7, 14, 30, 60, 90 days) and session defaults are all in `js/concepts/config.js`.

### Replacing the sample content

The content lives in `content/concepts/`:

- `index.json` registers topics (id, title, `file`, `order`, `enabled`). Add an entry and a matching file to add a topic; no code changes.
- `hcf.json` is the HCF topic. It holds the complete HCF curriculum (7 modules, 24 concepts, 200 questions). **To change the content, overwrite `content/concepts/hcf.json`** and keep `"topicId": "hcf"`. Reload the page.

Progress for every unchanged module, concept and question id is kept. New ids start fresh; ids that disappear are ignored (never counted, never shown). Do not reuse an old id for different content. The file is validated on load (references, duplicates, prerequisite cycles, question types, correct answers and more); if it is invalid, only that topic is switched off and the problems are listed on its page and in the browser console. `npm test` also validates the shipped file.
