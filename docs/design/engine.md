# Engine internals: the module contract

This file defines the boundaries inside `engine/src/`: modules, state, transitions and the
contracts between them. `format.md` owns field names, data shapes and validation codes.
`viewer.md` owns everything the reader sees and does. `overview.md` owns the repository
layout, the technology choices, the generated page and the command-line interface,
including the modules under `scripts/lib/`. The source conventions in `overview.md`
section 4 apply to every module named here.

## 1. Boot

The engine script runs these steps in order. A failure in steps 2 to 5 renders the error
panel of `viewer.md` section 6 and stops.

1. Remove the static line "Scripts did not run" from `#vx-root` (`overview.md` section 6).
2. Create the Trusted Types policy `vx` (section 7.3).
3. `doc = JSON.parse(textContent of #vx-doc)`.
4. Refuse a document whose `vx` major version is newer than the engine supports
   (`overview.md` section 11).
5. `doc = normalize(doc, SCHEMAS)`, then
   `findings = validate(doc, SCHEMAS, { schema: "resolved" })`.
   `normalize` is idempotent on a resolved document. Any finding with severity `error` stops
   the boot and the panel lists every finding with its path. Warnings are kept in
   `state.findings`.
6. Read the stored preferences (`core/prefs.js`, section 2.2) and the URL hash
   (`core/hash.js`). For `lang`, `theme` and `motion` the order of precedence is: URL hash,
   then stored preference, then the document's own default (`viewer.md` section 2.9.4).
   Every value read from either is validated before use (section 12).
7. `store = createStore(initialState(doc, prefs, hash))`. The hash keys are applied in the
   order of row 17 of section 3.3, which applies `g` last.
8. Wait for `document.fonts.ready` for at most 2000 ms.
9. `mountShell(root, store)` mounts the current view, which measures and lays out
   (section 10.3). The first frame is complete and is drawn without animation.
10. `window.VX = publicApi(store)`. `VX.ready` resolves when the first render has settled.

The Worker of section 7 is not started at boot. It starts when the first view that uses
author code is mounted.

`SCHEMAS`, `VIEWS` and `TRACERS` come from the generated registry
`engine/src/generated/registry.js`, a virtual module that the build creates from the folders
under `engine/src/views/` and the files under `engine/src/tracers/`:
`VIEWS = { [type]: { view, schema, strings } }`, `TRACERS = { [name]: tracer }`.

## 2. Modules

### 2.1 `engine/src/shared/` (pure; runs in Node, in the page and in the Worker; no DOM)

| module | exports |
|---|---|
| `ids.js` | `ID_RE`, `isId(s)`, `slug(s)`; `stepId(scenarioId, n)` returns `<scenarioId>.<n>`; `edgeKey(from, to, n)` and `parseEdgeKey(key)` for the `EdgeKey` type (`from>to`, `from>to#2`), which is separate from `Id`; `formatSel(sel)` and `parseSel(str)` for typed selection ids (`entity:api`, `edge:a>b`) |
| `text.js` | `pickText(text, lang)` returns `{ s, lang, dir, fallback }`; `dirOf(str)`; `langsOf(doc)`; `parseRich(str)` returns block and inline tokens of the mini-markdown; `classifyLink(href)` returns `{ kind: "view" \| "entity" \| "src" \| "scenario" \| "step" \| "term" \| "external" \| "invalid", ... }`. The direction rule is owned by `format.md` section 1.2 and `viewer.md` section 5.5 |
| `expr.js` | `parseExpr(src)` returns an AST; `evalExpr(ast, scope)` is total (it never throws) and stops with a finding after 10000 node visits; `namesOf(ast)`; `renderTemplates(value, scope)` (deep; a string that is exactly one template keeps the type of its value) |
| `refs.js` | `parseRef(ref)` returns `{ src, lines }`; `refLines(ref, source)` |
| `normalize.js` | `normalize(doc, schemas)` returns a new document and never mutates its input; it applies the generated ids, aliases, defaults and other steps of `format.md` section 8 |
| `validate.js` | `validate(doc, schemas, { schema })` returns `Finding[]`; `schema` is `"authoring"` (the document as an author writes it) or `"resolved"` (the document with `rendered`, as the page embeds it); the two schemas are defined in `format.md` section 13. It runs the phases `schema` and `semantic` of `format.md` section 11.1; the phases `render` and `run` belong to the CLI and to the running page. `Finding = { code, severity: "error" \| "warning", path, message, hint }`. It interprets the `shape` tables of section 5.1 and reports an unknown key as an error with a "did you mean" hint |
| `codes.js` | the table of finding codes with default message and hint templates; the numbers are assigned in `format.md` section 11 |
| `flow.js` | `expandScenario(flow, scenarioId)`; `select(flow, inputs)`; `resolve(flow, scenarioId, inputs)`; `beatsOf(steps)`; `landing(prev, next, oldPos)`; `beatOfStep(resolution, expanded, stepId)` (section 2.5) |
| `jsondiff.js` | `diffJson(before, after)` returns `{ [path]: mark }`; arrays are matched by `id`, `key` or `name` when every element has one, otherwise by position; `walkJson(value, visit)` |
| `jsonpath.js` | `getPath(value, path)` for the path grammar of `format.md` section 4.2; it reads own properties only |
| `unidiff.js` | `parseUnifiedDiff(text)` returns `FileDiff[]` |
| `inputs.js` | `coerceInput(input, raw)` returns `{ ok, value, error }`; `defaultsOf(inputs)`; `overlay(base, values)` |
| `evidence.js` | `effectiveBasis(doc, { scenario, flow, view })` (the first one set among scenario, flow, view, `meta`); `evidenceCounts(doc)` |
| `index.js` | `usageIndex(doc)` returns, per entity, the views that contain it, the steps where it acts per scenario, the scenarios where it fails and the changed files that touch it; `dependents(doc, id)` and `dependencies(doc, id)` return the transitive closures |
| `tour.js` | `generatedTour(doc)` returns the tour built for a document without one, at most 15 stops |
| `outline.js` | `outline(doc, { view, lang })` returns the text digest printed by the CLI command `outline` (`overview.md` section 7.6) |
| `langmap.js` | the two tables of `format.md` section 3.3: file extension to `lang`, and `lang` to grammar name |
| `protocol.js` | message names, the allow-lists and the validators of section 7 (`checkFrames`, `checkDisplayList`, `checkTree`), shared by the host and the Worker runtime |
| `caps.js` | every numeric limit in one place; the engine never writes a limit as a literal elsewhere |

### 2.2 `engine/src/core/` (page runtime)

