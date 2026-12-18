# Viewer: layout, interaction, and visual design

The viewer is the single-page application inside every generated HTML file. It reads the VX
document embedded in the page (see `format.md`) and renders it. This file specifies what the
reader sees and can do. Everything listed here must work; nothing is decorative.

## 1. Principles

1. **The subject gets the screen.** The stage (main visualization) takes at least 60% of the
   width on desktop and the full width on mobile. Chrome is thin and quiet.
2. **Geometry does not depend on language.** Switching Arabic and English never moves a node,
   an edge, a lane or a bar. Node sizes are computed from the larger of the two labels.
   Only text, text direction and the surrounding chrome change.
3. **Playback reads left to right in both languages.** The playback bar, scrubber, timeline
   axes, sequence diagrams, array indices and charts keep left-to-right geometry, as media
   controls and technical diagrams do in Arabic interfaces. `ArrowRight` is always "next".
4. **One state, many projections.** Views bound to the same flow share scenario, step and
   inputs. The selected entity stays selected when the reader changes view or level.
5. **Meaning never relies on colour alone.** Every colour-coded state also has an icon,
   a shape, a line style or a word.
6. **Motion explains causality or it is removed.** Packets travel in the direction of the
   call. Things that change are the things that move. With `prefers-reduced-motion` the same
   state changes happen instantly, with no travel and no pulse.

