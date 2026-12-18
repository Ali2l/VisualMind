# Engine internals: the module contract

This file defines the boundaries inside `engine/src/` and `scripts/lib/` so that different
contributors can build different parts without touching each other's files. `format.md`
defines the input, `viewer.md` defines what the reader sees; this file defines how the code
is cut. The source conventions in `overview.md` section 4 apply everywhere.

## 1. Boot

```
boot()
  doc      = JSON.parse(#vx-doc)
  doc      = normalize(doc, SCHEMAS)                // idempotent on a resolved document
  findings = validate(doc, SCHEMAS, { phase: "viewer" })
  errors?  -> render the error panel (every finding with its path) and stop
  store    = createStore(initialState(doc, prefs, urlHash))
  mountShell(root, store)                           // mounts the current view
  window.VX = publicApi(store)                      // VX.ready resolves after the first render settles
```

`SCHEMAS` and `VIEWS` come from the generated registry (`engine/src/generated/registry.js`,
created by the build from the folders under `engine/src/views/`).

## 2. Modules

### 2.1 `engine/src/shared/` (pure; runs in Node and in the browser; no DOM)

| module | exports |
|---|---|
| `ids.js` | `ID_RE`, `isId(s)`, `slug(s)` |
| `text.js` | `pickText(text, lang)` → `{ s, lang, fallback }`; `langsOf(doc)`; `parseRich(str)` → block and inline tokens of the mini-markdown; `classifyLink(href)` → `{ kind: "view"\|"entity"\|"src"\|"scenario"\|"step"\|"term"\|"external"\|"invalid", … }` |
| `expr.js` | `parseExpr(src)` → AST; `evalExpr(ast, scope)`; `namesOf(ast)`; `renderTemplates(value, scope)` (deep, type-preserving for whole-string templates) |
| `refs.js` | `parseRef(ref)` → `{ src, lines }`; `refLines(ref, source)` |
| `normalize.js` | `normalize(doc, schemas)` → new document; never mutates its input |
| `validate.js` | `validate(doc, schemas, { phase })` → `Finding[]`; `Finding = { code, severity: "error"\|"warning", path, message, hint }` |
| `codes.js` | the table of finding codes with default message and hint templates |
| `flow.js` | `expandScenario(flow, scenarioId)`; `compileFlow(flow, { inputs, pinned })` → `CompiledFlow`; `commonPrefix(a, b)` |
| `jsondiff.js` | `diffJson(before, after)` → `{ [path]: mark }`; `walkJson(value, visit)` |
| `unidiff.js` | `parseUnifiedDiff(text)` → `FileDiff[]` |
| `inputs.js` | `coerceInput(input, raw)` → `{ ok, value, error }`; `defaultsOf(inputs)` |
| `caps.js` | every numeric limit in one place (steps, frames, excerpt lines, sizes) |

`CompiledFlow`:

```
{ flowId, scenarioId, pinned, because,          // why this scenario (text of the matching rule)
  inputs,                                        // values used
  steps:  [ResolvedStep],                        // templates evaluated; ids final
  states: [StateAt],                             // one per index, plus states[-1] as `initial`
  initial: StateAt,
  errors: [Finding] }                            // template or tracer problems; never throws

StateAt = { watch: {id: value}, changed: [id],   // variables after the step; which ones this step changed
            badges: {nodeId: Label},
            visitedNodes: [id], visitedEdges: [edgeKey],
            snapshots: {channel: Json},          // last payload per channel after this step
            attempt: {key: n} }                  // retry counters
```

`compileFlow` is a pure function. The state for any index is read from the array; moving
backward never replays or undoes anything.

### 2.2 `engine/src/core/` (browser runtime)