| module | responsibility |
|---|---|
| `dom.js` | `h(tag, props, ...children)`, `svg(tag, props, ...children)`, `mml(tree)` (builds a formula from its JSON MathML tree with `createElementNS`), `clear(el)`, `on(el, type, fn, opts)` returning an unsubscribe function, `icon(name)` (inline SVG built from path data) |
| `store.js` | `createStore(state)` returns `{ get(), set(patchOrFn), subscribe(selector, fn) }`; notifications are batched per microtask; selectors compare by identity |
| `actions.js` | every state transition of section 3.3 as a named function, with the effect on playback that its row states; the only module that calls `store.set`. Controls, keyboard, deep links, the tour and `window.VX` all call actions |
| `cursors.js` | creates cursors on first use, holds one `Resolution` per flow cursor, re-resolves on a change of inputs or scenario, applies the pick rule and the landing rule, and builds the `Player` of section 4 |
| `playback.js` | the single playback timer: beat duration (the formula of `viewer.md` section 2.4.2), auto-advance, the pauses that the playback column of section 3.3 states (the list of what pauses is owned by `viewer.md` section 2.4.4), speed changes |
| `i18n.js` | `t(key, params)` for chrome strings; `tx(text)` returns `{ s, lang, dir }` for document text; `fmt(number, opts)` (Latin digits in both languages) |
| `rich.js` | `renderRich(text, ctx)` returns a `DocumentFragment` built from `parseRich` tokens with text nodes; markdown is parsed first and template values are inserted afterwards as text nodes that are never parsed again; internal links become buttons that dispatch actions; external links follow `format.md` section 1.4 and are rendered as plain text when `rendered.externalLinks` is `false` |
| `theme.js` | applies `data-theme`; `colors()` returns resolved token values for canvas drawing |
| `motion.js` | one clock: `tween({ ms, ease, update, done, scope })`, `after(ms, fn, scope)`, `cancel(scope)`, `settled()` (promise), `setInstant(bool)`; in instant mode every tween jumps to its end and every delay is zero |
| `keys.js` | keyboard dispatcher for `viewer.md` section 2.8; it matches the physical key (`event.code`) |
| `hash.js` | the URL hash and the browser history for the linkable part of the state (section 11); the hash keys are defined in `viewer.md` section 2.9.3 and applied in the order of row 17 of section 3.3 |
| `prefs.js` | `localStorage` wrapper with two keys and no other: `vx:prefs` is global, and `vx:doc:<docId>` is per document, where `docId` is `rendered.docId` (`format.md` section 13), which is stable across re-renders of the same document; the fields of each key and their validation on read are listed in `viewer.md` section 2.9.4; every failure of `localStorage`, on read and on write, is swallowed |
| `panzoom.js` | pan and zoom controller for a stage element (pointer, wheel, pinch, keyboard), `fit(bounds, padding)`, `transform` getter |
| `measure.js` | the single read pass of section 10.3 and its cache |
| `a11y.js` | polite live region, focus restore, roving tabindex helper |
| `export.js` | PNG export of canvas views, SVG export of chart views, download of the embedded document |
| `sandbox.js` | host side of the Worker: builds the Blob, owns the Worker and its sessions, enforces budgets, validates replies (section 7) |
| `replay.js` | draws a validated display list on a real canvas (section 7.6) |
| `tree.js` | builds DOM from a validated element tree (section 7.7) |
| `api.js` | builds `window.VX` (section 8) |

### 2.3 `engine/src/ui/`

| module | responsibility |
|---|---|
| `shell.js` | page regions and breakpoints |
| `topbar.js` | title, levels, language and theme controls |
| `viewbar.js` | view tabs and the basis badge |
| `stage.js` | mounts the current view, catches view exceptions, shows the error card |
| `caption.js` | the caption strip, the only narration slot; it also hosts the live region |
| `scenario-strip.js` | the scenario strip of `viewer.md` section 2.5: scenario chips or menu, the line that says why the scenario was chosen, the action buttons, the inputs disclosure with its presets |
| `inputs.js` | one control per `Input.type` |
| `playback.js` | transport controls, scrubber, counter, the step-list popover |
| `inspector.js` | the inspector frame and its three tabs |
| `tab-step.js` | the `step` tab: built-in sections and view panels (section 6) |
| `tab-item.js` | the `item` tab: the description of the selection, including "where else is this?" |
| `tab-doc.js` | the `doc` tab: view and document facts, view panels, the embedded-content list |
| `landing.js` | the landing state built from `meta.frame` |
| `tour.js` | guided mode |
| `search.js` | search over entities, views and glossary |
| `help.js` | the help overlay |
| `legend.js` | the legend |
| `errors.js` | the error panel and the error card |
| `blocks.js` | renders every `Block` type |
| `json-view.js` | the JSON viewer |
| `code-view.js` | the code viewer; colours with `Prism.tokenize` only (section 12) |
| `diff-view.js` | unified and side-by-side diffs |
| `status.js` | status, basis and outcome badges |
| `strings.js` | chrome strings in `ar` and `en` |

### 2.4 `engine/src/views/<type>/`

| file | content |
|---|---|
| `schema.js` | `export const schema = { ... }` (section 5.1): pure, no DOM |
| `view.js` | `export const view = { type, create(host) }`: page code |
| `strings.js` | optional `export const strings = { ar: {...}, en: {...} }`, merged under the namespace `<type>.` |
| other files | private helpers of that view. Each view computes a plain-object model (positions, labels, classes, states) in a pure module that unit tests call in Node, and `view.js` applies that model to the DOM |

The view types are the ones listed in `format.md` section 6. The `simulation` and `custom`
views implement the same contract through `core/sandbox.js`.

`engine/src/tracers/<name>.js` holds one built-in algorithm tracer per file:
`linear-search`, `binary-search`, `bubble-sort`, `insertion-sort`, `merge-sort`,
`quick-sort`, `bfs`, `dfs`, `tree-traversal`, `stack-queue`, `fibonacci`. Each exports
`tracer = { name, run(inputs) }` and returns frames. Built-in tracers are engine code and run
on the page; the limit of 5000 frames applies to them too.

### 2.5 `resolve`, `select` and `landing`

```
select(flow, inputs) -> { rule, scenarioId, because } | null
resolve(flow, scenarioId, inputs) -> Resolution
landing(prev, next, oldPos) -> { pos, k, moved }
```

All three are pure and synchronous and never throw. `select` returns the first rule of
`flow.select` whose `when` is truthy with the given inputs (`rule` is its index, `scenarioId`
its `use`, `because` its text) and `null` when the flow has no `select`.

```
Resolution = {
  flowId, scenarioId,
  inputs,                  // the values used
  pick,                    // select(flow, inputs): what the rules choose with these inputs, or null
  steps:  [ResolvedStep],  // the steps on the path, in order; templates evaluated; ids final
  off:    [{ id, after }], // steps removed by `Step.when`; `after` is the index in `steps` they follow, -1 before the first
  beats:  number[][],      // beats[b] lists indices into `steps`; every step is in exactly one beat
  beatOf: number[],        // beatOf[stepIndex] = b
  initial: StateAt,        // the state at position -1, after `watch[].init` and `Scenario.init`
  states: [StateAt],       // states[b] is the state after the whole beat b
  errors: [Finding] }      // template failures; each is also pushed to VX.errors

StateAt = {
  watch:   { [id]: Json },                       // variables after the beat
  changed: [id],                                 // variables this beat assigned
  badges:  { [entityId]: Label },
  visited: { nodes: { [entityId]: { count, outcome } },   // passes so far, outcome of the last pass
             edges: { [EdgeKey]:  { count, outcome } } },
  snapshots: { [channel]: { stepId, slot, value } } }     // last payload per channel; slot is "data", "in" or "out"
```

Rules:

- A beat is a maximal run of consecutive steps with the same non-empty `par`, or one step.
  A playback position is a beat index. `pos` runs from -1 to `beats.length - 1`.
- Inside a beat, `set`, `unset` and `badge` apply in written order. The template scopes
  (which fields see the state before the step and which see the state after it) are defined
  in `format.md` section 5.8.
- A step whose `outcome` is `skip` marks nothing visited.
- `ResolvedStep` is the written step with templates evaluated, plus `base`: for each payload
  slot, the `{ stepId, slot }` it is diffed against, or `null` (rule in `format.md`
  section 5.9).
- The state for any position is read from `initial` or `states`. Moving backward never
  replays or undoes anything.
- Everything a flow-bound view shows is a function of `(Resolution, pos)`. An animation is a
  transition between two such states and is cancelled, never queued, when either changes.
