# Add a view type or a built-in tracer

Work in the source checkout. For a one-document Worker program, use the
[author-code reference](../references/custom-code.md). The engine's view
contract is in [engine.md, section 5](design/engine.md#5-view-contract).

## Add a view

Use [notes](../engine/src/views/notes) for a static example,
[sequence](../engine/src/views/sequence) for a flow, and
[data](../engine/src/views/data) for standalone stages.

1. Create `engine/src/views/<type>/schema.js` and `view.js`. Match the directory
   name, schema type and document discriminator. Use named ES module exports,
   relative imports with extensions, and no top-level DOM access or cycles.
2. Put localizable UI strings in `strings.js` as a named `strings` export with
   `ar` and `en` dictionaries. The shell prefixes each key with `<type>.`.
   Keep view-specific styles in `engine/styles/views/<type>.css`. Use the
   shared tokens and scope selectors to the view.
3. Keep model code pure. Use a `Map` or a null-prototype object for tables
   keyed by document strings. Prefer shared shape helpers, caps, references
   and expression handling. Never parse author content as HTML.

### Schema

Export `const schema`. The build discovers the module automatically. Its
`shape` uses `object`, `array` and `enumeration` from
[shapes.js](../engine/src/shared/shapes.js). Spread `SHAPES.ViewBase.fields`,
give `type` a constant discriminator, append view fields, require
`id type title` plus the type-specific fields and reuse the base aliases.
Keep fields in formatting order. Declare `modes` only for supported promises.
Set `figure` explicitly when the view can render inside a block. The current
stage requires true to mount it. A figure must avoid nested block rendering.

| Member | Implementation |
|---|---|
| `normalize(view, ctx)` | Fill absent defaults without overwriting explicit values. Preserve the inherited level 4 of a child. Replace an inline flow with the return value of `ctx.addFlow(view.id + '.flow', flow)`. |
| `validate(view, ctx)` | Check semantic constraints. Report `ctx.report(code, relativePath, found, hint)` with a code from `shared/codes.js`. Handle missing or malformed fields after structural errors. |
| `refs(view)` | Return references with `path`, `space` and `id`. Spaces are `entity`, `view`, `flow`, `scenario`, `step`, `source` and `local`. Include `flowId` where the first cursor is insufficient. |
| `addressables(view, ctx)` | Return selectable items with `id`, `type` and optional `entity` id and `label`. These ids also resolve tour focus and local references. |
| `cursors(view, ctx)` | Return descriptors with `key` and, when bound, `flowId` and optional `scenario`. Static views return an empty array. |
| `endpoint(view, id, ctx, collapsed)` | Optional. Return `how` of `node`, `covers`, `group` or `off`, and the resolved `id` or null for `off`. |

Normalization runs before the shared flow pass. Use `ctx.flowById(id)` there.
Semantic validation has `ctx.doc` and lookup functions `entity`, `flow`,
`source` and `view`. The context used by `viewInfo` has only the document
and the first three lookups. Keep shared callbacks independent of the DOM.

For a flow-bound view use the flow id as the cursor key. A fixed scenario uses
`flowId + '@' + view.id`. A standalone player usually uses the view id.
Check [core/cursors.js](../engine/src/core/cursors.js) when adding a new
player. `activate` dispatches standalone cursors by type and `stages`, so a new
standalone model may also need allocation and beat logic there.

For graph-like endpoints resolve a direct node or a covering node, then the
outermost collapsed ancestor. Honor declared collapse when no live set is
supplied. A sequence resolves a participant directly. An endpoint must be
visible through at least one bound schema with an endpoint hook (`E040`).
Use explicit edge ids for `via`. Playback preserves collapse. A reader's
`reveal` action may expand a group.

### View lifecycle

Export `const view = { create }`. `create(host)` returns a fresh instance.
Keep mutable state inside it. Multiple panes can mount the same type at once.
Read [stage.js](../engine/src/ui/stage.js) for the current host.

- `host.doc` and `host.viewDef` contain the normalized document and view.
  `host.mode` is `full`, `pane` or `figure`. Use `host.cursor(key)` for a
  live read-only handle to `scenarioId`, `mode`, `resolution`, `pos`, `inputs`,
  `drafts`, `fork` and `subscribe(fn)`. Dispatch through `host.actions`.
- Reuse `host.ctx`, `t`, `tx`, `renderRich`, `colors`, `measure`, `motion`,
  `layoutCache`, `sandbox` and `checkDom`. Keep selection and state in the
  engine. Avoid direct store, URL, storage or page-global reads.
- `mount(stageEl)` draws the complete current state without animation.
  A flow at position -1 must already be meaningful.
- `update(changed)` must be idempotent. The set can contain `lang`, `theme`,
  `selection`, `cursor`, `pos`, `inputs`, `size`, `local` and `focus`.
  Render the destination state first and keep animation cancellable.
- `player()` returns a player or null. `reveal(id)` brings a target into view
  and returns its rectangle. `focus(ids)` sets tour emphasis. `selfCheck()`
  starts with `host.checkDom(root)` and returns findings including local issues.
- Use real controls and `data-vx-*` hooks for actions, nodes, groups, edges,
  steps, cells, status and active state. The stage supplies `data-vx-view`.
  Avoid fixed DOM ids. Provide keyboard access, both directions and narrow layouts.
- `unmount()` releases subscriptions, handlers, animation frames, motion
  scopes and Worker sessions. The stage catches view exceptions, replaces the
  view with an error and records the failure.
- Optional hooks include `describe(selection)`, `focusOrder()`, `fit()`,
  `inputs()` and `exportImage()`. The panel contract is `panels()` returning
  sections with `id`, `tab` (`step` or `doc`), `title`, `order`, optional
  `replaces` and `render(el, ctx)`. See the timeline implementation. The shell
  does not currently mount a general inspector from these panels. Keep necessary
  content in the main view and check each optional hook's caller.

## Add a built-in tracer

Built-in tracers are engine modules. The browser currently has no `algorithm`
view to display them. Exercise a new tracer directly through its engine API.
See [linear-search.js](../engine/src/tracers/linear-search.js) and
[frames.js](../engine/src/tracers/frames.js).

1. Add `engine/src/tracers/<name>.js` with named export `tracer` from
   `defineTracer(spec, execute)`. The basename and `spec.id` must agree.
   The page build scans the files. Also import the tracer into
   [tracers/index.js](../engine/src/tracers/index.js) and add it to the
   `TRACERS` population loop for direct module consumers.
2. Set `inputs` with ids, types, labels, bounds and defaults. Reuse `numbers`,
   `numberInput` and `select` as applicable. Set `hint` to a short description
   of accepted inputs. Use `checks` keyed by input id for extra invariants.
3. Define `structures` as an id-to-type object, `counters` as an array of
   names, and `lines` as an ordered object mapping unique anchors to pseudocode.
   An anchor's position determines its 1-based line number. Add bilingual
   captions under `<name>.<anchor>` in [strings.js](../engine/src/tracers/strings.js).
   Placeholders use keys from that frame's `vars`. Add any new input or counter labels.
4. Implement `execute(values, emit, totals)`. Compute deterministically from
   the validated inputs. Increment counters before emitting the affected
   frame. Call `emit(anchor, event, vars, s)` with the state keyed by structure
   id. Use `cells` for array or bar snapshots. Supply content on first use,
   valid pointers and highlights, and a final result frame. Return the answer.
5. Check `tracer.trace(values)` for `ok`, `frames`, `result`, `finding`,
   `truncated` and `overflow`. `run(values)` returns the frame array on success
   or the failure record. Invalid inputs yield `E070`, invalid frames `E071`,
   and a run beyond 5000 frames `E006`. Use one to eight structures.
   Check boundary inputs and compare the result and counters with a hand trace.

## Build and verify

```sh
node scripts/build.mjs
node --test tests/unit
node scripts/vx.mjs validate "<spec>" --all
node scripts/vx.mjs render "<spec>" --temp --json
node scripts/vx.mjs check "<html>" --mobile
```

The build scans the view folders, bundles a virtual registry and writes
`engine/dist` and `schemas/vx.schema.json`. A schema alone enters the Node
registry. Both `schema.js` and `view.js` are needed in the page registry.
Avoid editing generated files. For a new view, inspect both languages and
exercise selection, navigation, resize and playback. A sandbox skip is not a
browser pass. For built-in tracers see [the tracer cases](../tests/unit/tracers.test.mjs).