| module | responsibility |
|---|---|
| `dom.js` | `h(tag, props, ...children)`, `svg(tag, props, ...children)`, `clear(el)`, `on(el, type, fn, opts)` returning an unsubscribe function, `icon(name)` (inline SVG built from path data, no markup strings) |
| `store.js` | `createStore(state)` → `{ get(), set(patchOrFn), subscribe(selector, fn) }`; notifications are batched per microtask; selectors compare by identity |
| `actions.js` | every state transition as a named function; the only place that calls `store.set`. UI, keyboard, deep links and `window.VX` all call actions |
| `i18n.js` | `t(key, params)` for chrome strings; `tx(text)` → `{ s, lang, dir }` for document text; `fmt(number, opts)` (Latin digits in both languages) |
| `rich.js` | `renderRich(text, ctx)` → `DocumentFragment` built from `parseRich` tokens with text nodes; internal links become buttons that dispatch actions; external links get `rel="noopener noreferrer"`, `target="_blank"` and only `https:`, `http:` or `mailto:` schemes |
| `theme.js` | applies `data-theme`; `colors()` returns resolved token values for canvas drawing |
| `motion.js` | one clock: `tween({ ms, ease, update, done, scope })`, `after(ms, fn, scope)`, `cancel(scope)`, `settled()` (promise), `setInstant(bool)`; with instant mode on, every tween jumps to its end and every delay is zero |
| `keys.js` | keyboard dispatcher implementing `viewer.md` section 2.8 and its ignore rules |
| `hash.js` | URL hash ↔ the linkable part of the state; values are validated against the document before use |
| `prefs.js` | `localStorage` wrapper; keys are prefixed `vx:` and document-specific keys include the document id; every failure is swallowed |
| `flows.js` | holds one `CompiledFlow` per flow id; recompiles on input or scenario change; exposes the flow `Player` |
| `panzoom.js` | pan and zoom controller for a stage element (pointer, wheel, pinch, keyboard), `fit(bounds, padding)`, `transform` getter |
| `measure.js` | off-screen measurement of node boxes in both languages; text measurement cache |
| `a11y.js` | polite live region, focus restore, roving tabindex helper |
| `export.js` | capability test and PNG export of a stage; file download helper |
| `sandbox.js` | host side of author code: creates the sandboxed frame, speaks the message protocol of section 7 |
| `api.js` | builds `window.VX` |

### 2.3 `engine/src/ui/`

`shell.js`, `topbar.js`, `viewbar.js`, `stage.js`, `inspector.js`, `tab-details.js`,
`tab-data.js`, `tab-code.js`, `tab-steps.js`, `tab-about.js`, `playback.js`, `whatif.js`,
`tour.js`, `search.js`, `help.js`, `legend.js`, `errors.js`, `blocks.js` (renders every
`Block` type), `json-view.js`, `code-view.js`, `diff-view.js`, `status.js` (status and basis
badges), `inputs.js` (one control per `Input.type`), `strings.js` (chrome strings, `ar` and
`en`).

### 2.4 `engine/src/views/<type>/`

| file | content |
|---|---|
| `schema.js` | `export const schema = { type, normalize(view, ctx), validate(view, ctx) }`: pure, no DOM |
| `view.js` | `export const view = { type, create(host) }`: browser code |
| `strings.js` | optional `export const strings = { ar: {…}, en: {…} }`, merged under the namespace `<type>.` |
| other files | private helpers of that view (`layout.js`, `model.js`, `render.js`, …) |

Keep logic out of the DOM layer: each view computes a plain-object model (positions, labels,
classes, states) in a pure module that unit tests can call in Node, and `view.js` applies
that model to the DOM.

## 3. State

```
{ doc,                         // normalised document; never mutated
  lang, theme,                 // "ar"|"en"; "auto"|"light"|"dark"
  viewId,
  selection,                   // null | { kind, id, viewId }   kind: node|edge|group|step|span|stage|cell|file|item
  flows:  { [flowId]: { scenarioId, pinned, index, inputs } },   // index −1 … steps−1
  local:  { [viewId]: { index?, inputs?, mode?, … } },           // players that are not flows (algorithm, timeline spans, compare, changes mode)
  playing, speed,              // one player plays at a time
  inspector: { tab, open, width },
  tour: null | { stop, answers },
  overlay: null | "search" | "help" | "export",
  motion: "full" | "instant" }
```

Transitions (implemented only in `actions.js`):