- A template that fails renders a marked placeholder, assigns nothing and adds one finding.

`landing(prev, next, oldPos)`: `k` is the number of leading beats that are the same in
`prev` and `next`. When two beats are the same, and when two steps are the same step, is
defined in `format.md` section 5.6. The result is `pos = min(oldPos, k - 1)`, so -1 stays
-1, and `moved = pos < oldPos`. The cursor therefore never stands past beat `k - 1`, the
last beat that the two lists share. The fork mark sits on beat `k` (`cursor.fork.pos`,
section 3.3).

`beatOfStep(resolution, expanded, stepId)` gives the position for a step named by a link, a
tour stop or `Scenario.failure`: the beat of that step, or, when the step is not in
`resolution.steps`, the beat of the nearest earlier step of `expanded` (the expanded steps
of the scenario that the link, the stop or the failure belongs to) that is, or -1
(`format.md` section 5.6).

## 3. State

### 3.1 Shape

```
state = {
  doc,                       // normalised document; never mutated
  findings,                  // validation warnings from boot
  lang, theme,               // "ar" | "en";  "auto" | "light" | "dark"
  viewId,
  selection,                 // null | Sel
  cursors,                   // Map<cursorKey, Cursor>
  playing,                   // null | cursorKey; at most one cursor plays
  speed,                     // global, kept for the session only; allowed values in viewer.md section 2.4
  focusPane,                 // { [viewId]: number }; the pane the inspector follows, default 0
  split,                     // null | { viewId, scenarios: [Id, Id] }   (the "Compare with" split); session only, never in the hash
  inspector: { tab, open },  // tab: "step" | "item" | "doc"
  viewport:  { [viewId]: { x, y, k } },   // pan and zoom; session only
  collapsed: { [viewId]: [groupId] },     // sorted; session only
  lastView:  { [level]: viewId },
  tour,                      // null | { stop, answers }
  overlay,                   // null | "search" | "help" | "export" | "steps"
  motion,                    // "full" | "instant"
  keys, predict }            // booleans: the single-key shortcuts switch; the predict toggle

Sel = { type: "entity" | "edge" | "group" | "span" | "stage" | "cell" | "file" | "point",
        id, viewId? }

Cursor = { scenarioId,       // null for a cursor without scenarios
           mode,             // "auto" | "manual" | "fixed"
           pos,              // integer, minPos to count - 1
           inputs,           // { [id]: value }: the applied, valid values
           drafts,           // { [id]: { raw, error } }: values not applied
           fork }            // null | { pos, prev }: pos is beat k of section 2.5, where the fork mark sits; prev is the scenario compared with
```

A selection of type `entity` is global: it has no `viewId` and survives a view change. Every
other type is local to `viewId`. There is no selection of a step: activating any
representation of a step (a sequence row, a row of the step list, a scrubber tick) seeks.

Of these fields only `lang`, `theme`, `motion`, `keys` and `predict` are stored preferences
(`core/prefs.js` in section 2.2; the field list is in `viewer.md` section 2.9.4). No other
field of the state is written to storage.

### 3.2 Cursor keys

A view reads playback state only through its cursor handle (`host.cursor(key)`).