## 2. Shell

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│ TopBar   title · subtitle        ① ② ③ ④ ⑤ levels      search guided ع/EN theme ⛶ ? │
├───────────────────────────────────────────────────────────────────────────────────┤
│ ViewBar  breadcrumbs · tabs of the current level                     basis badge   │
├──────────────────────────────────────────────────────────┬────────────────────────┤
│ Stage                                                    │ Inspector              │
│   what-if panel (when the view has inputs)               │   Now (current step)   │
│   legend (collapsible)                                   │   tabs: Details Data   │
│   stage tools: zoom out, zoom in, fit, export            │   Code Steps About     │
├──────────────────────────────────────────────────────────┴────────────────────────┤
│ PlaybackBar  restart  previous  play/pause  next   speed   scrubber  3/12  scenario │
└───────────────────────────────────────────────────────────────────────────────────┘
```

- **TopBar.** Title and subtitle. Level stepper: five numbered pills with names (Big picture,
  Components, Flow, Internals, Advanced); a level without views is not shown. Buttons: search,
  guided mode, language (shown only when the document has both languages), theme
  (auto, light, dark), fullscreen, help.
- **ViewBar.** Tabs for the views of the current level. Breadcrumbs when the view has a
  `parent`. The basis badge of the current view or flow sits at the end.
- **Stage.** The visualization. Floating stage tools sit in the bottom corner on the end side.
- **Inspector.** 380 px wide by default, resizable by dragging its edge between 300 and 560 px,
  collapsible. In Arabic it sits on the left, in English on the right.
- **PlaybackBar.** Present when the view has steps, frames, a playhead or a running
  simulation. Hidden otherwise so the stage grows.

Breakpoints:

| width | layout |
|---|---|
| ≥ 1100 px | stage and inspector side by side |
| 700 to 1099 px | inspector is an overlay drawer opened by a button and by selecting something |
| < 700 px | single column; inspector is a bottom sheet with three heights (peek, half, full); level stepper shows numbers only; view tabs scroll horizontally; all targets ≥ 44 px |

### 2.1 Inspector

`Now` card, shown while a flow, algorithm or timeline is positioned on a step: step number and
count, label, status icon, `from → to` or `at` chips (clickable), the step text, the decision
taken with the alternatives, and a "show code" link when the step has a `ref`.

Tabs (a tab with nothing to show is hidden):

| tab | content |
|---|---|
| Details | Selected entity, edge, group, span, stage or message. For an entity: icon, name, kind chip, status badge with note; What it is; What it does; Why it exists; Receives; Produces; Depends on and Used by (computed from the edges of all graph views plus `dependsOn`, as clickable chips); tags; files; code refs; `details` blocks; `advanced` blocks; an "Open inside" button when it has `drill`. |
| Data | Current step payloads (`data`, or `in` and `out` side by side) in the JSON viewer with change highlighting; watch variables with the ones changed by this step highlighted; in a data view, the selected stage. |
| Code | Excerpt for the current step's `ref` or the selected entity's refs: repo-relative path with a copy button, real line numbers, highlighted lines, syntax colouring, origin line ("read from disk at commit abc123" or "inline snippet"). A list of the other refs of the selection. |
| Steps | Every step of the scenario: index, status icon, label. Done, current and upcoming are styled differently. Click to seek. |
| About | View intro and notes; the document's mental-model summary, objectives, analogy with its limits, caveats; evidence summary (count of elements per status); glossary; document facts (created, repo commit, generator). |

When playback moves to a new step, Data and Code follow the step. Selecting a node switches to
Details and never moves the playhead.

### 2.2 JSON viewer

Collapsible tree. Strings, numbers, booleans and null are distinguishable by colour and by
shape (quotes, italics for null). Long strings wrap; arrays over 50 items collapse with a
"show more" row. Change marks at the start of the row, each with a glyph and a word in the
legend: `+` added, `−` removed, `~` modified, `⇄` transformed, `✕` rejected, `•••` masked.
Automatic marks come from a structural diff against the previous snapshot of the same channel
(or `in` against `out`); explicit `marks` override them. A toggle switches between "show
changes" and "plain". Formats: `tokens` renders chips with index; `vector` renders a bar strip
with the value on hover and the length; `matrix` renders a heat grid with row and column
labels; `table` renders rows; `text` renders wrapped text; `bytes` renders a hex dump.
The whole viewer is left-to-right.

### 2.3 Code viewer

Monospace, left-to-right, horizontal scroll inside the block, real line numbers starting at
the source's first line. Highlighted lines have a background band and a bar at the line
start. Tokens: comment, string, number, keyword, literal, function name, punctuation, using a
small tokenizer that covers C-like languages, Python, shell, SQL, JSON, YAML, HTML, CSS,
Dart, Go, Rust, Java, Kotlin, Swift, Ruby, PHP and `pseudo`. Unknown languages render plain.

### 2.4 Playback bar

Restart, previous, play or pause, next. Speed: 0.5×, 1×, 1.5×, 2×, 4×. Scrubber with one tick
per step; ticks carry status (error ticks are red triangles, wait ticks hollow); click or drag
to seek; keyboard focusable with arrow keys. Counter "3 / 12". Scenario menu with an outcome
icon per scenario. At the last step the play button becomes replay. Index −1 ("not started")
is a real position: nothing is highlighted and the Now card invites the reader to press play.

For simulations the bar shows play or pause, single step, reset, speed and simulated time.

### 2.5 What-if panel

Shown when the bound flow, algorithm, simulation or chart has inputs. Each input has a label,
control, unit, validation message and a reset. Presets appear as buttons. For flows with
`select`, a line states which rule chose the scenario ("Scenario: database failure, because
the database switch is off"). Invalid input never breaks the view: the control shows the
error text and the last valid state stays on screen.

### 2.6 Guided mode

A coach card docked at the bottom of the stage on the start side: stop title, text, optional
example block, progress dots, Back, Next, Exit. Elements in `focus` are spotlighted and the
rest of the stage dims. A stop with `predict` shows the question and options first; Next stays
disabled until the reader answers or presses "Skip the question"; the answer is then revealed
by playing the step, and the card explains why the choice was right or wrong. While guided
mode is on, the arrow keys move between stops and Escape exits. Free exploration stays
available: clicking anything outside the card works as usual.

### 2.7 Search, help, export

- **Search** (`/` or Ctrl/Cmd+K): a palette over entities, steps, views, glossary terms and
  source files. Enter navigates and selects.
- **Help** (`?`): shortcuts, status badge meanings, edge styles, how playback works.
- **Export menu** in the stage tools: PNG of the stage at 2× (offered only when the browser
  passes a start-up capability test), copy a link to the current view and step, download the
  embedded document as `.vx.json`.

### 2.8 Keyboard

| key | action |
|---|---|
| Space | play or pause |
| ArrowRight / ArrowLeft | next / previous step (or tour stop in guided mode) |
| R | restart |
| F | fit to screen |
| + / − | zoom |
| 1 to 5 | go to level |
| [ / ] | previous / next view |
| / or Ctrl/Cmd+K | search |
| G | guided mode |
| L | language |
| T | theme |
| Escape | close palette, drawer, sheet, tour, or clear selection |
| ? | help |
| Tab, Enter | move focus through nodes in reading order, select |

Shortcuts are ignored while focus is in an input, textarea, select or contenteditable, when a
modifier key is held (except the search chord), and while an IME composition is active.

### 2.9 State and deep links

State: language, theme, view, selection, per-flow scenario, step index, inputs, playing,
speed, inspector tab and size, guided stop. View, selection, scenario, step, language and
theme are mirrored into the URL hash (`#v=flow&f=order&sc=ok&i=3&sel=api&lang=en&theme=dark`),
so a link reopens the same moment. Language, theme and inspector size persist in
`localStorage` under a per-document key and a global preference key. Storage failures are
ignored silently.

