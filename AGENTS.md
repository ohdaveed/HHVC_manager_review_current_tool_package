# AGENTS.md

**Canonical, tool-agnostic guide for any AI assistant working in this repo** —
Cursor, Copilot, Codex, Windsurf, Aider, ChatGPT, Claude, and human contributors.
It is the single source of truth for how this project is built and how the author
likes work done. `CLAUDE.md` (Claude Code) and `.github/copilot-instructions.md`
(Copilot) mirror the same facts and defer here for anything they don't cover; if
they ever disagree with this file, this file wins. Keep it accurate — a stale
instruction file is worse than none, because it teaches the wrong thing
confidently.

## What this is

A static, no-framework mockup tool for **manager review** of a redesigned HHVC
(Healthy Housing and Vector Control) section of SF.gov. It is **bundled by Vite**
from a single ES-module entry point (`js/main.js`), and `server.ts` serves the
build output plus the optional sync API. **Bun** powers the CLI scripts
(validate/export/build) and the test runner. **The mockup has no UI framework** —
it renders through data-driven string templates, not components, and that is a
constraint rather than an accident: `#mockPage` has to look like the SF.gov page
under review. The **review workspace** is a different matter — it now hosts
React + MUI islands (see [React islands in the workspace](#react-islands-in-the-workspace)),
scoped to `#reviewWorkspace` and loaded on demand. Reviewer state lives in the browser's `localStorage` by
default, and the tool works fully offline with **no backend/database/external
service required.** `server.ts` also hosts an **optional** review-state sync
backend (Postgres when `DATABASE_URL` is set, SQLite otherwise — see
[Review-state sync backend](#review-state-sync-backend-optional))
that reviewers can opt into per-browser to sync decisions across
machines/reviewers — it's off unless deployed and configured, and every other
part of the tool works identically whether or not it's ever used.

A separate **Vite** sub-app lives at `forms/mosquito-workshop-request/` (a real
build step, built independently — see [Build outputs](#build-outputs)).

If `bun` is not found, it installs to `~/.bun/bin`; run
`export PATH="$HOME/.bun/bin:$PATH"`. Run `bun install` before the first `dev` —
`js/main.js` imports `@sfgov/design-system` CSS and the third-party libraries for
Vite to bundle.

## Definition of Done

Work is not complete until: the full test suite passes, changes are committed,
pushed to origin, a PR is opened (if on a branch), and CI is green. Never leave
commits sitting unpushed on a local branch. Before merging a PR, re-fetch and
confirm the remote head includes all local commits — a stale head has silently
dropped commits before.

## Commands

**`package.json` is the command reference — read it rather than a copy.** Every
script key is preceded by a `"// <name>"` key carrying a full description, and
several of those are longer and more precise than anything a table here could
hold (`lint:anti-slop`'s, for instance, records the 280-finding measurement
behind its narrow scope). A restatement in this file would be a second copy
sitting beside the first, free to drift from it and checked by nothing. Open
the `scripts` block and read it, or dump it with the Bun this repo already
requires (deliberately not `jq`, which is neither a dependency here nor present
in every environment):

```bash
bun -e 'for (const [k, v] of Object.entries(require("./package.json").scripts)) console.log(k + "\t" + v)'
```

Two things to add to what those descriptions say — one they omit outright, one
they state too weakly to act on:

- **`bun install` is required before the first `dev`, `validate`, `test` or
  `build:railway`** — `js/main.js` imports `@sfgov/design-system` CSS plus the
  third-party libraries, and validate/test need `zod`, `fast-glob` and
  `happy-dom`. Nothing in `package.json` says so.
- **The lint gates are the `lint:*` steps in `.github/workflows/ci.yml`'s
  `format_validate_lint` job — read the job rather than a list here.** That sentence has been
  rewritten by every tool that joined it, each time as though it were the only
  addition, and an enumeration in three mirrored files is four copies of one
  fact. What is worth stating is the shape: there is no ESLint and **no type
  checking** in this repo — `typescript` is a devDependency, but nothing runs
  `tsc` and no gate type-checks anything; it is installed only so
  dependency-cruiser can parse `server.ts`, pinned `^6` because depcruise
  accepts `>=2.0.0 <7.0.0` and warns under v7. So Prettier covers formatting,
  oxlint's core rules
  cover correctness, Knip covers reachability, dependency-cruiser covers the
  module graph, and markdownlint covers the instruction docs. Each carries its
  own caveat, and each caveat lives with its tool: `lint:js` reads
  `.oxlintrc.ci.json` rather than `.oxlintrc.json`, so `bun run lint:anti-slop`
  stays a hand-run report; Knip gates only the categories that were clean when
  it was adopted, because it reads this repo's deliberate `window.<Namespace>`
  publishing as ~89 unused exports; `lint:docs` derives its file list from
  `git ls-files` rather than globbing. Plenty else fails a CI run — `validate`, the deploy bundle build,
  the single-file build, the unit tests, Playwright — but not one of those
  checks style. `lint:anti-slop` is a second linter, but a deliberately
  un-gated one scoped to `server.ts` and `build_scripts/ai/` — see Formatting
  below. No single script description can state that relationship.

`HOST=0.0.0.0 bun run dev` / `PORT=3000 bun run dev` override the dev server bind.
`start-dev.sh` kills any stale listener on the port before starting.

**There IS a real test suite** (a common stale claim in older docs is that there
isn't). `bun run test` runs 61 Bun unit-test files under `tests/` —
`utils`, `data-validation`, `page-render`, `page-render-hooks` (the
`onBeforeRender`/`onAfterRender` subscriber registry in `js/mockup/page-render.js`,
which replaced js/review/ux-improvements.js's monkey-patch of
`window.renderPage`. A registry rather than a custom event, deliberately: an
event name is a string, so a typo unsubscribes silently and nothing fails, and
silent under-coverage is the failure this repo has now hit four separate times.
**There are two channels because a wrapper straddled the render and a
subscriber cannot** — the pre-navigation flush of in-progress sidebar edits has
to read the OUTGOING page's form values, and `applyPageContent()` overwrites
two of them via `syncEditorFields()`; a flush moved to the after-channel writes
the destination page's SEO fields into the outgoing page's record, which
shipped once and is now covered by `tests/e2e/navigation-flush.spec.js`), `csv`, `csv-edited-fields-roundtrip`
(the `edited_title`/`edited_summary` CSV export/import round trip added in
Task 9 of the inline-content-editing feature; mounts the REAL
`manager-review-export`/`ux-improvements-export`/`review-queue-state`/
`review-queue-import` IIFEs rather than stubbing the merge), `review-state-schema`,
`reading-level`, `plain-language`, `page-import-checks`, `mockup-image-export`,
`measure-window-graph` (the
scanner behind `build_scripts/measure-window-graph.js`, which builds the
`window.<Namespace>` dependency graph dependency-cruiser cannot see — it
follows static imports only. Driven with hand-built fixtures rather than the
real corpus, and it pins the PARSING DECISIONS rather than the numbers: a
scanner that stops recognizing a publish does not throw, it reports a smaller
graph, which reads exactly like progress),
`review-insights-data`, `review-insights-charts`, `review-insights-render`,
`review-ops-data`,
`export-svelte-source` (the pipeline exporting clean TypeScript page modules and index.ts for the Svelte app, validating schemas and invariants before emission), `commit-msg-hook` (the trailer gate in `.githooks/commit-msg`, driven as REAL shell against real message files rather than reimplemented in JS — a second copy of the rule in the test would pass while the shipped rule was broken. Most of its assertions are about what must NOT be rejected, because the damaging failure is not a missed trailer, which amending fixes, but a hook that blocks ordinary human commits: the habit that produces is `--no-verify`, and a routinely bypassed hook enforces nothing. It also asserts the file's EXECUTABLE BIT, which is part of the contract rather than packaging — ggshield's `_dispatch` guards on `[ -x ]` and exits 0 without it, so a non-executable hook is an absent gate rather than a broken one, with no error to notice),
`mirror-consistency` (the gate over Cross-tool canon's central claim — that `AGENTS.md`, `CLAUDE.md` and `.github/copilot-instructions.md` state the same facts — which until now nothing enforced and hand-maintenance had already let slip: the Copilot mirror's security-review guidance drifted apart from the other two and was caught only because a reviewer read it. It does NOT compare the files, which are deliberately not identical — only one of the eleven headings the two full mirrors share is byte-identical, since `CLAUDE.md` extracts eleven subsystem write-ups to skills — so it checks shared FACTS instead, as a registry of commands and figures that must appear in all three however each words them, plus a short list of sections required to be byte-identical. The shared-fact searches — and only those — run over whitespace-collapsed text: written with a literal match one reported `2 tool calls` missing from a mirror that carries it across a line break, the same wrapped-prose blindness the refactor guidance warns about. The byte-identical check normalizes nothing, since a rewrap of one mirror and not the other is precisely the drift it exists to catch. Mutation-proven, and proven against the real drift — all seven of its security-review claims were absent from the Copilot mirror at `e01870f` and present in both full mirrors, so it would have failed on that tree; its three identifier claims were already present there and prove nothing about it, guarding instead against a mirror naming a wrong storage key or global shape — and there are only three because a file-wide claim on a REPEATED identifier cannot fail as it implies: `server.ts` appears 43 times in AGENTS.md, so its defining sentence could drift while forty-two other mentions kept the check green. Nine such claims were registered and then removed rather than kept as decoration, on the same reasoning that marks unfailable rules `scored: false`. It checks presence, not polarity: a mirror that keeps a token and reverses the sentence around it still passes, which is a limit stated in the file rather than papered over),
`skill-consistency` (the same gate one level down, over the eleven `.claude/skills/hhvc-*/SKILL.md` extracts and the `AGENTS.md` sections they were taken from. `CLAUDE.md` states the rule — the skills are extracts, not a second source of truth, and a correction goes into `AGENTS.md` and then into the skill — and until now only the first half was enforced. The second half failed three times in the eleven files, all found in one audit on 2026-08-22: `hhvc-review-sync-backend` still called the API SQLite-backed long after `build_scripts/storage.js` made it Postgres-when-`DATABASE_URL`, and both `hhvc-page-registry` and `hhvc-inline-content-editing` described `js/review/ux-improvements.js` as WRAPPING `window.renderPage`, which nothing has done since #194. Every one of those sat in the file a session is told to load BEFORE editing the subsystem the claim is about. Nothing else covered them: `module-paths` gates the `js/` paths in these files, `lint:docs` gates their markdown and `doc-claims` gates five counts, but a stale MECHANISM passes all three, because every path it names still exists. It carries a second registry the mirror gate has no equivalent of — RETIRED_MECHANISMS, the exact historical phrasings of things this repo has removed, which may not come back. A shared-fact claim catches a fact going MISSING; a retired-mechanism claim catches one that quietly stopped being true while both sides still read fluently, which is the failure that actually happened. Each retired entry must also be absent from all three mirrors, and that self-check is what keeps the list honest rather than a place to park opinions — which is also why a proximity rule (`wrap` within N characters of `renderPage`) was written first and rejected: it fires on the canon's own correct sentence, so it could not carry the check. Mutation-proven against the real drift — restoring the three skills to `17a09d3` fails nine of its assertions, naming each one. Same presence-not-polarity limit as the mirror gate, stated in the file. It carries one check that is not about the extracts at all: every `bun run <script>` cited by ANY tracked skill must exist in `package.json`. The other skills — `ship`, `verify`, `verify-railway-backend`, `karl-notes-drift-check` — are procedures rather than extracts, and a procedure names commands; `ship` alone cites eight gate scripts and pre-approves several in its `allowed-tools` front matter, all of which a rename breaks silently. `build:netlify` really was renamed to `build:railway`, and only a hand-sweep in the same commit kept a skill from being left pointing at it),
`esm-named-exports` (that a module which is named-imported actually DECLARES
those ESM exports. `js/karl/karl-blocks.js` published only `window.karlBlocks` and
`module.exports` while `js/karl/karl-guide-registry.js` named-imported from it —
a hard SyntaxError in a browser, which killed the whole module graph on page
load. Every gate stayed green for its own reason: Vite's CommonJS plugin
synthesises the names at build time, Bun's interop does the same under
`bun run test`, and `test:e2e` runs the BUILT bundle. Only `bun run dev` serves
the file unbundled, so the one command a developer runs daily was the only one
that broke and the only one nothing ran. The check is static — it reads import
statements rather than executing them, so no interop layer can flatter it),
`decision-vocabulary` (pins the two whole-list module-boundary restatements of
the decision list against the canonical table in `js/core/utils.js` — and,
separately, every file that spells out an INDIVIDUAL label as a literal, which
is most of the queue: those are string comparisons, so a renamed decision
leaves the chip rendering and silently stops matching), `knowledge-chunking`, `knowledge-sources`, `knowledge-retrieval`, `knowledge-search`, `validate-compliance-audit`, `doc-counts`
(reads the counts back out of these docs and compares them to the filesystem),
`doc-claims` (the count-claim scanner's own unit tests — pins the
number-anchored capture against a `[\w-]+` false start, and the gap that
must admit digit-bearing words like `e2e` rather than letters-only, since a
letters-only gap would leave `.github/copilot-instructions.md`'s own e2e claim
unseen by this pattern — not, as an earlier version of this note claimed, what
let a wrong e2e spec count ship past CI once already; that was a file omitted
from the old hand-maintained `(file x claim)` matrix, not a regex gap, per
`build_scripts/doc-claims.js`'s own header comment),
`review-merge`, `inline-content-edit-data` (pure `section_edits` diff/reapply
logic — no DOM, dual-exported like `review-merge`/`plain-language`),
`inline-content-edit-adapter` (the pure markdown/HTML serialization boundary
between stored page-value strings and `@editorjs/editorjs`'s block-JSON
`OutputData` — no DOM, dual-exported the same way; its round-trip test sweeps
every string in the real page corpus for fixed-point fidelity),
`inline-content-edit-refresh` (the re-entrancy guard around the
`section_edits` follow-up render `applySavedPageState` triggers to catch the
DOM up after a reapply; mounts a fresh instance of the IIFE-only
`js/review/ux-improvements-state-sync.js` per test via a cache-busting dynamic
`import()`, since that file has no `module.exports` tail),
`inline-content-edit` (the click-to-edit orchestrator for scalar fields,
driven with real DOM click/keydown/blur events against the real happy-dom
`window`/`document`; also covers add/remove-with-undo for paragraph/bullet
arrays and per-field reset-to-original),
`inline-content-edit-roundtrip` (add/remove/reset verified through the real
`saveCurrentPageToLocalStorage`/`applySavedPageState` path rather than
counting stubs, proving a `section_edits` round trip and that a reset drops
its path from the next recompute),
`inline-link-target` (the one definition of what an inline link may point at,
shared by the browser widget and `build_scripts/data-checks.js`'s
`findBrokenInlineLinks`; it pins the rejections whose reason is the RENDERER
rather than the scheme — `mailto:`, `tel:` and root-relative targets all pass
`safeUrl` and would still render as dead `data-render-target` buttons, so a
later reader "fixing" them by widening this predicate would ship exactly the
broken control it removes),
`karl-guide` (the Karl-field registry, its panel markup and the disclosure's
keyboard behaviour. Most of its assertions are about paths that must NOT
appear, because this feature's failure mode is a wrong answer delivered
confidently: a guide is stamped `E1 confirmed` whenever it holds any path, and
that badge means MEASURED against the live Karl admin, so a plausible
neighbouring field is worse than none. It pins the empty string as a
first-class answer — the one that is never harmful — and pins each of the ten
wrong routings four independent PR reviewers found by the page type and role
that produced it. It also asserts the panel emits **no block-level element at
all**: the panel renders inside a `<span>` that renders wherever its tag does,
so a `<div>` within it closes an enclosing paragraph early and the panel
escapes the positioned ancestor it anchors to, opening elsewhere on the page.
That had been a rule three call sites had to remember; it is now a property of
the markup. The panel also carries a raw Wagtail field name and its form
rules now, read from `js/karl/karl-blocks.js` rather than restated — so a
wrong value has to be wrong in that guarded inventory first, where
`tests/karl-blocks.test.js` catches it, before it can mislead a reviewer here.
For a Content-tab panel the Rules row prints the inventory's
`requiredDoc`/`repeatableDoc` strings verbatim and never the plain booleans
sitting beside them: `not recorded` is a real, distinct answer, not a synonym
for `Optional`, and rendering the boolean instead would report a measurement
nobody actually took. **The Promote tab is the one exception, and it is an
exception about evidence rather than about shape:** `PROMOTE_PANEL` carries no
`*Doc` strings because the field map documents that tab as a single table
whose Required column is filled in for every row — `seo_title` and
`search_description` are recorded `no`, closed as `U11` at E1 — so there the
boolean IS the measurement rather than a stand-in for a missing one, and
printing `not recorded` would conceal a fact the field map states outright.
Editorial rules are kept out of that row entirely and rendered in their own
Guidance row next to the measured schema value they are judged against —
`docs/karl-export-field-map.md`'s obsolete-register entry `O14` is the reason:
under the precedence revised 2026-08-23 the Help Center's 25-character cap for
a Button link is the rule an editor is held to (E3), while the same field
measured at `maxlength="255"` (E1) will not enforce it, and collapsing the two
into one row would hide that gap behind a number the form never checks. A page
type whose reference resolves to a panel absent
from that type's inventory — Campaign, About us, or Report plus
`description` is the live case — carries no field block at all, so a
"mockup only" guide can never dress up a guess as a confident field name),
`review-api-server` (which spawns `server.ts` as a subprocess
against a temp SQLite DB),
`review-api-postgres` (the same routes against a **real Postgres**, and
**skipped unless one is reachable** — `TEST_DATABASE_URL`, else a local server
on the default port, so it is a no-op in CI. It exists because the two drivers
in `build_scripts/storage.js` express the compare-and-swap differently — SQLite
reports `changes`, Postgres counts rows `RETURNING`ed — and a lost update there
is silent. Its race test issues two pushes carrying the same baseline and
asserts exactly one 409, which is the only convincing evidence: reading the SQL
proves nothing about which writer loses),
`review-state-sync`, `ai-assist-schema`,
`ai-assist-env`, `ai-assist-providers` (the provider registry and usage
normalization, varying the provider keys directly — which the server tests
cannot, since a spawn only ever sees the environment it was given),
`ai-assist-server` (which spawns `server.ts` against stub Anthropic and Gemini
endpoints, so both AI paths are covered without a key or a paid call),
`ai-assist-client` (the browser client's config and HTTP surface — added
because `js/ai/ai-assist-client.js` and `js/sync/review-state-sync.js` carry five
near-identical functions and only the sync copy was tested, so the most
similar pair in the repo was also the least covered and an edit to one could
not fail CI; it pins the two DIFFERENCES too, since near-identical is exactly
the condition under which the sync copy's extra `synced_at`/`local_dirty`
clearing gets "helpfully" copied across), `ai-assist-validate-rewrite`
(the plain-language mandate and link-target checks a `rewrite-field` draft is
held to), `sfds-tokens` (asserts that no file under `css/` or `js/`
contains the `--sfds-` prefix — the prefix names a design authority, and this
guard is what stops a hand-authored value from claiming that authority again,
which is the exact defect this branch exists to fix), `react-theme`
(which design tokens the MUI bridge reads, and that each has a fallback — a
token read with no fallback resolves to `''` before the stylesheets apply,
and MUI turns an empty palette value into a crash rather than a default —
plus which parts of the chrome scale the bridge maps at all, since MUI's own
sizes and its 8px spacing factor are a real scale rather than an absent one,
so an unmapped variant renders plausibly and only reads wrong beside the
string-template panel next door), `theme-contrast` (WCAG ratios and CIE76 ΔE
for the token pairs the tool actually renders, computed from the declared
values rather than asserted from a comment — SFDS publishes no dark palette
and no guarantees for the pairings this tool invents, and every dark-mode
contrast bug this repo has had came from a literal sitting where a token
belonged and failed no test, a comment being unable to go red. It reads
`css/theme.css` in three named scopes rather than scraping it, since the file
declares the light values, overrides them for dark, and then re-pins the light
ones a third time inside `.browser-shell`; and it measures colour separation
WITHIN a mode, never across, because the whole-file scrape puts the light
neutral against the dark one and reports ΔE 14.1 for a pair that can never
share a screen), and
`font-loading` (that both typefaces carry a real weight-700 instance — the
SFDS heading ladder is weight 700 throughout, and a browser asked for 700
with no matching face synthesises bold by smearing a lighter weight's
outlines rather than failing, which has different metrics and reads as a
rendering fault rather than a design choice — by two DIFFERENT mechanisms:
`js/main.js` imports both static weight files of `@fontsource/roboto-slab`,
but Roboto Flex is a variable typeface upstream, so its static package can
only ever freeze one weight and the repo instead imports
`@fontsource-variable/roboto-flex`'s weight-axis file, which registers under
the different family name `Roboto Flex Variable` — rethreaded through
`--sfds-font-sans` and `--font-body`/`--font-caption` alongside the import,
since getting the string wrong falls back to the system sans with nothing
visibly broken. `tests/e2e/mockup-tokens.spec.js` closes the gap this file
cannot: its assertions prove an import line and an on-disk file exist, not
that the browser actually renders a non-synthesised 700, which only
`document.fonts.check('700 16px "…"')` against a real loaded page can show),
and `karl-blocks` (the drift guard over `js/karl/karl-blocks.js`, the Karl panel
inventory the transcript export types into: it parses
`docs/karl-export-field-map.md`'s eight per-type tables and asserts every
transcribed row still matches on label, raw name, required/repeatable wording,
block types and mockup source, plus that each row's cited `docLine` really is
its own row. The inventory is hand-transcribed from a 930-line prose document
that keeps changing, and silent drift means an editor is told to type into a
field that no longer exists. It asserts a MINIMUM row count per type FIRST,
because a doc-parsing regex that stops matching does not fail — it stops
checking, and reports zero rows on both sides), and
`karl-transcript` (the builder itself, driven with hand-built pages rather than
the real corpus — like `card-inheritance`, so a legitimately added page never
fails the suite. It pins overlay precedence including the cleared-to-empty
case, that a `title-only` card emits a page choice and never a description,
that an external entry in a `title-only` block has its description reported as
dead while the same entry in an inheriting subsection keeps it, that
`callout.title: false` is absence rather than a title, that bullets fold into
the paragraph value instead of becoming a block, that an inline
`[label](pageKey)` link surfaces separately with its Karl representation named,
and that the 120-character `cost` cap measures the OVERLAID value — a reviewer
can push a short authored value over the cap and pull a long one under it, so
measuring the original reports the wrong page in both directions.
Mutation-proven against two deliberate breakages: emitting a description for a
picker card, in each of the two places one could be emitted), and
`module-paths` (the gate that fails when a `js/<name>.js` path mentioned
anywhere in a tracked file names no file on disk. An import breaks the build
and a `require()` throws, but the same path sitting in a comment or a markdown
doc is read by people and checked by nothing, so a moved module leaves behind
a sentence that confidently points at nowhere — the same rot class as a stale
`docs/codebase/STRUCTURE.md`. The check is deliberately dumb, matching
path-shaped strings rather than parsing real references, which is why an
EXEMPT list carves out the handful of deliberately-fake paths and states each
one's reason; `docs/superpowers/` is SKIPped rather than fixed, since those are
dated records correct on the date they were written. Mutation-proven: a
deliberately fake path appended to the file fails the test, naming itself —
which only works once the file is tracked, since the scan reads `git
ls-files`. That is not incidental: the test's own header comment quotes a
now-deleted module as a worked example, so once this file joined the tracked
tree it had to add that quoted path to its own EXEMPT list rather than widen
SKIP or weaken the regex to make the self-reference disappear).
**The list in
`package.json`'s `test` script is explicit, not a glob** — a new
`tests/*.test.js` that is not added there simply never runs, and reports
nothing
— plus `bun run test:e2e`
(Playwright, in `tests/e2e/`:
twenty-six spec files, all UI-driven — navigation, editor panel, review
workflow, review queue, review-queue undo, stored review data, import/export,
keyboard shortcuts, workspace panels, accessibility, AI assist, the
selection-driven AI rewrite, inline content editing, mockup PNG export, the
Overview insight cards, adding and deleting page mockups, mockup SFDS tokens,
the chrome type scale, the Karl transcript panel, the Karl guide panel's
field rows on a real Transaction page, the Karl tag categories rendering
distinctly in both colour schemes, the pre-navigation flush
of in-progress sidebar edits,
the workshop form as a design reference that submits nowhere, and the safeMarkdown sanitizer allowlist
— that last one can only live here for the `<strong>`/`<em>` positive
assertions: happy-dom's DOMPurify strips both even though they are in
`ALLOWED_TAGS`, so a unit assertion would either pin that artifact or pass
vacuously against a sanitizer that strips everything (`tests/utils.test.js`
covers the rest of the safeMarkdown path in unit tests, including image
stripping, both link renderers, and script removal) —
sharing plain helper functions in
`tests/e2e/helpers.js`, no fixture framework. One spec file,
`review-import-export.spec.js`, was **deleted rather than repaired**: its two
round-trip tests hand-rolled the merge inside `page.evaluate()` rather than
calling `importReviewStateBackup()`, so reverting that function to the
wholesale replace that once destroyed reviews left them passing. Its other two
tests duplicated existing coverage, one of them a weaker copy of the
accessibility scan with `color-contrast` disabled. `import-export.spec.js` is
the real coverage). `gotoFresh()` waits on
`window.reviewKeyboardShortcuts.ready`, not just the sticky bar, so a test
cannot press a global shortcut before the `keydown` listener exists. In a sandbox with a
pre-installed Chromium, point Playwright at it instead of downloading:
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium bun run test:e2e`.
`bun run validate` is a **complementary, not redundant** check: it loads every
`pages/*.js` plus `js/core/page-data.js` into a Node VM and Zod-validates
fields/shapes, plus a few business invariants (below). It always validates the
full page set — you can't validate a single page file in isolation. **Run `bun
run validate` and `bun run test` after editing anything under `pages/` or
`js/core/page-data.js`.**

### CI

`.github/workflows/ci.yml` runs on pushes to `main`, on every pull request, and
on demand through `workflow_dispatch`, as a graph of nine jobs rather than one
long one, so a formatting or schema failure reports in seconds without waiting
on a Chromium download and a flaky browser run never masks a unit failure.

**The manual trigger exists because its absence was felt.** For four
consecutive commits Actions produced no runs for this repo at all — not failed
runs, no runs — and with only `push` and `pull_request` triggers there was no
way to ask for one, so `main` was merged to with a local test run as the only
evidence. `workflow_dispatch` takes no inputs on purpose: every job decides what
to run from the event name and the change filter, so a dispatch behaves exactly
like a push to `main` without anything having to be typed correctly into a form.

**Cancellation is scoped to pull requests, and that takes TWO settings rather
than one.** Superseding a PR run is free, since nobody needs the result for a
commit that is no longer the branch head. Superseding a `main` run destroys the
only record of whether that commit of `main` was green, and a cancelled run
reads as a failed one — and two merges landing inside one six-minute run is an
ordinary afternoon here.

`cancel-in-progress` governs only the RUNNING run. The concurrency GROUP
governs the pending one: GitHub permits a single pending run per group and
cancels the previous pending run when a newer one queues, regardless of
`cancel-in-progress`. Keying every `main` push on `github.ref` therefore left
the hole open at the other door — run A in progress, merge B pending, merge C
arrives and cancels B — so `main` pushes and dispatches key on `github.run_id`
instead, giving each its own group and serialising nothing. Changing one of
those two settings without the other reopens the case it was closed for.

**The Bun setup is one composite action, `.github/actions/setup-bun`.** Six jobs
carried a byte-identical `setup-bun` / `actions/cache` / `bun install` block,
which meant six copies of one cache key; a key that drifts in a single copy does
not fail anything, it just makes that job install from the network on every run,
staying green and getting slower. The checkout deliberately stays in each job:
a local composite action is read out of the workspace, so `uses: ./.github/...`
cannot resolve until `actions/checkout` has run in that same job, and the jobs
need different `fetch-depth` values anyway.

**Every job that USES Bun pins it from `.bun-version`, and that pin is
load-bearing.** They
took `bun-version: latest` until 2026-08-15, which meant the runtime changed
under the repo without a commit. Bun 1.3.14 stopped allowing CJS to `require()`
an ESM module; `build_scripts/storage.js` was the only ESM file under
`build_scripts/`, so `server.ts` threw at boot and every suite that spawns it
reported "did not start in time". Because `latest` resolved differently run to
run, the same commit passed and failed, and three rounds went into widening
timeouts before anyone captured the server's stderr. **Everything under
`build_scripts/` is CommonJS now** — keep it that way; `server.ts` named-imports
those modules from TypeScript, which is the supported direction. Bumping
`.bun-version` is a normal change, just a deliberate one.
`tests/ci-workflow.test.js` asserts the pin, though note its scope: it
splits the file on `uses: oven-sh/setup-bun` and checks each block it
finds, so it covers every job that sets Bun up and says nothing about a
job that does not. `changes` is the one that does not — it runs only
`dorny/paths-filter` and needs no runtime.

- **changes** — classifies the PR's touched paths into `docs` and `code`
  outputs. Everything below gates on those, so it is the only job that always
  runs.
- **docs_only_checks** — for a pull request touching docs and no code:
  `lint:docs`, `format:check`, **and the full unit suite**. That last one is
  not belt-and-braces. Docs are SOURCE DATA here — thirteen test files read
  them, including `doc-counts` and `doc-claims` (figures against the
  filesystem), `mirror-consistency` (the three instruction files against each
  other), `module-paths` (a `js/` path in a doc naming a real file) and
  `karl-blocks` (parsing `docs/karl-export-field-map.md` against the panel
  inventory). Linting alone would let a docs-only PR merge with a stale count
  or a mismatched field map, and only the push to `main` would find out. The
  whole suite runs rather than a curated list, because a named list is a second
  inventory of which tests read docs and free to drift from the tests.
- **format_validate_lint** — `format:check`, `check:revert`, `validate`,
  `lint:docs`, `lint:dead-code:ci`, `lint:architecture`, `lint:js`. The fast
  gates, so they report before anything builds.
- **build_railway** — `build:railway`, which doubles as a deploy-integrity
  check: it fails if the committed workshop-form `dist` references assets that
  were never committed (the "form shell that never hydrates" regression). It
  then **uploads `dist/` as an artifact**.
- **build_singlefile** — `build:singlefile`, in parallel with the above.
- **unit** — downloads that `dist/` artifact, then runs `test:coverage`, which
  is the same enumerated suite as `test` with an lcov profile added, and
  uploads that profile to Codecov. **The coverage half is a report, never a
  gate** — the upload cannot fail the job, and `codecov.yml` marks Codecov's
  own `codecov/project` and `codecov/patch` statuses informational, which is
  what keeps them non-gating. A ruleset CAN require those contexts —
  GitHub requires status contexts, not only job names — but they are not jobs
  in `ci.yml`, so `tests/ci-workflow.test.js` cannot enumerate them and the
  rule that every job be a required context does not reach them. **The download
  is what makes the ordering mean anything.** `needs:` only sequences jobs; a
  separate runner gets a fresh checkout, and `dist/` is gitignored, so without
  the artifact the job would test against a tree that has never been built. One
  test in `tests/review-api-server.test.js` asserts a set-but-empty
  `STATIC_ROOT` still serves the real built app, and it `skipIf`s itself when
  `dist/index.html` is absent — so it would pass by skipping and cover nothing,
  which is the exact gap the old in-job `build:railway` → `test` order existed
  to close.
- **e2e** — installs Playwright Chromium, downloads that same `dist/`, and runs
  `test:e2e` **sharded four ways** (`--shard=N/4`), uploading
  `playwright-report/` per shard on failure. It is the critical path — it ran
  338-380s while the other six finished inside 70s — which is what the shard
  is for. It downloads the build rather than making its own because four
  shards would otherwise each run `validate + vite build` to stand up their
  own Playwright `webServer`; `playwright.config.js` serves the artifact on CI
  and still builds locally, where no `dist/` can be assumed.
- **e2e_complete** — the aggregator, and the only reason the job above could be
  sharded. **A matrixed job's check contexts are suffixed** (`E2E shard (1)`…),
  so the `Playwright end-to-end tests` context the ruleset required AT THE TIME
  would have been produced by nothing and sat permanently pending — the same
  failure the paragraph below describes. This job carries that name instead, so
  the ruleset needed no edit for the shard and needs none for a future reshard.
  **The ruleset has since narrowed to `CI passed` alone, which retires that
  original reason without retiring the job:** `ci_ok` reaches the four shards
  THROUGH this job, and the matrix-gating test in
  `tests/ci-workflow.test.js` requires every matrixed job to be gated by a plain
  job that `needs:` it. A single-context ruleset is not licence to delete this
  one; that test is what would stop you. It passes on
  a matrix result of `success` or `skipped` (a docs-only or draft PR, matching
  what the unsharded job did) and fails on anything else — **but a skipped
  matrix is only a pass when nothing upstream failed**, and it checks EVERY
  upstream job rather than just the one it depends on for the artifact.
  `build_railway` alone was not enough: every job in that chain carries
  `!failure()`, so a `format_validate_lint` FAILURE makes `build_railway`
  SKIP rather than fail, and a skip read as benign printed a green
  `Playwright end-to-end tests` for a suite where no shard ran. `changes` is
  checked for the same reason one level further up. Only `failure` and
  `cancelled` are rejected — a skip has to stay acceptable, since
  `format_validate_lint` skips by design on the docs-only path and treating
  that as an error would make docs PRs unmergeable.
- **ci_ok** — the aggregation gate, and the only job with no condition but
  `always()`. It fails if any job above reported `failure` or `cancelled`, and
  separately if neither check path ran at all. See below.

**Measured 2026-08-28, re-measured 2026-11-26: this repo is gated by repository
RULESETS, not by classic branch protection.** The settings live under
**Settings → Rules → Rulesets**, not Settings → Branches, and a ruleset does NOT
appear in the classic `/protection` payload — which is why the older wording
here survived so long: every check of the wrong endpoint came back empty and
read as "nothing configured" rather than as "looking in the wrong place".

**Read the rules with `GET /repos/{owner}/{repo}/rules/branches/main`.** That
endpoint returns the rules in EFFECT on a branch whatever ruleset they came
from, and it answers for an ordinary read token. Both obvious alternatives
mislead instead of failing: `/branches/main/protection` is the classic endpoint
and answers `404 Branch not protected` (or `403` for a token without admin),
which reads as _unprotected_; and `/rulesets` lists the rulesets but needs admin
to enumerate the rules inside them. A probe written against either degrades
silently rather than erroring — the `ship` skill's required-context census read
`/protection` and therefore never once succeeded here, printing its
"unreadable, verdict is a floor" notice on every run as though that were a
permissions quirk.

Measured 2026-11-26, **one** ruleset (`21589342`) carries all five rules; the
second ruleset the 2026-08-28 reading found (`main-1`, 21589341) no longer
contributes any:

| Rule                      | What it does here                                         |
| ------------------------- | --------------------------------------------------------- |
| `required_status_checks`  | Requires exactly ONE context, `CI passed`; `strict` is ON |
| `required_linear_history` | Refuses merge commits — squash or rebase only             |
| `pull_request`            | Requires NOTHING: 0 approvals, no thread resolution       |
| `non_fast_forward`        | Refuses a force-push to `main`                            |
| `deletion`                | Refuses deleting `main`                                   |

Three consequences follow, and the first two correct claims this repo acted on.

**Nothing requires an approving review or thread resolution — but no longer
because the rule is absent.** A `pull_request` rule now exists, where the
2026-08-28 reading found none; it is configured with
`required_approving_review_count: 0` and `required_review_thread_resolution:
false`, so the conclusion is unchanged and the reason is not. The merge train's
"one remaining blocker" was once diagnosed as `required_conversation_resolution`
holding every PR, and that was wrong then and is still wrong now. Two PRs
(#235 and #213) each read `BLOCKED` on 2026-08-28 with every context green, and
each cleared once CI finished — the state was PENDING CHECKS. If you see
`BLOCKED` here, wait for the checks before hunting for a thread.

**`strict_required_status_checks_policy` is ON, so a PR must be up to date with
`main` before it can merge.** That is why PRs here accumulate "merge `main` into
branch" commits: it is the ruleset asking, not a reviewer. With
`required_linear_history` also on, merge commits into `main` are refused
outright, so the merge itself is a squash or a rebase however many merge commits
the branch carries. (`pull_request` reports `allowed_merge_methods` including
`merge`; `required_linear_history` is what actually forbids it.)

**`CI passed` is now the ONLY required context — the other seven were dropped,
and that is the simplification this section recommends rather than a
regression.** The list further down is therefore a PRESCRIPTION, no longer a
transcript of what is configured: it states what would have to be required if
the aggregation gate did not exist, and `tests/ci-workflow.test.js` still pins
it against `ci.yml` so a renamed job cannot slip past. What makes dropping the
seven safe is that the gate reads every other job's result directly, so it fails
on anything they would have caught — see the argument below. Every name on that
prescribed list is a real job, so none of them could sit permanently pending if
it were required; the one job deliberately left OFF it is `E2E shard`, for the
reason the matrix note below gives: it is
sharded, so it only ever produces suffixed contexts (`E2E shard (1)`…) and the
bare name is produced by nothing. `Playwright end-to-end tests` stands in its
place on the prescribed list, produced by the `e2e_complete` aggregator — which
is why that job exists, and why it still earns its place now that the ruleset
names neither of them.

**The rulesets' required status checks are job NAMES, not job ids, and they
have to be changed with this file.** Splitting the old `checks` job renamed the
context `Format, validate, unit tests` out of existence, and a context that no
job produces stays permanently pending however green the run — so a PR can go
fully green and still never satisfy the requirement.

**All six gating jobs have to be required, and the reason is counter-intuitive:
GitHub treats a conditionally SKIPPED job as a PASSING required check.** That
is what makes this graph's `if:` conditions dangerous to under-require:

- Require only the code-path jobs, and a docs-only PR satisfies every one of
  them by SKIPPING them, leaving `Docs-only checks` — which is where its real
  coverage lives — unrequired and therefore optional.
- Leave the builds unrequired, and a `build_singlefile` failure blocks nothing
  at all, while a `build_railway` failure SKIPS `unit`, and that skip then
  reads as a pass. A red build merges.

So the required set is **every job in the file that produces a context under
its own name**, `Detect changed files` included: `Format, validate, lint`,
`Unit tests (bun test)`, `Playwright end-to-end tests`, `Docs-only checks`,
`Build railway bundle`, `Build single-file export`, `Detect changed files` and
`CI passed`.

**That is eight of the nine jobs, and the omission is correct rather than an
oversight.** The ninth is the sharded E2E matrix, which only ever produces
suffixed contexts and whose bare name is therefore requirable by nothing — see
the matrix note above. Its aggregator, already listed, stands in for it.
Nothing else may be dropped from the list on similar reasoning without an
aggregator to replace it.

**Keep the paragraph above free of any other backticked job name.**
`tests/ci-workflow.test.js` locates it by its opening words, slices to the next
blank line, and treats every backticked string inside as a listed context — so
an explanatory mention of another job placed in that paragraph reads as an
extra requirement and fails the test. That is why this explanation is a
separate paragraph.

**`CI passed` is the aggregation gate, and it is the one context worth requiring
on its own.** Requiring all eight is the belt-and-braces reading of the rule
above, and it works; the trouble is that it makes the ruleset a hand-maintained
transcript of a job list that changes, which is the failure this whole section
is about. The gate collapses that to one name. It runs on every event, so it can
never be skipped into a pass, and it reads every other job's result directly:
anything reporting `failure` or `cancelled` fails it, including a job whose own
skip was caused by an upstream failure, because the upstream job is the one
reporting `failure`. It accepts `skipped` — that is what lets the two-shape
graph exist at all — and then closes the worst version of that loophole by
failing when NEITHER the docs path nor the code path ran, which is the state a
broken change filter produces and the one where a PR goes green having checked
nothing.

The ruleset is pointed at it — as of 2026-11-26 it is the only context
required, per the measurement above — so the gate is enforcing rather than
advisory. It was additive when it landed: adding a context breaks no existing
one, which is the opposite of renaming one.

The detector is the one people leave out, on the reasoning that it only
computes outputs and cannot itself be skipped — which is true and beside the
point. If it FAILS, every job downstream of it is skipped, each of those skips
reads as a pass, and the PR merges with nothing having been checked at all. An
action outage or a permissions regression is enough to get there. Requiring it
is what turns that silent green into a visible red.

Adding a job to this file means adding its name here, and to the ruleset if
the seven-context belt-and-braces shape is ever restored; under the single
`CI passed` requirement the ruleset needs no edit, but `ci_ok`'s `needs` does.

**Half of that is now gated.** `tests/ci-workflow.test.js` asserts that the
enumeration above is exactly the set of job names `ci.yml` defines, in both
directions and in both full mirrors — so a job renamed in the workflow, or one
added and left off this list, fails CI at the moment of the edit rather than
months later when a PR sits permanently pending against a context no job
produces. It cannot read the ruleset itself (that needs a token and must
not be a test dependency), so the remaining half — reconciling this list with
the ruleset — is still yours. The test pins the list a human transcribes; it
cannot pin the transcription.

**A second workflow, `.github/workflows/link-check.yml`, runs weekly rather than
per-PR.** It checks the links in this repo's own DOCUMENTATION — never mockup
content, whose links are page keys `bun run validate` already resolves offline.
Of its 48 links, 32 are cross-file anchors between `AGENTS.md`, `CLAUDE.md` and
`.github/copilot-instructions.md`, and that local half is what earns the
schedule: markdownlint's MD051 validates a fragment against the file it sits IN,
so an anchor into another file is unchecked by everything else, and the first run
found `CLAUDE.md`'s `#local-persistence` dead because its heading had grown a
parenthetical while `AGENTS.md`'s had not. The 16 external links are
documentation hygiene rather than a shipping concern — the same run found three
dead SF.gov exemplars in `docs/sfgov-live-design-inspiration.md`. It is
deliberately NOT a gate: a third-party outage must not be a reason a merge cannot
happen. A failure opens (or comments on) an issue, because a scheduled workflow
nobody watches is the same defect as a gate that cannot fire. **One measured
coverage gap:** sf.gov reported a known-404 path as OK from a GitHub runner while
returning 404 locally, so an sf.gov citation is verified by running
`bun run check:links` locally, not by this schedule. The workflow's own header
records the evidence.

## Architecture

### Data-driven rendering, no framework

Each file in `pages/*.js` assigns a page object onto the global
`window.HHVC_PAGES['<pageKey>']`. `js/core/page-data.js` then builds
`window.HHVC_DATA = { pages, order }`, where `order` is the array of
`[pageKey, menuLabel]` pairs driving navigation/menu order.

**Load order lives in `js/main.js`, not `index.html`.** `index.html` has exactly
one script tag — `<script type="module" src="/js/main.js">` — and `js/main.js` is
the root of the module graph: CSS, then the three third-party libraries, then the
core modules, then the review/UX layers. The old model (~47 classic `<script>`
tags sharing one global lexical scope) and the committed `js/vendor/` IIFE
bundles are both gone; Fuse.js, defu and papaparse are npm imports now.

Order is enforced two ways. **Core modules enforce it themselves** — a module
that needs `escapeHtml` imports it, and `js/core/state.js` imports
`js/core/page-registry.js`, which imports `js/core/page-data.js` first, which imports all of
`pages/*.js`, so `window.HHVC_DATA` is always populated before anything reads
it — and the reviewer's added/deleted pages are applied before `ORIGINAL_DATA` is
cloned. **The self-mounting IIFE subsystems still depend on
listed order** — `js/review/ux-improvements*.js`, `js/review/review-queue*.js`,
`js/review/dashboard-guidance.js` and
`js/review/keyboard-shortcuts.js` reach each other through `window.<Namespace>`
objects rather than imports, so their sequence in `js/main.js` is load-bearing
and hand-reviewed.

Note that "no imports" would be too strong, and used to be written that way:
only `js/review/review-queue*.js` takes none. The others do import — `js/core/utils.js`
helpers, and four imports in `js/review/dashboard-guidance.js` — so the module graph
already orders them against the _core_. What it cannot order is the part that
matters here: a `window.<Namespace>` a sibling IIFE assigns at mount time is
invisible to the graph, so that edge is still enforced only by this list.

A few functions are deliberately republished onto `window`, because callers
depend on the implicit globals the old shared scope provided: `window.renderPage`
(**nothing wraps it any more** — `js/review/ux-improvements.js` and
`js/editing/inline-content-edit.js` both register with `page-render.js`'s
`onBeforeRender`/`onAfterRender` registry now, which needs no `window`
reference at all, so `window.renderPage === renderPage` always and reassigning
it is not a supported extension point. What still needs the assignment is the
twenty-three `window.renderPage(key)` / `window.renderPage?.(key)` call sites
across the review/UX IIFEs, which reach it through `window` rather than
importing it. The other historical wrappers were the deleted
`js/interactive-sitemap.js`, and `js/review/manager-review-export.js`, whose
decorator went with the sidebar label that decorator refreshed),
`window.toggleSidebar` (an inline
`onclick` in `index.html`), `window.showToast` and `window.updateSearchPreview`
(called optionally by the IIFE layers, which degrade to silence rather than
throw), and `window.ORIGINAL_DATA` (read by `js/sync/review-state-sync.js`).

When adding a new page file: add `import '../pages/<file>.js'` to
`js/core/page-data.js` and a `[pageKey, menuLabel]` entry to its `order` array. A new
`js/*.js` module just needs an importer; if it is a self-mounting IIFE with no
importer, add it to `js/main.js` in the right position. Node-side scripts
(`build_scripts/`, `tests/`) hardcode no file lists — they discover `pages/*.js`
dynamically via `build_scripts/load-pages.js`. If you forget the page import,
`bun run validate` catches it: `build_scripts/page-import-checks.js` diffs
`pages/*.js` on disk against `js/core/page-data.js`'s imports. Vite already turns the
reverse case (an import naming a missing file) into a build error, but a page
nobody imports fails silently — it never registers onto `window.HHVC_PAGES`, so
the page just disappears. Import _order_ isn't checked; it's irrelevant, since
each page module only writes into `window.HHVC_PAGES` and navigation order comes
from the `order` array.

### React islands in the workspace

The review workspace renders through **React 19 + MUI**, mounted as islands
inside `#reviewWorkspace`. Everything else — the sidebar, the toolbar, and above
all `#mockPage` — is untouched plain JS and string templates.

- **The boundary is the point, not an implementation detail.** The mockup is a
  preview of a real SF.gov page: a reviewer approving it is approving what the
  public will see. Material styling on that surface would misrepresent the thing
  under review, the same argument that docks the workspace at 1700px rather than
  squeezing the mockup. Tool chrome is fair game; `.browser-shell` is not.
- **That isolation is measured, not assumed.** A `ThemeProvider` plus one MUI
  `Button` mounted into the Checks panel changed **zero** computed properties
  across `body`, `.browser-shell`, the mockup's `h1`/`h2`/`p`/`a`/`ul`/`li`,
  `.karl-tag` and `.karl-tag-kind`, while Emotion added 15 stylesheets to the
  document. It holds because MUI emits scoped `.css-*` classes and **no
  `CssBaseline`**. `CssBaseline` writes element-level rules on `html`/`body`/`*`,
  and Emotion injects after the eleven stylesheets, so it would win ties inside the
  shell. Use `ScopedCssBaseline` inside a panel if a reset is ever needed; do not
  add the global one.
- **`js/react/theme.js` is the only bridge to the design tokens.** It reads the
  semantic tokens off `document.documentElement` with `getComputedStyle` when a
  theme is built, so retheming still means editing `css/theme.css` only. It
  resolves them to literal values on purpose: a `var(--x)` string survives a
  plain `background` and then breaks `alpha()`, `lighten()` and the automatic
  `contrastText` computation, all of which run values through
  `decomposeColor()` — a failure that surfaces at hover time, in one component,
  long after the theme looks right.
- **Dark mode follows `prefers-color-scheme`, never a MUI toggle.**
  `css/theme.css` has exactly one dark media block and no `data-theme` selector,
  so a `mode` the island owned independently would let the workspace go light
  inside a dark panel. `subscribeToColorScheme()` rebuilds the theme on the flip
  and `js/react/mount.js` replays each island's last render.
- **Islands load on demand.** `js/review/ux-improvements-state-sync.js` reaches the
  Checks panel component through a dynamic `import()`, so React, React DOM,
  Emotion and MUI land in their own chunk — 318 kB raw / **103 kB gzip** — that a
  reviewer who never opens the tab never downloads. The initial chunk did not
  grow (163.1 kB gzip against 163.7 kB before). Same reasoning as ECharts.
- **A React root and `innerHTML` cannot share a host element.** The panels
  replace `innerHTML` wholesale, which would tear a root out from under itself,
  so each island gets its own child `<div>` (`#reviewChecksIsland`) beside the
  string-rendered section (`#reviewChecksAdvice`).
- **Data is passed in, never read from a global on mount.** The page being
  scored is resolved by the caller as `(pageKey && DATA.pages[pageKey]) ||
getCurrentPage()`, in that order, because `#pageSelect.value` is stale while the
  initial View Transition is in flight. A component that read the current page
  itself would reintroduce exactly that bug.
- **Legacy class names stay.** `.compliance-item`, `.compliance-rule`,
  `.compliance-citation` and friends are styled by `css/dashboard.css` and
  asserted on by `tests/e2e/review-workflow.spec.js`. Renaming them in the same
  change that introduces MUI would make a styling regression and a test failure
  indistinguishable.
- **`.jsx` is a new extension here**, and files carrying it live under
  `js/react/` so the boundary is visible in the tree rather than only in the
  suffix. They need `@vitejs/plugin-react` in `vite.config.mjs` to compile at
  all. Prettier formats them like everything else, so `format:check` still gates.

Ported so far: the Checks tab's scored rule list. The plain-language advisory
section beside it, the Overview queue and the Help tab are still string
templates.

### Card descriptions are inherited, not printed

A Karl Services/Resources subsection entry — and a Related-panel entry, and a
Resource Collection's Resource-section entry — is only a page picker: "add an
SF.gov page or External link". There is no label field on the entry, so its
title always publishes as the DESTINATION page's own title; only the Agency
Services/Resources subsection also lacks a description field, so only THAT
bucket additionally publishes the destination's summary — the Related panel and
a Resource Collection's Resource section render a title and a link and nothing
else (see the three-bucket breakdown below for the exact split). A card in
this mockup carrying its own `text` was therefore showing reviewers copy that
can never appear on SF.gov, in a tool whose entire purpose is approving that
copy — and the inline-editing feature then made those dead fields
click-to-edit.

So `js/mockup/page-render.js` resolves every card description through one helper,
`cardDescription(section, card)`, rather than printing `card.text`. Syncing the
duplicated strings was the other option and was rejected: two copies drift again
on the next edit to either side, whereas inheritance leaves them unable to
disagree at all.

- **Three buckets, and they key on the `karl` note — NOT on `section.component`.**
  `inherits` (an Agency Services/Resources subsection) renders the destination's
  title and summary. `title-only` (a Related panel, a Resource Collection's
  Resource section) renders a title and a link and nothing else — verified
  separately at DOM level against live pages on 2026-08-08, and the editor help
  center contradicts itself here, so do not re-widen it from the docs. `authored`
  (a Table block, a Title-and-text block) writes its own words and is left alone.
  The first version of the classifier keyed on `section.component` and would have
  corrupted table blocks and title-and-text blocks: 74 of its 98 findings sat in
  sections with no `component` at all, and those were not one kind of thing. The
  `karl` note names the Karl block a section maps to, so it is the authority. The
  full history lives in `build_scripts/audit-card-inheritance.js`'s header rather
  than being re-derived here.
- **`js/core/card-inheritance.js` is dual-exported like `js/review/review-merge.js`, for the
  same reason.** `js/mockup/page-render.js` reads it off `window.cardInheritance` and
  `build_scripts/audit-card-inheritance.js` `require`s it, so the browser
  renderer and the Node audit share one classifier and cannot come to disagree
  about what inherits. A second copy of those regexes would let the mockup show
  one thing while the audit asserted another, invisibly, until a reviewer
  approved copy that cannot ship.
- **`bun run audit-cards` is a report, not a CI gate**, and exits 0 even with
  findings. A title mismatch is safe to sync mechanically; a description is a
  content judgement per card, and the right fix is sometimes to the destination
  page rather than to the card.
- **An external-URL entry inside an inheriting subsection keeps its own text,
  and that was measured rather than assumed.** There is no destination page to
  inherit from, so for a day this was an open question the audit reported and
  refused to assert on. It was settled on 2026-08-09 by a census of all 332
  `departments--*` pages in `sf.gov/sitemap.xml`: 333 of the 363 entries whose
  `href` leaves sf.gov render a description of their own. An external entry
  therefore has a description field, authored on the entry, and the renderer
  printing `card.text` for one is correct. Two details of that census are
  load-bearing — `api.sf.gov`/`media.api.sf.gov` were counted separately,
  because those are Document Picker uploads reading their text off the Document
  object rather than external links; and each anchor was matched to its own
  closing `</a>` before its description was read, since attributing a
  neighbour's description to an entry is how a sweep like this confirms whatever
  it set out to find. External entries in a `title-only` section are the
  opposite case and needed their own evidence: that component renders no
  description for any entry, which is a fact about the component rather than
  about the destination, so those report as dead text and have been deleted.

### Core module split (formerly one `app.js`)

The old monolithic `app.js` was split into focused modules — **do not re-monolith
them.** Those modules, plus every review/UX and optional-feature layer, now live
in nine feature folders under `js/` rather than one flat directory:

| Folder          | Owns                                                                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `js/core/`      | Bootstrap, shared state and the cross-cutting vocabulary: `utils.js`, `state.js`, `app.js`, `page-data.js`, `page-registry*.js`, `card-inheritance.js`, `third-party-globals.js`                                                                                                                                         |
| `js/mockup/`    | Renders `#mockPage` from page data: `page-render.js`, `karl-tag-meta.js`, `karl-category.js`, `inline-link-target.js`, `mockup-image-export.js`                                                                                                                                                                          |
| `js/review/`    | The review/UX layers on top of the core: `review-queue*.js`, `review-insights*.js`, `review-ops*.js`, `ux-improvements*.js`, `dashboard-guidance.js`, `editor-panel.js`, `keyboard-shortcuts.js`, `manager-review-export.js`, `review-merge.js`, `review-state-store.js`, `review-state-validation.js`, `ui-controls.js` |
| `js/editing/`   | Click-to-edit inline content editing on the rendered mockup: `inline-content-edit*.js`                                                                                                                                                                                                                                   |
| `js/ai/`        | The optional AI assist and AI rewrite features, invisible unless `/api/ai/*` is configured: `ai-assist*.js`, `ai-rewrite*.js`                                                                                                                                                                                            |
| `js/sync/`      | The optional review-state sync client: `review-state-sync.js`                                                                                                                                                                                                                                                            |
| `js/karl/`      | Karl guide panels and the Karl transcript export: `karl-guide*.js`, `karl-blocks.js`, `karl-transcript*.js`                                                                                                                                                                                                              |
| `js/standards/` | Content-standards scoring: `reading-level.js`, `plain-language.js`                                                                                                                                                                                                                                                       |
| `js/react/`     | The React 19 + MUI islands mounted inside `#reviewWorkspace`: `mount.js`, `theme.js`, `checks-panel.jsx`                                                                                                                                                                                                                 |

`js/main.js` is the one file that stays directly under `js/` — it is the root of
the module graph, imported by nothing, so it has no folder of its own to belong
to.

- **`js/core/utils.js`** — 849 lines publishing 36 entries on `window.utils`, also
  exported as bare top-level functions. Loads first. Beyond the obvious
  (`escapeHtml`, `today`, `debounce`, CSV parse/serialize/download, DOM
  get/set) it owns three things worth knowing by name: **`safeUrl`/`urlProbe`**,
  the scheme guard the security section below is about; the **decision
  vocabulary** (`DECISIONS` and everything derived from it), which is the
  canonical list the rest of the tool must not restate; and
  `buildReviewRecord`/`REVIEW_RECORD_FIELDS`, the persisted record shape.
  **Add new cross-cutting helpers here rather than duplicating logic** — but
  note the module has drifted toward a grab-bag, and
  `isWorkspacePanelOpen`/`mountWorkspacePanelIfOpen` are a layer inversion
  living here: the bottom-most module reaching up into the workspace DOM.
- **`js/core/state.js`** — core state: `DATA`/`ORIGINAL_DATA` (a deep clone for
  field-reset), `pageData`, `pageOrder`, `currentPageKey`.
- **`js/review/ui-controls.js`** — toasts, sidebar collapse/scroll persistence, the
  page-picker `<select>`, review checklist.
- **`js/review/editor-panel.js`** — SEO/editor panel: input↔page sync, dirty-state
  indicators, search-result preview, per-field reset.
- **`js/mockup/page-render.js`** — turns `pages/*.js` objects into `#mockPage` HTML,
  including `karlTag()` for Karl CMS placement annotations.
- **A Karl tag carries two axes, and only one of them is safe to rename.**
  `kind` (`meta`/`body`/`placement`/`editor`) is what Karl field resolution
  reads: nearly half the `karlTag()` call sites in `js/mockup/page-render.js`
  pass a bare
  kind literal with no `context.role` at all, and `guideForContext()` falls back
  to the kind when no role is given — so for those call sites the kind IS the
  role, and renaming one silently changes which Karl field the guide panel
  claims to have measured. `data-category` — derived by
  `js/mockup/karl-category.js` from `kind`, `context.role`, `context.linkShape`
  and the inheritance fact — carries **colour only**. Nothing resolves a field
  through it, so a category may be renamed or re-coloured freely. Colour lives on
  `[data-category]` in `css/ux-improvements.css` and must never move back onto
  `[data-kind]`; the kind survives as the word printed inside `.karl-tag-kind`,
  which is what keeps colour from being the only encoding.
- **`js/core/page-registry-data.js`** — pure validation for a page a reviewer
  authored in the browser, plus `applyRegistryToData()`, the only function that
  mutates `order`/`pages` for the add/delete feature. Dual-exported and
  import-free; it is evaluated far earlier than the other dual-export modules
  (through `js/core/page-registry.js`, before `js/core/state.js`), so unlike
  `js/editing/inline-content-edit-data.js` it must not resolve anything off `window` at
  module scope — `js/core/utils.js` is not guaranteed to have run yet.
- **`js/core/page-registry.js`** — applies that registry onto `window.HHVC_DATA` and
  publishes `window.pageRegistry`. Must run before `js/core/state.js`'s
  `ORIGINAL_DATA` clone; see "Adding and deleting pages" below.
- **`js/core/card-inheritance.js`** — the shared classifier deciding whether a
  section's cards publish the destination page's title and summary, its title
  alone, or their own authored words. Imports nothing and reads no global, so it
  has no load-order dependency of its own. Dual-exported
  (`window.cardInheritance` plus `module.exports`) exactly like
  `js/review/review-merge.js`, and for the same reason — see "Card descriptions are
  inherited, not printed" above: the browser renderer and the Node audit must
  share one classifier rather than two copies that can silently drift apart.
- **`js/core/app.js`** — bootstraps DOM event listeners (`init()`) and renders the
  first page (`pestsTopic`).
- **`js/review/manager-review-export.js`** — manager review CSV/JSON snapshot,
  published on `window.ReviewExport` for the consolidated export control. It no
  longer wraps `renderPage`: that decorator existed only to refresh a sidebar
  label that has been cut.
- **`js/standards/reading-level.js`** — Flesch-Kincaid grade for body copy, behind
  `window.readingLevel`, backed by `text-readability` (a runtime dependency;
  40 kB raw / 17.9 kB gzip in the app chunk). **There used to be two
  implementations of this and now there is one.** This file carried a
  hand-rolled formula from the no-build-step era, and `build_scripts/reading-level.js`
  wrapped the library for Node — but only the Node copy had tests and only this
  one shipped, which is how they drifted 1.14 grades apart on average across
  all 29 pages the repo held then, without a red test anywhere. The drift ran toward "easier than
  it is" in aggregate, so nine pages reported hitting a reading target they
  miss — a check biased in exactly the direction that makes it useless. The
  Node copy is deleted and `tests/reading-level.test.js` imports this one. Do
  not reintroduce a second copy to avoid the dependency: the gap was
  rule-based syllable counting, which no regex approximates closely enough to
  matter.

### Review/UX layers are additive, on top of the core

`js/review/ux-improvements.js`, `js/review/review-queue.js`, `js/review/dashboard-guidance.js`,
and `js/review/keyboard-shortcuts.js` are self-contained
IIFEs that read `window.HHVC_DATA` and `localStorage`. Some write edited
title/summary/CTA/SEO fields back onto the **in-memory** `pageData` objects when
restoring saved edits — but **must never write back to the `pages/*.js` source
files or publish content.** They are review aids only, not publishing tools.

`js/review/ux-improvements.js` and `js/review/review-queue.js` are
thin orchestrators (event wiring + `init()` + public API) over sibling files that
do the work, each attaching functions to an internal `window.<Namespace>` object
(implementation detail — never referenced from `pages/*.js`):

- **`window.ReviewUx`** ← `js/review/review-state-store.js` (shared `window.reviewState`
  read/write/update), `js/review/ux-improvements-state-sync.js`,
  `js/review/ux-improvements-workspace.js`, `js/review/ux-improvements-export.js`.
  `js/review/review-merge.js` (`window.reviewMerge`) and `js/sync/review-state-sync.js`
  (`window.reviewStateSync`) sit alongside these as their own small globals —
  not under `window.ReviewUx` — since `js/review/review-merge.js` is also imported
  directly by `server.ts` (no DOM dependency) and needs no browser-only
  namespace.
- **`window.ReviewQueueInternal`** ← `js/review/review-queue-state.js`,
  `js/review/review-queue-rows.js`, `js/review/review-queue-render.js`, and
  `js/review/review-queue-import.js` (CSV import — kept isolated as the
  highest-regression-risk area; see [Local persistence](#local-persistence)).
- **`window.ReviewInsights`** (`js/review/review-insights.js`) ←
  `js/review/review-insights-data.js`, which attaches `.data`. The Overview cards;
  `js/review/review-queue-render.js` calls `window.ReviewInsights.render()` at the end
  of its own render, optional-chained.
- **`window.ReviewOps`** (`js/review/review-ops.js`) ← `js/review/review-ops-data.js`, which
  attaches `.data`. The stored-review-data panel, a collapsed section in Help.
- **`window.MockupImageExport`** (`js/mockup/mockup-image-export.js`) — PNG export of
  the mockups, standing on its own.

- **Three lazily-mounted panels publish a mount hook rather than rendering at
  init:** `window.__mountAiAssistOnTabOpen`, `window.__mountReviewOpsOnTabOpen`
  and `window.__mountPageRegistryOnTabOpen`.
  All three are collapsed `<details>` at the end of the Help panel now rather
  than tabs of their own, so `setWorkspaceTab` calls **all three** when Help
  opens — a
  reviewer expanding one must never find an empty box. Each panel ALSO catches
  an already-open tab at its own `init()` via `mountWorkspacePanelIfOpen('help')`
  in `js/core/utils.js` — `js/review/ux-improvements.js` initializes earlier and restores a
  persisted `workspace_tab` before these hooks exist, so without the catch-up a
  reviewer who left Help open came back to an empty panel.

- **AI assist breaks that naming pattern — mind the case.** `window.AiAssist` is
  the **internal** namespace (`js/ai/ai-assist-client.js` attaches `.client`, the
  browser half of the optional `/api/ai/*` routes and a no-op unless configured;
  `js/ai/ai-assist-render.js` attaches `.render`). `js/ai/ai-assist.js` consumes both,
  owns the request lifecycle and cancel, and publishes its public API on the
  separate lowercase **`window.aiAssist`** (`ensureRendered`,
  `refreshCapabilities`, `getCurrentPage`, `captureForm`). `window.AiAssist.ensureRendered`
  does not exist.

The workspace tab strip is `['overview', 'checks', 'help']`, numbered left to
right by the `1`–`3` shortcuts. It carried six until a UX review cut three:
**Sitemap** was removed outright (a fourth way to navigate the page set,
drawing a hierarchy one level deep), and **AI assist** and **Tool status** became
collapsed `<details>` at the end of Help — both depend on `server.ts`, which the
static Netlify deploy live at the time had no runtime for, so on the build
managers actually opened they were two permanently-empty panels holding two of
six slots. Railway runs `server.ts`, so they are no longer structurally empty —
but each still reports nothing until its own optional backend is configured,
which is why the cut stands. Help stays last, so
it is the digit that moves whenever the strip changes; `WORKSPACE_TABS`
(`js/review/ux-improvements-workspace.js`), the tab markup in `index.html` and the
`1`–`3` cases in `js/review/keyboard-shortcuts.js` must change together. The two
surviving lazy panels **also catch an already-open Help tab at their own
`init()`** — `js/review/ux-improvements.js` initializes earlier and restores a
persisted `workspace_tab` before those hooks exist, so without the catch-up a
restored tab painted empty until the reviewer switched away and back.
Relatedly, `hhvc:shortcuts-ready` and
`window.reviewKeyboardShortcuts.ready` are set **from `init()`, after** the
`keydown` listener is attached; firing at module scope announced a capability
that did not exist yet.

### The workspace is docked, not stacked

`#reviewWorkspace` is a **third grid column in `.app`**, sticky to the viewport,
not the last child of `.canvas`. It used to be the latter, and the numbers are
the argument: the mockup runs about 8,766px, so the panel began around y=9,413
in a 10,348px document — more than nine screenfuls down. A reviewer could never
see the page and the instruments judging it at once, which was sharpest on
**Page checks**, a panel that scores _the page currently in the mockup_ and
rendered that score nine screens away from it.

Most of the redundancy this layout accumulated followed from that: the same fact
had to be repeated wherever the reviewer might be looking. Co-visibility is what
makes one copy enough, so resist re-adding a second printing of anything.

- **`.app.workspace-docked` is what grows the third column**, toggled alongside
  the panel's `hidden` attribute. `applyWorkspaceVisibility()` in
  `js/review/ux-improvements-workspace.js` is the single place that does both, plus the
  toggle button's label — the first-run onboarding path used to set `hidden`
  inline and missed the class, so a first-run reviewer got an open panel the
  grid had made no room for.
- **`.review-workspace[hidden] { display: none }` is load-bearing.** The rule
  above it sets `display: flex`, and a class selector outranks the UA
  stylesheet's `[hidden]` rule — without the pairing, "Hide workspace" and the
  `w` shortcut both appeared to do nothing.
- **Below 1700px the panel returns under the canvas, in `grid-column: 2`** —
  not `1 / -1`. Spanning both columns puts it beneath the sticky, full-height
  sidebar, which then slides over the queue's left edge as you scroll. Axe
  caught that before a human did (57 queue cells reported as "partially obscured
  by another element"); it is not visible in a screenshot taken at scroll 0.
- **The breakpoint is 1700px because that is where three columns actually
  fit**, and it was 1400px for a while, which is not. `.browser-shell` will not
  shrink past its min-content floor — re-measured at 765px on 2026-08-15, down
  from 780px before the SFDS type and spacing work — so it ends at a fixed
  x=1155 (370 sidebar + 20 canvas padding + 765) however narrow its column
  gets, while the panel starts at `100vw - 30vw`. Those cross at 1155/0.7 =
  1650px: every width from 1401px to there docked the panel _on top of_ the
  mockup — 147px of overlap at 1440, 80px at 1536, 35px at 1600. **1700 stayed
  after that re-measurement rather than moving down onto 1650**, because it was
  already a round-up over the old 1671 crossing and the new floor widens that
  margin instead of eating it; 1650–1700 is a band no real display reports, and
  the margin is what covers browser zoom and the widths the 40px test sweep
  never visits. Do not lower it without re-measuring both numbers — the
  crossing is now asserted from the live layout in
  `tests/e2e/workspace-panels.spec.js`, so a shell that grows past its floor
  fails there rather than shipping. The cost is
  that a 14-inch laptop (1512 CSS px) now stacks rather than docks; squeezing
  the mockup instead is rejected on purpose, since it would misrepresent the
  page under review.
- **Any new layout assertion should sweep a range of widths, not pick one.**
  The overlap survived because the only two widths under test sat either side
  of it: `workspace-panels.spec.js` set 1800 to prove docking, and every other
  spec ran at Playwright's 1280 default.

### What the UX review removed, and why not to re-add it

- **The Karl-tag legend above the mockup.** A toggle, a four-row colour key, an
  explanatory sentence and a "What are Karl tags?" disclosure occupied ~495px —
  half a screen — between the toolbar and the SF.gov header, on every page and
  every load. The key decoded something that was never encoded in colour alone:
  each tag already reads `METADATA`, `BODY`, `PLACEMENT` or `EDITOR ONLY` in
  words. The switch moved to `.canvas-toolbar`; the legend renders once, in Help.
- **Three of four Overview KPI tiles.** "Visible" restated the "N of 19" printed
  directly above it. "Blocked" showed `stats.blocked`, which counts Blocked
  **plus** Revise and resubmit — so it read 5 while the Blocked filter chip forty
  pixels away read 2. Both numbers were right and the label was not, and a panel
  that visibly disagrees with itself in its first two rows spends the
  credibility the rest of it needs. The decision tally belongs to the chips,
  which count and filter with one control.
- **The page's name, printed four times.** The sidebar picker, a "Current page:"
  label under it, a "Viewing: …" badge in the toolbar, and the sticky bar. The
  middle two are gone — and with the label went the only reason
  `js/review/manager-review-export.js` wrapped `renderPage` at all, so that decorator
  went too.
- **The decision `<select>`.** It sat directly above five chips writing the same
  field. `#reviewDecision` survives as an `<input type="hidden">` because it is
  the field every persistence path reads through `getValue`/`setValue` and whose
  `change` event autosave, the history-round detection and the sticky bar all
  listen for; the chips carry the visible and accessible semantics.
- **Six of nine export/import controls.** Five ways to get review data out, in
  two formats, split across the sidebar and the Overview panel, with nothing on
  screen distinguishing "Export current review JSON" from "Download backup
  (JSON)" from "Export saved local reviews CSV". There is now one **Export
  reviews** button with a scope `<select>` (`runExport()` dispatches) and one
  **Import reviews** button whose file input takes either format
  (`importReviewFile()` routes by extension). Fewer doors into the merge path is
  a safety property here, not only tidiness — see [Local persistence](#local-persistence).

### Checks that cannot fail are not scored

`getRuleResultsFor()` marks **Page type**, **Audience** and **Reading target**
`scored: false`. All three are required by `build_scripts/schema.js` and
enforced by `bun run validate` in CI, so no page that can ship will ever fail
them: scoring them handed every page three free passes, lifting every ratio by a
constant and burying the rules that do fail under a wall of permanent green.
`window.reviewChecks.scoredRules()` is the filter, and both the Checks panel and
the queue's `checksPassed`/`checksTotal` go through it. They still render, under
a "Page facts" subheading, and the scored list orders **failures first**.

### Content-standards scoring

`js/standards/plain-language.js` encodes written standards, not preferences. Each check
carries `severity` plus a `source`/`section` pair and a ready-to-render
`citation`. `severity: 'error'` mandates join the scored rule list behind the
"checks passed" ratio and render their citation on the Checks tab;
`severity: 'warning'` findings are advisory, run to ~155 across the 34 pages,
and render separately so they cannot swamp the ratio. A scored rule must always
be pushed, pass or fail — dropping one shrinks the denominator and flatters the
thinnest pages. `source` exists because not every rule comes from the manual:
`house-style` and `list-length` cite the vendored `docs/source/sfgov-style/`
snapshot, and `button-length` cites manual §6.3 (Karl Button component), not
§7.8. Requiring a bare §7.x number is what previously forced all three into
miscitations. Like `js/review/review-merge.js` the module is dual-export
(`window.plainLanguage` + `module.exports`, no DOM dependency).

### URL schemes are validated, not just escaped

`escapeHtml` does not neutralize a scheme, so every structured `href` in
`js/mockup/page-render.js` runs through `safeUrl()` from `js/core/utils.js` — with one
exception worth knowing about: `formatMarkdown()` (`js/mockup/page-render.js:51`)
gates inline `[label](target)` links on a bare `/^https?:\/\//` test instead.
That is not a hole today, for two reasons that both have to hold: `escapeHtml`
runs over the whole string first, so the attribute cannot be broken out of,
and the regex admits only `http(s)`, which `safeUrl` would allow anyway. It is
still the one `href` that would not follow `safeUrl` if the scheme rules
changed. It is a
**scheme** guard, not a URL allowlist: `http`, `https`, `mailto`, `tel` and
**anything with no scheme at all** pass unchanged — root-relative
(`/forms/…`), document-relative (`help/foo`, `../help`), and bare fragment or
query targets (`#top`, `?q=1`). What it rewrites to the inert `#` is a
recognized-but-unsafe scheme (`javascript:`, `data:`, `vbscript:`) or
protocol-relative `//host`, which reads as relative but leaves the origin. It
strips control characters from the string it _tests_ (browsers resolve
`java\tscript:` as `javascript:`) but **trims whitespace from the value it
returns**. Since `findUnsafeUrls()` decides by comparing `safeUrl(value)`
against the original, a whitespace-padded but otherwise safe URL is reported as
an unsafe scheme — a false positive, not intended behaviour. No page carries
one today.
`findUnsafeUrls()` in `build_scripts/data-checks.js` enforces the same rule in
`bun run validate` and in the AI output validator, importing `safeUrl` rather
than restating it so renderer and validator cannot drift. That import crosses
the CJS/ESM boundary — CJS `require()`ing ESM, the direction Bun 1.3.14 dropped
for `build_scripts/storage.js`. **This one is not the same case, and the
difference was measured rather than assumed** (2026-08-15, Bun 1.3.14): Bun
rejects `require()` only of an ASYNC module, and `js/core/utils.js` has no top-level
await and imports nothing, so it stays synchronously evaluable and the crossing
works. The boundary is narrower still — `await Promise.resolve()` is already
settled and requires fine, while `await new Promise((r) => setTimeout(r, 0))`
and `await import('node:path')` both throw. So the hazard is one _deferring_
top-level await away, and it would surface as `bun run validate` dying with a
TypeError naming neither validate nor the page data.
`tests/data-validation.test.js` guards it in a **subprocess**, which is
load-bearing: two in-process versions were written first and both passed
against a deliberately broken `js/core/utils.js`, because a sibling test file that
ESM-imports it leaves it cached for any later `require()`. **The fix if that
guard fails is to remove the await, not to restructure `safeUrl`** — it is the
XSS scheme guard, and on the BROWSER side every dual-export module in `js/`
is read off `window` rather than named-imported (Node `require`s them
directly, which is the half that works), so extracting `safeUrl` would push
`js/mockup/page-render.js` onto window indirection to solve a problem that does not
exist.
Separately, **CI never exercises that crossing under Node**:
every path that loads `data-checks.js` runs under Bun (`bun run validate`, and
`build:railway`, which invokes `bun build_scripts/validate.js`). CI does run
Node — `build:railway` ends in `node build_scripts/copy-workshop-form.js` — but
that script never touches `data-checks.js`, so the `require(esm)` path is
uncovered. That path needs
`require(esm)` enabled — check `process.features.require_module` rather than a
version number; it is opt-out by default on current Node 22 but was flag-gated
in early 22.x.

### Overview insight cards (`js/review/review-insights*.js`)

Two compact cards above the review queue table — review activity over time (a
chart) and the pages whose automated checks are failing (a ranked list). They
live on the **Overview tab rather than a workspace tab of their own**: a tab is
a scarce slot bound to a number key.

There were three, and the two that were cut are worth not re-adding:

- **Decision mix** was a stacked bar of the five decision counts. The filter
  chips directly above it already print those counts _and_ filter by them, and
  the chart's own legend reprinted them a third time, all within about 200
  vertical pixels. A chart whose exact values are already on screen twice is a
  restatement rather than an encoding.
- **Checks needing attention** was a horizontal bar chart. On real data every
  bar landed between 86% and 95% — one colour, eight near-identical lengths —
  while the axis labels truncated at ~18 characters, and the polarity read
  backwards (a bar at 95% under a heading about what needs attention). The
  ranking was always the value, so it ships as a ranked list naming the page and
  the count of failing rules, and needs no parallel screen-reader table because
  it is visible content rather than an aria-hidden graphic.

That leaves **ECharts drawing exactly one line chart**. Still worth deferring
rather than inlining, but a thin justification for a ~170 KB gzip chunk — a
hand-drawn SVG line would remove the dependency outright. That is a build call,
not a UX one, and was left alone.

- **`js/review/review-insights-data.js`** — pure data shaping, dual
  `window`/`module.exports` like `js/review/review-merge.js`, so
  `tests/review-insights-data.test.js` can `require` it with no browser.
- **`js/review/review-insights.js`** — orchestrator: card markup, the hidden data
  table, the ranked list, redraw gating.
- **`js/review/review-insights-charts.js`** — the only module importing ECharts.

**ECharts is dynamically imported, and that is load-bearing.** It is ~530 KB
raw / ~180 KB gzip, more than the whole rest of the bundle. The dynamic import
makes Vite emit it as its own chunk, keeping the initial download at ~114 KB
gzip. The headings and data tables are built **synchronously, before the import
is requested**, so the numbers are present even if the chunk never loads.

- **The chart host is re-parented, never rebuilt** — the Overview panel replaces
  its whole `innerHTML` per keystroke. `insightsSignature()` gates redraws and a
  generation counter stops a slow async draw overwriting newer numbers.
- **Charts describe the whole site, never the filtered view.**
- **Decision fills use `--viz-decision-*`, not the `--status-*-border` chip
  tokens** — as large fills the chip borders put Approved and Needs review at
  ΔE 8.4 under normal vision against a floor of 15. Dark mode is a separately
  chosen set, not a lightened copy. Re-validate rather than eyeball.
- **Colour is never the only encoding**: visible legend with counts, every chart
  `aria-hidden` beside an `.hhvc-sr-only` table, and the checks chart states its
  own top-8 cap while the table carries every page.

### Karl transcript export (`js/karl/karl-blocks.js`, `js/karl/karl-transcript.js`)

A paste-ready, per-page instruction listing what an editor types into Karl,
field by field, in the order Karl's own form presents. `bun run export:karl`
writes one markdown file per page into `review/karl-transcripts/` (gitignored,
regenerate rather than edit); a collapsed section at the end of the **Help** tab
renders the same transcript for the open page with this browser's edits applied.
**A human performs every keystroke** — no API writes, no credentials, no
publishing path — so the standing rule that a review layer never writes back to
`pages/*.js` and that an export is never publication approval survives intact.
A transcript changes what an export contains, not what it authorizes.

- **`js/karl/karl-blocks.js` is transcribed from `docs/karl-export-field-map.md`, not
  parsed from it.** Half the mapping lives in prose footnotes under the tables —
  a Callout has no title field, the cost description caps at 120 characters,
  bullets fold into the Text block's rich text — and a parser reading only the
  tables loses exactly those and reports success. `tests/karl-blocks.test.js`
  parses the document instead, so drift goes red in CI without the runtime
  depending on the prose staying machine-readable. Every row of every per-type
  table is transcribed, including the rows with no mockup source: `primary_agency`
  is required on seven of the eight types and this tool has no field for it
  (`U6`), so the transcript has to say so rather than leave a hole the editor
  discovers when Karl refuses to save.
- **A panel's `source` is a tagged union, not a dotted path.** The field map's
  Mockup source column is a PREDICATE on six of the eight types (`section` with
  `component: 'supporting'`, `component: 'services'` sections, `section with
cards[]`) and a path only on Transaction's scalars, so a path resolver would
  cover one type and leave the rest silently empty.
- **Card inheritance decides TYPE versus CHOOSE**, through the one
  `js/core/card-inheritance.js` classifier, passed in rather than re-derived. An
  `inherits` or `title-only` card is a picker, so the transcript says _choose
  page X_ and never _type this description_ — emitting a description for a
  picker is the exact defect that classifier exists to prevent, and here it
  would become an instruction a human executes. A section the classifier returns
  `unknown` for is FLAG, never a guessed TYPE: guessing TYPE reintroduces that
  defect and guessing CHOOSE silently drops authored copy.
- **Two panels can match one section, and the transcript emits each half once.**
  Several panels carry two sources that overlap — Information's `related`
  matches both `component: 'related'` and any `title-only` card section, and a
  Related panel is usually both — so matches are unioned and DEDUPED BY SECTION
  INDEX per panel, first source winning. Where two DIFFERENT panels legitimately
  share a section, a `source.emit` scope splits it: a Resource Collection
  section carrying `paragraphs[]` and `cards[]` sends its prose to
  `introductory_text` and its links to `body`, because the first is a
  Title-and-text block with no chooser at all. Neither existing gate could see
  this — `consumed` is a Set, so a double emission is invisible to the unmapped
  sweep, and both ratchets are about UNDER-coverage — so
  `tests/data-validation.test.js` asserts the other half against the real
  corpus: no section is emitted twice into the same scope.
- **A plain Transaction body section reaching `custom_section` is an INFERRED
  mapping and prints as one.** Transaction has no generic body stream and
  `custom_section` is its only repeatable Title-and-text panel, but the field map
  claims that panel only for `supporting`/`flat` sections. Nineteen sections
  depend on it; the alternative was exporting a fifth of the heaviest type's
  body copy as "no Karl destination".
- **`findUnmappedSections` is a gate, not a report** — unlike `bun run
audit-cards`, because "there is nowhere in the CMS for this to go" is a
  structural fact about the content rather than a per-card content judgement.
  Its exemptions in `karl-blocks.js`'s `UNRESOLVED` table are SHAPE rules, never
  page keys or paths: an allowlist would let a newly authored section inherit an
  old exemption just by landing at the same index, which is the case the ratchet
  exists to catch. Closing a register entry upstream means deleting its rule, and
  every section it covered fails until it is mapped. It found three gaps nobody
  had recorded, now open as `U21`/`U22`/`U23`.
- **Approval is per page, not per field.** The review record carries `decision`
  and no field-level approval, so a not-Approved page is marked in the header
  AND on every panel rather than exported as though it were signed off.
- **The CLI reads no review state and says so.** That lives in the browser's
  `localStorage`, so every CLI transcript is headed _no review recorded_; the
  Help-tab panel is the path that carries a reviewer's edits.

### Queue undo (`js/review/review-queue-undo.js`)

One step of undo for row and bulk decision actions. `applyQueueAction` in
`js/review/review-queue-rows.js` is the single funnel every such action goes through,
so it is the only place a snapshot is recorded.

- **The undo is a new round, not a deletion.** `history[]` is append-only —
  `mergeReviewRecord` is the only thing that ever constructs an entry, and it
  only ever appends — so undoing writes the previous content back as another
  recorded round. The trail reads "set to Approved, then reverted", which is
  what happened. Removing the entry would let a reviewer quietly erase a
  decision from the record.
- **A page edited since the action is skipped, not rolled back.** Each snapshot
  entry stores the `updated_at` its own write produced; if the stored record no
  longer matches, something else has touched the page (sidebar, import, sync
  pull) and restoring the pre-action content would discard newer work. The
  toast reports the skipped count rather than claiming a clean undo.
- **One level deep, and consumed on use.** A stack would imply an undo history
  the review state cannot reconstruct, since every undo is itself a
  forward-only write. The button also leaves the bulk bar once pressed, so a
  second press cannot reverse a different set of pages than its label named.
- It lives in the bulk bar rather than in the action toast, because toasts
  self-dismiss after 4s — far too short to notice a wrong bulk action and
  reverse it. Keyboard shortcut `z`.

### Inline content editing (`js/editing/inline-content-edit*.js`)

Click-to-edit directly on the rendered mockup — every text field a reviewer
can see except cards: the title, summary and primary CTA, a section heading,
paragraph, bullet, table cell or callout, a step's title, text, bullets and
callout, and the What-to-know, Spotlight and Contact blocks — with the mockup
re-rendering immediately and the edit persisting through the same
browser-first `localStorage` review-state model every other field in this
tool uses. `pages/*.js` is never touched; this is a review aid, same as
every other review/UX layer. Three files, mirroring the AI-assist split:
`js/editing/inline-content-edit-render.js` (widget markup — inputs, textareas,
add/remove/reset controls, the Edited badge), `js/editing/inline-content-edit-data.js`
(pure `section_edits` diff/reapply, no DOM, dual-exported like
`js/review/review-merge.js`), and `js/editing/inline-content-edit.js` (the orchestrator —
delegated click handling, the open/commit/cancel widget lifecycle, and
wiring into the existing autosave path).

- **Scope is one list, in one place: `EDITABLE_FIELD_SHAPES` in
  `js/editing/inline-content-edit-data.js`.** It covers a page's title, summary and
  primary CTA; a section's heading, paragraphs, bullets, table, callout and
  `top-facts` facts; a step's title, text, bullets and callout; and the
  page-level `whatToKnow`, `spotlight` and `contact` blocks. Each entry
  declares the value shape its stored `section_edits` entry takes — `string`,
  `textArray`, `factsArray`, `stringArray` or `table` — and `tests/inline-content-edit-data.test.js` asserts the whole list
  by value, so widening scope is a deliberate edit to a list rather than a
  regex loosened in passing. Add/remove is still supported on exactly two
  fields — section `paragraphs` and `bullets` — and only of individual items,
  never whole sections/cards/steps, and never reordering.
- **A field stamped `data-rewrite-field` but absent from that list is the worst
  state to be in, and it was live.** `js/mockup/page-render.js` has stamped
  `sections.N.steps.M.text.K` since the AI-rewrite work, while
  `computeSectionEdits` only ever diffed `heading`/`paragraphs`/`bullets` — so
  a step paragraph opened an editor, accepted the edit, re-rendered with it,
  and lost it on the next load, with nothing erroring and no test failing.
  Whenever a renderer starts stamping a new path, the same path has to enter
  `EDITABLE_FIELD_SHAPES`, or the affordance is a promise the storage layer
  does not keep.
- **Two kinds exist only because of how their renderer prints them.** A
  `stringArray` item (a contact phone number) and a `table` cell are escaped
  and printed directly, so the tagged
  `{text, unverified, unverifiedReason}` object every body-copy item commits
  would render as the literal "[object Object]" there. Conversely
  `spotlight.paragraphs` renders through `paragraphList()`, so it takes the
  tagged form and shows the Unverified pill like any other body copy — even
  though `build_scripts/schema.js` types the AUTHORED field as `string[]`,
  which constrains `pages/*.js`, not a reviewer's stored edit.
- **A committed item is merged into what was there, never substituted for
  it.** A `whatToKnow` entry is `{label, text}`, and `renderWhatToKnow()`
  prints that label as the entry's own H3 subheading. Writing the tagged object
  wholesale deleted the label — the heading vanished from the mockup the moment
  a reviewer edited the paragraph under it. `writeScalarValue` spreads the
  existing object, and it is now the ONLY write path: `EditorSession.commit()`
  used to call `setByPath` directly for item field types, which is exactly how
  it bypassed the merge.
- **Editable only where there is a field to write back to.**
  `resolveWhatToKnow()`/`resolveContact()` synthesize a default box for a
  Transaction or Information page that authored none, and that copy lives in
  the renderer rather than on the page object — so those two renderers stamp
  their paths only when the data really came from `page.whatToKnow`/
  `page.contact`. An edit to a synthesized box would address a parent that does
  not exist, `setByPath` would find nothing to write into, and the reviewer's
  change would vanish on the next load.
- **Three markup details are load-bearing, because `EditorSession.open()`
  mounts by replacing its target with a `<div>` holder.** A table cell's path
  sits on a `<span>` inside the `<td>`, never on the `<td>` (replacing the cell
  tears the row apart); contact entries render one `<p>` each rather than one
  `<p>` of `<br>`-separated values (a `<div>` inside a `<p>` is invalid, and an
  entry needs its own element to carry its own path); and a callout's body is
  wrapped in a `<span>` inside the `<aside>` rather than promoted to a `<p>`,
  which would add block spacing the callout never had.
- **`markdownText` is the field type that splits "commits a plain string" from
  "carries markdown".** A callout body and a table cell are bare strings in the
  schema but go through `formatMarkdown()` on the page, so editing them as
  plain text would show the reviewer raw `[label](target)` source and drop the
  link tool from the toolbar; editing them as items would commit the tagged
  object their renderers cannot print.
- **Card descriptions carry no `data-rewrite-field`, and cards' absence from
  that scope list is load-bearing rather than incidental — it must stay true.**
  An inheriting card's description IS the destination page's `summary` (see
  "Card descriptions are inherited, not printed"), so the editable text lives on
  a different page entirely. An inline edit here would address the card's own
  `text` — the field that renders nowhere — and would appear to work, autosave,
  and then vanish on the next paint, because the paint reads the destination's
  summary. A `title-only` card has no description to edit at all. The summary a
  reviewer actually wants to change is already inline-editable where it lives,
  so keep cards out of scope; the missing attribute is the whole enforcement —
  do not "complete" the feature by adding it. The decision is restated at its
  site in `js/mockup/page-render.js`, immediately above `renderCards`.
- **Every renderer that builds its own heading has to stamp
  `data-rewrite-field` itself, and five of them silently did not.** Only
  `renderSection()` reads `__sectionIndex`, so any section shape rendered
  through a different function — `renderSpotlightSection()`,
  `renderTopFacts()`, `renderCustomSection()` (a `flat` Supporting section),
  `renderServiceGroup()` (a Services/Resources H3 sub-group) and
  `renderAccordionSection()` — produced a heading with no click-to-edit
  affordance at all. Nothing errored and no test failed: the section rendered
  correctly, it just quietly could not be edited, on Topic, Agency, Campaign
  and Transaction pages alike. That is the failure mode to watch for when
  adding a sixth heading renderer; `tests/page-render.test.js`'s
  `data-rewrite-field annotation` block now pins one case per renderer.
- **The accordion's toggle and heading are separate sibling elements, and
  that is a deliberate deviation from the standard ARIA accordion pattern.**
  The heading text used to sit inside the `<button data-accordion-toggle>`
  itself, which made it the one heading that could not simply be annotated in
  place: `EditorSession.open()` mounts the editor via
  `target.replaceWith(holder)` and that holder is a `<div>`, so annotating it
  there would have dropped a block-level Editor.js instance inside a native
  button (invalid content model, unreliable focus/caret) **and** handed one
  click to two listeners — the document-level toggle in `js/mockup/page-render.js`
  and the `#mockPage` editor handler, neither of which calls
  `stopPropagation()`. The panel would open while the heading flipped into an
  edit box. So a chevron button owns the toggle and a sibling `<h3>` owns the
  text. Two consequences worth keeping: the chevron is sized 44x44 in
  `css/styles.css` because it is now the only way to expand the panel (the old
  trigger spanned the whole row, so target size was never a question), and its
  accessible name is restated with `aria-label` since it has no text of its
  own — the old button took its name from the heading text it contained.
- **Addressing is reused, not reinvented.** `js/mockup/page-render.js` already
  emits `data-rewrite-field="sections.N.paragraphs.M"`-style dot-path
  attributes (added for the in-flight AI-rewrite-selection feature) via
  `paragraphList()`/`bulletList()`'s `pathPrefix` parameter, plus
  `data-rewrite-field="sections.N.heading"` on section `<h2>`s and
  `"title"`/`"summary"`/`"primaryCta"` on the hero's elements, both added by
  this feature. The path always uses each section's **original**
  `page.sections` index (`__sectionIndex`, stamped by `partitionSections()`),
  never its position in the reshuffled render layout — see the
  "Field addressing" section of
  `docs/superpowers/specs/2026-08-08-inline-content-editing-design.md` for
  why render-position addressing would silently target the wrong section.
  Every write goes through the existing guarded `getByPath`/`setByPath`
  (`js/core/utils.js`) — never a hand-rolled path walker — except title, summary,
  and CTA, which are page-level (not inside `sections[]`) and already have
  dedicated accessors (`getPrimaryCta`/`setPrimaryCta`, direct
  `page.title =`/`page.summary =`).
- **Array edits are always a whole-field replace, never a per-index
  patch.** Adding or removing one bullet writes the entire resulting array
  under `sections.N.bullets`, never a single index — a delete shifts every
  later index, so a per-item key would either go stale or need renumbering
  logic on every removal. This mirrors how `edited_title` has always been
  the whole new title, never a diff.
- **`edited_title`/`edited_summary`/`primary_cta` were unused fields before
  this feature, not new ones.** `REVIEW_RECORD_FIELDS` and the review-record
  schema already had all three slots, and
  `collectCurrentPageReviewState()`/`updateMockupTextFromSavedState()`
  (`js/review/ux-improvements-state-sync.js`) already wrote and reapplied them —
  there was simply no UI that ever changed `page.title`/`page.summary`/the
  CTA to give them a non-empty value. This feature is that UI; it added no
  new persistence code for these three fields, only the click-to-edit
  interaction that mutates the in-memory page object the existing autosave
  already reads from.
- **`section_edits` is new, and it's derived, not accumulated.** A flat map
  on the review record, `field path -> current full value` (e.g.
  `{"sections.2.bullets": [...]}`). `computeSectionEdits()`
  (`js/editing/inline-content-edit-data.js`) recomputes it from scratch on every
  autosave by diffing the live page object's `heading`/`paragraphs`/`bullets`
  against `window.ORIGINAL_DATA`, the same "read live state fresh every
  save" approach `edited_title` has always used — not an accumulated diff
  that a delete or a manual reset would have to separately reconcile. This is
  what makes "reset to original" correct by construction: once a field
  matches `ORIGINAL_DATA` again, the next `computeSectionEdits()` call simply
  omits its path from the map, with no deletion logic required anywhere.
- **Reapply reports rather than renders, and the caller owns the one
  follow-up paint.** `applyContentEditsToPageData()` — called once, from
  `applySavedPageState()` in `js/review/ux-improvements-state-sync.js`, alongside
  the pre-existing `updateMockupTextFromSavedState()` call — replays
  `section_edits` back onto the in-memory page object on every
  load/navigation/sync-pull/conflict-resolution path (all of which already
  funnel through that one function). It deliberately does NOT touch
  `edited_title`/`edited_summary`/`primary_cta` — those are
  `updateMockupTextFromSavedState()`'s job, and reapplying them twice would
  race two functions writing the same fields on every load. It also does not
  re-render: staying DOM-free is why it's dual-exported and Bun-importable
  with no browser, same as `js/review/review-merge.js`, so it returns a boolean —
  whether it actually wrote a path via `setByPath` — rather than reaching for
  `window.renderPage` itself. **That boolean exists because the obvious
  alternative (re-render unconditionally whenever reapply runs) is a live
  infinite loop, not a hypothetical one.** By the time `applySavedPageState` can
  run, `js/review/ux-improvements.js` has registered its `onAfterRender`
  subscriber, so a follow-up render dispatches that hook, which schedules its own
  deferred `applySavedPageState` call for the same page — which would see
  the same still-true "wrote something" signal and trigger a second render,
  forever (disabling the guard that prevents this produced 17 renders before
  a test's own teardown interrupted it). The fix is the boolean plus a
  `refreshInFlightForKey` re-entrancy guard in
  `js/review/ux-improvements-state-sync.js`: at most one follow-up render per
  reapply, and the guard clears at the top of the very next
  `applySavedPageState` call for that key rather than immediately after the
  synchronous `renderPage()` call returns, since the reapply it's guarding
  against happens asynchronously (a View Transition or `setTimeout(0)`). The
  original design spec's persistence section did not anticipate this render
  lag at all — it assumed reapplying the data was sufficient — so this
  mechanism is a real fix discovered during implementation, not a restatement
  of the design.
- **No history entry per edit, same rule as every other keystroke-level
  field.** Every commit — a scalar edit, an add, a remove, a reset — folds
  into the existing debounced autosave (`saveCurrentPageToLocalStorage`),
  never `mergeReviewRecord`. The mockup re-renders immediately regardless;
  only the _recorded review round_ stays untouched.
- **Edited-field visibility uses two different mechanisms, deliberately.**
  A manually edited paragraph or bullet is stored as
  `{text, unverified: true, unverifiedReason: 'Manually edited during
review'}` — the existing object form `normalizeTextItem()` already handles,
  rendering the existing Unverified pill with zero renderer changes. Title,
  summary, heading, and CTA have no such schema slot (they're plain strings),
  so they get a separate CSS-only "Edited" badge
  (`css/inline-content-edit.css`) instead, applied as post-render DOM
  decoration by comparing the live value against `window.ORIGINAL_DATA` —
  never threaded into `renderHero()`/`renderSection()` as a parameter, which
  would put a reviewer-only annotation inside the escaping-audited render
  functions the AI-assist preview path also depends on staying pure.
- **Clicking a link inside an editable field opens the editor, and never
  navigates.** A `[data-rewrite-field]` element can contain a real
  navigating `<a href>` — the hero CTA when it renders as a link rather than
  an internal-target `<button>`, and any inline citation link
  `formatMarkdown()` turns a `[label](https://...)` markdown reference into,
  directly inside the paragraph/bullet text it belongs to. Without a guard,
  a click on either kind of link both opened the field's editor (the
  delegated click bubbling to the ancestor `[data-rewrite-field]`) **and**
  navigated in a new tab at once. `handleMockPageClick()` calls
  `event.preventDefault()` whenever the click target is inside a
  navigating anchor, scoped to that condition rather than a blanket
  `preventDefault()` on every click (which could interfere with normal
  focus/selection once the editor widget itself is open) — editing takes
  priority over leaving the review tool while the reviewer is trying to
  edit the very field the link sits in.
- **Per-field "Reset to original" is new, not a mirror of an existing
  pattern.** The only prior precedent is `restorePageContentFromOriginal()`
  (`js/sync/review-state-sync.js`), and it's whole-page (title, summary, SEO
  fields, CTA all at once, via direct assignment) — there was no per-field
  reset anywhere in the tool before this feature. This feature's version is
  scoped to one field via `getByPath`(`ORIGINAL_DATA`)/`setByPath`, modeled
  on that function's shape but not calling it.
- **One-step undo on delete, mirroring `js/review/review-queue-undo.js`'s
  precedent** — not a confirm dialog, since that would interrupt the editing
  flow for what is usually an accidental click. Deleting a paragraph or
  bullet shows a toast with an Undo affordance; pressing it re-inserts the
  removed item at its original index and re-persists. One level, consumed on
  use — same reasoning as the queue's own undo: a stack would imply a
  reconstructable history the review state doesn't have. **Undo is scoped to
  the page it happened on, not carried across navigation:** the undo callback
  resolves "which page" via `getCurrentKey()` at click time, and no-ops if
  the reviewer has since navigated away — restoring onto the captured page
  object but persisting under whatever page is now current would silently
  corrupt that other page's save, and navigating back later would reapply
  the original page's still-stale saved `section_edits`, silently
  re-removing the item the reviewer thought they'd undone.
- **Emptying a list doesn't strand it.** `decorateListControls()` originally
  discovered "+ Add" anchor points only by walking already-rendered list
  items, so a `paragraphs`/`bullets` array reduced to zero items (via remove,
  or authored empty) rendered nothing and never regained an add control — a
  one-way door. It now also walks the live page's section arrays directly,
  anchoring the control to the section's heading (always present, per the
  schema) when there are no items left to anchor near.
- **CSV carries `edited_title`/`edited_summary`/`primary_cta`; it does NOT
  carry `section_edits`.** This is a real, documented limitation, not an
  oversight: the three page-level fields are flat strings and fit the
  existing CSV row model the same way `notes`/`decision` do
  (`js/review/manager-review-export.js`'s `MANAGER_REVIEW_RECORD_FIELDS`,
  `js/review/ux-improvements-export.js`'s `exportSavedLocalReviewsCsv`, and
  `js/review/review-queue-import.js`'s CSV import field list all carry them).
  `section_edits` is a nested object keyed by dot-path and does not fit a
  flat CSV row — it round-trips through the JSON backup path
  (`importReviewStateBackup` in `js/review/ux-improvements-export.js`) only, for
  free, since that path already merges through `mergeReviewRecord` with
  whatever fields a saved record happens to carry. **A CSV export/import
  cycle therefore preserves title/summary/CTA edits but silently drops
  section-level (heading/paragraph/bullet) edits.** Choose the JSON backup
  format when section-level edits matter to the round trip.
- **No AI, no backend, no capability gating.** Unlike AI assist and the sync
  backend, this feature has no `server.ts` dependency and needs no
  configuration — the click-to-edit affordance is present on every deploy,
  including a purely static one with no server at all, the moment the page has
  loaded.

### Adding and deleting pages (`js/core/page-registry*.js`)

A reviewer can create a page mockup and delete an existing one from the browser.
Same posture as every other layer here: `pages/*.js` is never written, no backend
is involved, and it works on a purely static build. Three files, mirroring the
inline-content-edit split — `js/core/page-registry-data.js` (pure validation and the
in-place mutation, dual-exported like `js/review/review-merge.js`),
`js/core/page-registry.js` (the bootstrap plus the runtime add/delete/restore API on
`window.pageRegistry`), and `js/core/page-registry-ui.js` (the sidebar controls and
the Help list). No new stylesheet: the sidebar chrome lives in
`css/ux-improvements.css` and the Help list in `css/dashboard.css`, split by
surface so each selector is still declared in exactly one file.

- **`js/core/page-registry.js` runs BEFORE `js/core/state.js`, and that is the load-order
  fact the whole feature rests on.** `js/core/state.js` imports it in place of
  `js/core/page-data.js` (which it imports first itself), so the module graph enforces
  the order rather than `js/main.js` doing it by convention. `ORIGINAL_DATA` is a
  one-time deep clone taken in `js/core/state.js`, and `computeSectionEdits()` returns
  `{}` when a page has no entry in it — so a page added after that clone would
  accept an inline paragraph edit, autosave it, and silently lose it on the next
  load. Applying the registry first puts added pages inside the clone for free;
  a page added mid-session gets `window.ORIGINAL_DATA.pages[key]` seeded
  explicitly, from a **deep clone**, because an alias would make every later
  diff come back clean. Running early also means `js/core/app.js`'s import-time
  `init()` resolves a `?page=` deep link to an added page instead of toasting
  "not a page in this mockup".
- **Storage is `state.globals.page_registry`, as keyed objects rather than
  arrays.** `globals` is the one slot both review-state validators copy through
  untouched (a shallow spread in `js/review/review-state-validation.js`,
  `.passthrough()` in `build_scripts/review-state-schema.js`), so the feature
  needs no validator change and **no storage-version bump** — a bump makes
  `readLocalState()` discard every reviewer's local state. Not `state.pages[key]`:
  `sanitizeReviewRecord` drops anything outside its closed field whitelist, so a
  page object stored there would vanish on the next read. Keyed maps rather than
  arrays because merging two of them is a spread that unions keys, where two
  arrays would concatenate and duplicate every entry on the first import.
- **The corollary is that nothing upstream validates the blob**, so
  `applyRegistryToData()` re-validates every entry itself and **drops what fails
  rather than throwing**. This is not defensive habit: the function runs at the
  root of the module graph, so a throw takes every later module with it and
  leaves the reviewer looking at `index.html`'s static "Loading…" placeholder —
  with no UI left to remove the entry that broke it. Recovery is the sidebar's
  **Clear saved reviews** button, which is why that button now clears the
  registry and reloads (see below).
- **Delete means hide, and it is reversible.** Uniform across both kinds of page:
  an added page keeps its object in `registry.added`, an authored one comes back
  from its own source module on the next load. The review record is never
  touched, which is what makes Restore worth having. `pestsTopic` is refused
  outright — `bun run validate` requires it to exist and be first, and it is the
  fallback key in `resolvePageKey`, `getCurrentKey`, `js/core/state.js`, `js/core/app.js`
  and the hardcoded parent link on every other page. Emptying `order` is refused
  too.
- **A hidden page leaves `order` AND `HHVC_PAGES`.** Leaving it in `pages` is the
  subtler bug: with no `<option>` in the picker, `getCurrentKey()` falls back to
  `'pestsTopic'`, so every later review write for that page is filed under the
  wrong key. Removing it also makes the queue's selection paths self-heal, since
  `getSelectedKeys`/`pruneSelection`/`toggleSelected`/`getActionTargets` all
  already gate on `DATA.pages[key]`. Restore splices the stashed `[key, label]`
  tuple back at its **original index** — `order` is the reviewer's reading order
  and drives `j`/`k` navigation, the queue, the picker and batch PNG export, so
  appending would silently permute the site.
- **Deleting the page on screen needs an explicit sequence, and the failure it
  avoids is review-data loss.** `reviewFormPageKey` (`js/review/ux-improvements.js`)
  stays pinned to the deleted key until the follow-up navigation settles, so an
  autosave landing in that window calls `collectCurrentPageReviewState(key)`
  where `DATA.pages[key] || {}` makes `page_title`, `edited_title`,
  `edited_summary` and `section_edits` all resolve empty — rewriting the record
  with exactly the content Restore exists to bring back, blanked. So
  `deletePage()` flushes first (via the newly published
  `window.ReviewUx.flushPendingPersist`), then mutates, then rebuilds the picker,
  then navigates through `window.renderPage`. Flushing rather
  than discarding: those keystrokes are real edits to the page being deleted, and
  at flush time that page still exists, so the save is well formed — and it
  leaves `pendingPersist` false, making the before-render hook's own
  pre-navigation flush a no-op instead of a second write.
- **It also consumes the queue's one-step undo.** `undoLastAction` is the only
  queue path that does NOT filter on `DATA.pages`, so a snapshot taken before a
  delete would still offer "Undo Approved · N pages" and then write a record for
  a page that is gone, with a count that is a lie.
- **The delete confirmation counts inbound links, because the consequence is
  otherwise invisible.** Once `pageData[card.target]` stops resolving,
  `cardDescription()` falls through to `return card.text ?? ''` — so every
  inheriting card pointing at the deleted page starts printing the authored text
  that the whole card-inheritance change exists to prove can never publish.
  Nothing errors; a plausible paragraph simply appears on a page the reviewer was
  not looking at. `cardTitle()` reverts to the stale authored title the same way,
  and clicking such a card raises a red "Unknown page key" banner that reads as
  corruption for a state the reviewer created on purpose. `countInboundLinks()`
  counts `card.target` and section/step `buttonTarget` references and the dialog
  names them.
- **`js/review/review-ops.js`'s `siteKeys()` counts a deleted page as still known.** Its
  record is not orphaned — it is what Restore returns — so listing it under
  "Records for pages that no longer exist" would put a delete button in front of
  a review one click from recovery. The widening is skipped when the key set is
  empty, because empty means page data has not loaded and
  `findOrphanedRecords()` reads that as "report nothing"; adding keys to an empty
  set would defeat that guard.
- **The import path applies the registry BEFORE its `entries` filter.** That
  filter requires `DATA.pages[key]`, so otherwise every imported review record
  belonging to an added page is dropped silently and the reviewer is told
  "imported N reviews" with no pages to show. The apply persists through its own
  `reviewState.update`, which is what keeps the existing `reviewer`/`owner`
  `globals` allowlist safe to leave alone: `updateLocalState` re-reads state, so
  the `...state.globals` spread carries the merged registry forward. Local wins
  on a key collision. The "no reviews matching the current page list" early
  return is also relaxed, since a backup can legitimately carry pages and no
  matching reviews.
- **Clear saved reviews now reloads.** It removes the storage key, and
  `js/core/page-registry.js` has already mutated `window.HHVC_DATA` from that key —
  so without a reload the added pages stay in `order` and the picker while the
  registry explaining them is gone, leaving the Help list empty and Restore
  impossible, and the added pages vanishing silently on the next load. The reload
  is what un-mutates `HHVC_DATA`, and it is also what makes this button the
  recovery path for an unusable registry.
- **No undo toast, deliberately.** `showToast` self-dismisses after 4s and its own
  docblock argues that anything needing longer belongs in a persistent control —
  which is why the queue's undo sits in the bulk bar. The Help list's Restore
  **is** that control, and a second printing of the same affordance is what the
  UX-review notes above say to resist.
- **The new-page form asks only for the six fields the schema requires**, plus
  the key and an optional slug. Everything else is filled in afterwards with the
  click-to-edit inline editing that already exists; duplicating that here would
  be a second, worse editor. The starter section carries a non-empty `karl` note
  saying no Karl block has been chosen — required on every section by
  `build_scripts/schema.js`, and the one section field that is optional on cards,
  callouts and images, so it is exactly the one a generated section forgets. It
  also carries `open: true`, because a Transaction page renders its body sections
  as accordions and a brand-new page whose only content is collapsed reads as an
  empty page.
- **`type` is constrained to the five the picker groups by**, which is
  deliberately narrower than `build_scripts/schema.js`'s eight-value
  `z.enum(PAGE_TYPES)` — a narrowing of a closed enum, not of an open string.
  Authored pages legitimately use `Agency` and `Report` and land in the
  Information optgroup; a reviewer choosing from a `<select>` should not be able
  to create that mismatch by accident.
- **A page key is constrained to `/^[A-Za-z][A-Za-z0-9]*$/` and rejects
  `__proto__`/`prototype`/`constructor`.** The key becomes an object property on
  `window.HHVC_PAGES`, an `<option>` value and a `?page=` parameter.
  `js/review/ui-controls.js:128` also now escapes it — that was the one place in the
  codebase interpolating a page key into `innerHTML` raw, safe only while every
  key was hardcoded in a source file.
- **Uniqueness is checked against `HHVC_DELETED_PAGE_ALIASES` too.** An added key
  shadowing a retired one is harmless to `resolvePageKey` (it checks `pageData`
  first), but it silently redirects a legacy shared link to content its author
  never wrote — worse than the consolidation redirect it replaced.
- **A deleted page KEEPS its `ORIGINAL_DATA` snapshot, and restore never
  re-seeds one that exists.** This is the sharpest edge in the feature and it was
  wrong first time round. Restore used to re-seed the pristine snapshot from the
  stashed page object — which for a mid-session delete is the _already edited_
  live object. That makes "original" equal "edited", so `computeSectionEdits()`
  finds no difference, the next autosave recomputes `section_edits` as empty, and
  every heading, paragraph and bullet edit the reviewer made is dropped from
  storage. "Reset to original" resets to the edit. Nothing errors at any point.
  So `deletePage()` leaves the snapshot alone (a snapshot for a temporarily
  absent page costs nothing) and `seedOriginalDataIfMissing()` only ever fills a
  gap — the gap being a page hidden in an _earlier_ session, whose stashed copy
  is pristine because no edits had been applied when the boot-time hide captured
  it. Only `removeAddedPage()` drops a snapshot, because only there is the page
  gone for good. Mutation-proven by
  `tests/e2e/page-registry.spec.js`'s "an inline edit survives delete and restore
  of the same page", which was confirmed to fail against the overwrite.
- **Restore positions against a canonical key sequence, not a remembered
  index.** The index recorded at hide time is measured against an order that
  earlier hides have already shortened, so two hides can record the _same_
  number: delete B then C from `[A,B,C,D]` and both stash index 1. Restoring them
  yields `[A,C,B,D]` — the reviewer's reading order silently permuted, which is
  what drives `j`/`k`, the queue, the picker and batch PNG export.
  `restoreOrderIndex()` instead inserts before the first canonical successor
  currently present, which is order-independent; `applyRegistryToData()` learns
  that sequence between its add and hide passes so it describes the whole site
  rather than what is left of it.
- **The JSON import admits a key the registry knows, not just one in
  `DATA.pages`.** `applyImportedRegistry()` runs first and removes the backup's
  deleted pages, so a presence-only filter drops exactly the reviews a reviewer
  deleted a page _without_ losing — and restoring it afterwards hands back the
  mockup with no review attached. `window.pageRegistry.knownKeys()` is what
  widens the filter.
- **An import that deletes the open page has to navigate, not just repaint the
  picker.** Otherwise `#mockPage` still shows the deleted page while
  `#pageSelect` has moved on, and the import's own
  `applySavedPageState(getCurrentKey())` patches that stale DOM and files later
  edits under the replacement key — the same mismatch `deletePage()` guards,
  reached through import instead of a button.
- **`restorePage()` clears the persisted `hidden` flag last.** Clearing it first
  means a restore that cannot materialise the page returns an error having
  already recorded the page as not hidden: the row disappears from the Help
  list while the page is still absent from the mockup, leaving the reviewer no
  control for it at all. The one exception is the no-stash branch, which must
  clear the flag before `applySavedRegistry()` because that reads the persisted
  registry — and it puts the flag back if the page still fails to appear.
- **A page key may not be any name inherited from `Object.prototype`, and
  presence checks use `hasOwn`.** `toString`, `valueOf` and `hasOwnProperty` all
  satisfy the key pattern and are invisible to `Object.keys()`, so the collision
  check called them free — and then `data.pages.toString` resolved to the
  inherited _function_, which is truthy, so the "already present, skip" branch
  fired, the page was never inserted, and `addPage()` reported success and asked
  `renderPage()` to display a function. Measured, not theorised. The unsafe-key
  set is derived from `Object.getOwnPropertyNames(Object.prototype)` rather than
  written out so it cannot fall behind the runtime.
- **Restore leaves the picker on the page actually being shown.** Selecting the
  restored key without rendering it is `deletePage()`'s mismatch pointing the
  other way: `getCurrentKey()` returns the restored key while `#mockPage` still
  shows the previous page, so the next note is filed under the restored page —
  and the reviewer cannot navigate to it, because the picker already claims it is
  current. Restoring from a panel in Help should not yank the mockup either.
- **`exportSavedLocalReviewsCsv()` iterates `order` PLUS the registry's known
  keys.** A deleted page keeps its review — that is what Restore hands back — but
  it leaves `order`, so iterating `order` alone silently dropped those reviews
  from the CSV. Its page metadata falls back to the record's own
  `page_title`/`page_type`/`url_slug` rather than `{}`, which would have made
  `defaultSeoTitle()` emit the literal "undefined | San Francisco".
- **An added key that is really an authored page is refused, not adopted.** An old
  backup can carry `added.foo` for a key that has since shipped in `pages/*.js`.
  `applyRegistryToData()` reports it in `collided` rather than passing over it,
  because the same "a page already occupies this key" condition also covers a
  harmless idempotent re-apply — only the caller can tell them apart, which is why
  `js/core/page-registry.js` captures the authored-key set from `DATA.pages` BEFORE the
  registry has ever run. Without that distinction the Help panel presents an
  authored page as reviewer-created and Remove deletes it from the live mockup, so
  `listAdded()` filters authored keys out and `removeAddedPage()` refuses them.
- **`updateRegistry()` verifies the write by re-reading it.** `reviewState.update()`
  cannot fail loudly: `writeLocalState()` catches the `setItem` exception itself
  (storage disabled or quota exhausted), shows the global error banner, and
  returns normally. A caller trusting it would mutate live page data, report
  success and toast "Added" for a page that is gone on the next reload — so
  `addPage()`/`deletePage()` abort before touching anything when the write did not
  land.
- **`isValidPageObject()` checks the optional structure too, not just the required
  six.** `sections: {}` satisfied every required-field rule, and
  `partitionSections()` does `(page.sections || []).entries()` — a plain object is
  truthy, so the `|| []` never fires and `.entries` is undefined. That is a
  TypeError at render time, reachable at startup from a saved `last_page_key` or a
  `?page=` deep link, which is precisely the fatal-throw-on-the-boot-path the
  drop-don't-throw posture exists to avoid. The added checks match
  `build_scripts/schema.js` exactly (a section requires `heading` and `karl`
  there), so they cannot reject a page CI would accept.
- **The delete confirmation counts INLINE markdown links too, not just cards and
  buttons.** `formatMarkdown()` turns `[label](pageKey)` into a real
  `data-render-target` navigation control, so a page can be linked to entirely
  through prose — and counting only structured targets reported "nothing links
  here" for exactly those pages, which is the dialog failing at the one job it
  has. `countInboundLinks()` scans paragraphs, bullets, table cells, callouts and
  step text, in both the bare-string and `{text}` forms.
- **`restorePage()` rolls the live restore back when the persist fails.**
  Reporting success while the stored registry still says "hidden" is the worst
  available outcome: the page is in the mockup now and gone again after a reload,
  with the reviewer told it was restored. Leaving it deleted is at least the state
  that survives, so a failed write undoes the `order`/`pages` mutation, puts the
  stash entry back, and returns the storage-failure message.
- **`isValidPageObject()` validates the ARRAY-typed section fields too.** The
  section guard originally stopped at `heading`/`karl`, so `paragraphs: {}` still
  passed and `paragraphList()` mapped over it — the same render-time throw a
  non-array `sections` caused, one level deeper. `SECTION_ARRAY_FIELDS` names the
  five (`paragraphs`, `bullets`, `cards`, `table`, `steps`); all five are arrays
  in `build_scripts/schema.js`, so requiring it rejects nothing CI accepts.
- **Limitations, documented rather than fixed.** An added page travels in the
  **JSON backup only**; CSV has no column for a page object, mirroring the
  existing `section_edits` limitation. Sync is subtler: `pushAllPages` iterates
  `Object.keys(state.pages)` unfiltered, so an added or deleted page's review
  **record does get pushed**, but `pullFromServer` skips keys with no live page
  and `server.ts` always returns `globals: {}` — so the **registry itself never
  syncs**, and the receiving browser gets a record with no page to attach it to.
  `bun run validate` never sees any of this; the browser-side check stands in
  for it. Not in v1: emitting a committable `pages/<key>.js` source module (the
  AI-assist panel's `buildPageModuleSource()` is the thing to model it on), and
  reordering `order` from the UI.

### Stored review data (`js/review/review-ops*.js`)

A collapsed section at the end of the **Help** tab reporting what this browser
is actually holding and how it is connected — previously only visible in
devtools. There are no roles in this tool: the reviewer and the operator are the
same person, deliberately.

- **`js/review/review-ops-data.js`** — pure diagnostics (`findOrphanedRecords`,
  `groupBySyncState`, `findRecordsWithoutHistory`, `measureStorage`), dual
  `window`/`module.exports` so the tests need no browser.
- **`js/review/review-ops.js`** — the panel, lazily mounted when Help opens with the
  same `mountWorkspacePanelIfOpen()` catch-up the AI assist panel uses.

**It had a tab of its own — the `5` key — and lost it.** On any deploy without
the optional backends configured — which then meant the static Netlify one —
every value it reported was "not configured" or "none", because both need
`server.ts`. That is not worth one of the strip's slots.
The one line a reviewer genuinely needs from it — _reviews are saved in this
browser only_ — was promoted into the sidebar beside the export controls, where
the risk it describes actually lives. What stays here is the diagnostics and the
orphan pruning, which a reviewer opens deliberately.

- **Orphaned records are a real class, not a hypothetical.** Review state is
  keyed by page key and nothing prunes it when a page is retired, so a browser
  that reviewed an earlier IA still carries rows for keys that no longer
  exist. They are invisible in the queue, inflate any total taken from saved
  state, and ride along in every backup.
- **An empty page-key set reports NO orphans, not all of them.** An empty set
  means page data has not loaded; the other reading would put a "remove these"
  button in front of the reviewer's entire review history.
- **`local_dirty`'s three states are reported separately.** `true`,
  an explicit `false`, and ABSENT are different things — the whole reason the
  field is tri-state is that missing must not be read as clean.
- **Pruning is the only path in the tool that deletes review data outright**
  (everything else merges). It confirms with the count and the keys first, and
  **re-derives the list at click time** rather than trusting what was
  rendered — the panel can sit open while a sync pull or import changes state
  underneath it.

### Page object shape and validation rules

The enforced Zod schema lives in `build_scripts/schema.js` (shared by
`build_scripts/validate.js` and `tests/data-validation.test.js`, so the schema
has coverage independent of current page content). A page has `slug`,
`type` (a **closed enum** — `z.enum(PAGE_TYPES)`, not a bare string — whose
**eight** permitted values are all in use:
`Transaction` (14 pages), `Information` (11), `Resource Collection` (3),
`Campaign` (2), `Topic` (1), `Agency` (1), `About us` (1), and `Report` (1),
matching Karl content-type names. It is closed rather than open because
`js/karl/karl-blocks.js` keys its per-type panel inventory on this value, and an
unrecognised type selects no inventory. **The export is not silent about that** —
`buildTranscript()` emits a single `UNMAPPED` entry reading
`No Karl panel inventory for content type "X"` (`js/karl/karl-transcript.js:309`),
which names the problem clearly. What the closed enum buys is **when** that
failure arrives: unclosed, a typo'd type is caught at EXPORT time, on a page
already authored and reviewed; closed, `bun run validate` rejects it at
authoring time, before anyone builds on it. Adding a ninth type means capturing its form in
`docs/karl-export-field-map.md` and adding its panel inventory, in that order.
The list read six until 2026-08-15, omitting
`Topic` and `About us`; a census via `build_scripts/load-pages.js` is what
corrects it, so re-derive rather than trusting a restatement), `title`,
`summary`, `audience[]`,
`reading` (grade-level string), and `sections[]`. **For Karl editor field mapping
by content type, `docs/karl-export-field-map.md` is the current source** — one
map per type in use, giving live UI labels, navigation paths, block and raw
Wagtail field names, required-versus-optional, repeatable-versus-single, how an
internal page link differs from an external URL, and an explicit register of
what is still unresolved. It supersedes `docs/wagtail-content-mapping.md` and
`docs/source/hhvc-policy/karl-content-type-field-reference.md` on type coverage;
both remain useful for their per-type detail and both still carry claims the
newer doc lists as obsolete.
Sections carry a required `heading` and `karl`, plus optional `kind`, `component`
(enum: `body`, `services`, `resources`, `related`, `contact`, `spotlight`,
`what-to-do`, `supporting`, `intro`, `top-facts`), `open` (renders a Transaction
supporting accordion expanded), `flat` (renders a Supporting section as Karl's
plain Custom section — heading and text, no toggle — instead of an accordion;
orthogonal to `open`, which only has meaning for an accordion), `cards[]`,
`bullets[]`, `paragraphs[]`, `facts[]` (`{ label, text }` pairs behind a
`top-facts` section, kept separate from `bullets[]` because a plain bullet has
no title of its own and widening `bullets` would change its shape for every
other section type), `table[][]`,
`image`, a `callout` (`text` + optional `title`/`variant` of
`info`/`warning`/`note`), a `button`/`buttonUrl`/`buttonTarget`/`buttonStyle`,
and/or `steps[]`; steps carry `title`, `text[]`, `bullets[]`, `callout`, `karl`,
and `button`/`buttonTarget`/`buttonUrl`. Optional page-level fields: `seoTitle`,
`metaDescription`, `primaryCta`, `editorNote`, `topicTag`, `whatToKnow`,
`partnerAgencies` (an array of cards, same shape as a section's), `contact`,
`spotlight`, `reportDate`, `printVersionUrl`, and `editorStatus`
(`needs-review` | `blocked` | `placeholder`). Text-bearing arrays
(`paragraphs`, `bullets`, step `text`/`bullets`) accept either a plain string or
`{ text, unverified?, unverifiedReason? }` — `unverified: true` flags a claim
needing SME confirmation, rendered as an "Unverified" pill and counted in
`validate.js`'s summary line. Cards support the same two fields.

Beyond schema shape, `validate.js` enforces business invariants:

- The `pestsTopic` key must exist and be **first** in `order`. This is now the
  HHVC **Agency page** ("Healthy Housing and Vector Control") — the key name is
  retained from the Topic-page era for invariant/test/review-state stability.
- The bare `agency` key must **not** be present (nobody should "fix" the key name
  and break that stability).
- Every page key must appear in `order` (`findMissingOrderKeys`).
- Every `card.target` **and** every section/step `buttonTarget` must resolve to a
  real page key, and every inline markdown link `[label](pageKey)` in
  paragraphs/bullets/table cells/callouts/step text must resolve to a real page
  key, an `http(s)` URL, or the inert `#` sentinel.
- The Agency page's content must not contain banned out-of-scope terms
  (`plumbing`, `dbi`, `roof leak`, `sewer`, `permit issue`, `construction
defect`) — HHVC scope is Article 11 only.
- **Lists of three or more items must use `bullets[]`**, not `paragraphs[]` or
  step `text[]` (`findListFormatViolations`) — a hard validation failure.
- **No image may be loaded from another host** (`findExternalAssetUrls`) —
  absolute `http(s)` or protocol-relative `image.src`, on a section or on the
  spotlight, fails validation. The tool claims to work fully offline, and that
  was false for a long time because of one hotlinked `images.unsplash.com` URL
  on the Agency page; it hid well because on a connected machine it simply
  worked, and only an air-gapped review or that page's PNG export showed the
  problem. **`data:` is allowed here, deliberately the opposite of
  `findUnsafeUrls`'s rule** — there the value is navigated to, where a data URL
  is a phishing vector; here it is an `<img src>` that renders bytes, and being
  self-contained is the point. The Agency spotlight photo is an inline
  WebP data URI, and has to be one rather than a file under `public/` so it
  survives `vite build --mode singlefile`, where a relative path would 404.
  `findBannedTerms` skips `src` for a related reason: it substring-matches the
  serialized page, and the base64 photo contains the sequence `dbi`, which
  failed validation on a page whose copy never mentions DBI.
  It tests the browser-normalized string via the `urlProbe()` helper it shares
  with `safeUrl`: matching the raw value on `/^(https?:)?\/\//` misses
  `\\cdn.example.com/a.jpg`, `\/cdn…`, `/\cdn…` and `https:<TAB>//cdn…`, all of
  which still fetch off-origin (confirmed in Chromium, not inferred).

All of these live in `build_scripts/data-checks.js` as pure functions, testable
without the real page data.

**`karl` fields are first-class content, not comments.** Every card, step,
section, and callout can carry a `karl` string — a precise, CMS-technical
placement/rationale note mapping mockup content onto real Karl StreamField blocks,
surfaced to reviewers via `karlTag()`. They routinely embed open questions/flags
for the client team and cite governance docs by section number. Keep them accurate
when editing copy. Page copy itself is plain-language, ~Grade 6, tenant-facing,
empathetic civic writing.

### Local persistence

All reviewer state (decisions, notes, edited SEO fields, workspace UI prefs) is
saved client-side under the versioned key `hhvcManagerReviewState:v1`. Bump the
version suffix if the persisted shape changes incompatibly. Workspace UI prefs
(`workspace_open`, `workspace_tab`, `last_page_key`, `show_karl_tags`,
`sidebar_collapsed`, `sidebar_sections`) live under
`state.ui` in the same blob. This localStorage layer — synchronous
`window.reviewState.read()/write()/update()` — is the tool's always-available
core and is unaffected by whether the optional sync backend below is ever used.

Each page's review record also carries an append-only `history[]` array:
`{ timestamp, reviewer, decision, notes, risks_or_blockers, updated_by }`
entries recording each review round. **`mergeReviewRecord()` in
`js/review/review-merge.js` is the only place a history entry gets constructed**, and
only at discrete round-boundary events — queue actions/keyboard shortcuts
(`updateLocalReviewForPage`), CSV/JSON import (`importReviewStateBackup`),
server sync (`server.ts`'s `putReviewPage`), and a decision change made from
the sidebar. The continuous per-keystroke/blur autosave
(`saveCurrentPageToLocalStorage`) deliberately skips `mergeReviewRecord` — it
just refreshes the working snapshot, carrying `history` forward untouched —
otherwise every debounced keystroke would append an entry.

The sidebar decision (`<select>` or quick-action chip) is the one exception
that shares the autosave path, so `saveCurrentPageToLocalStorage` singles it
out via `isDecisionRound()`: one entry when the decision actually
_transitions_, never per keystroke, and on a brand-new record only when the
reviewer moved off the default `Needs review`. Queue actions append their own
entry before dispatching sidebar-sync events, so autosave sees a matching
decision and nothing double-records.

**The review import/export round-trip can destroy existing reviews** — a prior
regression replaced saved state wholesale instead of merging. The actual
round-trip logic lives in `js/review/review-queue-import.js` (CSV import) and
`js/review/ux-improvements-export.js` (saved-state JSON backup/restore), both merging
through the same `mergeReviewRecord` per-page-key path the sync backend uses;
`js/review/review-queue.js` wires the handlers and `js/review/manager-review-export.js`
exports current-page snapshots. **Any change to any of these review
import/export modules, or to `js/review/review-merge.js`, must be verified against
the round trip itself**: export a snapshot, re-import it, and confirm existing
decisions/notes survive rather than being wiped.

**Two e2e specs cover this, and the split between them is the interesting
part** — both drive the real UI (export button clicks, file-input imports),
because the file that used to be described here as the API-level half,
`review-import-export.spec.js`, was deleted precisely for not doing so: it
hand-rolled the merge inside `page.evaluate` instead of calling
`importReviewStateBackup()`, so it stayed green against the wholesale replace
that destroyed reviews once already.

- **`tests/e2e/import-export.spec.js`** — both directions end to end, asserting
  `history.at(-1).updated_by === 'import'`, which is what proves merge rather
  than wipe. Its merge tests seed state through `seedState()` (a direct
  `localStorage` write, so the export path never runs), and its round-trip test
  clears state before re-importing, so nothing is left for a wipe to destroy.
- **`tests/e2e/merge-verification.spec.js`** — the shape that misses, and the
  one the warning is actually about: re-importing an **older snapshot on top of
  live state that has moved on**. A page reviewed after the export is absent
  from the file, so a wholesale replace drops it. Everything goes through the
  sidebar fields and the real buttons; nothing touches review state directly.

Nothing can unit-test this path today: both modules are browser-only, with no
`module.exports` to import from Bun. **A green CI run is evidence for those two
scenarios and nothing else on this path** — anything a change puts at risk
outside them is still yours to verify by hand.

### Optional API access hardening

`server.ts`'s optional `/api/*` routes have one shared, server-side access
control layer. It protects the review-state and AI APIs without changing the
offline static tool.

- **Legacy compatibility and opt-in principals:** an unset
  `REVIEW_API_TOKEN` _and_ unset `REVIEW_API_PRINCIPALS` still yields 501 —
  the API is not accidentally open. Setting only `REVIEW_API_TOKEN` remains
  supported and creates one broad legacy principal with every role. For
  least-privilege deployments, set `REVIEW_API_PRINCIPALS` to a JSON array
  such as
  `[{"principal":"reviewer-a","token":"replace-with-a-secret","roles":["review:read"]}]`.
  Each entry has exactly `principal` (letters, digits, `.`, `_`, `-`),
  `token` (one non-whitespace bearer token), and nonempty `roles`; principal
  names and tokens must be unique. The allowed roles are `review:read`,
  `review:write`, and `ai:generate`.
- **No ambiguous fallback:** a present `REVIEW_API_PRINCIPALS` replaces the
  legacy token completely. Empty, malformed, oversized, duplicate, unknown,
  or invalid-role configuration fails closed with 503; it never falls back to
  `REVIEW_API_TOKEN`. Keep both token values out of source control and logs.
  `review:read` gates `GET /api/review-state`, `review:write` gates its PUT,
  and `ai:generate` gates all AI discovery/model/generation routes.
- **Origins:** no cross-origin browser origin is allowed by default and no API
  response sends `Access-Control-Allow-Origin: *`. Same-origin requests work
  normally. To authorize a separate trusted browser app, set
  `REVIEW_API_ALLOWED_ORIGINS` to a comma-separated list of exact serialized
  HTTP(S) origins, for example
  `https://review.example.gov,https://manager.example.gov`; no wildcards,
  paths, credentials, or `null` origins. Invalid origin configuration fails
  closed with 503. Allowed preflights do not authenticate or grant a role; the
  following request still does both.
- **Process-local rate limit:** authenticated requests use a fixed window per
  configured principal and role bucket. `REVIEW_API_RATE_LIMIT` defaults to
  120 requests and `REVIEW_API_RATE_WINDOW_MS` to 60000 (valid ranges are
  1–10000 and 1000–3600000 respectively); invalid numeric values warn and use
  those safe defaults. The in-memory map is bounded by the maximum configured
  principals and three roles, and 429 responses carry `Retry-After`.
- **Production boundary:** this limiter and bearer-token lookup are
  intentionally per-process. A public or multi-instance deployment **must**
  additionally enforce identity, origin policy, and shared rate limits at a
  reverse proxy or identity-aware edge; do not treat a process-local counter
  as coordinated abuse protection. API responses, including authorization,
  CORS, configuration, and rate-limit errors, retain the server's security
  headers and are `no-store`.

### What the RAG corpus contains (`build_scripts/knowledge-sources.js`)

The corpus was one glob — `docs/source/**/*.md` — and that quietly excluded the
two things a reviewer most often needs the AI to know. `collectKnowledgeSources()`
is now the single definition of what gets embedded and what `category` each
document is filed under.

| Category         | What it is                                                                  | Where it comes from                                                |
| ---------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `hhvc-standards` | the HHVC Web Governance and Content Standards Manual v2.1                   | `notebooklm/hhvc-standards-manual.md`                              |
| `hhvc-policy`    | adopted policy, Director's Rules, Health Code extracts, IPM standards       | `docs/source/hhvc-policy/`, three files in `notebooklm/`           |
| `sfgov-style`    | SF.gov's published writing guidance                                         | `docs/source/sfgov-style/`                                         |
| `sfgov-live`     | dated snapshots of what SF.gov publishes today, plus the cross-type reading | `docs/source/sfgov-live/`, `docs/sfgov-live-design-inspiration.md` |
| `karl`           | live measurements of the Karl editor itself                                 | four explicitly listed files under `docs/`                         |
| `karl-gitbook`   | the Karl editor Help Center's own published rules                           | `docs/source/karl-gitbook/`                                        |
| `mockup-draft`   | the proposed page mockups themselves                                        | `pages/*.js`, projected                                            |
| `sfds`           | the vendored SF Design System token capture and its recorded disagreements  | `docs/source/sfds/`                                                |

- **`EXTERNAL_SOURCE_FILES` is an explicit `{path, category}` list, not a
  glob**, because those documents live outside `docs/source/`. It was a flat
  path list that all became `category: 'karl'` until 2026-08-16, which was true
  while the only outside documents were Karl captures and stopped being true
  when the standards manual came in — filing that as `karl` would have told the
  audit prompt it was a measurement of what the CMS can publish. **Adding a file
  here moves the measured counts below**, so re-measure and re-ingest rather
  than editing the list alone.
- **The content standards manual is the addition worth understanding.**
  `js/standards/plain-language.js` cites it by section number for every scored
  `severity: 'error'` rule (§7.x, and §6.3 for the Karl Button component), and
  it was not in the corpus at all — it lives in `notebooklm/`, which no glob
  here reached. So `compliance-audit` grounded findings in Health Code extracts
  while the document that defines what a compliant HHVC page looks like was
  unretrievable, and a reviewer could not get from a citation back to the manual
  section the tool's own checks are named after. Added 2026-08-16, worth +75
  chunks.
- **`karl` and `karl-gitbook` are separate on purpose**: the CMS as MEASURED
  versus the CMS as DOCUMENTED. They have disagreed four times over (see the
  field map's obsolete register), and collapsing them would lose the distinction
  the precedence rule turns on. **Since the 2026-08-23 reversal the prompt says
  the HELP CENTER wins** where both describe the same field — the form is more
  permissive than the guidance, and measuring that a form accepts something is
  not a licence to do it. `karl` stays authoritative for raw Wagtail field
  names, panel order, and any field the guide does not discuss, because the Help
  Center's silence is not a claim.
- **A superseded document cannot be admitted, because it cannot carry its own
  warning.** The chunker prefixes each chunk with its HEADING PATH, never with
  the file's opening banner — so `docs/wagtail-content-mapping.md`'s "specific
  claims below that are now wrong" header attaches to chunk 1 and to nothing
  else, while the rest retrieve as confident current fact. That rules out that
  file, `docs/karl-help-center-research-2026-07-06.md`, and
  `hhvc_chapter_drafts/**` (which the manual consolidates, and which carries its
  own `outdated/` subdirectory). The same reasoning excludes the dated audit
  records under `docs/`, which count a 39-page corpus that is now 29.
  `build_scripts/knowledge-sources.js` carries the full exclusion register with
  the reason per file; read it there rather than re-deriving it.
- **Draft page copy is never filed as policy.** Several `notebooklm/` files are
  Page Blueprints — "Page ID GH-021", "Status: Mockup Completed" — and
  admitting one as `hhvc-policy` would make a proposal citable as adopted
  guidance. `pages/*.js` already covers that ground honestly as `mockup-draft`.
- **The compliance matrix is projected, not converted.**
  `notebooklm/compliance-standards.csv` is the one corpus source that is not
  markdown, and it is the only place in the repo where a requirement ("seal
  openings larger than 1/4 inch") and the provision imposing it ("SF Health
  Code Article 2 Sec. 92(b)-(c)") sit in the same row — which is what lets an
  audit finding name a section instead of gesturing at policy.
  `projectComplianceMatrixToMarkdown()` renders it at ingest time under the id
  `hhvc-policy/compliance-standards-matrix.md`, the same treatment `pages/*.js`
  gets and for the same reason: a committed conversion would be a second source
  of truth free to drift from the CSV the program maintains. **It writes one
  `###` per requirement — 203 of them, more sections than any other document
  here.** That is deliberate, so each requirement retrieves as its own chunk
  carrying its own name. **The cost is concrete and lands on the standards
  manual.** `retrieveRelevantChunks()` is a flat top-K with no per-category
  floor and no diversity rule, `TOP_K` is 6, and these chunks have a median of
  46 words — shorter than anything else in the corpus, and near-isomorphic to
  each other apart from a section number and a noun. Formulaic short chunks
  embed toward one another, so a query that matches one provision tends to
  match several of its near-duplicates and spend the whole top-6 on one
  provision family. The document most at risk is the manual added in the same
  pass: its 75 chunks are prose about page structure and wording gates, which
  loses a cosine race against legally specific text whenever page copy is about
  rats, mold or refuse — so "the manual is unretrievable" can persist as "the
  manual never reaches the top 6." Grouping rows by code section cuts the
  matrix to about 61 longer chunks and is the recorded fallback, for exactly
  that reason rather than for tidiness. **Measure before reaching for it**, and
  measure it as "does an audit of a pest page still cite `hhvc-standards`".
- **Category is derived from the first path segment under `docs/source/`**, so a
  new corpus folder files itself with no code change — which is exactly how the
  scraped SF.gov snapshots and `docs/source/karl-gitbook/` work.
- **The outside documents are listed explicitly rather than moved.** Both canon
  files, the copilot mirror and `tests/doc-counts.test.js` name those paths, and
  a merged PR links them; relocating a document to satisfy an ingestion glob is
  the tail wagging the dog.
- **The mockup pages are projected to markdown at ingest time and not
  committed** — headings become `##`/`###` so the existing chunker splits them
  the same way, and the `karl` placement notes are included because they carry
  the CMS rationale a reviewer actually asks about.
- **`mockup-draft` is the dangerous one, and it is about a quarter of the corpus.**
  It is DRAFT copy nobody has approved, including the page being audited. The
  source tag in the prompt now carries `category`, the system prompt spells out
  what each one is worth, and it says in terms that draft copy must never be
  cited as the authority a finding rests on — otherwise an audit can cite the
  proposal as evidence for itself. The value is resolved from the matched row,
  never echoed from the model, and it travels with the citation shown to the
  reviewer.
- **Folder `README.md` files are excluded**, which is how a folder-level note
  (like the snapshot provenance in `docs/source/sfgov-live/README.md`) stays out
  of the citable set.
- **Corpus definition is separate from ingestion on purpose**:
  `tests/knowledge-sources.test.js` covers which documents exist and how a page
  projects, with no Gemini key and no embedding call. Measured after this
  change: **95 documents, 1230 chunks** (re-measured 2026-08-16) —
  `hhvc-policy` 46 docs / 714 chunks, `mockup-draft` 29 / 233, `karl` 4 / 102,
  `hhvc-standards` 1 / 75, `sfgov-live` 7 / 52, `karl-gitbook` 5 / 28,
  `sfgov-style` 2 / 24, `sfds` 1 / 2. Was 78 documents / 812 chunks on
  2026-08-15, before `docs/source/karl-gitbook/`, the standards manual, the IPM
  and disease-risk references, the Article 11 handbook and the compliance
  matrix came in — the matrix alone is 204 of those chunks, which is why
  `hhvc-policy` jumped 510 to 714 while gaining one document. **Measure with
  the real pages** — `collectKnowledgeSources()` called with no `pages` option
  omits `mockup-draft` entirely and returns a number that looks like a
  regression.
- **Retrieval is still brute-force cosine in JS.** 1230 chunks ranks in
  microseconds; pgvector would add an extension dependency for no measured win.
- **Re-ingest is yours to run and is not free.** `bun run ingest` makes real,
  billed Gemini embedding calls, so nothing in CI or the build does it — a
  corpus change is not live on a deployment until someone runs it.

### Reviewer sign-in (`/api/session`)

The API is bearer-gated and the browser bundle is public, so a token can never
ship in it — which left every reviewer pasting one by hand, and is the reason
sync went unused for months. **Railway removed the constraint that forced
that**: `server.ts` serves the app and `/api/*` from one origin, so a cookie it
sets comes back automatically.

- **`POST /api/session`** takes `{password}`, compares it constant-time against
  `REVIEW_SESSION_PASSWORD`, and sets an `HttpOnly; Secure; SameSite=Strict`
  cookie. `GET` reports `{active, loginAvailable}` — deliberately ungated, since
  it is how a browser learns it _can_ become a principal, and gating it would be
  circular. `DELETE` signs out.
- **The cookie is a signed assertion, not a stored session**:
  `<principal>.<expiry>.<HMAC>`, verified per request. No session table, nothing
  to replicate between instances, nothing lost on restart. The key is derived
  from the configured API tokens, so **rotating `REVIEW_API_TOKEN` invalidates
  every outstanding session** — which is what you want from a rotation.
  `REVIEW_SESSION_SECRET` separates the two lifecycles if a deployment wants
  that.
- **A session gets `review:read` and `review:write` only — never
  `ai:generate`.** AI calls cost money per request, so a shared password that
  also unlocked generation would make one leaked password an unbounded bill. A
  cookie-authenticated AI request gets 403, not 401.
- **Bearer tokens still win when both are present.** A script running with a
  scoped token in a browser that also holds a session must get the token's
  roles, so the cookie is only consulted after the bearer loop finds nothing.
- **Sign-in attempts are throttled globally** (10 per minute), not per
  principal — a sign-in has no principal yet, and keying on client IP is not
  trustworthy behind a proxy this server does not control. Blunt on purpose.
- **CSRF control is `SameSite=Strict`**, plus the existing origin allowlist and
  the JSON content type the routes require; a cross-site form post cannot reach
  them.
- **`Secure` is dropped only on plain-HTTP localhost**, or `bun run dev:api`
  and local verification would silently stop receiving the cookie.
- Unset `REVIEW_SESSION_PASSWORD` → `POST` answers **501** and sync stays
  token-only. Fails closed like everything else here.

### Review-state sync backend (optional)

`server.ts` optionally serves a small sync API alongside its static file
serving, backed by Postgres or SQLite depending on `DATABASE_URL` (see
"Where review records live" above) — entirely additive, off by default, and
fails closed (501) rather than open if unconfigured.

**Sync runs automatically now, and that is the change that makes the server the
record of truth rather than a place a reviewer occasionally remembers to send
things.** Three rules hold it together, and none of them may be relaxed
casually:

- **Pull once at init, push per page on a 3s debounce after the autosave.** The
  autosave still writes localStorage synchronously and the push is a follow-up
  that is allowed to fail — `scheduleAutoPush()` is called AFTER the write, never
  instead of it, so a dropped network never costs a keystroke.
- **No push may precede the first pull.** A push carries the browser's whole
  snapshot plus its `synced_at` baseline; pushing before pulling means pushing a
  baseline this browser has never observed, which `putReviewPage` rightly answers
  with 409 — turning every fresh browser's first edit into a conflict.
  `startAutoSync()` gates every push behind that one pull and is idempotent.
- **The client still never merges on the push path.** The server merges with
  `updatedBy: 'sync'`; doing it here too would append a history entry per
  debounce, the flood the autosave path exists to avoid.

**Offline recovery is a catch-up push, not an unload handler.**
`pushDirtyPages()` runs after the initial pull and sends every record with an
explicit `local_dirty === true`. An unload handler is the obvious thing to reach
for and the wrong one — `beforeunload` cannot await a promise and `sendBeacon`
cannot carry the `Authorization` header this API requires. Only an explicit
`true` is pushed: an ABSENT flag means unknown provenance, and pushing those
would blast a browser's legacy history at the server as new work.

**The default endpoint is the origin the page was served from**, not a baked-in
hostname. The old hardcoded URL still named a Railway deployment that no longer
existed. Same-origin is correct now because `server.ts` serves the app and
`/api/*` from one port; on a static host with no runtime it resolves to an
origin that 404s, so sync fails closed and the tool stays local-only. The
**token** still has no default — the bundle is public.

- **Routes**: `GET /api/review-state` (full state, same shape as
  `window.reviewState.read()`); `PUT /api/review-state/pages/:pageKey` (merges
  a patch via the shared `mergeReviewRecord()` — `server.ts` imports
  `js/review/review-merge.js` directly, the same file a `<script>` tag loads
  client-side — and returns the merged record). Every write is scoped to one
  `page_key`; the server never wholesale-replaces the table. The PUT body is
  capped at `MAX_REVIEW_BODY_BYTES` (1 MB) via the same streaming
  `readBodyWithLimit()` the AI routes use, in front of the parse — so an
  oversized body never reaches `mergeReviewRecord` and a rejected write is
  never partial. **Deliberately larger than the AI cap:** `history[]` is
  append-only and the client pushes the whole record, so this bounds a page's
  entire review life, not one edit. Too low and it is a permanent sync lockout
  — 64 KB measured at ~70 recorded rounds with long notes.
- **Auth**: see [Optional API access hardening](#optional-api-access-hardening).
  The legacy token remains broad for compatibility; production deployments
  should use per-token principals and grant only `review:read`/`review:write`
  to sync reviewers.
- **Storage**: a `review_pages (page_key, record, updated_at)` table, created
  at boot by `build_scripts/storage.js` in whichever store is configured —
  Postgres when `DATABASE_URL` is set, SQLite at `DATA_DB_PATH` otherwise
  (default: gitignored `.data/review-state.local.db` for local dev; point at a
  mounted volume in production). **The `record` column is NOT the same type in
  both: `JSONB NOT NULL` on Postgres, `TEXT NOT NULL` on SQLite**, which is a
  behavioural difference rather than a schema detail — SQLite hands the column
  back as a string to parse, while the Postgres driver returns an
  already-parsed object. See "Where review records live" for that seam's own
  rules.
- **Client**: `js/sync/review-state-sync.js`, a no-op unless configured. Its
  settings live under their own `hhvcReviewSyncConfig` localStorage key,
  separate from `hhvcManagerReviewState:v1` on purpose — the token must never
  round-trip through the shareable CSV/JSON export/import/backup files. **Sync
  is automatic as of 2026-08-14** — `startAutoSync()` pulls once at init,
  `scheduleAutoPush()` pushes one page on a 3s debounce AFTER the autosave has
  written localStorage, and `pushDirtyPages()` sends anything saved while the
  server was unreachable; the manual Pull/Push buttons remain for explicit
  use. What keeps sync-triggered history entries bounded is no longer the
  absence of a timer but the push path never merging client-side — the server
  merges with `updatedBy: 'sync'`.
- **Push vs. pull differ on purpose**: push sends one page's full record and
  accepts the server's merged response as authoritative for that page; pull
  is last-write-wins **per page**, never a field-level re-merge client-side
  (the server's `history` is already merged — re-merging it would duplicate
  entries, and treating a full local snapshot as a "patch" onto the server's
  record would let stale local copies of fields another reviewer changed
  silently overwrite them).
- **Never compare a browser-clock timestamp against a server-clock one.**
  `pullFromServer` decides each page from two clock-independent facts:
  does the server hold a revision this browser hasn't observed
  (`serverRecord.updated_at > localRecord.synced_at` — _both_ server-issued,
  since `synced_at` is only ever assigned from a sync response), and does
  this browser hold unpushed work (the explicit boolean `local_dirty`)? A
  local record's `updated_at` comes from the browser's own clock and must
  never take part: on a browser running behind the server, a genuine
  unsynced edit looks older than an untouched server record and used to be
  silently overwritten by it. `local_dirty` is set by the local write paths
  (autosave only when content actually changed, per `reviewContentEquals`;
  every `mergeReviewRecord` call except the server's own
  `updatedBy: 'sync'`) and cleared only by a real push/pull. It is a genuine
  boolean, hence the explicit branch in `js/review/review-state-validation.js` —
  the generic `String()` coercion there would turn `false` into the truthy
  string `'false'`. Only an **explicit `false`** means clean: records
  written before the field existed don't carry it (the storage version was
  deliberately not bumped, the field being additive), and treating
  "missing" as "clean" would let the first pull after an upgrade overwrite
  reviews that were never pushed. The absence has to survive autosave too:
  `nextLocalDirty()` (`js/review/ux-improvements-state-sync.js`) returns
  `undefined` for an unchanged legacy record instead of collapsing it to a
  boolean, since a content-neutral save would otherwise write an explicit
  `false` and grant the pull path the very permission this rule withholds.
- **A divergence is surfaced, never guessed.** A new server revision _and_
  unpushed local edits means neither side has seen the other's work; the
  record is left completely untouched (no content change, and no `synced_at`
  bump, which would let the next push sail through the server's staleness
  check) and reported in `conflicts`, with the server's copy in
  `conflictRecords`. `resolveConflict(pageKey, 'server'|'local',
serverRecord)` is the only way out, one page at a time — `'server'` adopts
  the server copy and clears `local_dirty`; `'local'` keeps local content
  but records the server's revision as observed so the next push stops being
  rejected. The sync controls render a button pair per conflicted page. Each
  resolution is bound to the endpoint that produced it (`pullFromServer`
  returns `apiUrl`, `resolveConflict` refuses a mismatch, and saving new
  settings clears the panel): a stale row would otherwise import another
  deployment's content, and its `'local'` branch would re-mint the exact
  `synced_at` baseline `writeConfig` had just cleared.
- **A resolution is bound to the _divergence_ too.** A row asserts "the
  server holds a revision this browser hasn't observed", and that can stop
  being true underneath it: a push whose PUT reaches the server before an
  overlapping pull's GET, but whose response lands after, makes the pull
  report a conflict against this browser's **own** content and then quietly
  reconcile the record. `resolveConflict` refuses when
  `serverRecord.updated_at <= localRecord.synced_at` (both server-issued,
  so the no-cross-clock rule holds) — acting on such a row adopts a revision
  the page already moved past, discarding anything edited since the push.
  No misfire on a genuine conflict: `pullFromServer` reports one only when
  the server revision is _newer_ than `synced_at`, and leaves `synced_at`
  alone for conflicted pages. `pruneReconciledConflicts()` after a push and
  the mutually-disabled Push/Pull buttons are hygiene on top, not the
  mechanism — either call can be made programmatically.
- **That binding starts at _request_ time.** `pullFromServer` and
  `pushPage` capture `readConfig().apiUrl` before calling `apiFetch` and
  re-check it (`assertEndpointUnchanged()`) before touching state, so a
  response that outlived its configuration is rejected rather than applied.
  Reading the endpoint in the `.then()` instead is the bug it fixes: a pull
  from X landing after the reviewer saved Y gets labelled `Y`, passes
  `resolveConflict`'s guard, and writes X's revision into `synced_at`
  under Y.
- Switching the sync server URL (`writeConfig`) clears every local page's
  `synced_at` **and deletes its `local_dirty` flag**, since both only mean
  something relative to the deployment that issued them. A `false` dirty
  flag asserts "matches what the server has" — a judgement made against
  the _old_ server, so carrying it over lets the first pull from the new
  one see a new revision plus an explicitly clean record and overwrite the
  local decision/notes. It's `delete`d rather than forced to `true`:
  absent is the honest state (unknown provenance) and is already what
  `pullFromServer` treats as possibly-unpushed. There is deliberately **no
  "both non-empty" guard** on that comparison: clearing settings then
  pointing at a different server is two transitions (`X` → `''` → `Y`), and
  requiring both sides to be non-empty would skip the clear on both,
  carrying `X`'s baselines to `Y`.
- **A superseded pull must not drive the conflict UI.** Two Pull clicks put
  two GETs in flight with no ordering guarantee, and
  `assertEndpointUnchanged` can't help — both go to the _same_ endpoint. A
  module-level generation counter stamps each `pullFromServer()` call, and
  its result carries `stale: true` when a later pull started while it was
  in flight. Applying either response's _state_ is safe (last-write-wins
  per page regardless); the conflict panel is not, since a stale empty
  conflict list would erase resolution controls a newer pull correctly
  populated. The guard lives in `pullFromServer`, not the click handler, so
  it's unit-testable and inherited by any caller; the button is disabled
  for the duration as well.
- **Deployment**: run `server.ts` with either a generated
  `REVIEW_API_TOKEN` or the documented `REVIEW_API_PRINCIPALS` secret
  configuration (never committed). **Which script depends on whether the build
  already ran:** `bun run serve` starts the server alone and is what a platform
  that ran its own build step uses (Railway's `startCommand`); `bun run start`
  is `build:railway && serve`, right for a fresh checkout and wasteful on a
  platform that already built — see "Deploying — Railway is the live host" for
  why that distinction has bitten this deployment. **The persistent volume is the SQLite-only
  half:** with `DATABASE_URL` set the managed database holds the data and no
  volume or `DATA_DB_PATH` is involved (what Railway does); without it the
  deployment falls back to SQLite, which needs a volume mounted and
  `DATA_DB_PATH` pointed at it or every restart starts empty. Apply the reverse-proxy/identity-aware edge
  control described above for public or replicated deployments. Local dev and
  any static-only deploy (the `build:railway` bundle served without `server.ts`,
  so these routes have no runtime) are unaffected either way.
- **Tests**: `tests/review-merge.test.js` (unit),
  `tests/review-api-server.test.js` (spawns `server.ts` against a temp SQLite
  DB, exercises auth/merge/isolation over real HTTP), and
  `tests/review-api-postgres.test.js` — the same routes against a **real
  Postgres**, **skipped unless one is reachable** (`TEST_DATABASE_URL`, else a
  local server on the default port), so CI runs it as a no-op. It is the only
  suite that exercises the production driver's compare-and-swap, which the two
  drivers express differently and where a lost update is silent; its race test
  issues two pushes carrying the same baseline and asserts exactly one 409.
  See the test inventory above for the fuller write-up rather than restating it.

### AI assist backend (optional)

`server.ts` also hosts an optional content-drafting API under `/api/ai/*`,
backed by `build_scripts/ai/`. Same posture as the sync backend: additive, off
by default, failing closed.

- **Two independent gates.** The shared optional API authorization
  configuration described above (legacy `REVIEW_API_TOKEN` or
  `REVIEW_API_PRINCIPALS`) decides whether the API exists; no configuration
  makes every actual `/api/ai/*` route 501. A CORS `OPTIONS` preflight remains
  unauthenticated because browsers cannot attach the bearer header to it, but
  it must pass the exact-origin policy and grants no role. `ai:generate` is
  required for every AI route. `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` decides
  whether generation works; unset makes `generate` and `models` 501 while
  `capabilities` still answers. That asymmetry is deliberate — `capabilities`
  is the browser's discovery endpoint, and a 501 there cannot be told apart
  from "no server at all".
- **The provider gate lives inside each route, not before routing**, so an
  unknown path answers 404 rather than 501 claiming the route exists.
- **Two providers, behind a registry.** `build_scripts/ai/providers.js` holds
  `provider-anthropic.js` and `provider-gemini.js` behind one list; nothing in
  `index.js` or `server.ts` names a provider. A third is a require plus a line
  there. Every entry exports the same surface: `name`, `label`,
  `isConfigured()`, `getModel()`, `listModelIds()`, `normalizeUsage()`, and
  `generateObject({system, userPrompt, jsonSchema, signal})`. Configuration is
  read from the environment **per call**, not snapshot at require time — the
  registry is a module singleton `server.ts` imports once at startup, so caching
  it would freeze the first environment it ever saw.
- **Registration order is the preference order.** An unnamed request runs on the
  first _configured_ provider (Claude, then Gemini). A request naming an
  unconfigured provider is a **400**, never a silent fallback — running a Gemini
  request on Claude would attribute one model's output to another in the panel's
  meta line and in the downloaded module. "Nothing configured at all" stays a
  501: the server genuinely cannot, rather than merely lacking what was asked for.
- **Shared error types live in `build_scripts/ai/errors.js`**, not in a provider
  module. `RefusalError` is raised by both providers from entirely different
  signals — Claude's `stop_reason: 'refusal'`, Gemini's `promptFeedback.blockReason`
  or a `finishReason` of `SAFETY`/`PROHIBITED_CONTENT`/`BLOCKLIST`/`SPII` — so
  `server.ts` maps 422 with one `instanceof` instead of a per-provider branch
  that rots the day a provider is added. `provider-anthropic.js` re-exports it,
  since that was the documented import site.
- **Usage is normalized at the provider boundary** to
  `{inputTokens, outputTokens, totalTokens}`, because `addUsage()` sums usage
  across the validation retry field by field and Anthropic's `input_tokens` and
  Gemini's `promptTokenCount` would otherwise sum into something meaningless.
  Gemini's `totalTokenCount` is trusted over input+output: thinking tokens are
  billed on top, so recomputing understates exactly the thinking-heavy requests
  this feature makes. Provider-native counters ride alongside as
  `usageByAttempt[]` rather than inside the sum — `addUsage` keeps the _first_
  attempt's value for non-numeric fields, so a nested raw object in the total
  would claim attempt one's numbers covered every attempt.
- **Anthropic's input total is all THREE counters**, per the API's own
  definition: `input_tokens` **+** `cache_creation_input_tokens` **+**
  `cache_read_input_tokens`. They are reported separately, not folded in. This
  is not a rounding detail here: `prompts.js` inlines the whole vendored style
  corpus and marks it `cache_control` precisely so it is cached, so on a warm
  request nearly the entire prompt is billed through `cache_read_input_tokens`
  and `input_tokens` is a small remainder. Reading only that counter reported
  **42** input tokens for a request that really used **18042** — understating
  usage by most of the prompt on exactly the requests the caching exists to
  make cheap.
- **The `provider` enum is read from the registry, never written out.**
  `schemas.js` builds it from `allProviderNames()`. A second hardcoded list
  silently breaks the "a require plus a line in `REGISTRY`" contract:
  `capabilities` would advertise the new provider and the browser picker would
  send its name, but the schema would reject the request as malformed before
  `resolveProvider` ever ran — a failure that reads as a client bug rather than
  a missed registration.
- **Routes**: `GET /api/ai/capabilities` (per-provider `providers`, `models`,
  `providerLabels`, and `defaultProvider` — every _registered_ provider, including
  unconfigured ones, so the panel can tell "no key for Gemini" from "no Gemini
  here"), `GET /api/ai/models` (queried live, never hardcoded; settled per
  provider so one bad key does not blank the other's list),
  `POST /api/ai/generate` (`{task, prompt, page?, provider?}`, Zod-validated).
- **Env**: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-opus-5`),
  `AI_EFFORT` (default `high`), `ANTHROPIC_BASE_URL` (tests only);
  `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-pro`),
  `GEMINI_MAX_ATTEMPTS` (default 2), `GEMINI_TIMEOUT_MS`, `GEMINI_BASE_URL`
  (tests only). Keep them in the gitignored `.env.local`.
- **Gemini specifics that a naive port gets wrong.** Use `responseJsonSchema`,
  not `responseSchema` — the latter takes a narrower OpenAPI subset, and the
  wider one is what lets `PAGE_OUTPUT_SCHEMA` be shared byte-for-byte instead of
  forked into a second copy `tests/ai-assist-schema.test.js` would have to guard
  twice. Check `promptFeedback.blockReason` **and** `candidates[0].finishReason`:
  the first covers a blocked _input_ where no candidate exists at all, and
  checking only the second makes those surface as "returned no text" and read as
  an outage. Both are checked before touching content, for the same reason the
  Claude path checks `stop_reason` first. `finishMessage` looks like the refusal
  explanation and is always absent — it is Vertex-only and the SDK's converter
  drops it on the Developer API path — so the explanation is built from the
  blocked `safetyRatings` entries instead. `httpOptions.retryOptions.attempts`
  defaults to **5**, which composes as badly as the Anthropic default did: two
  validation attempts times five is ten upstream calls per click, so it is
  pinned to 2. There is no `cache_control` equivalent; Gemini caches implicitly
  on a prefix match, which is exactly what `prompts.js`'s byte-stability rule
  already provides. API-key auth only — `@google/genai` also speaks to Vertex,
  but that is a different credential story than a single `GEMINI_API_KEY`.
- **Every input is bounded, and the bound is enforced while reading.** `prompt`
  caps at 8000 characters, but `page` is serialized into the provider prompt
  just the same — so it carries its own limits (96 KB serialized, 12 levels
  deep). The body goes through `readBodyWithLimit()`, which streams `req.body`
  and stops at the first byte past 128 KB. `await req.text()` is the wrong
  tool: it buffers everything before anything can measure it, so a chunked or
  Content-Length-lying client allocates freely and a later 413 does not give
  that back. The Content-Length pre-check stays as a cheap first pass, but **it
  triggers at the DRAIN limit (8× the cap), not at the cap** — answering from it
  means never touching `req.body`, leaving the client's payload unread in the
  socket and corrupting the very next request on that keep-alive connection.
  That is the same failure the drain branch below prevents, reached from the
  other direction; it surfaced as a 431 (Bun reading leftover body bytes as a
  header block) on whichever test ran next, and it is why the pre-check must
  stop short of the range `readBodyWithLimit` handles cleanly. Between the cap
  and the drain limit, falling through costs one drain and returns the identical
  413 with the connection intact. The count
  is in **bytes, not characters** — `String#length` against a byte limit lets
  multi-byte UTF-8 through at ~3× the cap. Depth is measured iteratively, never
  recursively: a recursive walk over attacker-supplied nesting is itself the
  denial of service it exists to detect.
- **Past the cap it stops accumulating but keeps draining.** Cancelling the
  reader leaves the connection framed mid-request, so the client's _next_
  request is read as garbage and gets an empty-bodied protocol-level 400 from
  Bun — a 413 followed by an inexplicable failure on a valid follow-up.
  Dropping the accumulated text is what bounds memory; draining costs only
  bandwidth already in flight. `DRAIN_LIMIT_MULTIPLIER` (8×) bounds that too.
  The regression test must trickle chunks on a timer, or the client finishes
  sending before the server reads and the bug hides.
- **The `page` cap measures the string actually sent.**
  `serializePageForPrompt()` is shared by the size refinement and
  `buildContentUserPrompt`. They used to differ (compact measured,
  pretty-printed sent), so a page could measure ~100 KB and arrive ~4x larger.
  Real pages expand only ~1.2x, so nothing legitimate is rejected.
- **Cancellation is decided by signal state, not the error's shape.** The SDK
  client sets `maxRetries: 1` and a 150s per-call timeout; the route combines
  `req.signal` with `AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS)` (default 240s)
  and hands **both** to `aiErrorResponse`, which maps `client.aborted` → **499**
  and `timeout.aborted` → **504**. Matching on the error does not work: the SDK
  throws `APIUserAbortError` / `APIConnectionTimeoutError`, both inheriting
  `name` `"Error"` with no `status`, so a `name === 'AbortError'` test never
  fired and every cancellation was logged as a 500. `AbortSignal.timeout()`
  reports `"TimeoutError"` besides. Signal state is also provider-agnostic.
  The 504 path is tested against a slow stub — 499 is not observable, since the
  client that aborts cannot read the response.
- **`provider-anthropic.js`'s own `classifyAbort()` matches
  `constructor.name`, never `instanceof` — and it lives in the provider now,
  not in `server.ts`'s fallback.** Neither signal is aborted when the SDK's
  own per-call timeout fires first — which a short `ANTHROPIC_TIMEOUT_MS`, or
  `ANTHROPIC_MAX_RETRIES=0` removing the retries that would carry the call
  past the route budget, makes routine — so this is a live path, not a safety
  net: `classifyAbort()` throws `ProviderTimeoutError`, caught by
  `aiErrorResponse`'s `ProviderTimeoutError` branch (**504**), mirroring
  `provider-gemini.js`'s own `classifyAbort()` (see the next bullet). This
  used to be a `constructor.name` fallback arm inside `server.ts` itself, and
  was dead there for two reasons: the SDK's `APIUserAbortError`/
  `APIConnectionTimeoutError` both inherit `name` `"Error"` with no `status`
  (the same issue the bullet above describes), **and** `@anthropic-ai/sdk`
  ships separate `require`/`import` builds — `server.ts` imported it while
  `build_scripts/ai/provider-anthropic.js` requires it, so an `instanceof`
  check there compared the thrown error against a different copy of the same
  class and was permanently false. Measured at the time: an SDK timeout
  returned **500**, not the 499 the code read as. Moving the match into
  `provider-anthropic.js` — the same module that requires the SDK — closes
  the dual-package hazard outright rather than working around it with
  `constructor.name`, and means `server.ts` needs no SDK import and no
  SDK-specific knowledge at all: its own fallback is now a provider-agnostic
  DOMException `error.name` check (`"AbortError"`/`"TimeoutError"`) for
  whatever a provider's own `classifyAbort()` doesn't recognize and rethrows
  untouched.
- **Gemini's timeout has to be normalized at the provider, because its SDK
  makes it unrecognizable at the route.** `@google/genai` implements
  `httpOptions.timeout` as a bare `abortController.abort()` — no reason — which
  rejects with a `DOMException` whose `name` is `"AbortError"`: byte-identical
  to a reviewer pressing Cancel, and so answered **499 "Generation was
  cancelled."** for a request nobody cancelled. `constructor.name` cannot help
  here the way it does for Anthropic; it is `"DOMException"`. The caller's
  signal is the only thing that still distinguishes the two, and it is in scope
  only inside the provider, so `classifyAbort()` in `provider-gemini.js` raises
  a `ProviderTimeoutError` when the SDK aborted and the caller's signal did
  **not** — and rethrows untouched when it did, so a genuine cancel still
  reaches the signal branches. `ProviderTimeoutError` lives in `errors.js` for
  the reason `RefusalError` does: it belongs to no provider, and normalizing it
  keeps `aiErrorResponse` one `instanceof` instead of a per-provider branch.
- **Numeric env tunables are range-checked, not merely parsed.**
  `numberFromEnv` (`build_scripts/ai/env.js`) rejects NaN, Infinity, negatives,
  fractions, and anything outside `[min, max]` (default max
  `Number.MAX_SAFE_INTEGER`), warning and falling back rather than throwing.
  `Number.isFinite` is not sufficient: `AI_REQUEST_TIMEOUT_MS=1e20` is finite
  and `AbortSignal.timeout()` rejects it, and that call sits outside the
  generate route's `try` — so the value becomes an unmapped 500 on every
  generation, the very failure the helper exists to prevent. Both timeouts also
  cap at one hour and `ANTHROPIC_MAX_RETRIES` at 10.
- **The retry carries the rejected draft, not just the failures.** Each API
  call is stateless, so "fix these and change nothing else" is only followable
  if the draft travels with the instruction. Usage is summed across attempts
  for the same reason: reporting only the last call understates exactly the
  requests that cost the most.
- **The draft is checked under two different sentinel keys.** `data-checks.js`
  uses one `pages` object both for what to walk and for which targets resolve,
  so filing the draft under `__generated__` made that string a resolvable
  target. Running each check under `__generated__` and `__generated_probe__`
  and unioning the broken targets closes that with no duplicated traversal.
- **Validation is the feature.** `build_scripts/ai/validate-output.js` runs a
  generated page through `build_scripts/schema.js`,
  the `data-checks.js` invariants, and `js/standards/plain-language.js`'s mandates — then
  names the failures back to the model for exactly one retry. Results always
  return 200 with issues attached, since a draft failing one rule still helps a
  reviewer who can see which rule.
- **The system prompt must stay byte-stable.** It inlines the vendored
  `docs/source/sfgov-style/` corpus behind a `cache_control` breakpoint;
  caching is a prefix match, so anything variable in it kills the cache.
- **Never writes anything** — no filesystem, no review state, no `pages/*.js`.
  Standards manual §1.11 bars an automated agent from setting a page status to
  "Approved to Move = Yes" — quoted verbatim in
  `docs/source/sfgov-style/writing-and-style.md`, and narrower than the
  "forbids automated approval" this line used to claim — and SF.gov's AI
  guidelines require disclosing generative-AI use, so every successful
  `generate` result
  carries a `disclosure` string — scoped to that shape only (`capabilities`
  advertises `disclosureRequired: true`, `models` returns bare ids, errors
  carry none). Both browser export paths carry it: Download and Copy emit the
  same `buildPageModuleSource()` output. So the field's presence is not a test
  for whether a payload holds generated content.
- **Tests**: `tests/ai-assist-server.test.js` (spawns `server.ts` against a stub
  Anthropic endpoint — no API key, CI never makes a paid call) and
  `tests/ai-assist-schema.test.js` (guards the structured-output schema against
  drifting from the Zod page schema).

  **One test in that file carries a bounded retry and a 20s budget, and both are
  load-bearing** (fixed on `main` in #106). The Content-Length pre-check answers
  413 with `Connection: close` while the client's declared body is still
  unsent — correct, since the socket genuinely cannot be reused — but Bun's
  `fetch` returns that socket to its keep-alive pool anyway, and the next
  same-origin request that draws it **stalls rather than erroring**. That is why
  a catch matching only `ECONNRESET` never fired: there is no error to catch, so
  the request never settled, the test burned its whole default 5s budget, and
  bun tore down the spawned server — cascading `ConnectionRefused` into the other
  21 tests in the file. One root cause, 21 collateral failures, and the whole
  thing read as a dead server for four consecutive red runs on `main`.

  It was never a dead server. Measured against the same wedged process: a raw
  socket gets `HTTP/1.1 413` with `Connection: close` and the server serves the
  next connection normally, and a request to the `localhost` spelling (a
  different pool key, same server) answers 200 immediately. So the fix belongs on
  the client side of the test — `AbortSignal.timeout()` bounds the poisoned
  attempt, the catch matches a hang as well as a reset, and the test's own budget
  has to exceed that timeout or it dies mid-retry and still looks like a server
  failure. Do not restore the default 5s budget, and do not narrow the catch back
  to `ECONNRESET`.

### RAG knowledge base (optional)

`compliance-audit` is a second `/api/ai/generate` task alongside `content`: a
grounded compliance audit of the open page, citing this repo's own
`docs/source/` corpus instead of the model's unaided judgment. Same posture as
the rest of the AI backend — additive, off unless configured, fails closed,
never writes anything, and every result carries the same `disclosure` string.

- **Corpus is `docs/source/**/\*.md`, `README.md`excluded, publication status
  not filtered.**`build_scripts/ingest-knowledge.js`globs the whole tree
  except folder-index`README.md`files — including the one file named`DRAFT-NOT-FOR-PUBLICATION`, on an explicit reviewer decision. The
  alternative was the ingestion script silently deciding what counts as
  citable, which is the failure mode this feature exists to avoid.
- **One new table, same store as `review_pages`.** `knowledge_chunks` lives
  wherever `build_scripts/storage.js` points — Postgres when `DATABASE_URL` is
  set, SQLite at `DATA_DB_PATH` otherwise — rather than a second database to
  configure. Both the write path (`build_scripts/ingest-knowledge.js`) and the
  read path (`build_scripts/ai/knowledge-retrieval.js`) go through that seam, so
  an ingest writes where the server reads. They did NOT, briefly, and the
  failure was silent: on Postgres the read path opened an empty local SQLite
  file, so `compliance-audit` reported itself unready however many times anyone
  ingested. The two processes cannot
  disagree on the schema, and ingestion never assumes the server ran first.
- **Chunking splits on headings, then on size.**
  `build_scripts/knowledge-chunking.js` splits on `##`/`###` headings, then
  sub-splits anything over 500 words at paragraph boundaries with a 50-word
  overlap, and prefixes every chunk with its heading path before embedding —
  so a boundary fact keeps its context and a chunk carries its own section
  location with no join back to the source file needed.
- **Embeddings are Gemini-only** — Anthropic has no embeddings API — so
  `compliance-audit` needs `GEMINI_API_KEY` even on a deployment generating
  with Claude. Default model `gemini-embedding-001`, overridable via
  `GEMINI_EMBEDDING_MODEL`. (Was `text-embedding-004` until a real `bun run
ingest` run 404'd on it — retired; verify against `client.models.list()`
  filtered to `embedContent` support, not a doc example, before trusting any
  hardcoded id here again.)
- **Retrieval is brute-force cosine similarity in JS, not a vector-index
  extension.** `build_scripts/knowledge-search.js` ranks the full corpus
  (~150-200 chunks) by cosine similarity in microseconds at this size; a
  loadable extension like `sqlite-vec` would buy nothing here and adds a
  native-binary deployment risk against Railway for no benefit. Dual-exported
  like `js/review/review-merge.js`, so ranking is tested against synthetic embeddings
  with no live Gemini call and no live DB.
- **Re-ingestion is idempotent per file, and always full.** `bun run ingest`
  deletes and reinserts each file's rows in one transaction, reprocessing
  every file on every run rather than diffing — so a re-run after editing
  `docs/source/` or changing `GEMINI_EMBEDDING_MODEL` is always safe, and no
  stale mix of two embedding models can accumulate. Manual, like
  `bun run export` — not part of `bun run build`, since it needs a real
  (billed) Gemini call CI must not make.
- **`GET /api/ai/capabilities` reports `knowledgeBase: {ready, chunkCount}`**
  so the browser can distinguish "no Gemini key" from "key present, nobody's
  run `bun run ingest` yet" — different states, different copy.
- **Citations are checked against the retrieved set, not accepted as free
  text.** Findings cite chunk ids (`${source_file}#${chunk_index}`), not a
  restated source/heading — the failure mode this guards against is a
  plausible-sounding citation that was never actually retrieved.
  `build_scripts/ai/validate-compliance-audit.js`'s `findInvalidCitations()`
  checks every cited id against what was retrieved for that request, and
  rejects an empty `citedChunkIds` too. A bad citation triggers one retry
  naming the specific finding and id; a finding still bad after that retry is
  returned anyway (same "always resolves with the draft" rule as `content`)
  but flagged `valid: false` with the bad id in `issues`. The
  `source_file`/`heading_path` shown to a reviewer is resolved server-side
  from the matched row, never echoed from the model.
- **The route gates on knowledge-base readiness separately from the generic
  no-provider gate.** `hasConfiguredProvider()` still gates first, same as
  `content`; past that, `compliance-audit` checks Gemini-configured **and**
  `knowledge_chunks` non-empty, answering 501 with which half is missing.
  `generateComplianceAudit()` (`build_scripts/ai/compliance-audit.js`) is a
  sibling to `generateContent()`, not a generalization of it — its own retry
  loop, rather than bending the existing task's machinery to fit a second,
  structurally different validator.
- **Never writes anything**, same as `content` — no filesystem, no
  review-state write, no `pages/*.js` mutation, and every successful audit
  carries the same `disclosure` string for the same §1.11/AI-disclosure
  reasons.
- Full design rationale, including what was deliberately left out (a
  corpus-wide embedding-model table, a task-dispatching registry refactor of
  `generateContent()`), is in
  `docs/superpowers/specs/2026-08-07-rag-knowledge-base-design.md`.

### AI rewrite (optional)

A floating button that appears when a reviewer selects body copy in the mockup,
offering an AI rewrite of the containing field. `js/ai/ai-rewrite.js` is the
orchestrator (selection, request lifecycle, apply/undo), `js/ai/ai-rewrite-render.js`
the view (button, popover, positioning), and both ride the existing
`window.AiAssist.client`. Additive, invisible unless `/api/ai/*` is configured,
and it never writes to `pages/*.js`.

- **The selection picks the FIELD, not the substring.** `formatMarkdown()`
  escapes HTML and rewrites `[label](target)` into elements, so a DOM offset does
  not map back to an offset in the source markdown, and a selection spanning two
  elements has no coherent splice. The whole containing paragraph/bullet is sent
  and replaced; the popover shows it in full. Field text is read from page data
  via `getByPath`, never from `textContent` — the latter is rendered output.
- **`data-rewrite-field` paths use the ORIGINAL `page.sections` index.**
  `partitionSections()` redistributes sections into seven role buckets rendered
  in a fixed layout order, so render order is not source order. The index rides
  on a render-time shallow copy (`__sectionIndex`); a path built from render
  order rewrites the wrong section, silently. Its regression test is
  mutation-proven — confirmed to FAIL against a deliberately broken renderer,
  because the first version's negative assertion passed trivially.
- **Annotation is opt-in per call site.** `paragraphList`/`bulletList`/
  `renderSteps` emit nothing without a path prefix, which is how the v1 scope
  (paragraphs, bullets, step text — not cards, tables, callouts, `whatToKnow` or
  spotlight) is expressed.
- **`getByPath`/`setByPath` reject `__proto__`/`prototype`/`constructor`.**
  Without it, `setByPath(obj, '__proto__.x', v)` wrote through `Object.prototype`
  and polluted every plain object in the app — confirmed by exploit probe. These
  take paths straight from DOM attributes, which devtools can edit. `setByPath`
  also never creates intermediates; it returns `false` rather than inventing page
  structure no schema validated.
- **An applied rewrite is flagged `unverified: true`** ("AI-rewritten draft —
  verify before publishing"), reusing the existing pill rather than a new
  AI-specific flag, so AI-touched copy is distinguishable at a glance. Undo is
  one step, consumed on use.
- **The popover's position is clamped unconditionally.** Anchoring below the
  selection (flipping above) is a preference, not a guarantee: the mockup runs
  ~8,800px, so a selection below the fold puts both anchors off screen.
  `max-height: 70vh` bounds how tall it is, not where it sits — the buttons
  rendered unclickable until the clamp was added.
- **`generateRewrite()` is a SIBLING of `generateContent()`**, and
  `generateRequestSchema` is a discriminated union on `task`: `content` requires
  `prompt`, `rewrite-field` requires `fieldText` and declares none. Zod's
  `z.object` strips unknown keys, so a stray `prompt` on a rewrite is dropped,
  not rejected.
- **The validator checks link TARGETS, not whole links** — rewording a label is
  the point; dropping a target is a content regression nothing else catches.
- **`tests/e2e/ai-rewrite.spec.js` is the only layer that can cover this**: both
  modules are browser-only IIFEs with no `module.exports`, so there is no unit
  layer beneath it.

### Build outputs

- **`bun run build:singlefile`** (`vite build --mode singlefile`, via
  `vite-plugin-singlefile`) inlines every script and stylesheet into one portable
  `dist-singlefile/index.html`. It replaced the hand-rolled
  `build_scripts/build-single-file.js`. That output and `dist/` are
  **gitignored generated files; never hand-edit.** Edit sources, re-run `bun run build`.
- **`build_scripts/extract-pages.js`** (first half of `bun run export`)
  regenerates `data/page_inventory.{json,csv}`. `data/` is absent on a fresh
  clone (gitignored); this script creates it. Dev/serve never touches `data/`.
- **`build_scripts/sync-tracking-sheet.js`** (second half of `bun run export`,
  also `bun run sync-tracking`) regenerates the Google Sheets–ready tracking CSVs
  under `review/`. **`build_scripts/push-tracking-sheet.js`**
  (`bun run push-tracking`) three-way-merges against the live Master Control
  workbook (IDs/tab gids in `build_scripts/sheet-config.json`) and optionally
  pushes via the Sheets API. It needs a Google service-account key — gitignored,
  and it must stay that way (never commit `*-service-account*.json` or
  `.env.local`).
- **`bun run build:railway`** (what `railway.json` runs as its build command)
  runs `validate` →
  `build:app` (the real Vite production build) →
  `build_scripts/copy-workshop-form.js`. That copy step does **not** run the
  sub-app's Vite build — it copies whatever is checked into
  `forms/mosquito-workshop-request/dist`, so rebuild that form first
  (`bun run build:workshop-form`) after editing its `src` or the deploy ships
  stale assets. It fails loudly if the committed form HTML references assets that were
  never committed (the "form shell that never hydrates" regression).
- `server.ts` mirrors the same security headers (`X-Content-Type-Options`,
  `X-Frame-Options`, etc.) that `netlify.toml` declares for the retired static
  site, so the live Railway deploy and the archived Netlify config agree.

### Where review records live (`build_scripts/storage.js`)

One module decides the store and speaks its dialect; `server.ts` calls functions
and never sees a driver, a connection or a SQL string.

- **Postgres when `DATABASE_URL` is set** — Railway injects it from the managed
  Postgres service in `hhvc-manager-review`. **SQLite at `DATA_DB_PATH`
  otherwise**: local dev, `bun run dev:api`, and every server test.
- **SQLite is kept deliberately, not left behind.**
  `tests/review-api-server.test.js` spawns the real `server.ts` against a temp
  DB and asserts twenty-odd behaviours over real HTTP. Keeping the fallback is
  what lets that suite run with no service container in CI.
- **Every function is async, including the SQLite ones.** `bun:sqlite` is
  synchronous and `Bun.SQL` is not; giving them different shapes would push the
  difference back into `server.ts`, which is what the seam exists to prevent.
- **`updated_at` is TEXT in both drivers, never a timestamp type.** Every
  freshness check in this system is a string compare — the server's
  `existing.updated_at > patch.synced_at`, the client's
  `serverRecord.updated_at > localRecord.synced_at` — against ISO strings that
  only ever come from the server. Letting Postgres parse and reformat them would
  change those comparisons for values differing only in representation, and the
  failure mode is a silently lost update.
- **The `record` column is `JSONB` on Postgres and `TEXT` on SQLite, and it is
  passed to the driver as an OBJECT.** Not a schema detail: SQLite hands the
  column back as a string to parse while the Postgres driver returns an
  already-parsed object, which is why one helper normalizes both. The binding
  half is measured and counter-intuitive — interpolating
  `${JSON.stringify(record)}::jsonb` looks equivalent and stores a jsonb
  **string scalar** instead, where `jsonb_typeof` returns `"string"` and
  `record->>'decision'` stops resolving. Anything hand-writing a query or a
  migration against this column needs both facts.
- **The compare-and-swap is the load-bearing line.** SQLite gates the conflict
  branch with `WHERE review_pages.updated_at = ?` and reads `changes`; Postgres
  does the same and counts rows `RETURNING`ed. `RETURNING` rather than a
  driver-specific rows-affected field, because it is the portable way to tell a
  skipped conflict branch from a real write.
- **DDL runs at boot, not lazily on the first request.** Lazy was fine for a
  file only one process opens; two Postgres replicas racing the same
  `CREATE TABLE` on their first requests is not.
- **`knowledge_chunks` lives behind this seam too**, so `bun run ingest` writes
  wherever the deployment reads. Embeddings are raw little-endian Float32 bytes
  in both drivers — a BLOB in SQLite, `bytea` in Postgres.
- **The seam is verified on Postgres, not assumed**: the deployed database held
  **816 chunks across 78 documents** after a re-ingest on 2026-08-17, matching
  the on-disk measurement category for category. **That is a record of what one
  ingest wrote, not a standing guarantee** — the deployed count drifts behind
  the corpus the moment an ingested document is edited without a re-ingest, and
  it had twice: a reading of `chunkCount: 768` predated both
  `docs/karl-export-field-map.md` joining the `karl` category and the `sfds`
  category existing at all, and a later 812 was 4 short from edits to that
  file's own register. Read the live count from `/api/ai/capabilities` rather
  than from this line.
- **Ingesting against the deployed Postgres needs two services' variables**, and
  `railway run` supplies one service's at a time: `DATABASE_URL` belongs to the
  Postgres service and `GEMINI_API_KEY` to `web`. The deployed `DATABASE_URL`
  also names `postgres.railway.internal`, which does not resolve off-platform —
  rebuild it against `RAILWAY_TCP_PROXY_DOMAIN`/`RAILWAY_TCP_PROXY_PORT` rather
  than reusing the value the service itself sees.
- **Bun's Postgres client is built in** (`Bun.SQL`, Bun 1.3+), so this added no
  npm dependency — the same reason `bun:sqlite` was used in the first place.

### Deploying — Railway is the live host

**<https://web-production-9bb3b.up.railway.app>** is the deploy reviewers open.
Railway project `hhvc-manager-review`, service `web`, connected to this repo's
`main` branch, so a merge redeploys. Config lives in `railway.json`: build
`bun run build:railway`, start `bun run serve`.

- **`bun run serve`, not `bun run start`.** The `start` script is
  `build:railway && serve` — correct locally, wrong on a platform that already
  ran the build, where it would repeat the whole thing at boot. The bare `build`
  script is wronger still for a server: it also produces the single-file export
  and rebuilds the workshop form.
- **`server.ts` must exit 0 on SIGTERM, and that is a deploy concern rather
  than tidiness.** Railway retires a deployment by sending SIGTERM and reads the
  exit status that follows as the verdict on it. With no handler the default
  disposition kills the process, `bun run` reports it as terminated by a signal
  (128 + 15 = 143), and Railway mails "Deploy Crashed!" about a container it
  stopped on purpose — which it did on every deploy to `main`, on both services
  then deployed, with the only trace being one line in the OUTGOING
  deployment's log: `error: script "serve" was terminated by signal SIGTERM`.
  A crash alert that fires on every healthy deploy trains its reader to ignore
  the one that matters. The handler drains via `server.stop(false)` — `false`
  is load-bearing, since `true` severs in-flight responses — and races that
  against a 10s timer so a request that never completes cannot hold the process
  into Railway's SIGKILL and return the same 143 by a slower route.
  `tests/review-api-server.test.js` asserts `signalCode` is null as well as
  `exitCode` 0, because a signal-killed process reports `'SIGTERM'` there
  whatever the code says. **The `railway.json` start command stays
  `bun run serve`** — measured, not assumed: with the handler installed the
  script wrapper propagates the clean exit and stops printing the error line,
  so bypassing it buys nothing.
- **`HOST=0.0.0.0` is required and is a variable, not a code change.**
  `server.ts` defaults to `process.env.HOST ?? "127.0.0.1"`, which is right for
  local dev and unreachable inside a container — the first Railway deploy built
  and started cleanly and still served 502, with the only evidence being one log
  line: `HHVC mockup server running at http://127.0.0.1:8080`. The service also
  sets `PORT=8080`, and the generated domain's target port must match; a domain
  created before the port is known shows `Target port: -` and cannot route.
- **Railway runs `server.ts`, so the optional APIs finally have a runtime.**
  On Netlify they were structurally impossible. They still fail closed: with
  neither `REVIEW_API_TOKEN` nor `REVIEW_API_PRINCIPALS` set, `/api/review-state`
  and `/api/ai/capabilities` both answer **501**, which is the healthy resting
  state of an unconfigured deploy rather than a broken one. 502 is the broken
  one — see the `HOST=0.0.0.0` note above.
- **On the live deploy those routes now answer 401, not 501** (verified
  2026-08-15 against both). Authorization is configured there, so 501 has
  stopped being the expected reading for this host: **a 501 now would mean the
  variables were lost.** A 503 has two causes, and the response body is the
  only thing that separates them:
  `API CORS configuration is invalid.` means `REVIEW_API_ALLOWED_ORIGINS` is
  malformed, while `API authorization configuration is invalid.` means
  `REVIEW_API_PRINCIPALS` is. The CORS check runs first and answers before the
  authorization gate is reached, so a bare 503 is not evidence about auth at
  all — read the body, and report authorization as **unknown** when the CORS
  error is the one that won. Presence of the credentials was inferred from the
  status code rather than read out of the service — never print a variable's
  value.
  **A 401 from `/api/ai/capabilities` says nothing about whether the provider
  keys are set.** The two gates run in order — API authorization first,
  provider key second — so an unauthenticated caller is rejected before the
  capability report is ever reached, and `{anthropic: false, gemini: false}`
  is only observable from behind a valid token. The `verify-railway-backend`
  skill carries the full procedure, including the GitHub deployments-API
  fallback for sessions whose Railway MCP cannot list projects or deployments.
- **Netlify is retired but not deleted.** `netlify.toml` now carries
  `build.ignore = "exit 0"`, which tells Netlify to skip every build; the file
  itself is kept for its record of how the static bundle is assembled and of two
  plugin traps. Delete that one line to turn Netlify back on. The site's last
  deploy stopped at `38d152c` and was serving 503 when Railway took over.

- **A merge triggers the deploy; it does not prove one served.** The branch
  connection above cuts both ways: a push to a feature branch builds nothing,
  so a green branch push is not a shipped change — only the merge starts a
  deploy at all. And starting one is not finishing one: both halves of
  `railway.json` have completed successfully while the site answered 502 (see
  `HOST=0.0.0.0` above) or 503. **After any merge that changes site content or
  JS, verify the artifact rather than the pipeline**: load the live URL
  headlessly with Playwright, assert zero console errors, and confirm the
  deployed commit matches **the merged SHA read from a freshly fetched
  `origin/main`** — not local `HEAD`, which is a different commit after a
  squash merge and stale whenever someone else's work lands first, so checking
  it can pass against a revision that was never deployed. Build success and
  deploy success are different claims, and only the second one is the one being
  made.
- **Never deploy from a git worktree checkout.** `railway up` uploads the
  directory it is invoked in, so from a worktree it ships that tree's state
  rather than `main` — a deploy that succeeds and serves the wrong commit,
  which the hash check above is what catches. Switch to a normal clone of
  `main` first.

### Other directories

- **`forms/mosquito-workshop-request/`** — independent Vite app (own
  `package.json`, `vite.config.js`, `src/main.js`), built separately.
- **`review/`** — reference/output for the manager review process
  (`manager_review_packet.md`, `manager_decision_log.csv`, etc.), distinct from
  the in-browser `localStorage` review state.
- **`docs/`** — **`karl-export-field-map.md`** (the current per-content-type
  field map: live UI labels, navigation paths, block and raw Wagtail field
  names, required-versus-optional, repeatable-versus-single, internal versus
  external link shapes, and an explicit unresolved/obsolete register — start
  here for anything naming a Karl destination), `wagtail-content-mapping.md`
  (the older page-type → Karl mapping, superseded on type coverage but still
  the fuller record of per-type nested block detail and research history),
  `karl-mockup-cookbook.md` (the section-by-section build procedure for authors,
  and its dated capture record `karl-mockup-cookbook-plan-2026-08-14.md`), plus
  dated research/audit notes. **Those dated notes are records, not
  documentation** — a count or claim that was right on its date stays in the
  file; corrections go in the field map's obsolete register instead.
- **`docs/source/hhvc-policy/`** — source policy documents (PDFs + markdown
  extracts) page copy is based on; not code.
- **`docs/superpowers/plans/` and `docs/superpowers/specs/`** — planning/design
  docs from prior sessions; useful background, not standing instructions.

## Code style & idioms

### Formatting (a hard CI gate)

Prettier is the **formatting gate CI enforces** (`.prettierrc.json`), alongside
`lint:js` for oxlint's core rules, Knip for reachability (see `knip.jsonc`),
dependency-cruiser for the module graph (see `.dependency-cruiser.cjs`) and
`lint:docs` for the markdown (see `.markdownlint-cli2.jsonc`): **no
semicolons**, single quotes, 2-space indentation, `printWidth: 100`, ES5 trailing
commas. Code must be ASI-safe and semicolon-free. Run `bun run format` before
committing; `bun run format:check` is the lint step. `.prettierignore` excludes
`data/`, `server.ts`, the vendored `tools/oxlint/anti-slop/`, the generated
single-file HTML exports, and reference/planning dirs.

**`bun run lint:anti-slop` is a second linter, and deliberately not a gate.** It
runs the vendored [anti-slop](https://github.com/dmmulroy/anti-slop) Oxlint
plugin (`tools/oxlint/anti-slop/`, MIT-licensed, provenance and upstream commit
in its `NOTICE.md`) over **`server.ts` and `build_scripts/ai/` only** — the two
places that decode external input, where its rules about widening and unchecked
assertions are about the code rather than about a style this repo doesn't use.
The narrow scope is not timidity: pointed at the browser JS the same rules
reported 280 findings, 254 of them `no-runtime-typeof` firing on the
`typeof window === 'undefined'` guard this repo's own code style mandates, which
is a linter arguing with the codebase rather than improving it. `.oxlintrc.json`
pins the same scope in its `overrides`, so an editor running bare `oxlint` sees
it too. Nothing in `.github/workflows/ci.yml` invokes it — it is a report to
read, and adding it to CI would be a decision to make on purpose, not a gap to
close.

**`typos` was measured and REJECTED, on 2026-08-17 — do not re-propose it
without new evidence.** It was the obvious next docs tool, and the premise was
that its correction-list design keeps false positives low enough to gate without
a curated wordlist. Run over this repo's own source it produced 59 findings and
**not one was a real misspelling.** Two clusters account for most of it: `SME`
(Subject Matter Expert — the term behind the page schema's whole
`unverified`/`unverifiedReason` mechanism) and `IIF`, matched inside `IIFE` and
`IIFEs`, which is one of the two module patterns this repo's code style
mandates. A wordlist fixes those, and that is not the reason it was rejected.
The reason is the rest: `rodentsProbelm` in `tests/e2e/inline-content-edit.spec.js`
and `Transactoin` in `tests/data-validation.test.js` are **deliberately invalid
fixtures**, asserting that a broken link target and an unknown page type are
REJECTED. Correcting either silently guts its test, and blessing them in a
dictionary puts real misspellings into the dictionary, which weakens the tool
everywhere it would otherwise work. Same shape as anti-slop above — a linter
arguing with the codebase rather than improving it — and the same disposition:
run it by hand if you want the report, but it is not a gate here.

**oxlint itself DOES gate CI now, through a different config.** `lint:js` runs
`.oxlintrc.ci.json`, which loads no plugin at all and enables oxlint's own core
rules across `js/`, `pages/`, `build_scripts/` and `tests/` — those had never
run anywhere, since `.oxlintrc.json` sets `"rules": {}`. Two configs rather than
one because they answer different questions: anti-slop is an opinion about how
to write TypeScript at an I/O boundary, and the core rules are correctness. Two
stylistic `unicorn` rules are off in the CI config for the same reason anti-slop
is not gated — `no-useless-fallback-in-spread` and
`prefer-string-starts-ends-with` cluster in `js/review/ux-improvements-export.js` and
`js/editing/inline-content-edit.js`, and churning the import/export merge path for style
is the trade this repo already refused once.

### JavaScript

- **This is plain browser JS — not TypeScript — but it IS bundled, and
  `js/*.js` ARE ES modules.** Use `import`/`export` with explicit relative
  specifiers including the `.js` extension (`import { escapeHtml } from
'./utils.js'`). Vite builds it; `server.ts` is the one TypeScript file.
  (Notes elsewhere describing "no build step, no ES modules" predate the Vite
  migration.)
- **File naming:** lowercase — single words for the core modules (`app.js`,
  `state.js`, `utils.js`), hyphenated for multi-word ones
  (`review-queue-state.js`, `page-render.js`); never camelCase. Match sibling
  files.
- **Two deliberate module patterns:** (1) plain modules for the core files —
  bare `const`/`function` declarations plus an `export { … }` block at the bottom,
  and a `window.X = X` line for the few things other code reaches through
  `window`; (2) **named IIFEs with a leading semicolon** — `;(function mountX(){…})()`
  — for newer stateful subsystems (the leading `;` is required because there are
  no statement-terminating semicolons). Expose via `window.<Namespace>` with the
  idempotent `window.X = window.X || {}` idiom.
- **Naming:** `camelCase` for JS identifiers, `UPPER_SNAKE_CASE` for module
  constants, `snake_case` for serialized/CSV data fields (`review_date`). That
  camelCase-code / snake_case-data boundary is firm.
- **Defensive by default:** run every value that reaches `innerHTML` through
  `escapeHtml`; use optional chaining + `?? ''` coercion and guard-clause early
  returns; guard test/SSR contexts with a `typeof window === 'undefined'` early
  return; `csvEscape` includes spreadsheet formula-injection protection. Prefer
  reusing `js/core/utils.js` helpers over inlining new logic.
- **State:** in-memory module singletons + versioned `localStorage` updated via
  functional updater callbacks (`updateLocalState((s) => { …; return s })`) +
  `HHVC_DATA`/`HHVC_PAGES` globals; `ORIGINAL_DATA` is a deep clone for reset.

### Comment & documentation voice — the most distinctive trait

Write **detailed, explanatory** comments and docs, not terse ones (the author's
stated preference: verbose, comment-heavy, explain the reasoning). Every module
opens with a header block stating its role **and its load-order dependency**.
Functions carry full JSDoc (`@param`/`@returns`). Comments justify the _why_ —
product rationale, trade-offs, and exact WCAG contrast math in CSS — not
restatements of the code. Prose docs use plain-English framing with
`**Bold label:**` bullets that state a non-obvious fact _and why it matters_, and
annotate config inline (e.g. the `"// script": "description"` keys in
`package.json`, and the explanatory comments throughout `.gitignore` and
`ci.yml`). Match this voice.

### CSS

Design-token-first: raw `--legacy-*` tokens (the hand-authored palette this tool
shipped before adopting SFDS, scheduled for migration) → a semantic
`--brand-*`/`--surface-*`/`--text-*` layer with baked-in `var(fallback)`
values, so reviewers retheme by touching tokens only. Hand-authored, no
preprocessor. Boxed section-banner comments; justify color/accessibility choices
in-comment with the contrast math. `!important` is used liberally **only** in the
self-aware override layer (`css/ux-improvements.css`). Dark mode via
`@media (prefers-color-scheme: dark)` token overrides; responsive type via
`clamp()`.

**There are eleven repository-owned stylesheets, and two positions in their
order are load-bearing.** `css/sfds.css` MUST stay first of the eleven — it is
the raw-primitive layer everything downstream reads, keyed to SFDS's own
published token names. `css/theme.css` MUST stay last — it is the semantic
token layer, and its dark-mode block overrides the `--legacy-*` primitives
`css/styles.css` declares on `:root`.

Their order is the tail of `js/main.js`'s CSS imports, and each of the eleven
opens with a banner comment naming what it owns (several also state which sheet
they load after, and why). Read those two rather than a table here: eleven
one-line file descriptions restated in this file would be a second copy of
eleven header comments, checked by nothing and stale the first time one of them
is edited. **"First" means first of the eleven, not first in the file** — six
dependency sheets (`@fontsource-variable/roboto-flex`, two
`@fontsource/roboto-slab` weights, three `@sfgov/design-system` sheets) import
ahead of `css/sfds.css` and carry none of those banners. They load before all
eleven, so the repo's own sheets override them rather than the reverse.

Retheming should mean editing `css/theme.css` only. A component rule that needs
a colour, a size step or a radius takes a semantic token; it should not reach
for a raw `--legacy-*` value, and it must never hardcode a literal — every
dark-mode contrast bug this repo has had came from a literal sitting where a
token belonged.

**The mockup's type scale is SFDS's `title` ladder, and is no longer an
exception.** `h1`–`h3` in `css/styles.css` read `--sfds-text-title-*` like
everything else. The literals that stood here were justified as mirroring what
SF.gov actually renders; measured in a real browser on 2026-08-14, they did not
— live sf.gov renders `h1` at 46/56 w600, which sits on no SFDS step, and the
old `clamp()` topped out at 64px, which sits on neither. (The literal was
doubly moot for `h1`: every mockup page's title renders inside `.hero-inner`,
whose own more-specific `font-size: 2.5rem` always outranked the bare `h1`
rule, so the `clamp()` this paragraph used to defend was dead code no page
ever actually showed.) The tool follows SFDS on purpose, so the mockup
deliberately no longer matches sf.gov's current Drupal theme. See
`docs/superpowers/specs/2026-08-14-sfds-design-consistency-design.md`.

The ladder applies to the bare `h1`/`h2`/`h3` rules (and, off-ladder, `h4` —
see the bare `h4` rule's own comment for why it needs one at all); several
component-scoped headings elsewhere in `css/styles.css` keep their own,
smaller or larger, sizes as a deliberate different tier rather than being
forced onto it — `.card h3`, `.contact-section h3`, `.top-facts h2`,
`.callout-header h3`, `.what-to-know-subsection h3`, `.custom-section h3`,
`.sidebar h2`, `.what-to-know-heading`, `.accordion-heading`, and the
footer's `.footer-columns h4` among them. `.spotlight-section-inner h2` joins
that list too, matched to `.top-facts h2`'s exact size: both are a boxed
sub-widget's own heading, one tier below a real `.section h2`, and a
follow-up review found `.spotlight-section-inner h2` had never been given a
font-size of its own at all — it was silently rendering at full titleLg
(44px) inside a box meant to read as secondary, confirmed live on
`ipmEducation`. Every one of these now carries its own `line-height: 1.15`
and an in-file comment: that same follow-up review found the ladder
rewrite's split of the old shared `h1, h2, h3, h4` block had dropped every
one of their line-heights — for an `h1`-`h3`-level selector this cascades in
a mismatched ladder token from the bare per-level rule instead (silently
wrong, not silently absent, since only one rule ever sets `line-height` for
a given heading level and the split didn't remove that rule, just its
generality), and for `h4` outright, since no rule sets its line-height at
any specificity once the split moved it into the color-only `h3, h4` block.
`.region-title` is the one exception that moved the OTHER direction, from
off-ladder onto it: the same review found the size gap it maintained against
`.service-group h3` (its sibling heading, one tier down) had shrunk from 4px
to 1.6px once `.service-group h3` itself joined the ladder's titleXs step in
this same pass, so "Services"/"Resources" read as a peer of the group below
it rather than a label above it. It is now `--sfds-text-title-sm` (24px),
confirmed live against a real `.section h2` (44px) on the same page to not
compete with it — an eyebrow treatment was the fallback if it had. Tool
chrome has its own scale in `css/theme.css` (`--ds-text-panel`,
`--ds-text-card`, `--ds-text-label`, `--ds-text-micro`) and should use it.
Note those are named `--ds-text-*`, not `--*-size-*`; grepping for "size" or
"scale" misses them and makes the type scale look absent when it is not.

**A selector should be declared in exactly one file.** `.review-workspace`,
its tabs, the KPI tiles and `.status-chip` were each split across
`css/ux-improvements.css` and `css/dashboard.css`, with the later file
declaring only what it wanted to change — so what actually rendered was a merge
of the two and neither block described it. They now live wholly in
`css/dashboard.css`.

### Tests

Bun test: `import { describe, test, expect } from 'bun:test'`, importing the
modules under test directly. `tests/helpers/browser-env.js` — preloaded via
`bunfig.toml` — registers a happy-dom global environment before the loader runs,
restores Bun's native fetch, and clears localStorage after every test. The old
`tests/helpers/load-scripts.js` vm harness is gone — it evaluated classic scripts
into a shared context, which ES modules made impossible. `describe` blocks are named after the unit under test;
`test` names are **behavioral verb sentences** ("escapes all five HTML special
characters"). Prefer exact-string assertions over loose matching. The XSS/escaping
surface (`page-render.test.js`) is exhaustively covered — one assertion per render
function. Use `test.todo` (with a reasoning comment) to document a
known-but-unfixed bug rather than asserting wrong behavior. Tests that stub
globals must restore them, or they pollute sibling test files.

### Test data invariants

Do not hardcode counts — page counts, doc counts, section counts — in tests or
assertions. Derive them from the source of truth instead; hardcoded counts have
broken CI after merges more than once. `tests/doc-counts.test.js` is the model:
it reads the counts back out of the docs and compares them to the filesystem,
rather than asserting a number that was true on the day it was typed.

## Security Reviews

When asked for a security review of a diff or of changed files: do **not**
start by reading every file. Load the changed hunks in one call, with the
command that matches the subject — and always name the subject, because every
bare form quietly defaults to something else:

- **Uncommitted work:** `git diff HEAD`, paired with `git status --short`. Bare
  `git diff` compares the working tree to the INDEX, so a merely staged change
  is invisible to it — a staged secret yields an empty diff and a clean-looking
  review — and no diff form shows untracked files at all, so read anything new.
- **A named commit:** `git show --first-parent <sha>`. On a MERGE commit bare
  `git show` prints the combined `--cc` format, which names the changed file in
  its stat and then omits the patch, so a secret merged cleanly off a branch
  renders as a review that looks finished. Not `git diff <sha>^ <sha>`: it
  aborts wherever the parent does not resolve, including a root commit. In a
  shallow clone run `git fetch --deepen=1 origin` first (the repository, not
  the SHA — `git fetch` reads its first positional as the repository) — at the boundary Git
  treats the commit as a root and renders the whole snapshot as
  `new file mode`, which a reader cannot tell from code the commit added.
- **A pull request:** `gh pr diff <number>`. The bare form selects whatever PR
  belongs to the current branch, which is routinely not the one under review.

What those wrong forms share is that each prints something **reassuring**
rather than nothing. An empty result invites a second look; `secret.txt | 1 +`
with no patch under it does not.

Then summarize the attack surface those hunks expose in 3-5 bullets. That
summary is what decides where to look next; reading first and summarizing
afterwards inverts the order and spends the budget before the review has a
shape. Read only the specific files those bullets flag.

A **preliminary assessment** must land within the first 2 tool calls, and
"nothing confirmed yet — here is the surface and where I am looking next" is a
valid one. The deadline is on saying something, never on having found
something: a clean diff has no findings, and an instruction demanding one by
call two is an instruction to invent one. `git diff --stat` followed by
`git diff <paths>` is a legitimate way into a diff too large to read whole, but
it spends both calls before a word is written — so take the single-call route
unless the size forces the split. Report incrementally — emit findings per file
as you go rather than batching everything to the end. Only read a whole file
when a diff hunk is genuinely ambiguous, and say why.

## Commits & pull requests

- **Imperative mood.** Prefer **Conventional-Commits prefixes** for code changes
  (`fix:`, `feat:`, `style:`, `content:`); keep the subject ≤ ~72 chars.
- **Bodies scale with complexity:** a one-liner for CSV/doc refreshes; for
  behavior/layout changes, a problem statement + a dash-bulleted list of changes +
  an explicit **verification line** (e.g. "Verified headless at 1600px and
  850px…"). AI-assisted commits carry `Co-Authored-By` and `Claude-Session`
  trailers.
- **A `commit-msg` hook enforces that pairing**, and it is a PAIRING check
  rather than a blanket one: the trigger is a `Co-Authored-By` line naming
  Claude, so a human's own commit is untouched, and either trailer without the
  other fails. The rule lives in the TRACKED `.githooks/commit-msg`;
  `bun run hooks:install` symlinks `.git/hooks/commit-msg` at it, and that is
  required once per clone because hooks are never committed. **It deliberately
  does not set `core.hooksPath`** — that setting is already global here,
  pointing at ggshield, and a repo-local value overrides it outright and
  silently disables the pre-push secret scan. It is unnecessary anyway, since
  ggshield's `_dispatch` forwards each hook to
  `$(git rev-parse --git-dir)/hooks/<name>` whenever that file is executable
  (which is why the hook's mode bit is part of its contract, and asserted in
  `tests/commit-msg-hook.test.js` — a non-executable hook is not a broken gate
  but an absent one, with no error to notice). The known gap, worth stating:
  a commit carrying NEITHER trailer is invisible to it, because nothing in the
  message distinguishes that from a human commit. `--no-verify` bypasses it,
  as it bypasses every hook.
- **Keep dashboard-UX changes and policy-copy changes in separate PRs** — reduces
  merge conflicts and keeps review focused.
- **Never hand-edit generated files** (single-file HTML exports,
  `data/page_inventory.*`) — edit sources and rebuild.
- **Review exports** (`review/*.csv`, saved local-review CSV/JSON) are for manager
  decisions only — **never treat them as automatic publication approval.**

## Editing rules (quick reference)

- Public page content → `pages/*.js`.
- Core render/state → `js/core/state.js`, `js/mockup/page-render.js`, `js/review/ui-controls.js`,
  `js/review/editor-panel.js`, `js/core/app.js`.
- Review/UX layers → `js/review/ux-improvements.js`, `js/review/review-queue.js`,
  `js/review/dashboard-guidance.js`, `js/review/keyboard-shortcuts.js`,
  `js/review/manager-review-export.js`, `css/ux-improvements.css`.
- Shared merge/history logic → `js/review/review-merge.js` (the only place a
  `history` entry should be constructed; loaded both as a browser `<script>`
  and imported directly by `server.ts`). Optional sync backend → `server.ts`
  (API routes) and `js/sync/review-state-sync.js` (client pull/push + settings UI).
- Adding/deleting page mockups → `js/core/page-registry-data.js` (pure validation +
  the in-place `order`/`pages` mutation), `js/core/page-registry.js` (the bootstrap,
  which MUST stay imported by `js/core/state.js` so it runs before the `ORIGINAL_DATA`
  clone), `js/core/page-registry-ui.js`.
- RAG knowledge base → `build_scripts/knowledge-chunking.js`,
  `build_scripts/knowledge-search.js`, `build_scripts/knowledge-schema.js`,
  `build_scripts/ingest-knowledge.js`, `build_scripts/ai/knowledge-retrieval.js`,
  `build_scripts/ai/compliance-audit.js`, and
  `build_scripts/ai/validate-compliance-audit.js`.
- Karl guide panels → `js/karl/karl-guide-registry.js` (the per-page-type field
  tables, the type-independent `META_FIELDS`, and `resolvePath`, which returns
  `''` rather than guessing — `guideForContext` stamps any non-empty path
  `evidence: 'E1'`/`status: 'confirmed'`, so a fallback path renders to the
  reviewer as a measurement), `js/mockup/karl-tag-meta.js` (panel markup),
  `js/karl/karl-guide.js` (expand/collapse + clipboard), `css/karl-guide.css`. A
  call site in `js/mockup/page-render.js` must pass `context.role`: without one the
  tag KIND is used as the role, which names no Karl field. Note the panel is
  block-level, so a `karlTag()` may never be emitted inside a `<p>` — the
  parser closes the paragraph and the panel escapes the element it is
  positioned against.
- Karl transcript export → `js/karl/karl-blocks.js` (the transcribed panel inventory
  and the `UNRESOLVED` shape rules), `js/karl/karl-transcript.js` (the pure builder —
  every judgement about what an editor is told lives there and only there),
  `js/karl/karl-transcript-panel.js`, `build_scripts/export-karl-transcript.js`.
  Re-run `bun run validate` after any of them: `findUnmappedSections` gates on it.
- Styles → `css/styles.css`; design tokens → `css/theme.css`.
- Docs linting and link checking → `build_scripts/lint-docs.js` (markdownlint,
  rules in `.markdownlint-cli2.jsonc`), `build_scripts/check-links.js` (lychee,
  scheduled by `.github/workflows/link-check.yml`), and
  `build_scripts/docs-file-set.js` — the SHARED derivation of "markdown this repo
  authors", taken from `git ls-files` rather than globbed. A third caller reuses
  it; it never re-globs. Both tools treat an empty file list as a broken
  derivation and fail, because each exits 0 when handed no inputs.
- After editing `pages/*.js` or `js/core/page-data.js`, run `bun run validate` **and**
  `bun run test`. After touching the import/export round-trip, manually verify it
  (export → re-import → decisions survive).

## Karl CMS

Login URL for the Karl (Wagtail-based) CMS admin:
`https://api.sf.gov/sso/login?next=/admin/`. Keep user-specific credentials and
private MCP config out of the repo (in `~/.codex/config.toml` or equivalent).

## Safety

### Concurrency safety

More than one agent session may be working in this repo at once. Before
editing, run `git status`; if the working tree has changed since you last read
a file, re-read it before editing. Never run a destructive shell one-liner
against a config file — a `jq` write to `~/.claude.json`, an `mv` over a
dotfile — without writing to a temp file first and verifying it is non-empty.

## Cross-tool canon

**This file is the source of truth.** Every other agent-instruction file in the
repo mirrors it. If any two disagree, this one wins and the other is the bug.

Two of the mirrors carry real content and must be updated alongside this file:

| File                              | Role                                                                   |
| --------------------------------- | ---------------------------------------------------------------------- |
| `CLAUDE.md`                       | Claude Code's mirror — the same facts plus Claude Code–specific notes. |
| `.github/copilot-instructions.md` | Copilot's mirror — a condensed subset.                                 |

**`CLAUDE.md` is a mirror of the same FACTS, not of the same LENGTH — added
2026-08-13, widened 2026-08-15.** Eleven subsystem deep-dives that this file
carries in full are summarized there and extracted into
`.claude/skills/hhvc-*/SKILL.md`: `hhvc-inline-content-editing`,
`hhvc-page-registry`, `hhvc-review-sync-backend`, `hhvc-ai-assist-backend`,
`hhvc-rag-knowledge-base`, `hhvc-ai-rewrite`, and — from the second round —
`hhvc-card-inheritance`, `hhvc-react-islands`, `hhvc-workspace-layout`,
`hhvc-review-insights`, `hhvc-review-ops`. Each is loaded on demand, by an
agent about to edit the files it covers.

The reason is a cost this file does not pay: `CLAUDE.md` is read into **every**
Claude Code session in its entirety, and those sections ran to ~85,000
characters — roughly 21,000 tokens per session, spent mostly on subsystems the
session never touches. `AGENTS.md` is opened deliberately, so length costs it
nothing comparable.

**What made the second round's five eligible, and what it excluded.** Each was
file-scoped and carried no safety-shaped prohibition, and none holds a count
`tests/doc-counts.test.js` pins against `CLAUDE.md` and this file — unit-test
files, spec files, pages, and the number of repository-owned stylesheets —
since deleting one of those sentences fails CI rather than merely changing a
number. **The stylesheet count is the one that had to be handled rather than
merely observed**: the React-islands write-up carries it — the sentence naming
where Emotion injects states the count — and a copy of it inside a skill is a
copy no test reaches. It read "ten" from the day the skill was written, one behind
`css/karl-guide.css`, while both guarded docs said eleven. The skill now names
no number at all and points here for it, which is the shape any extracted
section carrying a pinned count has to take. Sections that stayed for the opposite reasons include
`## Commands`, "Page object shape and validation rules", "Optional API access
hardening", "URL schemes are validated, not just escaped", "Local persistence"
(it carries the import-destroys-reviews warning), and "What the UX review
removed, and why not to re-add it".

**Do not "restore" those sections to `CLAUDE.md`.** The absence is the design.
The rule one paragraph up — reconcile toward this file — is about which copy
wins when two disagree on a FACT; it is not a licence to re-inline content that
was deliberately moved somewhere a session can still reach. If you correct one
of those subsystems, the correction lands here and in the matching
`hhvc-*` skill, which says so in its own header comment.

**These skills are the one exception to the pointer rule below.** They carry
real content, they are extracts of this file, and they must be updated alongside
it exactly like `CLAUDE.md` is.

The rest are **pointers on purpose** and must stay that way — no counts, no file
inventories, no architecture summaries:

- `.cursor/rules/repo-context.mdc` (Cursor)
- `.windsurfrules` (Windsurf)
- `.claude/skills/HHVC_manager_review_current_tool_package/SKILL.md` and
  `.agents/skills/HHVC_manager_review_current_tool_package/SKILL.md` (kept
  byte-identical; different tools read different paths)
- `.codex/AGENTS.md` (Codex — MCP baseline only, no architecture claims)

**Why pointers.** All six previously restated a summary of the architecture, and
every one of those summaries rotted. Months after the Vite migration they were
still telling agents this repo had "no bundler", "no ES modules/`import`/`export`
in `js/*.js`", a `tests/helpers/load-scripts.js` harness that no longer exists,
and — worst — that registering a new page meant adding a `<script>` tag to
`index.html`, which now has exactly one. None of them were in anybody's update
path, because this section did not exist to name them. A mirror that repeats a
fact drifts from it; a mirror that points at it cannot.

**When you add a fact here,** decide whether `CLAUDE.md` and
`.github/copilot-instructions.md` need it too. When you add a new
agent-instruction file for some other tool, add it to the pointer list above and
write it as a pointer.

<!-- FABLIZE:BEGIN — run Opus like Fable (always-on router). Verified procedures only.
     MIRROR of the block in CLAUDE.md, hand-maintained. `fablize setup.sh` rewrites the
     CLAUDE.md copy ONLY, so an upgrade moves that one and leaves this one behind —
     re-sync this section by hand whenever fablize is updated, and expect the pinned
     version in the paths below to be the first thing that goes stale. Those paths are
     also absolute and specific to one machine, so they resolve for no other reader;
     they are recorded here because this file is the canon, not because another tool
     can follow them. -->

## Operating mode (always on — auto-route by task signal)

Apply what the task signals; with no signal, baseline only. Read each pack only when needed. Routing: smallest matching discipline only, overlap only when genuinely multi-category, mimic observable behavior only.

- **[always]** Lead with the outcome · stay within the requested scope (no incidental refactors) · ground completion claims in this session's tool results · confirm before destructive or hard-to-reverse actions.
- **[2+ sequential stories]** Run `python3 /home/ohdaveed/.claude/plugins/cache/fablize/fablize/2.1.1/scripts/goals.py`: create → next → checkpoint (with evidence) → final verification gate (no completion without `--verify-cmd` and `--verify-evidence`). Run from the repo root; state in `./.fablize/` (resume with `status`). Skip for single-step tasks.
- **[debugging / test failure / unknown cause / review]** Follow `/home/ohdaveed/.claude/plugins/cache/fablize/fablize/2.1.1/packs/investigation-protocol.txt`: reproduce first → 3+ competing hypotheses → evidence per hypothesis → full causal chain → verify before/after → report rejected hypotheses.
- **[render/executable artifact: HTML, SVG, game, UI, chart]** Follow `/home/ohdaveed/.claude/plugins/cache/fablize/fablize/2.1.1/packs/verification-grounding-pack.txt` grounding loop: run it in the real renderer → observe the output → fix what you see → re-run. A static check is not observation.
- **[hard or ambiguous task]** Adaptive thinking scales with difficulty automatically. To go higher, recommend `/effort xhigh` to the user. Depth (capability) cannot be raised: if stuck 2+ times or out-of-spec discovery is needed, report the limit honestly and escalate.

<!-- FABLIZE:END -->