| action | effect |
|---|---|
| `go(viewId)` | sets `viewId`; pauses playback; keeps flow state; keeps `selection` when the selected id also exists in the new view (same entity), otherwise clears it |
| `level(n)` | `go` to the last visited view of that level, or its first view |
| `select(sel)` | sets `selection`; inspector tab becomes Details; never moves a playhead |
| `clearSelection()` | `selection = null` |
| `seek(i)`, `next()`, `prev()`, `restart()` | change the index of the current player, clamped to −1 … length−1; `restart` goes to −1 and pauses |
| `play()`, `pause()`, `toggle()` | `play` at the last index restarts from −1 first; auto-advance waits `stepMs(i) / speed`; reaching the end pauses |
| `setInput(scope, id, raw)` | coerces and validates; an invalid value is kept in the control with its error and changes nothing else; a valid value recompiles the flow (or re-runs the tracer); pauses; applies the prefix rule |
| `pickScenario(flowId, id)` | `pinned = id`; applies that scenario's `given` to the inputs; applies the prefix rule |
| `followInputs(flowId)` | `pinned = null`; recompiles; applies the prefix rule |
| `setLang`, `setTheme`, `setSpeed`, `setTab`, `resizeInspector`, `toggleInspector` | as named; language and theme never change geometry or playback |
| `tourStart`, `tourGo(n)`, `tourAnswer(n, option)`, `tourExit` | guided mode |

Prefix rule: after a flow is recompiled, let `k` be the number of leading steps whose ids are
equal in the old and the new step list. The new index is `min(oldIndex, k − 1)`. The reader
therefore stays where the two paths still agree and sees the fork on the next step.

## 4. Players

The playback bar drives exactly one `Player`, supplied by the current view:

```
Player = { kind: "steps",
           length, index,
           ticks: [{ status, label }],             // for the scrubber
           seek(i),                                // dispatches the right action
           stepMs(i),                              // nominal duration at 1× (default 900 × dur)
           scenario?: { id, options: [{ id, title, outcome }], pinned, because } }
       | { kind: "continuous",
           running, time, speed,
           play(), pause(), step(), reset() }
```

Views bound to a flow return the shared flow player from `core/flows.js`, so a graph, a
sequence diagram and a timeline bound to the same flow always show the same step.

## 5. View contract

```
view.create(host) -> instance
host = { doc, viewDef,                 // the normalised view object
         store, actions,               // read state, dispatch transitions
         t, tx, renderRich,            // strings and document text
         flows,                        // core/flows.js
         motion, colors,               // clock and resolved colours
         compact }                     // true when embedded (compare pane, figure block)

instance = {
  mount(stageEl),                      // build the DOM once
  update(changed),                     // changed: Set of "lang" | "theme" | "selection" | "flow" | "index" | "inputs" | "size" | "local"
  player(),                            // Player | null
  describe(selection),                 // optional: Details content for a view-specific selection (section 6)
  focusOrder(),                        // optional: ids in reading order for keyboard traversal
  fit(),                               // optional: reset pan and zoom
  selfCheck(),                         // optional: Finding-like objects, see viewer.md section 4
  exportImage(),                       // optional: Promise<Blob | null>
  unmount() }
```

Rules:

- `mount` renders a complete, meaningful first frame (index −1 is a real state).
- `update` must be idempotent and cheap; it reads the store and patches the DOM.
- A view never calls `store.set`; it dispatches actions.
- Every interactive element is a real control with `data-vx-*` hooks:
  `data-vx-node`, `data-vx-edge`, `data-vx-group`, `data-vx-step`, `data-vx-cell`,
  `data-vx-action` (controls), `data-vx-view` (stage root), `data-vx-status`, `data-vx-active`.
- An exception inside `mount` or `update` is caught by the stage, which shows the error card
  of `viewer.md` section 6 and records it in `VX.errors`.

`schema.normalize(view, ctx)` fills defaults and may register inline flows through
`ctx.addFlow(id, flow)`. `schema.validate(view, ctx)` reports through
`ctx.report(code, path, message, hint)` and can look up `ctx.doc`, `ctx.entity(id)`,
`ctx.flow(id)`, `ctx.source(id)`.

## 6. Inspector contract

The inspector asks for a description of the current selection:

```
Description = { title, kindLabel?, kind?, status?, note?,
                sections: [{ title, blocks: Block[] } | { title, chips: [{ label, action }] }],
                refs?: Ref[],              // listed in the Code tab
                data?: [{ title, value, format?, marks?, before? }],   // shown in the Data tab
                actions?: [{ label, action }] }
```