`window.VX` exposes a small stable API for tests and custom code: `ready` (promise),
`state()`, `go(viewId)`, `select(id)`, `play()`, `pause()`, `next()`, `prev()`, `restart()`,
`seek(i)`, `scenario(id)`, `input(id, value)`, `lang(l)`, `theme(t)`, `tour(on)`,
`selfCheck()`, `errors` (uncaught errors and rejected promises since load), `version`.

## 3. Views

### 3.1 Graph

Nodes are HTML elements positioned over an SVG edge layer; both share one pan and zoom
transform. Rendering steps: build nodes off-screen, measure them in both languages, lay out,
draw groups, edges, nodes.

- **Node anatomy.** A card with a kind-coloured bar on the start side, an icon, the name
  (wraps to two lines, then ellipsis with the full name in the tooltip and inspector), an
  optional `sub` line, an optional status badge, optional `rows` (table-like nodes for ERD,
  class, struct). Shapes by kind: `decision` is a diamond-cut card; `store` has a cylinder
  cap; `queue` shows stacked edges; `external` has a dashed border; `actor` is a rounded pill
  with a person icon; `state` is a pill; `start` and `end` are small circles (`end` has a
  double ring); `note` has a folded corner. Minimum size 120 × 44 px, maximum width 240 px.
- **Groups.** Rounded rectangles with a label tab. Nested groups get progressively lighter
  borders. Double-click or the caret collapses a group into one node with a member count;
  edges re-attach to the collapsed group and the layout animates.
- **Edges.** Smooth paths with arrowheads. Styles by kind: `sync` solid with filled arrow,
  `async` dashed with open arrow, `return` dotted, `data` solid with a small database glyph,
  `event` dashed with a lightning glyph, `dependency` thin grey with open arrow, `contains`
  diamond tail, `inherits` hollow triangle, `relation` no arrowhead with cardinalities,
  `transition` solid with the event as label. Labels sit on a small background plate and never
  cover a node. Two edges between the same pair bow apart.
- **Layout modes.** `layered` uses the vendored layered-layout library with compound groups
  and falls back to the in-house layered layout if the library throws; `lanes` places each
  lane group as a band and orders nodes by flow rank; `tree`; `radial` (rings around the first
  node, for concept maps); `grid` and `manual` honour `x`, `y`.
- **Navigation.** Drag the background to pan; wheel or two-finger scroll pans; Ctrl/Cmd+wheel
  and pinch zoom around the pointer; zoom range 25% to 250%; `F` fits with 32 px padding.
  The stage shows a faint dot grid that moves with the pan.