| owner | key | mode | initial inputs |
|---|---|---|---|
| a view bound to a flow, without `scenario` | `<flowId>` (shared by all such views) | `auto` when the flow has `select`, otherwise `manual` on the first scenario | `auto`: the flow's input defaults; `manual`: the defaults overlaid by the `given` of the first scenario |
| a view bound to a flow, with `scenario` | `<flowId>@<viewId>` | `fixed` | defaults overlaid by the scenario's `given` |
| compare pane n (zero-based index in `panes`) whose view is bound to a flow | `<compareId>#<n>` | `fixed` when the pane or its view names a scenario (the pane's wins), otherwise as the first row | as the first or the second row, then overlaid by the pane's `values` |
| the compare view itself | `<compareId>` | none | none; it holds the global position only |
| the two sides of a changes view | `<viewId>#before`, `<viewId>#after` | `fixed` when the side names a scenario, otherwise as the first row | as the first or the second row, for the flow of the side |
| algorithm, simulation, chart, timeline, data with `stages`, custom | `<viewId>` | none | the view's input defaults; an algorithm view overlays `values` |

The starting modes and inputs are the rule of `format.md` section 5.5. A private cursor
(every row except the first) never writes to a shared one. `minPos` is -1 for a flow cursor
and 0 for frames, timeline moments and stages. A cursor is created on first use at
`pos = minPos`.

### 3.3 Transitions

`actions.js` implements exactly this table. Columns give the effect on the selection, on
the scenario and mode, on `pos`, on the inputs and on playback. "Same" means unchanged.
`speed` is changed only by row 13. `viewer.md` section 2.4.4 owns the list of reader
actions that pause automatic playback and says what automatic playback covers. The
playback column of this table lists the same actions. The run of a simulation has no
positions and is not automatic playback; its loop pauses as section 7.9 states.

| # | event | selection | scenario and mode | pos | inputs | playback |
|---|---|---|---|---|---|---|
| 1 | `go(viewId)` or `level(n)`, new view uses the same cursor | an entity selection is kept; a local selection is cleared | same | same | same | paused |
| 2 | `go` or `level`, new view uses another cursor | as row 1 | the old cursor is kept as it is; the new cursor is restored, or created by section 3.2 | restored, or `minPos` | restored, or initial | paused |
| 3 | `setLang`, `setTheme` | same | same | same | same | paused; no relayout |
| 4 | `pickScenario(key, S)` with `S` not on screen: scenario chip or menu, a `#scenario:` link, a `#step:` link into another scenario, a tour stop, the start-card button, `VX.scenario`, a decision option with `to` | same | pick rule (section 3.4) | landing rule (section 2.5) | pick rule | paused |
| 5 | a valid input value on a flow cursor | same | `auto`: scenario becomes `select(inputs).scenarioId`; `manual` and `fixed`: same | landing rule | the value is stored and its draft removed | paused |
| 6 | a valid input value on an algorithm cursor | same | none | same until `applyInputs(key)`; Apply recomputes the frames and sets `minPos` | a draft until Apply | Apply pauses |
| 7 | a valid input value on a simulation or chart cursor | same | none | none | stored at once; an input with `apply: "restart"` re-runs `init` | same |
| 8 | an invalid input value | same | same | same | kept in `drafts` with its error | same |
| 9 | `seek(b)`: scrubber, a row of the step list, a sequence row, a `#step:` link inside the current scenario (the step's beat) | same | same | `b` clamped to `minPos` and `count - 1` | same | paused |
| 10 | `next()`, `prev()` | same | same | one beat, clamped | same | paused |
| 11 | `play()` | same | same | from the last position it first returns to `minPos`; then one beat per beat duration | same | playing; paused on the last beat |
| 12 | `restart()` | same | same | `minPos` | same | paused |
| 13 | `setSpeed(x)` | same | same | same | same | same; the rest of the running beat and all later beats are rescaled |
| 14 | `select(sel, origin)` | becomes `sel`; `inspector.tab` becomes `item` | same | same | same | paused when the reader made the selection; otherwise same (note below) |
| 15 | any change of `pos` | same; `inspector.tab` never changes | same | the new value | same | same |
| 16 | a group toggle; a pan, a zoom or a fit made by the reader; a change of a legend filter; `overlay` becoming non-null (search, help, export, the steps list); the inspector opening as a drawer or a sheet; a prediction becoming pending; the document becoming hidden | same | same | same | same | paused |
| 17 | page load and `hashchange`: the hash keys are applied in the order `lang`, `theme`, `motion`, `v`, `in`, `pk`, `sc`, `i`, `sel`, `g` | from `sel` | from `pk` and `sc` (note below) | from `i`, clamped | from `in` | paused |
| 18 | any of rows 9 to 12 on a compare view | same | same | acts on the global position `g` of cursor `<compareId>` | same | as the row |
| 19 | `followInputs(key)` on a `manual` cursor | same | mode `auto`; scenario becomes `select(inputs).scenarioId` | landing rule | same | paused |
| 20 | `applyPreset(key, n)` on a simulation cursor; `n` is the 0-based index in `presets` | same | none | none | defaults overlaid by the preset's values | same; `init` runs again |
| 21 | `clearSelection()` | `null` | same | same | same | paused |

Notes to the table:

- Row 5: a value typed into a control is applied 150 ms after the last change; `VX.input`
  applies at once.
- Rows 4, 5, 17 and 19 replace the cursor's `Resolution`. After the landing rule,
  `cursor.fork` is `{ pos: k, prev }` when the two step lists differ and `null` when they are
  equal, so the fork mark sits on beat `k`. When `moved` is true the cursor stands on beat
  `k - 1`, which the counter shows as `k`, and the caption states that the path changes
  after step `k` (the wording is in `viewer.md` section 7).
- Row 4: `pickScenario(key, S)` with `S` already on screen changes neither the scenario, the
  mode, the inputs nor the position; playback pauses. After either case a `#step:` link and
  a tour stop continue with row 9, and the start-card button with rows 12 and 11.
- Row 9: a position given as a step is `beatOfStep` of section 2.5.
- Row 14: a selection is made by the reader when it comes from a pointer or key gesture on
  an item, a search result, a chip of the inspector or `VX.select`. A selection made by
  playback itself, by a tour stop or by a link is not a reader action and leaves playback
  as it is. `select` takes the origin as its second argument, `"reader"` or `"auto"`.
- Row 16: a pan, a zoom or a fit that the engine makes (following playback, `reveal`, a
  relayout) is not a reader action and leaves playback as it is.
- Row 17: this row fixes the order of application; no other order exists. `lang`, `theme`
  and `motion` come first, then the view (`v`), then the cursor of that view (`in`, `pk`,
  `sc`, `i`), then `sel`, and `g` last. Inputs become the defaults overlaid by `in` (each
  value coerced; an invalid one is dropped). With `sc` present, the cursor is `manual` on
  `sc` when `pk` is `m` or when the rules do not choose `sc` with those inputs, and `auto`
  otherwise. `pos` becomes `i`, clamped. `g` starts guided mode at that stop. A key that
  `viewer.md` section 2.9.3 limits to the page load is skipped on `hashchange`. The
  "Compare with" split (`state.split`) is session state and has no hash key. The key
  names, encodings and validation are defined in `viewer.md` section 2.9.3.
- Row 18: `count` of the compare player is the largest beat count among the panes. Each pane
  shows `min(g, its last beat)`; a pane position is never stored. An input edit in a compare
  view reaches every pane cursor whose flow declares that input id, except a pane that fixes
  the id in `values`; each such pane applies row 5, and `g` becomes the smallest landing
  position among the panes whose step list changed, never above the old `g`. When two panes
  run the same flow, the first position where their steps differ is exposed as
  `Player.diverge`.
- A tour stop applies its `at` in the order `scenario` (row 4), `values` (row 5, applied at
  once), then `step` or `frame` (row 9), as `format.md` section 7 states.
- `compareWith(viewId, scenarioId)` sets `split` to the current scenario and the chosen one.
  While `split` is set, the stage shows the view as a compare view with two panes on
  `viewId`, with the cursors `<viewId>#0` and `<viewId>#1`, both `fixed`. `closeSplit()` and
  every `go` clear `split` and delete the two cursors.
- `setTab`, `toggleInspector`, `setFocusPane`, `toggleGroup`, `tourStart`, `tourGo(n)`,
  `tourAnswer(n, option)` and `tourExit` change only the state field they name. Each also
  applies row 16, except `setTab` and `toggleInspector` on a docked inspector. Hovering and
  opening the scenario menu dispatch no action. `viewer.md` section 2.4.4 owns the list of
  what pauses.
- Row 16 is applied before the rest of an action. The play that a tour stop or an answered
  or revealed prediction then starts (`viewer.md` sections 2.6.2 to 2.6.4) is row 11. The
  replay button at the end of a path (`viewer.md` section 2.11.5) is rows 12 and 11.
- Every other action that a reader gesture outside the transport dispatches and that has
  no row of its own, `compareWith` and `closeSplit` among them, applies row 16 as well.
  Switching the predict toggle is a transport control, as `setSpeed` is, and leaves
  playback as it is. So does opening the options panel of the phone layout (`viewer.md`
  section 2.12.1). An input edit that is not applied (rows 6 and 8) has its own row and
  leaves playback as it is.

### 3.4 Pick rule

The rule is defined in `format.md` section 5.5. In terms of the functions of section 2.5:

- `auto`: the scenario is `select(flow, inputs).scenarioId`. The last `select` rule has no
  `when`, so one rule always matches.
- `pickScenario(key, S)` when `S` is the cursor's scenario: scenario, mode and inputs stay.
- `pickScenario(key, S)` in a flow without `select`: inputs become
  `overlay(current inputs, S.given)`, the scenario becomes `S` and the mode stays `manual`.
- `pickScenario(key, S)` on an `auto` or `manual` cursor of a flow with `select`:
  1. `c = overlay(current inputs, S.given)`. If `select(flow, c)` chooses `S`: inputs become
     `c` and the mode becomes `auto`.
  2. Otherwise `c = overlay(defaults, S.given)`. If `select(flow, c)` chooses `S`: inputs
     become `c` and the mode becomes `auto`.
  3. Otherwise inputs become `c` of step 2, the scenario becomes `S` and the mode becomes
     `manual`.
- In `manual` mode the scenario stays until the reader picks another one or calls
  `followInputs`. An input edit re-evaluates templates and `Step.when` only.
- A `fixed` cursor ignores `pickScenario` and `followInputs`; the controls for them are not
  rendered.
- `Resolution.pick` together with the cursor mode is the reason shown to the reader: `auto`
  shows the matching rule and its `because`; `manual` shows that the scenario was picked by
  hand and which scenario the rules would choose; `fixed` shows that the view fixes it.

## 4. Players

The playback bar drives exactly one `Player`, supplied by the current view:

```
Player = { kind: "beats",
           key,                        // cursor key
           minPos,                     // -1 for a flow; 0 for frames, timeline moments and stages
           count, pos,                 // pos runs from minPos to count - 1
           beats: number[][],          // beats[b] = step indices; for a timeline, the spans or events of moment b; [[0], [1], ...] for frames and stages
           marks: [{ outcome, label }],  // one per beat, for the scrubber
           fork,                       // null | beat index (cursor.fork.pos)
           diverge,                    // null | beat index; compare players only
           ms(b),                      // duration of beat b at speed 1
           seek(b) }                   // dispatches row 9
       | { kind: "continuous",
           running, time,
           play(), pause(), step(), reset() }
```

`ms(b)` is the formula of `viewer.md` section 2.4.2. The positions of each player are
defined in `viewer.md` section 2.4.1. Views bound to the same shared cursor return the same
player, so a graph, a sequence diagram and a data view bound to one flow always show the
same beat. A timeline follows no flow cursor: it is never bound to a flow, and its player
counts the moments of its own cursor (last row of the table in section 3.2).

## 5. View contract

### 5.1 `schema.js`

```
schema = {
  type,
  shape,                    // declarative field table; the validator interprets it, and the build generates schemas/vx.schema.json from it
  normalize(view, ctx),     // fills defaults; may register inline flows through ctx.addFlow(id, flow)
  validate(view, ctx),      // semantic rules only; ctx.report(code, path, message, hint); ctx.doc, ctx.entity(id), ctx.flow(id), ctx.source(id)
  refs(view),               // [{ path, space: "entity" | "view" | "flow" | "scenario" | "step" | "source" | "local", id }]; the core checks that every one resolves
  addressables(view, ctx),  // [{ id, type, entity?, label }]; type is one of the Sel types; used by tour focus, select, search and the `sel` hash key
  cursors(view, ctx),       // [{ key, flowId?, scenario?, values? }]: the cursors this view needs
  endpoint(view, entityId, ctx) }   // optional; see section 5.4
```

Inline flow ids are `<viewId>.flow`, `<viewId>.before` and `<viewId>.after`.

### 5.2 `view.js`

```
view.create(host) -> instance

host = { doc, viewDef,                  // the normalised view object
         mode,                          // "full" | "pane" | "figure"
         cursor(key),                   // { key, scenarioId, mode, resolution, pos, inputs, drafts, fork, subscribe(fn) }; resolution is null for a cursor without a flow
         actions, t, tx, renderRich,
         motion, colors,
         layoutCache,                   // Map keyed by view id and collapse set; shared by panes, figures and the sides of a changes view
         sandbox,                       // core/sandbox.js; used by author-code views only
         checkDom(el) }                 // generic self-check: empty, clipped, tiny, offstage

instance = {
  mount(stageEl),          // builds the DOM once; complete first frame at the cursor's position; no animation
  update(changed),         // Set of "lang" | "theme" | "selection" | "cursor" | "pos" | "inputs" | "size" | "local" | "focus"
  player(),                // Player | null
  reveal(id),              // makes an addressable visible (expands groups, pans) and returns its rectangle
  focus(ids),              // tour spotlight
  panels(),                // optional; section 5.3
  inputs(),                // optional; { list: Input[], presets, apply: "live" | "manual" } for the inputs disclosure of the scenario strip
  describe(selection),     // optional; the description of a selection only this view understands (section 6)
  focusOrder(),            // optional; ids in reading order for keyboard traversal
  fit(),                   // optional; resets pan and zoom
  exportImage(),           // optional; Promise<Blob | null>; canvas views only
  selfCheck(),             // required; starts from host.checkDom; findings as in viewer.md section 4
  unmount() }              // cancels its motion scope, listeners, animation frames and sandbox sessions
```

Rules:

1. A view type can be instantiated several times at once: no module-level state, no element
   ids, no reads of `location`, `localStorage` or the store.
2. State first, animation second: after `update` the DOM shows the final state of the
   position. Animation is a cancellable decoration (section 11).
3. A view never calls `store.set`; it dispatches actions.
4. `mount` renders a meaningful first frame; position -1 is a real state.
5. `update` is idempotent.
6. Every interactive element is a real control with `data-vx-*` hooks: `data-vx-node`,
   `data-vx-edge`, `data-vx-group`, `data-vx-step`, `data-vx-cell`, `data-vx-action`
   (controls), `data-vx-view` (stage root), `data-vx-status`, `data-vx-active`.
7. An exception inside `mount` or `update` is caught by the stage, which shows the error card
   of `viewer.md` section 6 and records it in `VX.errors`. Other views keep working.

### 5.3 Panels

```
panels() -> [{ id, tab: "step" | "doc", title, order, replaces?: [sectionId], render(el, ctx) }]
```

A panel is a section that a view adds to the inspector. What each tab shows for each view
type is defined in `viewer.md` sections 2.1.1 and 2.1.3. For a view bound to a flow, the
`step` tab has the built-in sections `switcher` (order 10), `condition` (20), `data` (30),
`calc` (40), `watch` (50), `code` (60) and `blocks` (70); a panel is placed by `order` and
removes the built-in sections named in `replaces`. The other views with a player have no
built-in section and contribute their own panels to `step`: algorithm `trace` (variables,
counters, calculations, the code with the current line), timeline `spans`, data with
`stages` `stage` and `lineage`, simulation `readouts` (simulated time, readouts, strip
plots). The compare view contributes `criteria` to `doc`. The changes view contributes
`summary`, `impact` and `verify` to `doc`. `render` is called again when the view's cursor,
the language or the theme changes.

### 5.4 Step endpoints and edges in a graph view

Step endpoints (`from`, `to`, `at`) are element ids. How a graph view resolves an endpoint
and which edge a step travels on are defined in `format.md` section 5.11. What the reader
sees in each case is defined in `viewer.md` section 3.1.8.

`schema.endpoint(view, id, ctx, collapsed)` implements the endpoint rule and returns
`{ how: "node" | "covers" | "group" | "off", id }`:

| `how` | `id` |
|---|---|
| `node` | the node of the view with the endpoint's id, when it is not inside a collapsed group |
| `covers` | the node whose `covers` lists the endpoint's id, when it is not inside a collapsed group |
| `group` | the collapsed group on screen that contains the node found; with nested collapsed groups, the outermost one |
| `off` | `null` |

`collapsed` is the set of collapsed group ids; when it is omitted, the groups that the view
declares with `collapsed: true` are used. The view calls it with the live collapse set, the
validator calls it without one. The graph schema and the changes schema (once per side)
export `endpoint`. The sequence schema exports it with the answers `node` (the endpoint is
a participant) and `off`. No other built-in schema exports it.

The validator uses these answers for `E040` and `W301` (`format.md` section 5.11): a view
resolves an id when its answer is not `off`, `E040` is raised when no view that is bound to
the flow and exports `endpoint` resolves the id, and a flow bound only to views without
`endpoint` is not checked.

The graph view picks the edge between two resolved elements by the four cases of
`format.md` section 5.11. `Step.via` is the field that names an edge.

Playback never expands a group. `reveal(id)` is the only call that does.

## 6. Inspector contract

The inspector has three tabs, identified by `step`, `item` and `doc`. The reader's own click
is the only thing that changes the tab, plus row 14 of section 3.3. In a compare view, a
changes view and a split, the inspector follows the pane in `state.focusPane`.

| tab | content | built by |
|---|---|---|
| `step` | the current position: the built-in sections of section 5.3 for a view bound to a flow, and view panels | `ui/tab-step.js` |
| `item` | the selection | `ui/tab-item.js` from a `Description` |
| `doc` | the view and the document: intro, notes, view panels, the embedded-content list | `ui/tab-doc.js` |

```
Description = { title, kindLabel?, kind?, status?, note?,
                sections: [{ title, blocks: Block[], open? } | { title, chips: [{ label, action }] }],
                refs?: Ref[],
                data?: [{ title, value, format?, marks?, before? }],
                where?: { views: [Id], steps: [{ scenario, step }], fails: [Id], files: [string] },
                actions?: [{ label, action }] }
```

`ui/tab-item.js` builds the description of an entity; `where` comes from
`shared/index.js`. A view implements `describe` only for a selection it alone understands
(an edge, a span, a pipeline stage, an array cell, a changed file, a chart point). The
section list and its order are defined in `viewer.md` section 2.1.

## 7. Author code runs in one Worker

Author-written JavaScript exists on three surfaces only: `AlgorithmView.tracer`,
`SimulationView.model` and `CustomView.code`. The API the author writes against, the
allow-lists and every limit are defined in `format.md` section 6.11 and are not repeated
here. No author code runs on the page, and there is no frame. Built-in views do not depend
on the Worker.

### 7.1 Modules

| module | responsibility |
|---|---|
| `engine/src/core/sandbox.js` | host: Blob, Worker, sessions, budgets, validation, restart |
| `engine/src/core/replay.js` | validates a display list and draws it |
| `engine/src/core/tree.js` | element-tree renderer |
| `engine/src/shared/protocol.js` | message names, allow-lists, validators; bundled into both scripts |
| `engine/src/sandbox/main.js` | Worker entry: hardening, file registry, message dispatch |
| `engine/src/sandbox/harden.js` | removes globals before any author code runs |
| `engine/src/sandbox/tracer.js` | runs a tracer; `t.frame()` clones its argument when called and records at most 5000 frames |
| `engine/src/sandbox/model.js` | runs `init`, `step`, `pointer`, `readouts` and `draw` of a simulation model |
| `engine/src/sandbox/recorder.js` | the recorder `g`: each method of the `G` interface appends one command to the display list |
| `engine/src/sandbox/view.js` | runs `init`, the handlers and `render` of a custom view |
| `engine/src/sandbox/tree.js` | `api.h` and `api.svg`, which return plain JSON nodes |

The build bundles `engine/src/sandbox/main.js` into `engine/dist/sandbox.js`
(`overview.md` section 5). The page carries that file as inert text in
`<script type="text/plain" id="vx-worker">` (`overview.md` section 6).

### 7.2 How the Blob is built

1. `runtime = textContent of #vx-worker`.
2. For each code file that a view names, once per file, in document order of the views,
   one part, where `file` is the `CodeFile.file` string and the text comes from
   `rendered.code[file]` (`format.md` section 13):
   `"\n__vx.define(" + JSON.stringify(file) + ", function (vx) {\n\"use strict\";\n" + rendered.code[file] + "\n});\n"`.
   The host records the first line of each part. A file without an entry in `rendered.code`
   is marked as failed and gets no part.
3. `blob = new Blob([runtime, ...parts], { type: "text/javascript" })`,
   `url = URL.createObjectURL(blob)`,
   `worker = new Worker(policy.createScriptURL(url))` (a classic Worker),
   and `URL.revokeObjectURL(url)` after `ready` or a failure.

The runtime calls every `define` function once at start; that call registers the file's
entry through the `vx` argument (`vx.tracer`, `vx.simulation` or `vx.view`). Then it posts
`ready`. A file that registered nothing, registered twice, or registered another surface
than the field that names it (`tracer`, `model`, `code`) is marked as failed. Before the
first `define`, `harden.js` keeps private references to `postMessage` and `addEventListener`
and then redefines these globals as `undefined` with `Object.defineProperty`: `indexedDB`,
`BroadcastChannel`, `WebSocket`, `WebTransport`, `fetch`, `XMLHttpRequest`, `EventSource`,
`importScripts`, `Worker`, `SharedWorker`, `caches`, `navigator`, `postMessage`,
`onmessage`, `close`. This is defence in depth; the boundary is the Worker together with the
Content-Security-Policy, which the Worker inherits.

One Worker serves the whole page. A session is one use of one file by one view instance and
is identified by a string `s` made by the host.

### 7.3 The Trusted Types policy

```
issued = new Set()                        // blob URLs made by core/sandbox.js
policy = trustedTypes.createPolicy("vx", {
  createScriptURL(url) { if (!issued.has(url)) throw new TypeError("vx: not an engine URL"); return url; }
})
```

The policy has no `createHTML` and no `createScript`. It is created once, at boot step 2.
There is no default policy. In a browser without `trustedTypes` the same function is called
directly and returns the string.

### 7.4 Message protocol

Every message is plain structured-clone data `{ t, s?, n?, ... }`: `t` is the type, `s` the
session, `n` a sequence number that a reply copies from its request. The host ignores a
message with an unknown `t`, an unknown `s` or a stale `n`.

| surface | direction | `t` | payload |
|---|---|---|---|
| all | worker to host | `ready` | `{ files: [{ id, surface: "tracer" \| "model" \| "view" \| null }] }`; `id` is the `CodeFile.file` string |
| all | worker to host | `error` | `{ s?, file, message, line? }` |
| all | host to worker | `close` | `{ s }` |
| tracer | host to worker | `trace` | `{ s, n, file, inputs }` |
| tracer | worker to host | `frames` | `{ s, n, frames, overflow }` |
| model | host to worker | `sim.init` | `{ s, n, file, params, view: { width, height, lang, dark } }`; runs `init`, then `readouts` and `draw` |
| model | host to worker | `sim.tick` | `{ s, n, steps, dt }`; `steps` is 0 to 8; runs the waiting `pointer` calls, `steps` calls of `step`, then `readouts` and `draw` |
| model | host to worker | `sim.params` | `{ s, params }`; stored, used from the next tick on |
| model | host to worker | `sim.pointer` | `{ s, type: "down" \| "move" \| "up", x, y }` in world coordinates; queued until the next tick |
| model | host to worker | `sim.env` | `{ s, view: { width, height, lang, dark } }`; stored, used from the next tick on |
| model | worker to host | `sim.frame` | `{ s, n, time, readouts: { [id]: number }, list }`; the reply to `sim.init` and to `sim.tick` |
| view | host to worker | `view.render` | `{ s, n, file, env: { data, inputs, lang, dark, width, height } }`; the first one of a session runs `init` before `render` |
| view | host to worker | `view.event` | `{ s, n, event }`; `event` is the `ViewEvent` of `format.md` section 6.11; runs the handler, then `render` |
| view | worker to host | `view.tree` | `{ s, n, tree }`; the reply to `view.render` and to `view.event` |
| view | worker to host | `select` | `{ s, id }`; the host dispatches `select` only when `id` is an entity id of the document, with the origin `"reader"` (row 14 of section 3.3) |

The Worker receives only its own view's `data`, its inputs and the pointer events of its own
stage. It never receives the document. While a tracer reply is pending the view keeps
showing the previous frames with a busy mark. At most one `sim.tick` is in flight per
session. Author code runs only inside a request that has a reply, so every call is covered
by a time limit: after `sim.params`, `sim.pointer` or `sim.env` on a paused simulation the
host posts one `sim.tick` with `steps: 0`. `view.width` and `view.height` of a model are the
size of the world box, or of the stage in CSS pixels without `world`. Colour names stay
names in the Worker; the host resolves them when it draws.

### 7.5 Budgets and termination

Every limit on author code is stated once, in `format.md` section 6.11: the time limit of
each request, the frames of a run, the commands of a display list and the size of an
element tree. The numbers live in `shared/caps.js`. The host measures each time limit with
its own timer, from posting the request to receiving its reply, and enforces it with
`worker.terminate()`. It checks every count and size limit again on what it receives,
because the runtime inside the Worker is not trusted.

| request of `format.md` section 6.11 | measured from, to |
|---|---|
| start | `new Worker`, `ready` |
| tracer run | `trace`, `frames` |
| model start | `sim.init`, `sim.frame` |
| model tick | `sim.tick`, `sim.frame` |
| view render | `view.render` or `view.event`, `view.tree` |

A tracer run that calls `t.frame` more than 5000 times replies with the first 5000 frames
and `overflow: true`; the host then shows the error state of the view.

After a termination, and after a Worker `error` event before `ready`:

1. The view that owned the failed request shows the error card. A start failure whose
   `lineno` falls inside a part marks that file as failed; a start failure that cannot be
   placed marks every file as failed.
2. A file is also marked as failed after its second budget overrun in one page session.
3. On the next request the host builds a new Blob without the failed files and starts a new
   Worker. Sessions of other files are reopened: a tracer runs again, a custom view renders
   again, a simulation restarts from `init` and stays paused.
4. A view whose file is marked as failed stays in the error state for the page session.

When the Worker cannot be created at all, every author-code view shows the error state and
built-in views are unaffected.

### 7.6 Display list

`draw(g, ...)` runs in the Worker. `g` is the `G` interface of `format.md` section 6.11.
Each method call appends one command `[name, ...args]` to the display list, with the
arguments in the order of the interface and `null` for an optional argument that was not
given. `g` touches no canvas and returns nothing.

`core/replay.js` validates the whole list and then draws it on the real canvas inside one
`save` and `restore` pair, with the world transform of section 7.9 applied first. A list
that fails validation is dropped as a whole and the previous picture stays.

Validation, with `Map` lookups by command name:

- the name is a method of `G`, and the arguments have the count, the types and the ranges
  of that interface;
- every number is finite;
- a colour is `null`, a name of the `Color` type, `#rgb` or `#rrggbb`;
- the command count, the `poly` point counts, the text length and the nesting of `save` are
  inside the limits of `format.md` section 6.11. That section lists every limit; this file adds none.

Drawing:

- The meaning of each command (what is filled, what is outlined, the starting state) is
  stated in `format.md` section 6.11.
- A colour name is resolved with `theme.colors()` when the list is drawn, so a theme change
  draws the last list again without a message to the Worker.
- The engine composes the font from its own stacks: the UI stack, or the code stack with
  `mono`; weight 400, or 600 with `bold`.
- The canvas `direction` of a `text` command comes from `dirOf` of its string.
- A `restore` without a `save` before it is ignored, so a list never undoes the engine's
  own `save`.
- There are no curves other than arcs, no images, gradients, patterns, shadows, filters,
  compositing modes, clipping, text measurement or pixel reads.

### 7.7 Element tree

`render(state, api)` returns the `Tree` of `format.md` section 6.11:
`{ tag, ns, attrs, children }`, with `style`, `on`, `data` and `key` inside `attrs`. The
allowed tags, attributes, style properties and event types, the value rules and the limits
are stated in that section; `shared/protocol.js` holds them as `Map`s.

`core/tree.js` checks the whole tree first and then builds it with `createElement`,
`createElementNS`, `setAttribute`, `style.setProperty` and text nodes, and swaps it in with
`replaceChildren`.

- A tree that is not of the `Tree` shape, or that passes a limit, is rejected as a whole and
  the previous one stays.
- A tag that is not allowed is dropped with its subtree. An attribute, a style property or
  an event type that is not allowed, and a value that breaks its rule, is dropped alone.
  Each drop is recorded once per render in `VX.errors`.
- No allowed attribute takes a URL (`format.md` section 6.11). As defence in depth the
  host also drops an attribute value that contains `url(` or `javascript:`.
- `key` and `data` are never written to the DOM. The host keeps `data` in a `WeakMap` from
  the element to its value.
- A `button` gets `type="button"`.
- The renderer attaches one real listener per entry of `on` and posts `view.event` with the
  `ViewEvent` of `format.md` section 6.11; `pointermove` is sent at most once per animation
  frame.
- After the swap, keyboard focus returns to the element with the `key` of the element that
  held it, or, without a `key`, to the element at the same child-index path.

### 7.8 Validation of everything that comes back

- Frames are checked with the shared validator against the `Frame` shape of `format.md`
  section 6.5 and against the limit of 5000 frames.
- Display lists and trees are checked as sections 7.6 and 7.7 state.
- Readouts are read as own properties by the declared ids. A value that is not a finite
  number pauses the run with the "model diverged" state.
- Every string from the Worker is untrusted text: it is inserted as a text node, is never
  parsed as markdown, and is shown with the invisible-character rule of `viewer.md`
  section 5.5.
- A rejected message changes nothing on screen except the error card, and the finding is
  pushed to `VX.errors`.

### 7.9 The simulation loop

The loop runs on the host; the Worker only executes the steps it is told to.

```
on each animation frame while playing:
  acc += min(frameDelta, 100 ms) * speed
  n = 0
  while (acc >= dt && n < 8) { n += 1; acc -= dt }
  if (acc >= dt) { acc = 0; show the mark "running slower than real time" }
  if (n > 0 && no tick is pending) post sim.tick { steps: n, dt }
  else if (n > 0) acc = min(acc + n * dt, 8 * dt)
on sim.frame: replay the display list, update the readouts and the plots
```

- `dt` is the view's `dt` (default and range in `format.md` section 6.6).
- The loop pauses when the document becomes hidden and when the view is not the current one.
- After the first exception in `step` or `draw` the loop stops and the error card is shown
  once.
- Canvas backing store = CSS size multiplied by
  `min(devicePixelRatio, sqrt(4000000 / (w * h)))`, with `w` and `h` in CSS pixels.
- The world transform follows `format.md` section 6.6: `world` is fitted into the stage with
  its aspect ratio kept and is centred; without `world`, one unit is one CSS pixel.
- The continuous player's `step()` posts one tick with `steps: 1` and uses no clock, so tests
  that call it are deterministic.

## 8. Public API and test hooks

`window.VX` is built by `core/api.js` from actions. It is a test and automation interface;
author code cannot reach it. This section is the only definition of `window.VX` and of
`VX.state()`; `viewer.md` sections 2.9.5 and 2.9.6 point here. Positions are counted as
`viewer.md` section 2.4.1 defines them: beats for a flow.

| member | contract |
|---|---|
| `version`, `ready` | engine version; promise resolved after the first settled render |
| `go(viewId)`, `level(n)`, `select(ref)`, `seek(b)`, `next()`, `prev()`, `play()`, `pause()`, `restart()`, `scenario(id)`, `input(id, value)`, `lang(l)`, `theme(t)`, `tour(on)` | the actions of section 3.3, each with the effect on playback that its row states; `level(n)` takes 1 to 5; `select("api")` means the entity `api`, other types use the typed form of `ids.js` (`"edge:a>b"`), and `select(null)` clears the selection; `select` passes the origin `"reader"`, so `select`, `lang` and `theme` pause playback (rows 14, 21 and 3); `seek(b)` clamps `b`; `scenario(id)` is a pick by hand (row 4); `input` applies at once, without the 150 ms wait of row 5 and without Apply (row 6), and an invalid value is kept as a draft with its error (row 8); `lang` takes `"ar"` or `"en"`; `theme` takes `"auto"`, `"light"` or `"dark"`; `tour(true)` starts guided mode and `tour(false)` ends it; an unknown id changes nothing; each returns the new `state()` |
| `state()` | plain data, shape below |
| `views()`, `flows()` | ids and titles |
| `settled()` | resolves when the motion clock has nothing pending, no Worker reply is pending and two animation frames have passed |
| `configure({ motion: "instant" \| "full" })` | sets the motion mode; at load the mode comes from the hash key `motion`, then from the stored preference, then from the document's own default (boot step 6 in section 1), so a page opened with `motion=instant` in the hash starts in instant mode |
| `describe()` | the current `Description` as plain data |
| `selfCheck()`, `selfCheckAll()` | findings of the current view; findings per view after visiting every view |
| `errors` | array of `{ source, message, code?, path? }` since load; `source` is `page` (an uncaught error or a rejected promise), `view` (an exception in a view), `template` (a failed template or expression), `worker` (a rejected message, a failure or a passed time limit of author code) or `layout` (the fallback layout was used); `code` is set for a finding of the `run` phase such as `W302` |

```
state() = { view, lang, theme, selection, tab, playing, speed,
            position, count,                   // the player of the current view; in a compare view, a changes view and a split, the global position g of row 18; null without a player
            flow: FlowState | null,            // the cursor of the current view; null when the view has no flow cursor
            panes: [FlowState] | undefined,    // compare, changes and split only; each pane has its own position, min(g, its last beat)
            tour: null | { stop, count },      // guided mode: the guided stop, counted from 1, and the number of stops; null outside guided mode
            predict: { on, pending },          // on: the predict toggle; pending: true while a prediction, in the tour or outside it, waits for an answer or a reveal
            focus }                            // the owner of the dimming focus (viewer.md section 5.7): "tour" | "selection" | "step" | "filter" | null

FlowState = { key, id, scenario, pick: "auto" | "manual" | "fixed", rule,
              position, count, fork,
              steps: [{ id, outcome }],
              inputs, watch, badges,
              visited: { nodes: { [id]: { count, outcome } }, edges: { [EdgeKey]: { count, outcome } } } }
```

`rule` is `Resolution.pick.rule` or `null`. `fork` is `cursor.fork.pos` or `null`. Two calls
of `state()` at the same cursor state return deeply equal values.

## 9. CLI modules

The modules under `scripts/lib/` are listed in `overview.md` section 7.7.

## 10. Layout

### 10.1 The dagre adapter (`views/graph/layout.js`)

The adapter turns the graph model (measured node sizes, groups, edges, the collapse set, the
direction) into positions. It is the only module that calls `dagre`.

1. Ids given to dagre are made by the engine: `n0`, `n1` for nodes and groups in document
   order, with a `Map` to translate back. No document string is used as a dagre key.
2. Nodes, groups and edges are inserted in document order, so the result is deterministic.
3. The graph is created with `{ compound: true, multigraph: true }` and
   `{ rankdir, nodesep: 40, ranksep: 64, edgesep: 16, marginx: 24, marginy: 24 }`.
   `rankdir` comes from the view's direction and never from the language.
4. A collapsed group is an ordinary leaf with its measured collapsed size. Its members and
   the edges between them are not given to dagre. An edge from outside to a member is
   retargeted to the group, and edges that then share both ends and the direction merge
   into one edge with a count.
5. An edge end that is an expanded group is retargeted to the group's first leaf descendant
   (depth-first, document order), and the drawn path is clipped at the group rectangle.
6. Every group has at least one member (`format.md` section 6.1); the adapter relies on it.
7. `collapsed: true` is honoured unconditionally.
8. A toggle is one full relayout, cached in `host.layoutCache` per view id and collapse set.
   Nodes tween for 400 ms, edges fade out and in, and the viewport shifts so that the
   top-left corner of the toggled group stays at the same screen position.
9. When `dagre` throws or returns a coordinate that is not finite, the adapter returns the
   fallback: a grid packed by group with straight edges. It records one finding in
   `VX.errors`.

The other layout modes (`lanes`, `radial`, `grid`, `manual`) are in-house modules beside
the adapter; what each looks like is defined in `viewer.md` section 3.1. With
`layout.sameAs`, the union of both views' nodes and edges is laid out once and each view
shows its own subset.

dagre calls `structuredClone`, which sets the browser floor of `overview.md` section 3.

### 10.2 Zoom and the self-check

The first view of a graph and the semantic zoom tiers are defined in `viewer.md` sections
3.1.5 and 3.1.6. When the fit scale of the first view is below 0.5, every top-level group
starts collapsed and the scale is the larger of the new fit and 0.5 (`viewer.md` section
3.1.5). Validation estimates the risk of panning and issues W222 to the author.
The viewer checks measured readability with `tiny`. The findings and the states in which
they are measured are defined in `viewer.md` section 4. The CLI command
`check` runs `selfCheck` in the initial state and with every group expanded
(`overview.md` section 7.5).

### 10.3 Measurement

- Each bilingual label renders both strings in one grid cell (`grid-area: 1 / 1`); the
  inactive one has `visibility: hidden` and `aria-hidden="true"`. The box is therefore the
  larger of the two, and the language toggle flips visibility with no relayout.
- One read pass measures every node and every edge label.
- Measurement runs after `document.fonts.ready` (boot step 8). One relayout runs on the
  first `loadingdone` event of `document.fonts` that arrives after that.

## 11. Long scenarios

| measure | rule |
|---|---|
| scrubber | above 60 positions it draws outcome segments instead of one tick per beat |
| step list and frame list | above 200 rows they are windowed: fixed row height, the current row plus and minus 40 |
| live region | announces only when playback is paused or the reader stepped by hand |
| URL hash and history | when the hash is written and which changes push a history entry are defined in `viewer.md` section 2.9.2; a playback advance never writes the hash |
| seek | renders the final state synchronously |
| animation | runs only for a move of exactly one beat forward with motion `full`; it can be cancelled at any time; a move backward restores the earlier state at once |
| scrubbing | drag events are coalesced to one render per animation frame |
| check | `check` warns when the default inputs give more than 300 positions |
| node text | Latin identifiers get `overflow-wrap: anywhere`; Arabic text is clamped at a word boundary found with `Intl.Segmenter`; `rows` show 12 entries, then "+N more" |
| JSON viewer | a node is rendered when it is expanded; a string over 2000 characters and any node deeper than 3 levels start collapsed |
| code viewer | colouring is skipped for an excerpt that has a line over 1000 characters |

## 12. Id-keyed tables and untrusted values

1. Every table keyed by an id or by any other document string is a `Map` or an object made
   with `Object.create(null)`. This covers entities, views, flows, scenarios, steps, inputs,
   `watch`, `badges`, `visited`, cursors, selections, the registry lookups and layout
   results.
2. A value from the URL hash or from either storage key (`vx:prefs`, `vx:doc:<docId>`) is
   accepted only through the check that `viewer.md` sections 2.9.3 and 2.9.4 state for it:
   an enum check, a type and range check, or a `Map.get` on the document's own ids. A value
   that fails is dropped. Edge keys are URI-encoded in the hash.
3. A `Json` payload from the document or from the Worker is never merged into an engine
   object: no `Object.assign` and no spread from it into state, options or DOM properties.
4. The expression language reads own properties and `length` only.
5. `lang` of a source must match `^[a-z0-9+#-]{1,20}$` and is looked up in the fixed `Map`
   of `shared/langmap.js`, never as `Prism.languages[lang]`. An unknown `lang` renders plain.
   The engine calls `Prism.tokenize` and builds spans with `textContent`; it calls no other
   Prism function.
6. Document text reaches the DOM only as text nodes or through `setAttribute` on an
   allow-listed attribute. The Trusted Types policy of section 7.3 makes every HTML sink
   throw.

## 13. Not in this version

- Author code that produces flow steps; flows are declarative.
- Author code on the page or in a frame.
- A memory quota for the Worker. Section 7.5 limits request time and output size.
  The browser decides whether a large allocation succeeds.
- A second in-house layered layout; the only fallback is the grid packed by group.
- Layout mode `tree`; `layered` draws trees.
- PNG export of stages built from HTML; canvas views export PNG and the CLI command `shot`
  covers the rest.
- Search over steps and source files.
- Independent or phase-based positions per compare pane; a compare view has one global
  position.
- Selection of a step.
- Curves other than arcs, clipping, text measurement, images, gradients, patterns and pixel
  reads in a display list.
- Links, images, form fields, the `class` attribute, `use` and `foreignObject` in an element
  tree.
- A what-if dock. Inputs and presets live in the scenario strip; readouts and plots live in
  the `step` tab.
- WebGL.