`ui/tab-details.js` builds the description for entities (name, what it is, what it does,
why, receives, produces, depends on, used by, tags, files, details, advanced) and for flow
steps. A view implements `describe` only for selections it alone understands (an edge, a
span, a pipeline stage, an array cell, a changed file).

## 7. Author code runs in a sandboxed frame

Code files (`simulation.model`, `custom.code`, `algorithm.tracer`, `flow.tracer`) never run
in the viewer's own page.

- The CLI embeds each file's text in the document as `{ code, id, sha256 }`.
- `core/sandbox.js` creates `<iframe sandbox="allow-scripts">` with a `srcdoc` built from
  the sandbox runtime (`engine/dist/sandbox.js`, embedded in the page as inert text) and the
  author code. The frame has an opaque origin: no storage, no access to the viewer's DOM, no
  top-level navigation, no pop-ups, no forms. The page's Content-Security-Policy, inherited
  by the frame, lists the hashes of these two scripts and blocks every network request.
- Host and frame talk through `postMessage` with structured-clone data only:

  | direction | message | payload |
  |---|---|---|
  | host → frame | `init` | `{ kind, params, data, lang, dir, dark, colors, strings, size, motion }` |
  | host → frame | `params`, `lang`, `theme`, `size`, `control` | new values; `control` is `play`, `pause`, `step`, `reset`, `speed` |
  | frame → host | `ready`, `error` | `{ message, stack }` for errors |
  | frame → host | `readouts` | `{ time, values }`, at most 10 times per second |
  | frame → host | `result` | tracer output: `{ frames }` or `{ steps }` (validated and capped by the host) |
  | frame → host | `key` | keyboard events that belong to the viewer's shortcuts |
  | frame → host | `select`, `image` | optional selection, and a PNG data URL when asked to export |

- Inside the frame the runtime offers `vx.simulation`, `vx.view`, `vx.tracer`, `vx.flow`,
  the drawing kit of `viewer.md` section 3.6, `vx.h` and `vx.svg`. There is no other API.
- A frame that does not answer `init` within 3 seconds, or reports an error, is replaced by
  the error card. The rest of the document keeps working.

Built-in tracers (`engine/src/tracers/`) are engine code and run in the viewer directly.

## 8. Public API and test hooks

`window.VX` (see `viewer.md` section 2.9) is built from actions and adds:
`views()`, `flows()`, `settled()`, `configure({ motion: "instant" | "full" })`,
`describe()` (the current inspector description as plain data), `selfCheck()` for the
current view and `selfCheckAll()` which visits every view and returns findings per view.

A page loaded with `#…&motion=instant` starts in instant mode. `VX.settled()` resolves when
the motion clock has nothing pending and two animation frames have passed.

## 9. CLI modules (`scripts/lib/`)

| module | responsibility |
|---|---|
| `args.mjs` | argument parsing, usage errors (exit 64), `--json` output helper |
| `config.mjs` | config file, environment, defaults; library root resolution |
| `load.mjs` | read a spec, resolve code files (inside the spec directory only) |
| `schemas.mjs` | Node-side registry: imports every `engine/src/views/*/schema.js` |
| `sources.mjs` | read excerpts under `meta.root` (no traversal, no symlink escape, size caps), `expect` drift check, deny-list, file hashes |
| `git.mjs` | read-only git helpers with argument validation; diff retrieval for the four modes; repository facts |
| `redact.mjs` | secret patterns, `redactDeep(value)` → `{ value, count, kinds }` |
| `math.mjs` | Temml → MathML with a safe fallback |
| `inline.mjs` | template filling, JSON and script escaping, CSP hash computation, font embedding |
| `output.mjs` | library paths, atomic write, overwrite rule, temp fallback, receipts |
| `open.mjs` | open in the default browser per platform; sandbox detection |
| `chrome.mjs`, `cdp.mjs` | browser discovery and the DevTools driver |
| `check.mjs` | the headless check and screenshot routines used by `check`, `shot` and `render --check` |
| `repo-map.mjs` | the compact repository tree |
| `library.mjs` | `index`, `keep`, `extract`, `evidence` |
| `bundle.mjs`, `build-lib.mjs`, `vendor.mjs` | build support |