- **Hover.** Tooltip with name and summary after 300 ms; the node's edges and neighbours are
  emphasised.
- **Selection.** Click selects a node, edge or group and opens Details. The selected element
  gets a ring; unrelated nodes dim to 45% until the selection is cleared.
- **Filters.** With more than 12 nodes, kind chips above the stage dim non-matching nodes.
- **Flow overlay.** For the current step: the active node gets the yellow active ring with an
  animated dashed outline; the active edge thickens and its dashes run in the direction of
  travel; a packet (pill with the step label and a kind glyph) travels from `from` to `to`;
  on arrival the target pulses once. `at` steps show a spinner badge on the node while
  active. Status marks: error is a red cross badge and a red edge, wait an hourglass, retry a
  counter-clockwise arrow with the attempt number, skip a dashed grey packet. Visited nodes
  get a small check dot and visited edges a tint. Nodes that take no part in the current
  scenario dim to 35%. Parallel steps move their packets together. Node `badge` values appear
  as a small label on the node and persist until changed.
- **Large graphs.** Groups start collapsed when the view has more than 40 nodes and the
  author marked them `collapsed`; drill-down nodes show an "open" affordance.

### 3.2 Sequence

Participants are columns with sticky headers; lifelines run down; each step is a row.
`from`/`to` steps are arrows (solid filled for request and call, dashed for response and
return, open arrow for async and event); `at` steps are a labelled box on the lifeline.
Activation bars are derived by pairing each request or call with the next response or return
in the opposite direction. Frames draw labelled boxes around step ranges. With
`reveal: "progressive"` rows after the current step are hidden until reached; "all" shows
them dimmed. Clicking a row seeks to it. The current row is highlighted and a dot travels
along its arrow. Wide diagrams scroll horizontally under the sticky header.

### 3.3 Timeline

Lanes on the start side, a time axis on top with the unit and, unless `measured`, the word
"illustrative". Spans are rounded bars; `after` draws dependency arrows. A playhead moves
continuously while playing; spans light up while the playhead is inside them; overlapping
spans in different lanes show concurrency. Derived from a flow: each step is a span on its
actor's lane (`from` for travel, `at` for work) with length `dur`; steps sharing `par` start
together; an `async` step does not delay the next step. `chronology` draws dated events on
one axis with cards.

### 3.4 Data

Stage cards in a row joined by arrows that carry the `op` label; the row scrolls horizontally
and the selected stage is centred. Selecting a stage shows its value in the JSON viewer with
changes against the previous stage. Lineage entries highlight the source and target fields
when either is hovered. Stepping moves stage by stage.

### 3.5 Algorithm

Stage: the data structures, large and centred, with the frame caption directly under them.
Inspector: variables (changed ones highlighted, with the previous value struck through) and
counters on top, code with the current line below, then the frame list. The what-if panel
carries the inputs with Apply, Random and Reset.

Structure renderers:

- `array`: cells with index labels under them; named pointers as labelled carets above;
  `range` dims cells outside it; swaps animate the two cells crossing.
- `bars`: bars with height proportional to value and the value printed inside or above.
- `matrix`: grid with row and column labels; pointer cells get an outlined ring.
- `list`: boxes with arrows from `next`; pointers above.
- `tree`: tidy layout from `root`; `left`, `right` or `children`.
- `graph`: nodes and weighted edges on a stable circular or layered layout that does not
  change between frames; distance labels beside nodes.
- `stack`, `queue`: vertical stack with top marker; horizontal queue with front and back.
- `map`: key and value rows.
- `callstack`: frames growing upward, with arguments and return values.

Cell states map to colour plus a glyph or border: compare (two-arrow glyph), swap (crossing
arrows), write (pencil), visited (check), frontier (dashed ring), sorted (solid fill with a
check), found (double ring), pivot (diamond marker), min (down caret), error (cross).

### 3.6 Simulation

A canvas that fills the stage, scaled for the device pixel ratio and redrawn on resize, theme
and language change. Parameters dock on the end side (below the canvas on mobile) with
presets, readouts with units, and optional strip charts. Assumptions are always visible in a
collapsible callout. Fixed time step; speed multiplies steps per frame; single-step advances
one tick; reset restores the initial state for the current parameters. Changing a parameter
applies immediately; parameters that define the initial condition restart the run.

The model API handed to custom code:

```js
vx.simulation({
  init(p)                    // returns the initial state for parameter values p
  step(state, dt, p)         // advances the state by dt simulated seconds (mutate or return)
  draw(g, state, p, env)     // g: CanvasRenderingContext2D; env: { width, height, colors, dark,
                             //   lang, t(text), kit, time }
  readouts(state, p)         // returns { readoutId: number | string }
  onPointer(event, state, p) // optional: drag interaction on the canvas
});
```

`env.kit` supplies `toScreen`, `toWorld`, `arrow`, `circle`, `trail`, `grid`, `axes`, `label`
(bidi-safe text), `vec` (2-D vector maths) and `integrate.rk4` / `integrate.leapfrog`.

### 3.7 Chart

SVG. Axes with ticks and labels, grid lines, legend with direct labels where they fit. Hover
shows a crosshair and tooltip; points with `text` are selectable and show Details. `function`
series are sampled across the x domain and re-sampled when a parameter moves. `heatmap` draws
a labelled grid with a value scale and prints values when cells are large enough. The source
badge shows where the numbers come from.

### 3.8 Compare

Two to four panes side by side (tabs on mobile), each rendering its referenced view in compact
mode with its title and hue. One playback bar drives all panes: `index` advances every pane by
one step per tick and a pane that has finished waits; `phase` advances each pane through all
steps of the current phase before moving on; `none` gives each pane its own small controls.
The inspector adds a Criteria tab: one row per criterion, one column per pane, the best cell
marked with a ribbon glyph, plus the verdict and "choose this when" cards.

### 3.9 Changes

Mode switch: Side by side, Overlay, Files.

- **Side by side.** Before and after panes with one shared layout, so unchanged nodes sit in
  the same place. Added elements are absent on the left and marked on the right; removed ones
  are marked on the left and absent on the right; ghost outlines keep the spacing honest.
- **Overlay.** One graph. Added: green dashed border with `+`. Removed: red, struck through,
  with `−`. Modified: amber border with `~`. Unchanged: neutral.
- **Files.** File list with status glyph and added and removed counts; unified diff with old
  and new line numbers, hunk headers and syntax colouring. Selecting a node filters the list
  to its `files`; selecting a file highlights its nodes.

Inspector tabs: Summary (what changed, why, behaviour before and after), Impact (affected
dependencies with risk, regression areas), Verify (checklist), plus Details and Code. When
both sides have flows, playback runs them in sync and the two Now cards sit side by side.

### 3.10 Notes and custom

`notes` renders blocks in a readable column, 72 characters wide at most; `cards` use a grid.
`custom` calls `mount(el, api)` with: `el`, `data`, `inputs` (values and change events),
`colors`, `dark`, `lang`, `t(text)`, `h(tag, props, children)`, `svg(tag, props, children)`,
`chart(el, chartView)`, `onChange(fn)`, `select(id)`. A custom view that throws shows an
error card with the message; the rest of the document keeps working.

## 4. Layout self-check

`VX.selfCheck()` inspects the rendered current view and returns findings:
`overlap` (two nodes' boxes intersect by more than 2 px), `clipped` (text wider or taller than
its box without an ellipsis policy), `offstage` (content outside the fitted bounds), `tiny`
(rendered text under 11 px at 100% zoom), `empty` (a zero-size view or a view with no
content), `edge-through-node` (an edge path crosses a node that is not its endpoint),
`label-collision` (two edge labels overlap). The CLI `check` command runs it on every view.

## 5. Visual design

### 5.1 Character

An engineering atlas, not a dashboard: calm surfaces, hairline borders, restrained shadows,
generous spacing, one accent at a time. Colour is reserved for meaning.

### 5.2 Tokens

Spacing scale 4, 8, 12, 16, 24, 32, 48. Radii 6 (controls), 10 (cards and nodes), 14 (panels).
Borders 1 px. Shadows: none on the stage; one soft level for floating panels.

| token | light | dark |
|---|---|---|
| `--bg` | `#FAFAF7` | `#0F1318` |
| `--surface` | `#FFFFFF` | `#161B22` |
| `--surface-2` | `#F3F2EE` | `#1C222B` |
| `--border` | `#E2E0D9` | `#2A313C` |
| `--text` | `#1C1B19` | `#E8ECF1` |
| `--text-2` | `#55524C` | `#A7B0BC` |
| `--text-3` | `#7A766E` | `#7D8794` |
| `--focus` | `#1D4ED8` | `#8AB4FF` |

Semantic hues, each with `solid` (strokes, icons), `soft` (fills) and `ink` (text on soft):

| hue | meaning | light solid | dark solid |
|---|---|---|---|
| blue | people and frontends | `#2563EB` | `#6EA8FE` |
| purple | processing and intelligence | `#7C3AED` | `#B79CFF` |
| orange | decisions and conditions | `#C2620A` | `#F5B454` |
| green | success | `#15803D` | `#5FD08B` |
| red | errors and failures | `#DC2626` | `#FF7B7B` |
| cyan | data and storage | `#0E7490` | `#56C7DD` |
| gray | external and inactive | `#6B7280` | `#9AA4B2` |
| yellow | currently active | `#CA8A04` | `#FFD84D` |
| teal | concepts and states | `#0F766E` | `#5CCFC0` |
| pink | custom | `#BE185D` | `#FF8CC6` |

`soft` is the solid colour at 12% over the surface in light and 18% in dark; `ink` is chosen
to reach 4.5:1 on `soft`. Body text reaches 7:1 on `--bg`; secondary text 4.5:1.

### 5.3 Type

Sizes 12, 13, 14, 16, 20, 28. Node name 14/600, node sub 12, edge label 12, inspector body
14 with line height 1.65 in English and 1.85 in Arabic, headings 16 and 20. Numbers use Latin
digits in both languages and tabular figures in tables, counters and readouts. Font stacks
and any embedded font are defined in `overview.md`.

### 5.4 Motion

Durations: 120 ms (hover, press), 200 ms (panel, tab), 400 ms (layout change), step travel
900 ms at 1× divided by speed. Easing: standard ease-out for entrances, ease-in-out for
travel. No looping animation except the active-step outline and the running-edge dashes,
both of which stop when playback pauses.

### 5.5 Direction and bidi

- `<html lang dir>` follows the language. Chrome mirrors with logical CSS properties.
- Every text element that shows document content has `dir="auto"`. Inline code, identifiers,
  paths, numbers with units, JSON, code and formulas are wrapped in left-to-right isolates.
- Stage geometry, playback bar, axes, sequence columns and array order never mirror.
- Arabic text is never letter-spaced and never truncated in the middle of a word.
- Punctuation and parentheses around mixed text are checked in the stress tests.

### 5.6 Accessibility

All controls are real buttons, inputs and selects with visible focus and an accessible name
in the current language. Nodes are focusable in reading order. The Now card is a polite live
region, so each step is announced. The stage has a text alternative: the Steps tab and the
Details tab carry everything the animation shows. Touch targets are at least 44 px on mobile
and 32 px on desktop. The page works at 200% browser zoom.

## 6. Error states

- Invalid embedded document: a full-page panel lists each validation finding with its path.
- A view that throws while rendering: an error card inside the stage with the view id and the
  message; navigation to other views keeps working; the error is added to `VX.errors`.
- Missing capability (PNG export, fullscreen, clipboard): the control is not rendered.
