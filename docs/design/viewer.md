# Viewer: layout, interaction, and visual design

The viewer is the single-page application inside every generated HTML file. It reads the VX
document embedded in the page and renders it. This file specifies everything the reader sees
and does. Everything listed here must work; nothing is decorative.

Other documents own the neighbouring rules and are cited by file and section: `format.md`
(field names, data shapes, defaults, validation codes), `engine.md` (modules, state, cursors,
the Worker protocol), `overview.md` (repository layout, fonts, Content-Security-Policy, CLI).

Terms used in this file:

- **Inline start, inline end.** The side where a line of text begins or ends in the current
  language: in Arabic the start is the right side, in English the left side.
- **Position.** One stop of a player. For a flow a position is a beat (`format.md` section 5.4).
- **Cursor.** The playback state `{ scenarioId, mode, pos, inputs, drafts }` that a view reads
  (`engine.md` section 3.1).
- Arabic wording quoted between «» is the default-language text. Section 7 is the complete
  table of interface wording in Arabic and English.

## 1. Principles

1. **The subject gets the screen.** The stage (main visualization) takes at least 60% of the
   width on desktop and the full width on a phone. Chrome is thin and quiet.
2. **Geometry does not depend on language.** Switching Arabic and English never moves a node,
   an edge, a lane, a bar or a panel. Every box is sized for the larger of its two labels
   (section 5.5.4). Only text, text direction and the mirroring of chrome rows change.
3. **Playback reads left to right in both languages.** The playback bar, scrubber, timeline
   axis and lane headers, sequence columns, array indices and charts keep left-to-right
   geometry. The physical right-arrow key always means "next".
4. **One state per cursor, many projections.** Views that read the same cursor share its
   scenario, position and inputs. An entity selection is global: it stays when the reader
   changes view or level.
5. **Meaning never relies on colour alone.** Every colour-coded state also has an icon, a
   shape, a line style or a word.
6. **Motion explains causality or it is removed.** The packet is the only moving element of a
   step. Things that change are the things that move. When motion is instant the same state
   changes happen at once with no travel and no pulse. The motion mode comes from the URL
   hash, then from the stored preference, then from the reduced-motion setting of the
   operating system (section 2.9.4).
7. **One narration slot.** The text that explains the current position appears in the caption
   strip (section 2.11) and nowhere else. The inspector holds depth: data, code, the selected
   item, the document.

## 2. Shell

```
+--------------------------------------------------------------------------------------+
| TopBar    title, subtitle       1 2 3 4 5 levels      search  tour  language  more   |
+--------------------------------------------------------------------------------------+
| ViewBar   breadcrumbs, tabs of the current level     status line, basis badge        |
+-----------------------------------------------------------+--------------------------+
| Stage                                                     | Inspector                |
|   scenario strip (top, inline start)   legend, focus chip |   tabs: step, item, doc  |
|                                                           |                          |
|   visualization                              stage tools  |                          |
|   caption strip (bottom edge of the stage)                |                          |
+-----------------------------------------------------------+--------------------------+
| PlaybackBar  restart previous play next   speed  predict   scrubber   3 / 12         |
+--------------------------------------------------------------------------------------+
```

The drawing shows the English arrangement. In Arabic each chrome row is mirrored; the
inspector side and the PlaybackBar are not (rules below).

- **TopBar.** Title and subtitle. Level stepper: five numbered pills with the names of
  section 7 (`level.1` to `level.5`); a level with no non-hidden view is not shown. Buttons:
  search, guided tour, language (rendered only when the document has both languages), and one
  overflow menu that holds theme (`auto`, `light`, `dark`), fullscreen, help and export.
- **ViewBar.** Tabs for the non-hidden views of the current level, in document order.
  Breadcrumbs when the view has a `parent`. At the inline end: the status line and the basis
  badge (section 2.1.4).
- **Stage.** The visualization and four fixed regions: the scenario strip at the top
  inline-start corner (section 2.5); the legend button and the focus chip (section 5.7) at
  the top inline-end corner; the stage tools (zoom out, zoom in, fit) at the bottom
  inline-end corner above the caption strip; the caption strip along the bottom edge
  (section 2.11).
- **Legend.** Collapsed by default. It lists only the encodings present in the current view:
  node kinds, edge kinds, status words, outcome glyphs, change marks. Its entries are the
  filter controls of section 3.1.9.
- **Inspector.** 380 px wide, not resizable, with a collapse button. Its side is fixed for
  the session from the language at load: left when the page loads in Arabic, right when it
  loads in English. The language toggle never moves it.
- **PlaybackBar.** Present when the current view has a player (section 2.4.1). Absent
  otherwise, so the stage grows.

Breakpoints:

| viewport width | layout |
|---|---|
| 1100 px and wider | stage and inspector side by side; every level pill shows number and name |
| 700 to 1099 px | the inspector is an overlay drawer over the stage, closed by default; only the current level pill shows its name; selecting an element shows a peek row (section 2.12.3), and the drawer opens from the peek row or from the inspector button |
| under 700 px | the phone layout of section 2.12 |

### 2.0 Landing state

The landing state is what the page shows when it is opened without a valid `v` key in the URL
hash (section 2.9.3).

- View: the first non-hidden view, in document order, of the lowest level that has one.
- Selection: none. Every cursor at its starting scenario and its minimum position.
- Inspector: the `doc` tab, with the start card at its top.
- Legend collapsed. Inputs disclosure in its default state (section 2.5.4).
- Guided mode off, unless `tour.autostart` is `true` or the hash has a `g` key.

The start card (heading «ابدأ من هنا») contains, in this order:

1. The document title.
2. Up to five labelled rows from `meta.frame`, in the order `what`, `does`, `solves`, `why`,
   `fits`, with the labels `frame.what` to `frame.fits` of section 7. An absent key gives no
   row. When `meta.frame` is absent the card shows `meta.summary` as one paragraph.
3. The analogy callout from `meta.analogy`, with its `limits` text under the visible label
   «وين يوقف التشبيه». Omitted when the document has no analogy.
4. One filled button «شغّل: TITLE». Its target is the first non-hidden view in document order
   that is bound to a flow. TITLE is the title of the first scenario of that flow whose
   `outcome` is `success`; when the flow has none, the flow's starting scenario (`format.md`
   section 5.5). Pressing it opens that view, picks that scenario by hand
   (section 2.5.3), sets position -1 and starts playback. When no view is bound to a flow,
   the target is the first non-hidden view that has a player, TITLE is the view title, and
   pressing it opens the view and starts playback from its minimum position. When no view
   has a player the button is not rendered.
5. Two text links: «جولة مع شرح (N)», where N is the number of tour stops, starts guided mode
   at stop 1; «اختر أي مكوّن» moves keyboard focus to the first focusable element of the
   stage and opens the `item` tab.

Below the start card the `doc` tab continues with its collapsed sections (section 2.1.3).

### 2.1 Inspector

The inspector has three tabs, one per scope. The ids are fixed and are used by `VX.state()`,
by tests and by views that contribute panels.

| id | Arabic | English | scope | shown when |
|---|---|---|---|---|
| `step` | «الآن» | Now | the current position of the current view's player | the view has a player |
| `item` | «العنصر» | Item | the selected element | always |
| `doc` | «نظرة عامة» | Overview | the current view and the document | always |

Rules:

1. The inspector changes tab only when the reader clicks a tab or selects an element
   (selection opens `item`). A change of position never changes the tab.
2. Under 1100 px a selection shows the peek row first (section 2.12.3).
3. The explanation text of a position is never repeated in the inspector (principle 7).
4. In compare and changes views the `step` tab starts with a pane switcher (one button per
   pane with the pane title and hue). It follows the focused pane: the pane the reader
   clicked last, the first pane by default.

#### 2.1.1 Tab `step`

Each view type contributes these panels, in this order. A panel with no content is omitted.

| view type | panels |
|---|---|
| graph, sequence and data views bound to a flow | step switcher; condition; data; calculations; watch; code; blocks |
| algorithm | variables; counters; calculations; code with the current line |
| timeline | one card per span under the playhead: `label`, lane, start and end as left-to-right isolates, outcome glyph, status badge, `text`, code |
| data with explicit stages | the current stage in the JSON viewer with change marks against the stage before it; lineage list |
| simulation | simulated time; readouts with units; strip plots |
| compare, changes | pane switcher, then the panels of the focused pane's view type |
| chart, notes, custom | none (the tab is hidden) |

Panels of a flow-bound view:

- **Step switcher.** Rendered when the beat has more than one step: one button per step with
  its label, in written order. The first step is focused by default; a `#step:` link to a
  member focuses that member. The panels below show the focused step.
- **Condition.** When the step has `when`: one line with the expression and the same
  expression with input values substituted, both as left-to-right isolates.
- **Data.** `data` of a `from`/`to` step, or `in` and `out` of an `at` step, in the JSON
  viewer (section 2.2). `in` and `out` sit side by side when the inspector is at least 480 px
  wide and `in` above `out` otherwise. When the snapshot has a diff base, a line above it
  names the base, «مقارنة مع الخطوة 8: LABEL», and is a link that seeks there. Which snapshot
  is the base is defined in `format.md` section 5.9.
- **Calculations.** One group per `calc` item and per `set` value that is exactly one
  template. A group is three left-to-right rows: the expression; the expression with values
  substituted; the result with its unit. A display-only `calc` item (`show`, `value`) is two
  rows: `show`, then the value with its unit.
- **Watch.** Every watch variable of the flow with its current value and its declared `type`
  as a chip. A variable changed by this beat is highlighted and shows its earlier value
  struck through before the new one.
- **Code.** The excerpt of the focused step's `refs` (section 2.3), collapsed to the
  highlighted lines plus two lines before and after, with an expand control.
- **Blocks.** `Step.blocks`, rendered by the rules of section 2.10.

Panels of an algorithm view: variables from `Frame.vars` (a changed value is highlighted and
shows the earlier value struck through), `Frame.counters` as running totals, `Frame.calc`
groups as above, and the code with `Frame.line` highlighted and scrolled into view.

#### 2.1.2 Tab `item`

Shows the selected element. Selection types are `entity`, `edge`, `group`, `span`, `stage`,
`cell`, `file` and `point` (`engine.md` section 3.1). With no selection the tab shows the empty
state «اختر أي مكوّن».

For an entity, in this order (a section with no content is omitted):

1. Header: icon, name, kind chip, status badge with its note, and the button «افتح من الداخل»
   when the entity has `drill`. The status badge is always shown here. A `verified` badge
   carries the tick «فحصه المولِّد» only when the resolved document says that every ref of the
   entity was read from disk and every `expect` matched (`format.md` section 13).
2. The chip «مو ظاهر هنا · موجود في: VIEWS» when the entity has no node in the current view.
   VIEWS are buttons, one per non-hidden view that contains the entity, in document order.
3. What it is (`summary`), What it does (`does`), Why it exists (`why`).
4. Receives and Produces. When `receives` or `produces` is absent, the section lists the
   distinct labels of the steps that enter or leave the entity in the scenario on screen.
5. Depends on and Used by: clickable chips computed from the edges of all graph views plus
   `dependsOn`. Two actions, «كل اللي يعتمد عليه» and «كل اللي يعتمد على هذا», compute the
   transitive closure over the same relation, make the focus owner `selection` with the
   reachable nodes in focus (section 5.7), print the hop count on each reached node, and show
   the label «وصول بنيوي، استنتاج».
6. State now: the watch variables whose `at` is this entity, with current values.
7. Controls: every input whose `target` is this entity, repeated here as a working control.
8. Tags and files.
9. «يظهر أيضاً في»: the positions where the entity acts in each scenario of each flow (each a
   link that picks the scenario and seeks), the scenarios in which a step on it has outcome
   `error`, the views that contain it, and the changed files that list it. Arriving through
   any of these links pans the entity's node into view and rings it once.
10. «الداخل»: the `details` blocks, in a disclosure that is open by default only at level 4.
11. «متقدّم»: the `advanced` blocks, in a disclosure that is open by default only at level 5.
12. «وين في الكود»: one excerpt per ref of the entity (section 2.3), the first expanded and the
    others collapsed to their path line.

For the other selection types the tab shows: edge (label, kind word, status badge, `from` and
`to` chips with the direction icon of section 5.5.3, text, refs); group (label, kind, summary,
member chips); span (label, lane, start, end, outcome, status, text, refs); stage (label, `op`,
the value, refs); cell (structure name, index or key, value, cell-state words); file (path,
change status, added and removed counts, the nodes that list it); point (series name, x and y
values with units, `text`).

#### 2.1.3 Tab `doc`

In this order (a section with no content is omitted):

1. The start card (section 2.0).
2. The current view: title, `intro`, `notes` blocks.
3. View-specific sections. Compare: the Criteria table (one row per criterion, one column
   per pane, the best cell marked with a ribbon glyph and the word of `compare.best`), the
   verdict, and the "choose this when" cards. Changes: Summary (what changed, why, behaviour
   before and after), Impact (affected dependencies with risk, regression areas), Verify
   (checklist rendered as a `steps` block).
4. Collapsed by default: objectives; caveats; evidence summary (number of elements per
   status); glossary; embedded content (each embedded source path with its line range and
   byte count, the diff file list, the number of code files, as the resolved document lists
   them); document facts (created, repository commit, generator, read only from the key
   `rendered`).

#### 2.1.4 Status and basis marks

- The basis badge in the ViewBar shows the effective basis of the scenario on screen and
  changes with it. The precedence (scenario, flow, view, document) and the default status of
  each basis are defined in `format.md` section 1.3. With no effective basis no badge and no
  status line are shown. Each compare pane carries its own badge.
- The status line beside the badge states the default once, for example «كل شي هنا مؤكَّد من
  الكود ما عدا المعلَّم: 3», where the number counts the elements of the view whose status
  differs from the default. With no such element the line ends after the default.
- On the stage, in the steps list and in the caption, a status badge (glyph plus word) is
  drawn only on an element whose effective status differs from that default. The `item` tab
  always shows the status.
- Status and basis words are in section 7. Each status has its own glyph:

| status | glyph |
|---|---|
| `verified` | check in a circle |
| `inferred` | dotted circle |
| `illustrative` | pencil |
| `conceptual` | light bulb |
| `proposed` | plus in a dashed square |
| `hypothetical` | branching arrow |
| `measured` | ruler |
| `assumed` | question mark in a triangle |
| `unknown` | question mark |
| `missing` | empty dashed circle |

#### 2.1.5 Steps list

Clicking the counter in the PlaybackBar or in the caption opens the steps list as a popover.
It is the text alternative of the stage.

- Heading: `Flow.title` and the scenario title.
- One row per position: number, outcome glyph, label, and the status badge when section
  2.1.4 calls for it. The steps of a multi-step beat share one number and are joined by a
  bracket.
- Done, current and upcoming rows are styled differently (upcoming rows use `--text-2`).
- A step that the current inputs remove through `Step.when` is listed at its place as a row
  in `--text-3` with a dashed bar, without a number, with the words of `stepslist.off` and its
  condition as a left-to-right isolate. Such a row is not counted and cannot be clicked.
- Clicking a row seeks to it. The current row is scrolled into view when the popover opens.
- Above 200 positions the list is windowed (section 5.8).
- While a prediction is pending, the rows after the current position show a neutral
  placeholder bar in place of glyph and label (section 2.6.4).
- For an algorithm view the same popover lists frames: number, event word, `text` clamped to
  one line.

### 2.2 JSON viewer

A collapsible tree used by the data panels, `json` and `diff` blocks and data views.

- Strings, numbers, booleans and null are distinguishable by colour and by shape (quotes
  around strings, italics for null).
- Rows are laid out left to right. Direction inside a row follows section 5.5.5.
- A node renders its children only when it is expanded. Collapsed at first: every node deeper
  than 3 levels, every string longer than 2000 characters (shown as its first 200 characters
  and a "show more" control), and the items of an array after the 50th (behind a "show more"
  row that reveals 50 more per press).
- Change marks sit at the start of the row, each with a glyph and a word in the legend:

| mark | glyph | section 7 key |
|---|---|---|
| `added` | `+` | `mark.added` |
| `removed` | `−` | `mark.removed` |
| `modified` | `~` | `mark.modified` |
| `transformed` | two opposed arrows icon | `mark.transformed` |
| `rejected` | cross | `mark.rejected` |
| `masked` | three dots | `mark.masked` |

- Automatic marks come from the structural diff that `format.md` section 5.9 defines; explicit
  `marks` override them. A value whose JSON type changed between base and snapshot is marked
  `transformed` with a note naming both types, for example `string to number`, and a mark
  that declares a `type` shows it as a chip.
- A two-state control switches between "show changes" and "plain". A second control, Types,
  adds one chip per row: `string`, `int`, `float`, `bool`, `null`, `array[n]`, `object{n}`.
- Formats (`DataFormat`): `json` is the tree; `text` is wrapped text; `table` is rows and
  columns; `tokens` is a row of chips, each with its index under it; `vector` is a bar strip
  with the length printed and the value of a bar shown on hover or tap; `matrix` is a heat
  grid with row and column labels.
- Invisible and direction-control characters are drawn as visible tokens (section 5.5.6).

### 2.3 Code viewer

Monospace, left to right, horizontal scroll inside the block, real line numbers that start
at the first line of the excerpt as the resolved document gives it. Highlighted lines have a
background band and a bar at the left edge of the line.

**Header.** The repository-relative path as one left-to-right isolate, a copy-path button,
and the origin line. The origin line reads only from the key `rendered` of the resolved
document (`format.md`), never from fields the author can write:

| case | origin line (section 7 key) |
|---|---|
| source read from disk in a repository | `origin.disk.commit`, with the short commit id |
| source read from disk outside a repository | `origin.disk` |
| inline `code` source | `origin.inline` |
| excerpt carried over from an already resolved document | `origin.snapshot` |
| `cite` source | `origin.cite`; the source is listed as a citation (title, author, year, section, link) and has no excerpt |
| algorithm view that runs a built-in `algo` | the code panel is titled with `origin.reference` |
| source whose file was not found (`origin: "missing"`) | `origin.missing`; no excerpt |

The lines of an excerpt carry their real numbers. A jump in the numbers is drawn as a gap
row with three dots. A truncated excerpt ends with such a row.

**Colouring.** The engine calls `Prism.tokenize(text, grammar)` and builds one `span` per
token with `textContent`. It never calls a Prism function that returns or assigns HTML, and
it sets `Prism.manual = true`.

1. Which grammar a `lang` uses is the table of `format.md` section 3.3. The engine holds that
   table as a fixed `Map` from canonical `lang` name to grammar and looks `lang` up with
   `Map.get`. `lang` is never used as a property name on `Prism.languages`.
2. The vendored bundle (`engine/vendor/VENDOR.json`, Prism 1.30.0) contains exactly these 17
   grammars: `markup`, `css`, `clike`, `javascript`, `typescript`, `python`, `bash`, `json`,
   `sql`, `go`, `rust`, `java`, `c`, `cpp`, `yaml`, `markdown`, `diff`. No other grammar is
   loaded from the bundle.
3. A `lang` whose row in that table says its colouring is approximate is coloured with the
   grammar the row names, and the header shows the words of `origin.approx`, so the viewer
   says that the colouring is approximate. These languages are `dart`, `kotlin`, `swift`,
   `csharp`, `php` and `ruby`, and all six are coloured with the `clike` grammar. The table
   of `format.md` section 3.3 owns this list.
4. A `lang` that is `text`, that is absent, or that is not in the table renders as plain
   text with no colouring.
5. An excerpt that has a line longer than 1000 characters renders as plain text.
6. `pseudo` uses a grammar that the engine defines and passes to the same `Prism.tokenize`
   call. This item is the definition of the `pseudo` grammar; no other document repeats it.
   It is this object; key order is matching order:

```js
{
  comment: /(?:\/\/|#).*/,
  string: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/,
  keyword: /\b(?:if|then|else|elif|end|for|each|in|to|downto|step|while|do|repeat|until|return|function|procedure|algorithm|input|output|let|set|swap|and|or|not|break|continue)\b/i,
  boolean: /\b(?:true|false|null|nil|none)\b/i,
  number: /\b\d+(?:\.\d+)?\b/,
  function: /\b[A-Za-z_]\w*(?=\s*\()/,
  operator: /<-|:=|==|!=|<=|>=|[-+*\/%=<>]/,
  punctuation: /[()[\]{},;:.]/
}
```

7. Token types map to nine colour classes. A token takes the class of its own type; when its
   type is not listed, the class of its first listed alias; when neither is listed, the class
   of the nearest enclosing token; otherwise the plain text colour. For nested tokens the
   innermost token that has a class decides.

| class | Prism token types | colour |
|---|---|---|
| `comment` | `comment`, `prolog`, `doctype`, `cdata`, `shebang`, `hashbang` | `--text-3` |
| `string` | `string`, `char`, `template-string`, `triple-quoted-string`, `raw-string`, `attr-value`, `url`, `regex` | green ink |
| `number` | `number` | orange ink |
| `keyword` | `keyword`, `atrule`, `directive`, `important` | purple ink |
| `literal` | `boolean`, `null`, `constant`, `symbol` | orange ink, weight 600 |
| `function` | `function`, `function-definition`, `function-name`, `macro`, `decorator`, `annotation` | blue ink |
| `type` | `class-name`, `builtin`, `tag`, `namespace`, `type-definition` | teal ink |
| `property` | `property`, `attr-name`, `key`, `variable`, `parameter`, `selector` | cyan ink |
| `punctuation` | `punctuation`, `operator` | `--text-2` |

   In a `diff` excerpt and in the Files mode of a changes view, `inserted` lines get the green
   soft fill with a `+` in the gutter and `deleted` lines the red soft fill with a `−`.

8. Invisible and direction-control characters are drawn as visible tokens (section 5.5.6).

### 2.4 Playback bar

Controls, in left-to-right order in both languages: restart, previous, play or pause, next,
speed, the predict toggle «خمّن قبل» (section 2.6.4), the scrubber, the counter. Scenario
choice and inputs are not in this bar (section 2.5).

#### 2.4.1 Players and positions

| view | player | positions | minimum position |
|---|---|---|---|
| graph, sequence or data view bound to a flow | the flow cursor | the beats of the resolved scenario | -1 ("not started") |
| algorithm | frames | one per frame | 0 |
| timeline | moments | the distinct span start times in ascending order; with only `events`, the events in written order | 0 |
| data with explicit stages | stages | one per stage | 0 |
| compare, changes (Side by side) | one global position | section 3.8 | -1 |
| simulation | continuous clock | none (section 3.6) | none |
| chart, notes, custom, changes in Overlay or Files mode | none | none | none |

Positions are numbered from 0. Position -1 is a real position of a flow: nothing is active,
no step has run, and the caption shows the invitation. `pos` runs from the minimum position
to the number of positions minus 1. A data view bound to a flow reads the flow cursor, and
its Next and Previous buttons jump to the nearest later or earlier beat that has a stage.

The counter shows `pos + 1` and the number of positions as one left-to-right isolate, for
example `3 / 12` (`0 / 12` at position -1). Clicking it opens the steps list
(section 2.1.5).

#### 2.4.2 Duration of a position

One formula gives the time from the start of the move into a position to the start of the
move into the next one while playing:

```
positionMs = (moveMs + readMs) / speed
readMs     = clamp(60 × C, 1200, 12000)      // when the table says "reading time"
```

| position | `moveMs` | `readMs` | C |
|---|---|---|---|
| flow beat | `900 × clamp(D, 0.5, 4)` | reading time | characters of `label` plus `text` of every step of the beat |
| algorithm frame | 450 | 0 | not used |
| timeline moment | 900 | reading time | characters of `label` plus `text` of the spans, or of `title` plus `text` of the events, that start at the moment |
| data stage | 900 | reading time | characters of the stage `label`, `op` and `text` |

- D is the largest `dur` among the steps of the beat that are not `async`; when every step of
  the beat is `async`, the largest `dur` of the beat. A step without `dur` counts as 1.
  `Step.dur` scales travel only.
- C is counted in Unicode code points, in the current language, after templates are
  substituted and with mini-markdown markers removed.
- `speed` is one of 0.5, 1, 1.5, 2, 4. The default is 1. Speed is global, lasts for the
  session, and a change rescales the running position and the later ones.
- During the first `moveMs / speed` the move animation runs: every step of the beat moves its
  packet at the same time, or the cells of a frame animate. For the rest of the time the
  position is at rest.
- When motion is instant the new state appears at once and playback waits the same
  `positionMs` before the next position.

#### 2.4.3 Transport rules

- **Play.** Starts from the current position. Pressed on the last position it restarts from
  the minimum position. Playback ends paused on the last position, and the play button then
  shows the replay icon.
- **Next, Previous.** Move one position, clamped at both ends, and pause. Next plays the move
  animation of that one position. Previous restores the earlier state at once with no
  animation and no reverse travel.
- **Restart.** Goes to the minimum position and pauses.
- **Seek** (scrubber, a steps-list row, a sequence row, a `#step:` link, `VX.seek`). Renders
  the target state synchronously with no animation and pauses. A seek never changes the
  selection. Scrubber drags are coalesced to one render per animation frame.
- An animation in flight is cancelled, never queued, when the position, the scenario or the
  inputs change.
- The playback bar and its keyboard shortcuts are the transport. Section 2.4.4 says what a
  reader action outside the transport does to playback.

#### 2.4.4 Reader actions during playback

Any reader action outside the transport pauses automatic playback. The transport is the
playback bar of section 2.4 and its keyboard shortcuts (section 2.8). Automatic playback is
the automatic advance of a player that has positions: flow beats, frames, moments, stages
and the global position of a compare or changes view. A simulation has no positions: its
run follows section 3.6.2 (inputs are live, pointer actions on its stage reach the model,
the run continues). A chart has no player.

| reader action | playback |
|---|---|
| select an item, or clear the selection | pauses |
| change view or level | pauses |
| change language or theme | pauses |
| pick a scenario (chip, menu row, decision option, link, start-card button) | pauses, except the start-card button, which then plays |
| a valid edit of a flow input, or Apply on algorithm inputs | pauses |
| seek, Next, Previous, Restart | pauses |
| pan, zoom or fit by hand | pauses |
| collapse or expand a group | pauses |
| use the legend | pauses |
| open the search palette, help, the export menu, the steps list, the inspector drawer or the sheet | pauses |
| a pending prediction (section 2.6.4) | pauses until answered or revealed |
| the browser tab becomes hidden; the URL hash is edited outside the page | pauses |
| change speed; switch the predict toggle | continues (transport controls) |
| hover, or move keyboard focus without activating anything | continues |
| use the docked inspector on wide screens (switch its tab, open a section, scroll) | continues |
| open the scenario menu without choosing | continues |

- Every other reader action outside the transport pauses as well. The one exception is an
  input edit that is not applied: an invalid value, and an edit of an algorithm input before
  Apply (section 2.5.4), leave playback as it is.
- A selection is a reader action only when the reader makes it: a pointer or key action on
  an item, a search result, a chip of the inspector, or `VX.select`. A selection made by
  playback itself, by a tour stop or by a link is not a reader action and does not pause by
  itself.
- A pan or a zoom that the engine makes (to follow playback, through `reveal` of `engine.md`
  section 5.2, or after a relayout) is not a reader action.
- An action whose own effect is to start playback pauses first and then plays: the
  start-card button, a tour stop with `play: true` (section 2.6.2), the answer or the reveal
  of a prediction (sections 2.6.3 and 2.6.4) and «أعد» at the end of a path (section 2.11.5).
- The inspector is docked at 1100 px and wider. Below that width it is the drawer or the
  sheet (the breakpoints of section 2). Collapsing or expanding the docked inspector is a
  use of the docked inspector and does not pause. Changing the focused pane, by a click on
  a pane or by the pane switcher of section 2.1, pauses.

When playback is paused by any row above other than Next, Previous, Restart or the pause
button itself, the caption shows «متوقف · Space يكمل» until playback resumes or the position
changes. The effect of each action on scenario, position and inputs is the state table of
`engine.md` section 3.3, which lists the same actions.

#### 2.4.5 Scrubber

- One tick per position up to 60 positions. Above 60 the scrubber draws contiguous outcome
  segments (section 5.8).
- A tick shows the most severe outcome among the steps of its beat, in the order `error`,
  `retry`, `wait`, `warn`, `skip`, `info`, `ok`:

| outcome | tick |
|---|---|
| `ok`, `info` | short bar |
| `warn` | diamond, orange |
| `error` | triangle, red |
| `wait` | hollow circle |
| `retry` | hollow circle with a counter-clockwise arrow |
| `skip` | dashed bar, gray |

- Click or drag seeks. The scrubber is a keyboard-focusable slider; its arrow keys move one
  position.
- **Failure pin.** A cross on the tick of the failure point of the scenario
  (`Scenario.failure`), at every position.
- **Fork mark.** After a scenario pick or an input edit changes the path, a fork glyph sits
  on beat `k`, the first position that differs from the earlier path. `k` is the number of
  leading beats that the two paths share (`format.md` section 5.6). The landing rule leaves
  the cursor before that beat (section 2.5.3). The ticks before the mark are neutral and the
  ticks from it onward take the hue of the scenario outcome (`success` green, `failure`
  red, `partial` orange, `neutral` gray). The mark stays until the next scenario or input
  change.
- While a prediction is pending, the ticks after the current position are neutral bars.

#### 2.4.6 Simulation bar

For a simulation view the bar shows play or pause, single step (one `dt`), reset, speed, and
the simulated time as a left-to-right isolate such as `t = 3.20 s`. It has no scrubber and
no counter.

### 2.5 Scenario strip and inputs

Scenario choice and inputs live in one place: the scenario strip at the top inline-start
corner of the stage. It is rendered when the current view's cursor has scenarios or inputs.
Its parts, in order: the flow title, the scenario chips or menu, the why-line, the action
buttons, the inputs disclosure.

#### 2.5.1 Flow title and scenarios

- `Flow.title` is the first element of the strip. It is also the heading of the steps list.
- With four scenarios or fewer, each scenario is a chip: outcome glyph plus `title`. The chip
  of the scenario on screen is pressed. `Scenario.desc` is the chip's tooltip (hover, keyboard
  focus, or first tap).
- With more than four scenarios the strip shows one button (outcome glyph and title of the
  scenario on screen) that opens a menu. Each menu row shows the title, the outcome glyph and
  word, the basis badge and `desc`.
- Scenario outcome glyphs: `success` check, `failure` cross, `partial` half-filled circle,
  `neutral` dot. The words are in section 7.
- `Scenario.desc` also appears in the caption at position -1 (section 2.11.2).
- A flow with one scenario and no inputs shows the flow title and the scenario title only.
- When the cursor mode is `fixed` (a view, a compare pane or a side of a changes view that
  names a `scenario`, and both panes of a split) the strip shows the scenario title with its
  outcome glyph and no chips or menu. Which cursors are `fixed` is defined in `engine.md`
  section 3.2.

#### 2.5.2 Why-line

One line under the scenario chips says why this scenario is on screen. The pick rule itself
(modes `auto`, `manual`, `fixed`) is defined in `format.md` section 5.5.

| cursor mode | line |
|---|---|
| `auto` | «السيناريو: TITLE، لأن BECAUSE», where BECAUSE is the `because` text of the `select` rule that chose the scenario. Without `because` the line ends after TITLE. |
| `manual`, flow has `select` | «اختيارك أنت. بهذي المدخلات القواعد تختار: OTHER», where OTHER is the title of the scenario the rules choose for the current inputs, followed by the button «اتبع المدخلات», which returns the cursor to `auto` |
| `manual`, flow has no `select` | no line |
| `fixed` | «سيناريو ثابت في هذا العرض» |

#### 2.5.3 Picking a scenario

These reader actions are the same event, "pick by hand": a scenario chip, a menu row, a
decision option that has `to` (section 2.11.3), a `#scenario:` or `#step:` link, a tour stop
with `at.scenario`, the start-card button, and `VX.scenario(id)`. The hash key `sc` is not a
pick by hand; it follows section 2.9.3. Picking the scenario that is already on screen
changes neither the scenario, the mode, the inputs nor the position (`format.md` section
5.5). It still pauses automatic playback (section 2.4.4).

After a pick, and after an input edit that changes the path, the cursor lands by the landing
rule of `format.md` section 5.6: the position becomes `min(oldPos, k - 1)`, where `k` is the
number of leading beats that the earlier path and the new path share. Playback pauses
(section 2.4.4). The cursor is therefore on a beat that both paths share, or at -1. What the
reader sees:

- When the two paths differ, the scrubber shows the fork mark on beat `k` (section 2.4.5).
- When the position did not move, nothing else changes.
- When the position moved back, the cursor is on beat `k - 1`, the last beat that both paths
  share. The caption shows «المسار يتغيّر بعد الخطوة K», where K is the counter value of that
  beat, which equals `k`. Pressing Next plays beat `k`. When the two paths share no beat,
  `k` is 0, the cursor is at -1 and the note is «المسار يختلف من أول خطوة».

Action buttons:

- «انتقل لنقطة الفشل»: rendered when the scenario on screen has a failure point; seeks to the
  position of the failure step.
- «قارن مع…»: rendered when the flow has two or more scenarios and the view is not already a
  pane. It lists the other scenarios. Choosing one splits the stage into two panes of the
  current view, the first fixed to the scenario on screen and the second fixed to the chosen
  one, both starting from the current input values. The split follows every rule of section
  3.8, its fork mark carries the label «هنا يفترق المساران», and a close button returns to the
  single view. The split is session state and is not written to the URL hash. Opening the
  split and closing it pause automatic playback (section 2.4.4).

#### 2.5.4 Inputs

The disclosure «غيّر المدخلات (N)», where N is the number of inputs, opens the inputs under
the strip. It is closed by default on graph, sequence and data views bound to a flow, and open
by default on simulation views, algorithm views and chart views that have
inputs.

Each input shows its `label`, its control, its `unit`, its `help` text, a validation message
and a reset button (rendered when the value differs from the default). A "reset all" button is
rendered when any value differs.

| `Input.type` | control |
|---|---|
| `number` | number field with stepper buttons, honouring `min`, `max`, `step` |
| `range` | slider, with the current value and `unit` printed beside it as a left-to-right isolate |
| `text` | single-line text field, `maxLength`, `dir="auto"` |
| `toggle` | switch |
| `select` | segmented buttons with four options or fewer, a select menu with more |
| `list` | single-line text field of comma-separated items, left to right, `itemType`, `maxItems` |

When edits take effect:

| cursor | rule |
|---|---|
| flow | a valid edit applies 150 ms after the last change; playback pauses; the cursor lands as in section 2.5.3 |
| algorithm | edits are drafts until the reader presses Apply. Apply recomputes the frames, goes to position 0 and pauses. Random fills the editable inputs with random valid values and applies. Reset restores the defaults and applies. An input that holds a graph or a tree is read from `values` and is shown read-only. |
| simulation, chart | live: every valid edit applies at once and the run continues. An input with `apply: "restart"` re-runs `init`, so the run restarts at time 0. |

- **Invalid input.** The control keeps the typed value and shows the error text under it
  (`Input.error`, or `input.invalid` of section 7). Nothing else changes, playback included:
  the last valid state stays on screen.
- **Presets** (simulation views). One button per preset above the inputs, with the preset
  `label` and its `text` as the tooltip. A preset sets the params it lists, resets every
  other param to its default, and `init` runs again (`format.md` section 6.6).
- **Compare views.** The disclosure shows the union of the panes' inputs, merged by `id`. One
  control drives every pane whose flow or view declares that input. A value that a pane fixes
  in `values` is shown read-only in that pane's header and is not changed by the control.
- **`Input.target`.** The node of the target entity shows the control state: for a `toggle`
  that is off, the badge of `input.down` and a dashed outline. The `item` tab of that entity
  repeats the control (section 2.1.2).

### 2.6 Guided mode

#### 2.6.1 Entering and leaving

Guided mode starts from the TopBar button, the start-card link, the key `KeyG`,
`tour.autostart: true`, the hash key `g`, or `VX.tour(true)`. It ends with the «خروج» button,
`KeyG`, Escape when nothing else is open (section 2.8), or `VX.tour(false)`. Leaving keeps
the view, selection and cursors as they are.

Starting guided mode, going to another stop and leaving guided mode are reader actions
outside the transport. Each pauses automatic playback first (section 2.4.4). A stop with
`play: true`, and the answer or the reveal of a stop's prediction, then play as sections
2.6.2 and 2.6.3 say.

Starting again in the same session after leaving at stop N greater than 1 offers two buttons:
«كمّل من الوقفة N» and «من البداية».

#### 2.6.2 Tour card

The tour card occupies the caption strip; while guided mode is on the step caption is not
shown. Contents, in order:

1. Progress: `7 / 15` as a left-to-right isolate and a bar segmented by chapter. Chapters of
   a generated tour are the six groups of section 2.6.5; an authored tour is one chapter per
   distinct `view` run.
2. The stop `title`.
3. The `example` block, when present, above the text.
4. The stop `text`.
5. The prediction, when the stop has `predict` (section 2.6.3).
6. Buttons with words and no arrow glyph: «السابق», «التالي», «خروج».

The card grows to at most 45% of the stage height and scrolls inside. Elements in `focus`
become the tour focus (section 5.7). Free exploration stays available: everything outside the
card works as usual, and the arrow keys still step the player. The keys for the tour are in
section 2.8.

Arriving at a stop applies, in this order: open `view`; pick `at.scenario` by hand;
set the inputs in `at.values` on that view's cursor; position the player:

| stop has | player |
|---|---|
| `at.step`, with `play: true` | the cursor goes to the beat before the step's beat, then plays into it |
| `at.step`, with `predict` | the cursor goes to the beat before the step's beat and waits; the reveal plays into it |
| `at.step` only | the cursor seeks to the step's beat |
| `at.frame` as a number | the frame player seeks to that frame, counted from 0 |
| `at.frame` as `{ event, nth }` | the frame player seeks to the nth frame (default 1) whose `event` equals `event` |

#### 2.6.3 Predictions in the tour

A stop with `predict` shows the question and its options as buttons before the step is
shown. «التالي» is always enabled and reads «اكشف الجواب» until the reader answers. There is
no skip button. Choosing an option, or pressing «اكشف الجواب», plays the step. After the
step, the card marks the chosen option right or wrong with icon and word, marks the correct
option, and shows `why`.

#### 2.6.4 Predictions outside the tour

The toggle «خمّن قبل» in the PlaybackBar is off by default. Its state is remembered for
every document (the field `predict` of section 2.9.4). Switching it is a transport control
and does not pause playback (section 2.4.4). While it is on, Play and Next stop before
entering:

| the next beat has | question | options | correct answer |
|---|---|---|---|
| a step with `predict` | `predict.q` | `predict.options` | `predict.answer` |
| a step with `decision` that has `options` | `decision.q` | the option labels | the option equal to `decision.a` |

The question takes the place of the caption, with the options as buttons and the button
«اكشف الجواب». Answering or revealing plays the beat; the caption then shows right or wrong
with icon and word and `predict.why` when there is one.

While any prediction is pending (in the tour or outside it) nothing ahead is shown: the rows
after the current position in the steps list and in a sequence view are masked, including
with `reveal: "all"`, and the scrubber ticks after the current position are neutral.

#### 2.6.5 Generated tour

When the document has no `tour`, the viewer builds one. Stops, in order:

| # | chapter | stops | title | text |
|---|---|---|---|---|
| 1 | summary | one, on the landing view | document title | `meta.summary`; `example` is the analogy callout with its limits |
| 2 | big picture | one, on the first non-hidden level-1 view | view title | `View.intro` |
| 3 | components | one per entity of the first non-hidden level-2 graph view, `focus` on that entity, ordered by first use in the success scenario, then node order | entity name | entity `summary`, then `does` |
| 4 | path | one per beat of the success scenario in the first non-hidden flow-bound view, with `at.scenario`, `at.step` and `play: true`; consecutive `at` beats on the same entity merge into one stop on the last of them; a step's `predict` is carried | step `label` | `Step.text` |
| 5 | other paths | one per other scenario of that flow, with `at.scenario` and `at.step` on its first beat that differs from the success scenario | scenario `title` | `Scenario.desc`, then `Step.text` |
| 6 | recap | one | `tour.recap` of section 7 | `meta.summary`; one checkbox line «أقدر أشرح OBJECTIVE» per item of `meta.objectives`, not stored; under «تعمّق أكثر», links to the non-hidden level-4 and level-5 views |

- The success scenario is the first scenario with `outcome: "success"` of the first flow in
  document order; without one, the flow's starting scenario.
- A chapter whose source is absent gives no stop. Level-4 and level-5 views are never stops.
- The tour has at most 15 stops. When it has more: remove chapter-3 stops from the end until
  it fits or three remain; then chapter-5 stops from the end until it fits or one remains;
  then keep every k-th chapter-4 stop, with the smallest k that fits, always keeping the last.
- A document without flows: chapter 4 walks the first algorithm view and has one stop per
  frame whose `event` is `compare`, `swap` or `found`, with `at.frame` and text `Frame.text`.
  With more than 12 such frames it keeps the first 11 and the last.

### 2.7 Search, help, export

- **Search** (the `Slash` key, or Ctrl or Cmd with `KeyK`). A palette over entities, views
  and glossary terms. It matches both languages whatever the current one is. Before matching,
  the query and the candidates are lower-cased and Arabic is normalised: أ, إ and آ become ا;
  ى becomes ي; ة becomes ه; tatweel (U+0640) and the diacritics U+064B to U+0652 are removed.
  Each result shows a type icon and the name. Enter on an entity selects it, opening the
  first view that contains it when the current view does not; on a view opens it; on a term
  opens the term popover. Matches are highlighted with text nodes only.
- **Help** (Shift with `Slash`, or a key event whose `key` is `?` or `؟`). Shortcuts with
  keycaps drawn by physical position, the status and basis words with their glyphs, edge
  styles, how playback works, and the switch «اختصارات بمفتاح واحد» (section 2.8).
- **Export** (in the TopBar overflow menu). A control whose capability is missing is not
  rendered.

| entry | offered when | result |
|---|---|---|
| Download PNG | the current view draws on a canvas (simulation) | the canvas at its backing-store size |
| Download SVG | the current view is a chart | the chart's SVG element, serialised |
| Copy link | the clipboard is available | the page URL with the current hash |
| Download document | always | the embedded document, byte for byte as embedded, named `SUBJECT.vx.json` |

Opening the palette, Help or the export menu pauses automatic playback, and choosing an
entity in the palette is a selection made by the reader (section 2.4.4).

### 2.8 Keyboard

Shortcuts are matched on the physical key, `KeyboardEvent.code`, so they work with an Arabic
keyboard layout. The only match on `KeyboardEvent.key` is help (`?` or `؟`).

| `event.code` | modifiers | action |
|---|---|---|
| `Space` | none | play or pause |
| `ArrowRight` | none | next position |
| `ArrowLeft` | none | previous position |
| `KeyR` | none | restart |
| `KeyF` | none | fit to screen |
| `Equal`, `NumpadAdd` | none or Shift | zoom in |
| `Minus`, `NumpadSubtract` | none | zoom out |
| `Digit1` to `Digit5` | none | go to that level, opening its last visited view |
| `BracketLeft` | none | previous view |
| `BracketRight` | none | next view |
| `Slash` | none | search |
| `KeyK` | Ctrl or Cmd | search |
| `Slash` | Shift | help |
| `KeyG` | none | guided mode on or off |
| `KeyL` | none | switch language (when the document has both) |
| `KeyT` | none | next theme in the order `auto`, `light`, `dark` |
| `Enter`, `NumpadEnter`, `PageDown` | none | in guided mode: next stop |
| `Enter`, `NumpadEnter` with Shift, `PageUp` | as stated | in guided mode: previous stop |
| `Escape` | none | close one thing (order below) |
| `Tab`, then `Enter` or `Space` | none | move focus, then select the focused node |

Rules:

1. The arrow keys step the player in every mode, including guided mode. `Space`,
   `ArrowRight`, `ArrowLeft` and `KeyR` are the keyboard shortcuts of the transport. Every
   other shortcut of the table is a reader action outside the transport, and section 2.4.4
   says what it does to playback.
2. `BracketLeft` and `BracketRight` walk all non-hidden views in document order, across
   levels, and do not wrap.
3. A shortcut is ignored when the event target is an `input`, `textarea`, `select` or
   contenteditable element; while an IME composition is active; and when Ctrl, Cmd or Alt is
   held, except the search chord.
4. `Space`, `Enter` and the arrow keys are also ignored when the event target is a button, a
   link, a `summary`, or an element with the role `tab`, `slider`, `menuitem`, `option` or
   `switch`, so that the focused control receives the key.
5. Help has the switch «اختصارات بمفتاح واحد», on by default. Its state is remembered for
   every document (the field `keys` of section 2.9.4). When it is off only `Space`, the
   arrow keys, `Escape` and the Ctrl or Cmd with `KeyK` chord remain.
6. `Escape` closes exactly one thing per press, the first that applies: an open popover,
   menu, palette or help panel; the drawer or the open sheet; the split opened by «قارن مع…»;
   the selection; guided mode.
7. Tab order inside the stage is layout rank first (the layer index in `layered` and `lanes`
   layouts, the ring in `radial`, the row in `grid`, the `y` coordinate in `manual`), then
   position from left to right. It is the same in both languages.

### 2.9 State and deep links

#### 2.9.1 Session state

Kept in memory for the session, never stored and never written to the URL:
`viewport[viewId]` (pan and zoom of each view), `collapsed[viewId]` (the set of collapsed
groups of each graph view), `lastView[level]` (the view a level pill opens), the inspector
tab, the inspector's collapsed state, the legend state, the inputs disclosure state, the
speed, the focused pane, the last guided stop, and any split opened by «قارن مع…». Cursors
are kept for the session as `engine.md` section 3.2 specifies. The only values that outlive
the session are the stored preferences of section 2.9.4.

Moving between views:

- The entity selection is kept (principle 4). When the selected entity has no node in the
  new view, nothing is ringed on the stage except its outermost collapsed ancestor group
  (the one that is on screen) or its covering node, when one exists, and the `item` tab
  shows the chip of section 2.1.2 item 2.
  Selections of every other type belong to one view and are cleared on leaving it.
- After every view change the stage pans the selected node, or else the active node of the
  current position, into view and rings it once (no ring animation when motion is instant).
- A level pill opens `lastView[level]`, or the level's first non-hidden view when the level
  was not visited.

#### 2.9.2 History

View, level and drill changes call `history.pushState`, so the browser's Back and Forward
return to the earlier view with its viewport, its selection and its position. Every other
change calls `history.replaceState`.

The hash is never rewritten by a playback advance. It is rewritten when playback pauses and
after a seek or a change of view, selection, scenario, inputs, language, theme or guided
stop, debounced by 400 ms, inside `try`/`catch`. A failure to write is ignored.

#### 2.9.3 URL hash

```
hash  = "#" pair *( "&" pair )
pair  = key "=" value          ; value encoded with encodeURIComponent
```

| key | value | meaning | validation |
|---|---|---|---|
| `lang` | `ar` or `en` | interface and content language | must be a language of the document |
| `theme` | `auto`, `light` or `dark` | theme | enum |
| `v` | view id | current view (hidden views are allowed) | looked up in the view map |
| `in` | JSON object, input id to value | the inputs of the view's cursor that differ from their defaults | at most 2000 characters; each id looked up in the cursor's input map; each value checked against the input's `type`, `min`, `max`, `options`, `maxItems`, `maxLength` and `validate` |
| `sc` | scenario id | scenario of the view's cursor | looked up in the flow's scenario map; ignored when the cursor mode is `fixed` |
| `pk` | `m` | the scenario was picked by hand and the cursor mode is `manual` | exact match |
| `i` | integer, -1 or greater | position, counted in positions (beats for a flow; the global position in a compare or changes view) | parsed as a base-10 integer, clamped to the player's range |
| `sel` | `TYPE:ID` | selection; TYPE is `entity`, `edge`, `group`, `span`, `stage`, `cell`, `file` or `point`; a value without `TYPE:` means an entity | TYPE from the enum; ID looked up in the map of that type (edge ids are edge keys such as `a>b` or `a>b#2`) |
| `g` | integer, 1 or greater | guided mode is on at that stop | clamped to the number of stops |
| `motion` | `instant` or `full` | the motion mode (section 5.4); read on load only (`engine.md` section 8) | enum |

These ten keys are the whole hash. No other state has a key: the split opened by «قارن مع…»
is session state (section 2.9.1), is never written to the hash and cannot be read from it.

Example: `#v=flow&sc=db-down&pk=m&i=3&in=%7B%22attempts%22%3A5%7D&sel=entity%3Aapi&lang=en`.

Reading (on load and on every `hashchange`):

1. The order in which the keys are applied is fixed by `engine.md` section 3.3. This file
   states no order of application.
2. `in`: inputs become the defaults overlaid by the valid entries of `in`.
3. `sc`: the cursor is `manual` on that scenario when `pk` is `m` or when the `select` rules
   do not choose it for those inputs, and `auto` otherwise. Without `sc` the cursor follows
   the pick rule.
4. `i` is clamped to the range of the player.
5. Every value is checked against an enum or looked up with `Map.get`. A value that fails is
   ignored without an error. A value from the hash is never placed in a selector, a URL or an
   attribute. When a key appears twice the first one counts. Unknown keys are ignored. At
   load, when `lang`, `theme` or `motion` is absent or ignored, the stored preference and
   then the default decide (section 2.9.4).

Writing: keys are written in the order `v`, `sc`, `pk`, `i`, `in`, `sel`, `g`, `lang`,
`theme`. This is the order of the text of the hash, not an order of application. `motion`
is never written. A key is omitted when it carries no information: `sc` with a `fixed`
cursor or a single scenario, `pk` unless the mode is `manual`, `i` without a player, `in`
when no input differs from its default, `sel` without a selection, `g` outside guided mode,
`lang` when it equals `meta.lang`, `theme` when it is `auto`.

#### 2.9.4 Stored preferences

`localStorage` holds two kinds of key and nothing else: one global key, and one key per
document. This section owns the list of fields. The module that reads and writes them is
`prefs.js` (`engine.md` section 2.2).

| key | scope | value |
|---|---|---|
| `vx:prefs` | global: one key for every document | `{ lang, theme, keys, predict, motion }` |
| `vx:doc:<docId>` | one key per document | `{ checks }` |

`docId` is `rendered.docId` (`format.md` section 13). It is stable across re-renders of the
same document, so the ticks of a document survive a new render. A key never contains the
title or the subject.

| field | key | meaning | validation on read |
|---|---|---|---|
| `lang` | `vx:prefs` | the interface and content language that the reader chose (the language button of the TopBar, `KeyL`) | `ar` or `en`; used only when it is a language of the document |
| `theme` | `vx:prefs` | the theme that the reader chose (the overflow menu of the TopBar, `KeyT`) | `auto`, `light` or `dark` |
| `keys` | `vx:prefs` | the single-key shortcuts switch of Help (section 2.8, rule 5); on when the field is absent | boolean |
| `predict` | `vx:prefs` | the «خمّن قبل» toggle of the PlaybackBar (section 2.6.4); off when the field is absent | boolean |
| `motion` | `vx:prefs` | the motion mode (principle 6 and section 5.4) | `instant` or `full` |
| `checks` | `vx:doc:<docId>` | `{ BLOCKPATH: number[] }`: the ticked item indexes of each `steps` block (section 2.10.1), keyed by the JSON path of the block in the document | each path names a `steps` block; each index is an integer below the item count |

- A field that fails validation is not used.
- Position, scenario, inputs and selection are never stored.
- At load the order of precedence for `lang`, `theme` and `motion` is: the URL hash (section
  2.9.3), then the stored preference, then the document's own default. The default is
  `meta.lang` for the language and `auto` for the theme. A document has no field for the
  motion mode: its default is `instant` when the operating system asks for reduced motion
  and `full` otherwise.
- The page has no control for the motion mode in this version, and nothing in this version
  writes the field `motion` of `vx:prefs`. The field is read when it is present, by the
  precedence above.
- Every failure of `localStorage`, on a read and on a write, is swallowed. Reads and writes
  are inside `try`/`catch`, the page works without stored preferences and it shows no error.

#### 2.9.5 `window.VX`

`window.VX` is a stable API for tests and for the CLI `check` and `shot` commands. Author
code cannot reach it (section 3.11). Its only definition is `engine.md` section 8: every
member (`tour(on)` among them), its argument, its return value, the test helpers and the
timing of changes that need the Worker. This file carries no second list of members.

What this file fixes for that API:

- A member that changes the state calls the same action as the matching control, so it has
  the effect on playback that section 2.4.4 gives to that reader action. `VX.select` counts
  as a selection made by the reader. `VX.select`, `VX.lang` and `VX.theme` therefore pause
  automatic playback.
- Positions are counted as in section 2.4.1: beats for a flow.
- `VX.scenario(id)` is a pick by hand (section 2.5.3). `VX.tour(on)` starts and ends guided
  mode (section 2.6.1). `VX.selfCheck()` returns the findings of section 4 for the current
  view.

#### 2.9.6 `VX.state()`

`VX.state()` returns plain JSON data. Its shape is defined once, in `engine.md` section 8,
and this file carries no copy of it. Every position in it (`position`, `count`, and the
argument of `seek`) counts positions as section 2.4.1 defines them: beats for a flow, the
global position for a compare or changes view. The tests of this file read from it the
guided stop (section 2.6), the predict toggle and a pending prediction (section 2.6.4), the
owner of the dimming focus (section 5.7) and the global position of a compare view
(section 3.8).

### 2.10 Blocks

Blocks appear wherever `format.md` section 4 allows them: entity `details` and `advanced`,
view `notes`, notes views, tour stops and `Step.blocks`. In a notes view the column is at
most 72 characters wide. Text direction inside every block follows section 5.5.

#### 2.10.1 Behaviour of each block type

| block | rendering and behaviour |
|---|---|
| a bare `Text`, `p` | a paragraph with mini-markdown |
| `h` | a heading, 16 px, weight 600 |
| `list` | bullets, or Latin-digit numbers when `ordered` |
| `callout` | a bordered box with the tone icon and the tone word of section 7, the `title` and the `text`. Tones and icons: `info` (letter i in a circle), `tip` (light bulb), `warn` (triangle), `danger` (octagon), `analogy` (two overlapping shapes; its `limits` sit under the label «وين يوقف التشبيه»), `model` (cube), `question` (question mark), `conflict` (two opposed arrows; its `refs` are listed as code links). |
| `kv` | rows of key and value in two columns; stacked when the block is narrower than 320 px |
| `table` | header row and rows; horizontal scroll inside the block; column order follows the interface direction |
| `code` | the code viewer of section 2.3, for a `ref` or for inline `code` with `lang`, `highlight` and `title` |
| `json` | the JSON viewer of section 2.2 with `title`, `marks` and `format` |
| `diff` | two JSON viewers with marks, headed by `labels` or, without them, by `diff.before` and `diff.after` of section 7. Side by side; stacked when the viewport is under 700 px or the block is narrower than 560 px. |
| `log` | monospace, left to right, one row per line with a level glyph (`info` dot, `warn` triangle, `error` cross, `debug` hollow square), a band on lines with `highlight`, horizontal scroll. The header holds the `title` and the basis badge; when the basis is `illustrative` it also holds the words of `log.illustrative`. |
| `trace` | header: the `error` text, monospace and left to right, and the basis badge, with the same wording rule as `log`. Then one row per frame: `fn`, then `at`. A frame with `ours: true` has a filled dot and the word of `trace.ours`; other frames use `--text-2`. A frame with `ref` is a button that expands the code excerpt under the row. |
| `steps` | a checklist: one checkbox per item. Ticks are saved per document (the field `checks` of section 2.9.4). The action «مسح العلامات» clears them. |
| `proscons` | two columns, pros with a plus glyph and cons with a minus glyph; stacked when the block is narrower than 480 px |
| `cards` | a grid with columns of at least 220 px. Each card: kind icon in its hue, `title`, `text`, the status badge when `status` is present, and the whole card as a link when `link` is valid (section 2.10.2). |
| `hypotheses` | one card per item: the `claim`; a state chip with icon and word (`confirmed` check, `suspected` question mark in a triangle, `ruled-out` struck circle, `untested` empty circle); the `for` and `against` lists under the headings of section 7; `refs` as buttons that expand the code excerpt in place |
| `quiz` | the question and one button per option. Choosing an option marks it right or wrong with icon and word and shows `why`. The other options stay enabled, so the reader can try again. Nothing is scored, nothing is stored, and a quiz never blocks navigation or playback. |
| `formula` | MathML, left to right, built with `createElementNS` from the JSON tree that the resolved document carries (`format.md` section 10.11), with `text` under it. Without a tree the block shows the `tex` source as left-to-right monospace text and the note of `formula.failed`. |
| `figure` | the referenced view in compact mode (no scenario strip, no caption, no stage tools) at `height`, default 320 px, showing that view's current cursor state, with the button «افتح» that opens the view. It works for hidden views. |

#### 2.10.2 Links and terms

- Internal links: `#view:` opens the view. `#entity:` selects the entity, opening the first
  view that contains it when the current view does not. `#src:` opens the code excerpt in a
  popover. `#scenario:` picks the scenario by hand, opening the first view bound to its flow
  when the current view is not bound to it. `#step:` does the same and then seeks to the
  step's beat with that step focused. `#term:` opens the term popover. A selection made by
  a link does not pause automatic playback by itself; the change of view, the scenario pick
  and the seek that a link makes do (section 2.4.4).
- The term popover shows the term, its `aka` names and its definition. It never navigates
  away. A code span whose text equals a glossary `term` or one of its `aka` names is a term
  link.
- External links open with `target="_blank"` and `rel="noopener noreferrer"`. After the
  link text come an external-link icon and the real host name as a left-to-right isolate, so
  the text cannot hide the target. A link that fails the link rules of `format.md` section
  1.4 is rendered as plain text, and so is every external link when
  `rendered.externalLinks` is `false`.

### 2.11 Caption strip

The caption strip is docked on the bottom edge of the stage, directly above the PlaybackBar,
at every breakpoint. It is the only place where the explanation of the current position is
shown. It is rendered when the view has a player with positions, and on a simulation view,
where it holds the assumptions line (section 3.6.4).

#### 2.11.1 On a position

- **Line 1.** The outcome glyph when the outcome is not `ok`; the status badge when section
  2.1.4 calls for it; the counter in words, «الخطوة 3 من 12» (`counter.stage` for a data
  stage, `counter.moment` for a timeline moment); the label. On viewports of 700 px and
  wider line 1 ends with the endpoint chips: `from` chip, the direction icon of section
  5.5.3, `to` chip, or one `at` chip. A chip selects its entity; pressing it is a reader
  action and pauses automatic playback (section 2.4.4). An endpoint that the current view
  cannot show carries the chip «خارج هذا العرض».
- **Lines 2 and 3.** The text (`Step.text`, `Frame.text`, the span or stage text), clamped to
  three lines. When it is clamped the button «المزيد» expands the strip upward to at most 45%
  of the stage height with scrolling inside; «أقل» collapses it; a change of position
  collapses it.
- **A beat with several steps.** The counter appears once. Each step has its own line 1 row
  in written order, and the text shown is that of the focused step (section 2.1.1).
- **Attempt.** A step with `attempt` shows «المحاولة N» after its label.
- **Clicking the counter** opens the steps list (section 2.1.5).

#### 2.11.2 At position -1

The strip shows the invitation «اضغط تشغيل وتابع: TITLE» with the scenario title, and
`Scenario.desc` under it.

#### 2.11.3 Decisions

A step with `decision` shows, under its text, the question `decision.q` and one chip per
entry of `options`. The chip equal to `decision.a` is marked with a check as the branch
taken. An option that has `to` is a button: pressing it picks that scenario by hand, and by
the landing rule (section 2.5.3) the cursor stays on a position that both paths share, so
pressing Next continues along the other branch. An option without `to` is a plain label.
With a `fixed` cursor every option is a plain label.

#### 2.11.4 Notes

At most one note line is shown above line 1, the first that applies: the paused hint
«متوقف · Space يكمل» (section 2.4.4); the fork note (section 2.5.3); the placeholder of
`template.failed` when a template of the position failed at run time (the failure is also
pushed to `VX.errors`).

#### 2.11.5 End of the path

On the last position, outside guided mode, the strip adds the line «انتهى المسار: OUTCOME»
with the scenario outcome glyph and word, and at most three buttons, in this order, each
only when it applies:

1. «جرّب مسار الفشل»: the scenario outcome is `success` and the flow has a scenario with
   outcome `failure`; picks the first such scenario by hand.
2. «غيّر المدخلات»: the cursor has inputs; opens the inputs disclosure.
3. «أعد»: restarts and plays.

#### 2.11.6 Other rules

- In guided mode the tour card takes the strip (section 2.6.2). While a prediction is
  pending the question takes it (section 2.6.4).
- Compare and changes views have no stage-level strip. Each pane has its own caption under
  the pane: line 1, and the text clamped to one line with «المزيد».
- The strip is a polite live region. It announces a position only when the position was
  reached while paused or by Next, Previous or a seek. It never announces during continuous
  playback.
- Text in the strip is at most 72 characters per line wide.

### 2.12 Phone and narrow layouts

#### 2.12.1 Under 700 px

- The shell is `height: 100dvh` and the page never scrolls. Panels scroll inside themselves.
- **TopBar.** Title on one line with an ellipsis, level pills with numbers only, and one
  overflow button that holds search, guided tour, language, theme, help and export.
- **ViewBar.** View tabs scroll horizontally. The basis badge shows its glyph only; the word
  is in the `doc` tab.
- **Bottom dock.** Fixed to the bottom with `padding-bottom: env(safe-area-inset-bottom)`.
  - Top edge: the scrubber as a 4 px progress line. Touch-and-hold for 300 ms turns it into
    a drag track 44 px tall that snaps to positions and shows a bubble with the position
    number and the label cut to 18 characters. Ticks are marks, not touch targets.
  - Row A, always visible, 56 px tall: an options button at the inline start; previous, play
    or pause and next in the centre, each 48 by 48 px; the counter at the inline end. The
    options button opens a panel with restart, speed, «خمّن قبل» and the whole scenario strip
    of section 2.5 including inputs. The options button and the restart, speed and «خمّن قبل»
    controls of its panel belong to the transport: opening the panel does not pause
    playback. The scenario strip inside the panel follows section 2.4.4 like the strip on
    the stage.
  - Row B: the caption, two lines (line 1 and one line of text). Tapping it opens the sheet.
- **Sheet.** The inspector is a bottom sheet with two states and no dragging:
  - `peek`: the dock alone, plus the peek row of section 2.12.3 when something is selected.
  - `open`: the sheet covers the stage from the bottom of the ViewBar to the top of the
    dock and shows the three inspector tabs. It opens on the `step` tab from Row B and on
    the `item` tab from the peek row. A close button, Escape, or tapping Row B again returns
    to `peek`.
- **Stage.** `touch-action: none`: one finger pans, two fingers pinch to zoom. A notes view
  is a text column and scrolls vertically (`touch-action: pan-y`). Stage tools: Fit only.
- **Tap.** The first tap on an element gives its hover state: tooltip, edge emphasis,
  lineage highlight, chart crosshair, vector value. The tooltip contains the button
  «تفاصيل». A second tap on the same element, or «تفاصيل», selects it, shows the peek row
  and pans the element clear of the dock. For section 2.4.4 the first tap is a hover, and
  the second tap or «تفاصيل» is a selection made by the reader, which pauses automatic
  playback. The pan that follows is made by the engine.
- **Compare.** Two panes stack vertically. Three or four panes become tabs.

#### 2.12.2 Touch targets

Under 700 px every interactive target is at least 44 by 44 px, and the three transport
buttons are 48 by 48 px. At 700 px and wider every target is at least 32 by 32 px.

#### 2.12.3 Peek row

Under 1100 px a selection does not open the inspector. It shows a peek row: the element's
icon, name and kind chip, and the button «تفاصيل». Between 700 and 1099 px the row sits on
the top edge of the caption strip and «تفاصيل» opens the drawer on the `item` tab. Under
700 px the row sits above Row B and tapping anywhere on it opens the sheet on the `item`
tab. Clearing the selection removes the row.

## 3. Views

### 3.1 Graph

Nodes are HTML elements positioned over an SVG edge layer; both share one pan and zoom
transform.

#### 3.1.1 Node anatomy

- A card with a kind-coloured bar on the left, an icon, the name, an optional `sub` line, an
  optional status badge (section 2.1.4) and optional `rows` (table-like nodes for ERD, class
  and struct). Minimum size 120 by 44 px, maximum width 240 px.
- The name wraps to two lines. A Latin identifier may break anywhere (`overflow-wrap:
  anywhere`). Arabic text is cut only at a word boundary found with `Intl.Segmenter`, never
  inside a word, and ends with an ellipsis. The full name is in the tooltip and the `item` tab.
- `rows` show 12 entries, then one row «+N أخرى» that expands the rest.
- Shapes by kind: `decision` is a diamond-cut card; `store` has a cylinder cap; `queue` shows
  stacked edges; `external` has a dashed border; `actor` is a rounded pill with a person
  icon; `state` is a pill; `start` and `end` are small circles (`end` has a double ring);
  `note` has a folded corner. Every other kind is the plain card with its icon and hue.
- `emphasis: "muted"` draws a gray border and `--text-2` text. It does not change opacity.
- A node whose entity is the `target` of an input shows that control's state
  (section 2.5.4).

#### 3.1.2 Groups

- A group is a rounded rectangle with a label tab. Nested groups get progressively lighter
  borders.
- `collapsed: true` is always honoured on first render.
- The caret on the label tab, or a double-click on the tab, toggles the group. A collapsed
  group is one node that shows the label and the member count («N عناصر»).
- Edges to members of a collapsed group attach to the group. Parallel edges to one collapsed
  group merge into one edge with a count.
- An edge whose end is an expanded group is laid out to the group's first leaf member in
  document order, and its drawn path is clipped at the group rectangle.
- A toggle is one relayout, cached per set of collapsed groups. Nodes move for 400 ms, edges
  fade out and in, and the viewport shifts so that the top-left corner of the toggled group
  stays where it was on screen. Playback never expands or collapses a group.

#### 3.1.3 Edges

Smooth paths. Labels sit on a small background plate and never cover a node. Two edges
between the same pair bow apart. An edge whose `from` equals its `to` is a loop on the right
side of the node. `bidir: true` draws a head at both ends. An edge status that differs from
the default (section 2.1.4) is a badge on the label plate, or at the midpoint without a label.
The default kind of an edge depends on the variant (`format.md` section 6.1).

| edge kind | line | head or mark |
|---|---|---|
| `flow` | solid | filled head |
| `async` | dashed | open head |
| `return` | dotted | open head |
| `data` | solid | filled head and a small database glyph |
| `event` | dashed | open head and a lightning glyph |
| `dependency` | thin, gray | open head |
| `contains` | solid | diamond at the tail |
| `inherits` | solid | hollow triangle |
| `implements` | dashed | hollow triangle |
| `relation` | solid | no head; the `card` cardinalities at the two ends |
| `transition` | solid | filled head; the event is the label |
| temporary connector (section 3.1.8) | long dashes | question-mark glyph at the midpoint |

#### 3.1.4 Layout

| `layout.mode` | placement |
|---|---|
| `layered` (default) | ranks from the vendored layered-layout library, with compound groups |
| `lanes` | each lane group is a band; nodes are ordered by flow rank inside the band |
| `radial` | rings around the first node |
| `grid` | each node in the column `x` and the row `y` that it states, both counted from 0 |
| `manual` | the author's `x` and `y` |

- When the layered library fails, the view uses a grid packed by group: the members of a
  group are adjacent and groups follow document order.
- `layout.sameAs` names another graph view. The union of both views is laid out once and
  each view shows its own part, so shared nodes sit in the same place in both.
- `variant` only selects defaults (`format.md` section 6.1). It changes no behaviour.
- Layout runs on measured sizes (`engine.md` section 10.3).

#### 3.1.5 Navigation and first view

- Dragging the background pans. The wheel and a two-finger scroll pan. Ctrl or Cmd with the
  wheel, and a pinch, zoom around the pointer. The scale range is 0.25 to 2.5.
- Fit sets the scale that shows all content with 32 px of padding, never above 1.
- A pan, a zoom or a fit that the reader makes pauses automatic playback. A pan or a zoom
  that the engine makes does not (section 2.4.4).
- The stage shows a faint dot grid that moves with the pan.
- First view of a graph: compute the fit scale with the groups as the document states. When
  it is 0.5 or more, use it. When it is below 0.5, every top-level group starts collapsed,
  the fit is computed again, and the scale is the larger of the new fit and 0.5. The stage
  centres on the first node when the content still does not fit.
- A node with `drill` shows an "open" affordance; activating it, or double-clicking the node,
  opens the drill view.

#### 3.1.6 Semantic zoom

What a node shows depends on the current scale `s`. Positions never change between tiers.

| tier | scale | shown |
|---|---|---|
| full | `s` at least 0.85 | the whole card; every edge label |
| compact | `s` from 0.5 to below 0.85 | icon, name and status glyph only; an edge label only on a hovered, selected or active edge |
| blocks | `s` below 0.5 | each top-level group as one block with its label and member count; its members and inner edges hidden; edges between blocks merged with a count; a node outside every group as icon and name |

- In the blocks tier, labels are scaled against the zoom so that they never render smaller
  than 11 px, or 13 px for Arabic-script text.
- Double-clicking a block zooms to fit that group.
- A tier change is a 120 ms cross-fade, or immediate when motion is instant.

#### 3.1.7 Hover and selection

- Hover (or first tap): after 300 ms a tooltip with the name and summary; the node's edges
  and neighbours are drawn with a heavier stroke. Hover never dims anything.
- Click selects a node, an edge or a group, rings it, and opens the `item` tab. The
  selection becomes the focus owner with the element and its direct neighbours in focus
  (section 5.7). A click on the background clears the selection.
- Selecting an element and clearing the selection pause automatic playback. Hovering does
  not (section 2.4.4).

#### 3.1.8 Flow overlay

How a step's endpoints and its edge are resolved is `format.md` section 5.11. An endpoint
whose node lies inside collapsed groups resolves to the outermost collapsed ancestor group,
which is the one on screen. What the reader sees:

| endpoints resolve to | drawing |
|---|---|
| two different visible elements | the packet travels between them on the resolved edge |
| the same element (a covering node or a collapsed group) | the step is drawn as work on that element, like a step with `at` |
| one visible element, the other off-view | the visible element gets its ring; nothing travels; the caption carries the chip «خارج هذا العرض» for the other end |
| nothing visible | nothing on the stage; the step appears in the caption and the steps list |

- **Reverse edge.** A step that travels an edge against its direction moves the packet from
  the edge's head to its tail, in the arrow style of the step.
- **Temporary connector.** When no edge joins the two elements, a long-dash connector with a
  question-mark glyph is drawn for as long as the beat is current.
- **During the move.** The packet is a pill with the kind glyph and the label cut to 18
  characters. It travels from `from` to `to`. All steps of a beat move at the same time.
  Nothing else moves: the rings are static and edges have no running dashes.
- **At rest** (paused, after a seek, or with instant motion). The edge is drawn active
  (heavier stroke), the packet is docked at the `to` end, `to` has the active ring in the
  yellow hue, and `from` has a thin sender ring. A step with `at` gives its node the active
  ring and a static gear badge.
- **Kind glyphs.** One glyph per kind, on the packet and in the caption: `request` arrow in
  a circle; `query` magnifier; `store` tray with a down arrow; `schedule` clock; `event`
  lightning; `response` hooked return arrow; `render` screen; `compute` gear; `decision`
  diamond. Arrow styles per kind are in `format.md` section 5.10.
- **Outcome marks** on the current step: `error` a cross badge on the receiving node (the
  `to` node, or the `at` node) and the edge in the red hue; `warn` an orange triangle badge;
  `wait` an hourglass badge; `retry` a counter-clockwise arrow badge, with the number only
  when the step has `attempt`; `skip` a dashed gray packet; `info` a letter i badge; `ok`
  no badge.
- **Visited.** A node or an edge is visited when a beat before the current one touched it.
  It keeps a pass count and the outcome of its last pass, drawn as a small mark: a check
  (`ok`, `info`, `warn`), a cross (`error`) or an hourglass (`wait`, `retry`), followed by
  `×N` when the count is above 1. Visited edges get a tint. A step with outcome `skip` marks
  nothing visited.
- **Failure point.** When the scenario has `failure`, the receiving node of the failure
  step carries a pin with a cross glyph and the words of `failure.point` (state `confirmed`)
  or `failure.suspected` (state `suspected`) at every position, including -1. The nodes and
  edges in `failure.affected` are hatched with diagonal lines.
- **Badges.** `Step.badge` values appear as a small label on the element and stay until a
  later step changes or clears them.
- **Participation.** While the focus owner is `step`, the elements that the scenario on
  screen never touches are out of focus (section 5.7).

#### 3.1.9 Legend and filters

The legend lists the node kinds, the statuses and the tags present in the view. Each entry
is a toggle button. While at least one entry is on, the focus owner `filter` keeps in focus
the nodes that match any active entry (section 5.7). There is no separate row of filter chips.
Opening the legend and switching an entry are reader actions that pause automatic playback
(section 2.4.4).

### 3.2 Sequence

- Participants are columns with sticky headers, the first at the left in both languages.
  Column order is defined in `format.md` section 6.2 and does not change with the scenario.
  Lifelines run down. Wide diagrams scroll horizontally under the sticky header.
- Each beat is one band of rows; the steps of a multi-step beat are joined by a bracket.
- A step with `from` and `to` is an arrow in the style of its kind (`format.md` section
  5.10) with its outcome glyph at the head. A step with `at` is a labelled box on the
  lifeline. An endpoint that is not a participant is a stub at the right edge with the chip
  «خارج هذا العرض».
- Frames are boxes around the rows from the frame's `from` step to its `to` step. The kind
  word (`loop`, `alt`, `opt`, `par` or `critical`, printed as written, left to right) and the
  frame `label` sit at the top-left corner of the box. A frame is drawn only when both of its
  bounding steps exist in the scenario on screen, and, when the frame names a `scenario`,
  only in that scenario.
- A step with `attempt` shows «المحاولة N» after its label. A step with outcome `skip` is a
  dashed gray arrow or box.
- `reveal: "progressive"` hides the rows after the current position. `reveal: "all"` shows
  them in `--text-2`. A pending prediction masks them in both cases (section 2.6.4).
- Clicking a row seeks to its beat and selects nothing. Clicking a participant header
  selects the entity.
- The current band is highlighted and, during the move, a dot travels along its arrow.
- No activation bars are drawn.

### 3.3 Timeline

- Lane headers sit at the left edge, at the origin of the time axis, in both languages. The
  axis is on top with its unit, tick labels in Latin digits, and the word «توضيحي» unless the
  view is `measured`.
- Spans are rounded bars with a minimum width of 8 px, an outcome glyph and, when section
  2.1.4 calls for it, a status badge. `after` draws dependency arrows. Overlapping spans in
  different lanes show concurrency; overlapping spans in one lane stack in sub-rows.
- Positions are moments (section 2.4.1). During the move the playhead slides to the next
  moment; spans whose interval contains the playhead are drawn active.
- Clicking a span selects it. Clicking the axis seeks to the nearest moment.
- Variant `chronology` draws dated events on one axis with cards; its positions are the
  events in written order.
- A timeline is drawn from explicit spans or events only.

### 3.4 Data

- Stage cards in a row from left to right, joined by arrows that carry the `op` label. The
  row scrolls horizontally and keeps the current stage centred.
- A view with explicit stages: positions are stages; clicking a card seeks to it and selects
  the stage. The `step` tab shows its value with change marks against the stage before it.
- A view bound to a flow: the cards are the snapshots of `DataView.channel`, or of every
  step that has a payload when no channel is named (`format.md` sections 5.9 and 6.4).
  Clicking a card seeks the flow cursor to that step's beat and selects nothing.
- Hovering or tapping a lineage entry highlights its source and target fields.

### 3.5 Algorithm

- Stage: the data structures, large and centred. The caption strip holds `Frame.text` and
  the event word of the frame (`event.*` of section 7). The `step` tab holds variables,
  counters, calculations and code (section 2.1.1). Inputs are in the scenario strip with
  Apply, Random and Reset (section 2.5.4).
- A view that runs a built-in `algo` titles its code panel «تطبيق مرجعي».
- While author tracer code is running, the stage keeps the earlier frames and shows a busy
  mark on the Apply button.

Structure renderers:

| `type` | drawing |
|---|---|
| `array` | cells with index labels under them; named pointers as labelled carets above; `range` marks the cells outside it with the `dim` state; a swap moves the two cells across each other |
| `bars` | bars with height proportional to value, the value printed inside or above |
| `matrix` | a grid with row and column labels; pointer cells get an outlined ring |
| `list` | boxes with arrows from `next`; pointers above |
| `tree` | a tidy layout from `root`, with `left` and `right` or `children` |
| `graph` | nodes and weighted edges on a layout that does not change between frames; distance labels beside nodes |
| `stack` | a vertical stack with a top marker |
| `queue` | a horizontal queue with front and back markers |
| `map` | key and value rows |
| `callstack` | frames growing upward, with arguments and return values |

Arrays, bars, queues and matrices run left to right in both languages.

| cell state | colour and second cue |
|---|---|
| `active` | yellow ring |
| `compare` | blue soft fill, two-arrow glyph |
| `swap` | orange soft fill, crossing-arrows glyph |
| `write` | purple soft fill, pencil glyph |
| `read` | cyan soft fill, eye glyph |
| `visited` | gray soft fill, check glyph |
| `frontier` | dashed ring |
| `sorted` | green solid fill, check glyph |
| `found` | green double ring |
| `pivot` | orange diamond marker |
| `min` | down caret |
| `dim` | `--surface-2` fill and `--text-3` text |
| `error` | red soft fill, cross glyph |

### 3.6 Simulation

#### 3.6.1 Stage and panels

A canvas fills the stage. Its backing store is the CSS size times
`min(devicePixelRatio, sqrt(4000000 / (width × height)))`. It is redrawn on resize, theme
change and language change. `world` is fitted inside the canvas with its aspect ratio kept
and is centred; without `world` one unit is one CSS pixel. Inputs and presets are in the
scenario strip, open by default. Readouts with units and strip plots are in the `step` tab.
The model's own code and what it may draw are defined in `format.md` section 6.11.

#### 3.6.2 Running

The loop, its fixed time step and its accumulator are specified in `engine.md` section 7.9.
What the reader sees:

- Speed multiplies simulated time, not frames, so the run has the same pace on every screen.
- When the device cannot keep up, the mark «أبطأ من الوقت الحقيقي» appears beside the time.
- The run pauses when the browser tab is hidden and when the view is not the current view.
- A simulation has no positions, so its run is not the automatic playback of section 2.4.4.
  The reader actions listed there leave the run as it is, except that leaving the view or
  hiding the browser tab pauses it by the rule above.
- Inputs are live (section 2.5.4): a valid edit applies at once and the run continues.
- A pointer action on the stage reaches the model (its `pointer` function, `format.md`
  section 6.11) and the run continues.
- Single step advances one `dt`. Reset restores the initial state for the current inputs.

#### 3.6.3 Failures

- The first exception in the model stops the loop and shows the error card of section 6 once.
- A readout that is not a finite number pauses the run with the message of `sim.diverged`.

#### 3.6.4 Assumptions

The caption strip of a simulation view holds one always-present line, «الافتراضات», with the
first assumption after it. Activating it expands the full list in the strip.

### 3.7 Chart

- SVG, left to right in both languages. Axes with ticks and labels in Latin digits, grid
  lines, and a legend with direct labels where they fit.
- Kinds: `line`, `bar`, `scatter`, `heatmap`, `function`.
- Each series has its hue and a second cue: markers cycle through circle, square, triangle,
  diamond and cross, and line dashes through solid, dashed, dotted and dash-dot.
- Hover or tap shows a crosshair and a tooltip. A point with `text` can be selected.
- A series with `fn` (in `line` and `function` charts) is sampled at 200 evenly spaced x
  values across `x.domain` (`format.md` section 6.7) and sampled again when an input
  changes. A sample that is not finite breaks the line.
- `heatmap` draws a labelled grid with a value scale and prints the value in a cell that is
  at least 28 px wide and 18 px tall.
- The basis badge and the source name show where the numbers come from.
- Inputs are in the scenario strip and apply live.

### 3.8 Compare

- Two to four panes side by side, each rendering its view in compact mode. Under 700 px see
  section 2.12.1.
- **One global position.** The PlaybackBar drives a position `g` from -1 to G - 1, where G
  is the largest number of positions among the panes. Each pane shows `min(g, its last
  position)`, and never less than its own minimum position. A pane that has reached its end
  shows its scenario outcome glyph and word in its header and waits.
- **Fork mark.** When two panes run the same flow, the first global position where their
  beats differ carries the fork mark on the scrubber with the label «هنا يفترق المساران».
- **Pane header.** Pane title with its hue bar, scenario title with outcome glyph, basis
  badge, and the values the pane fixes in `values`, read-only.
- **Pane footer.** The pane's own counter and, for an algorithm pane, its counters.
- **Pane caption.** Section 2.11.6.
- A pane has no scenario menu and no transport of its own. Inputs: section 2.5.4.
- **Aligned graphs.** With `align` on, graph panes share one layout of the union of their
  graphs. An element that only some panes have carries the glyph and word of `compare.only`
  in the pane hue. Selecting a shared entity selects it in every pane.
- **Overlay.** With exactly two graph panes a switch offers Side by side and Overlay. Overlay
  draws both graphs in one, with the marks of the changes Overlay (section 3.9), the first
  pane as before and the second as after. Overlay has no playback.
- Criteria and verdict are in the `doc` tab (section 2.1.3).

### 3.9 Changes

A mode switch offers Side by side, Overlay and Files.

- **Side by side.** A before pane and an after pane on one shared layout, so unchanged nodes
  sit in the same place. An added element is absent before and marked after; a removed one
  is marked before and absent after; ghost outlines keep the spacing. The pane headings are
  `ChangesView.labels`, or `diff.before` and `diff.after` of section 7. When both sides have
  flows, playback uses one global position with the rules of section 3.8, and each pane has
  its own caption.
- **Overlay.** One graph: added elements have a green dashed border and `+`; removed ones a
  red border, struck-through name and `−`; modified ones an orange border and `~`; unchanged
  ones are neutral. A three-state switch shows both, before only (added elements hidden,
  removed ones drawn plainly) or after only (removed elements hidden). Overlay has no
  playback.
- **Files.** The file list with a status glyph and added and removed counts per file, and a
  unified diff with old and new line numbers, hunk headers and the colouring of section
  2.3. Above the list, the line «M من N ملفات متغيّرة معروضة» from `rendered.diffs` scope
  (`format.md` section 13). A file flagged `withheld`, `untracked`, `binary` or `truncated`
  shows the matching word of section 7; a withheld file shows no lines. Selecting a node
  filters the list to its `files`; selecting a file highlights its nodes.
- Summary, Impact and Verify are in the `doc` tab (section 2.1.3).

### 3.10 Notes and custom

- A `notes` view renders its blocks (section 2.10) in a readable column at most 72
  characters wide.
- A `custom` view shows the element tree that its code returns. The engine builds the DOM
  from that tree; author code never touches the page. Inputs are in the scenario strip.

### 3.11 Author code

Author code exists only behind `AlgorithmView.tracer`, `SimulationView.model` and
`CustomView.code`. What an author may write is `format.md` section 6.11. How it runs (one
Worker, its messages, budgets and validation) is `engine.md` section 7. It cannot reach
`window.VX`, the page or the document. What the reader sees when it fails is section 6.

## 4. Layout self-check

`VX.selfCheck()` inspects the rendered current view and returns an array of findings, each
`{ type: string; view: Id; ids: string[]; note: string }`. `ids` names the elements involved.

| `type` | raised when |
|---|---|
| `overlap` | the boxes of two nodes intersect by more than 2 px on both axes |
| `clipped` | a text is wider or taller than its box, and the box has no ellipsis or clamp rule |
| `offstage` | after Fit, content lies outside the stage |
| `tiny` | a text has a computed font size under 11 px (13 px when it contains Arabic-script characters), or its font size multiplied by the view's first-view scale (section 3.1.5) is under 10 px (11 px for Arabic-script text) |
| `empty` | the view has zero size or no content |
| `edge-through-node` | an edge crosses a card or group title other than its endpoints and a clear route exists within the routing budget |
| `label-collision` | two edge label plates overlap |
| `direction` | an element that shows document text has a computed `direction` different from the one section 5.5.1 assigns to its string; or a code, JSON, log, diff or formula element computes `rtl` |

Graph routing tries local adjustments followed by up to four detours around the first
remaining obstruction. If none clears the drawing, the self-check omits that crossing.
Card overlap, clipping and text readability are checked independently. A graph that needs
panning at a readable size follows section 3.1.5. Authors get an estimate of this risk
through warning W222 (`format.md` section 11).

The CLI `check` command runs the self-check on every view, in the first-view state and with
every group expanded (`overview.md` section 7.5).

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

Sizes: 12, 13, 14, 16, 20, 28 px.

| text | Latin | Arabic script |
|---|---|---|
| node name | 14 px, weight 600 | 15 px, weight 600 |
| node `sub`, edge label | 12 px | 13 px |
| inspector and caption body | 14 px, line height 1.65 | 15 px, line height 1.85 |
| small chrome labels | 12 px, 13 px | 13 px, 14 px |
| headings | 16 px and 20 px | 16 px and 20 px |

- The Arabic column applies to every element whose language is Arabic (`:lang(ar)`).
- Numbers use Latin digits in both languages, and tabular figures in tables, counters and
  readouts.
- Arabic text is never letter-spaced. `*italic*` in Arabic-script text renders upright at
  weight 600.
- Font stacks and the embedded font are defined in `overview.md` section 9.

### 5.4 Motion

- Durations: 120 ms (hover, press, zoom-tier cross-fade), 200 ms (panel, tab), 400 ms
  (layout change). The duration of a playback position is the formula of section 2.4.2.
- Easing: ease-out for entrances, ease-in-out for travel.
- Nothing loops. The packet is the only element that moves for a step of a flow. The
  playhead is the only element that moves for a moment of a timeline.
- The motion mode is `instant` or `full`. Where it comes from at load (the URL hash, the
  stored preference, the reduced-motion setting of the operating system) is section 2.9.4.
- With instant motion every duration above is 0 and the same end state is shown.

### 5.5 Direction and mixed Arabic and English text

The meaning of a bare string and of the `ar` and `en` keys is `format.md` section 1.2. This
section is how text is drawn.

#### 5.5.1 Direction of a string

1. `<html lang dir>` follows the interface language. Chrome rows mirror through logical CSS
   properties.
2. Direction is never taken from the first strong character. Text from the `ar` key is
   right-to-left. Text from the `en` key is left-to-right. A bare string is right-to-left
   when it contains at least one Arabic-script character, otherwise left-to-right.
   Arabic-script characters are U+0600 to U+06FF, U+0750 to U+077F, U+08A0 to U+08FF,
   U+FB50 to U+FDFF and U+FE70 to U+FEFF. A string shown as a fallback for a missing
   language keeps the direction of its own key.
3. `dir="auto"` is used only on fields the reader types into.
4. A block of `Text` (paragraph, list item, callout body, caption text) is a block element
   with the `dir` attribute of rule 2.
5. Every `Label` (node name, `sub`, chip, tab, edge label, packet, table header, title) is a
   `<bdi>` element with the `dir` attribute of rule 2, inside a block that keeps the interface
   direction. Alignment and the side of the ellipsis therefore follow the interface language,
   and the label's own characters follow its own direction.
6. Every isolate is an element that carries the `dir` attribute. Isolation by CSS alone is
   not used.
7. A value substituted by a template is inserted as a text node inside its own `<bdi>` with
   the direction of rule 2 applied to the value.
8. Backticks: in `Text` a code span is `<code dir="ltr">`; in a `Label` a backtick span is a
   left-to-right isolate with no code styling.

#### 5.5.2 Technical tokens in right-to-left text

In every right-to-left `Text` or `Label`, outside code spans, the engine wraps each technical
run in `<bdi dir="ltr">`. The rule, applied to each piece of text between arrow icons
(section 5.5.3):

1. Cut the text into stretches: maximal runs of characters that are not Arabic-script.
2. Inside a stretch, pair the brackets `()`, `[]` and `{}` with a stack. Remove every
   unpaired bracket from consideration and cut the stretch at it.
3. In each resulting piece, an anchor is a letter or a digit (Unicode `L` or `N`). A piece
   without an anchor gives no run. Otherwise the run spans from the first anchor to the last
   anchor of the piece, including everything between them (spaces, punctuation, operators).
4. Extend the start backward over adjacent characters from the prefix set below, but keep only
   the longest extension whose first character stands at the start of
   the text, directly after an arrow icon, or after white space, a quotation mark or an
   opening bracket.
5. Extend the end forward over adjacent characters from the suffix set below.
6. While a bracket inside the run has its partner outside the run, extend the run to include
   the partner.
7. Everything outside the runs stays in the surrounding right-to-left text. A full stop,
   comma, colon, question mark or exclamation mark after the last anchor is therefore
   outside the run and ends the sentence on the left.

```
prefix set:  . / \ - + $ @ # * ~ _ < ^ ( [ {
suffix set:  % + * / \ _ > $ = & | ^ ~ @ # × ° ( ) [ ] { }
```

Examples of runs: `login()`, `/api/orders`, `--deep`, `.env`, `C++`, `-5`, `250 ms`,
`200 OK`, `45%`, `v2.1.0`, `12–20`, `2 + 3 = 5`, `path/with.dots (v2.1)`, `(AuthService)`.

#### 5.5.3 Arrows and composed values

- The engine never prints an arrow character. Between `from` and `to` chips, in "depends on"
  rows and in breadcrumbs it draws an SVG arrow icon that points toward the inline end and
  flips with the direction.
- In right-to-left `Text` and `Label`, the arrows `→`, `->` and `=>` are replaced by the same
  icon, unless the nearest letter before the arrow and the nearest letter after it are both
  non-Arabic letters. In that case the arrow stays as text inside the surrounding technical
  run.
- Every value the engine composes is one left-to-right isolate: a counter (`3 / 12`), a line
  range (`12–20`), `file:line`, a path, a speed (`1.5×`), a zoom (`80%`), a time, a readout
  with its unit, a version, a hop count, a key name.
- A sentence the engine composes is written in words around such isolates, for example
  «الخطوة 3 من 12» with `3` and `12` as two isolates.

#### 5.5.4 Sizes that hold both languages

A bilingual label occupies the box of the larger of its two strings, so the language toggle
changes text and `dir` only and nothing moves (principle 2). The measurement technique is
`engine.md` section 10.3. The string of the inactive language is hidden from assistive
technology.

#### 5.5.5 Data, code and log rows

- The JSON viewer, the code viewer, `log` and `trace` blocks, diff lines, formulas, `tokens`
  chips, `vector` strips, `matrix` grids and calculation rows are left-to-right blocks in
  both languages.
- In a JSON row each key and each string value is its own isolate, and every quotation mark,
  colon, comma and bracket is a separate element outside the isolates. A key or a string
  value takes the direction of rule 2 of section 5.5.1 (never `auto`), and the technical-run
  rule of section 5.5.2 applies inside a right-to-left value.
- The same holds for each `tokens` chip and each `table` cell: one isolate per value.
- In code, each comment token and each string token is one left-to-right isolate (the
  comment marker or the quotation marks are part of it), so Arabic words inside read right
  to left without moving the code around them.
- Each `log` line and each diff line is one left-to-right isolate.

#### 5.5.6 Invisible and direction-control characters

In the code viewer, diff lines, `log` and `trace` blocks and the JSON viewer, these
characters are drawn as a visible token such as `‹U+202E›`, in `--text-3` with a tooltip
that names the character: U+202A to U+202E, U+2066 to U+2069, U+200B to U+200F, U+2060,
U+00AD, U+FEFF when it is not the first character of the file, and U+E0000 to U+E007F. The
characters themselves are not emitted, so they cannot reorder the line. Which of these
characters are allowed in `Text` and `Label` is `format.md` section 10.10.

#### 5.5.7 What never mirrors

Stage geometry, the PlaybackBar and scrubber, time axes and lane headers, sequence columns,
array and matrix order, charts, the side of the inspector, the kind bar on a node (left) and
the loop of a self-edge (right) are the same in both languages. Arabic text is never cut in
the middle of a word (section 3.1.1).

#### 5.5.8 Fixture list

The headless check renders the fixtures below in Chrome and asserts the visual order: it
locates each listed fragment with a DOM `Range` (or the icon element), sorts the rectangles
by their left edge and compares the order. It also asserts the computed `direction` of the
element and, for label fixtures, the side the label is aligned to. Fragments are listed in
file order; the first fragment is the leftmost on screen. `(icon)` is the arrow icon of
section 5.5.3. The column "runs" lists the left-to-right runs that section 5.5.2 must
produce, which a unit test can assert without a browser.

| id | rendered as | text | runs | direction | visual order, left to right |
|---|---|---|---|---|---|
| `bidi-01` | `Text`, key `ar` | `API Gateway يستقبل الطلب.` | `API Gateway` | rtl | `.`, `الطلب`, `يستقبل`, `API`, `Gateway` |
| `bidi-02` | `Text`, bare string | `POST /orders يرسل الطلب` | `POST /orders` | rtl | `الطلب`, `يرسل`, `POST`, `/orders` |
| `bidi-03` | `Text`, key `ar` | `الدالة تستدعي login() ثم ترجع النتيجة` | `login()` | rtl | `ثم`, `login`, `()`, `تستدعي` |
| `bidi-04` | `Text`, key `ar` | `نرسل الطلب إلى /api/orders.` | `/api/orders` | rtl | `.`, `/api`, `orders`, `إلى` |
| `bidi-05` | `Text`, key `ar` | `استخدم --deep للتفاصيل` | `--deep` | rtl | `للتفاصيل`, `--`, `deep`, `استخدم` |
| `bidi-06` | `Text`, key `ar` | `الملف .env ولغة C++ هنا` | `.env`, `C++` | rtl | `هنا`, `C`, `++`, `ولغة`, `.env`, `الملف` |
| `bidi-07` | `Text`, key `ar` | `القيمة -5 درجة` | `-5` | rtl | `درجة`, `-`, `5`, `القيمة` |
| `bidi-08` | `Text`, key `ar` | `الانتظار 250 ms قبل إعادة المحاولة` | `250 ms` | rtl | `قبل`, `250`, `ms`, `الانتظار` |
| `bidi-09` | `Text`, key `ar` | `يرجع 200 OK أو 404 Not Found` | `200 OK`, `404 Not Found` | rtl | `404`, `Not`, `Found`, `أو`, `200`, `OK`, `يرجع` |
| `bidi-10` | `Text`, key `ar` | `العميل → الخادم` | none | rtl | `الخادم`, (icon), `العميل` |
| `bidi-11` | `Text`, key `ar` | `الطلب يمر من Client -> API ثم يرجع` | `Client -> API` | rtl | `ثم`, `Client`, `->`, `API`, `من` |
| `bidi-12` | `Text`, key `ar` | `المستخدم → API → قاعدة البيانات` | `API` | rtl | `قاعدة`, (icon), `API`, (icon), `المستخدم` |
| `bidi-13` | `Text`, key `ar` | `التعقيد هو O(n log n)` | `O(n log n)` | rtl | `O`, `(n`, `log`, `n)`, `هو` |
| `bidi-14` | `Text`, key `ar` | `خدمة المصادقة (AuthService) تتحقق` | `(AuthService)` | rtl | `تتحقق`, `(`, `AuthService`, `)`, `المصادقة` |
| `bidi-15` | `Text`, key `ar` | `نسبة 45% في الإصدار v2.1.0` | `45%`, `v2.1.0` | rtl | `v2.1.0`, `في`, `45`, `%`, `نسبة` |
| `bidi-16` | `Text`, key `ar` | `الأسطر 12–20 من الملف` | `12–20` | rtl | `من`, `12`, `20`, `الأسطر` |
| `bidi-17` | `Text`, key `ar` | `المسار path/with.dots (v2.1) جاهز` | `path/with.dots (v2.1)` | rtl | `جاهز`, `path`, `dots`, `(v2.1)`, `المسار` |
| `bidi-18` | `Text`, key `ar` | `يتحقق من الحقل user.email.` | `user.email` | rtl | `.`, `user`, `email`, `الحقل` |
| `bidi-19` | `Text`, key `ar` | `ثم (انظر POST) بعدها` | `POST` | rtl | `بعدها`, `)`, `POST`, `انظر`, `(`, `ثم` |
| `bidi-20` | `Text`, key `ar` | `خدمة-API جاهزة` | `API` | rtl | `جاهزة`, `API`, `-`, `خدمة` |
| `bidi-21` | `Text`, key `en` | `The gateway forwards the request.` | none | ltr | `The`, `gateway`, `request`, `.` |
| `bidi-22` | `Text`, key `ar` | `'AuthService' يتحقق من التوكن.` (the quoted word is a code span) | `AuthService` (code span) | rtl | `.`, `التوكن`, `يتحقق`, `AuthService` |
| `bidi-23` | `Text`, key `ar` | `الناتج 2 + 3 = 5 دائماً` | `2 + 3 = 5` | rtl | `دائماً`, `2`, `3`, `5`, `الناتج` |
| `bidi-24` | `Text`, key `ar` | `الزمن 00:03.2 s تقريباً` | `00:03.2 s` | rtl | `تقريباً`, `00:03.2`, `s`, `الزمن` |
| `bidi-30` | `Label`, bare string, Arabic interface | `AuthService` | none | rtl, aligned right | `AuthService` |
| `bidi-31` | `Label`, key `ar`, Arabic interface | `خدمة المصادقة` | none | rtl, aligned right | `المصادقة`, `خدمة` |
| `bidi-32` | `Label`, bare string, Arabic interface | `يرجع 201 Created` | `201 Created` | rtl, aligned right | `201`, `Created`, `يرجع` |
| `bidi-33` | `Label`, bare string, English interface | `خدمة المصادقة` | none | ltr, aligned left | `المصادقة`, `خدمة` |
| `bidi-34` | `Label`, bare string, Arabic interface | `a[mid] == target` | none | rtl, aligned right | `a`, `[mid]`, `==`, `target` |
| `bidi-40` | endpoint chips, Arabic interface | `from` `Client`, `to` `API` | none | rtl | `API`, (icon), `Client` |
| `bidi-41` | engine sentence, Arabic interface | `الخطوة 3 من 12` | `3`, `12` | rtl | `12`, `من`, `3`, `الخطوة` |
| `bidi-42` | engine sentence, Arabic interface | `3 / 12` | `3 / 12` | rtl | `3`, `/`, `12` |
| `bidi-43` | engine sentence, Arabic interface | `السرعة 1.5×` | `1.5×` | rtl | `1.5`, `×`, `السرعة` |
| `bidi-44` | engine sentence, Arabic interface | `الأسطر 12–20 من src/auth/login.ts` | `12–20`, `src/auth/login.ts` | rtl | `src`, `login.ts`, `من`, `12`, `20`, `الأسطر` |
| `bidi-45` | engine sentence, Arabic interface | `متوقف · Space يكمل` | `Space` | rtl | `يكمل`, `Space`, `متوقف` |
| `bidi-46` | engine sentence, Arabic interface | `التكبير 80%` | `80%` | rtl | `80`, `%`, `التكبير` |
| `bidi-50` | JSON viewer row | `"السعر": 250` | none | ltr | `السعر`, `:`, `250` |
| `bidi-51` | JSON viewer row | `["أحمد", "سارة"]` | none | ltr | `[`, `أحمد`, `,`, `سارة`, `]` |
| `bidi-52` | JSON viewer row | `{"الاسم": "سارة", "العمر": 30}` | none | ltr | `الاسم`, `سارة`, `العمر`, `30` |
| `bidi-53` | JSON viewer row | `"msg": "تم إنشاء order_123 بنجاح"` | none | ltr | `msg`, `بنجاح`, `order_123`, `تم` |
| `bidi-54` | code line | `total = 3; // عدد الطلبات` | none | ltr | `total`, `3`, `//`, `الطلبات`, `عدد` |
| `bidi-55` | code line | `name = "محمد", age = 30` | none | ltr | `name`, `محمد`, `age`, `30` |
| `bidi-56` | `tokens` chips | `مرحبا`, `world`, `!` | none | ltr | `مرحبا`, `world`, `!` |

### 5.6 Accessibility

- All controls are real buttons, inputs and selects with visible focus and an accessible
  name in the current language. Toggle chips expose `aria-pressed`.
- Nodes are focusable in the Tab order of section 2.8.
- The caption strip is the live region (section 2.11.6).
- The stage has a text alternative: the steps list (section 2.1.5) and the `item` tab carry
  everything the animation shows.
- Touch target sizes are in section 2.12.2.
- The page works at 200% browser zoom.
- Body text reaches 7:1 on `--bg`; secondary text 4.5:1.

### 5.7 Emphasis and dimming

One style means "out of focus": 40% opacity. It is applied once and never multiplied.
Exactly one owner decides what is in focus, the first of this list that is active:

| order | owner | active when | in focus |
|---|---|---|---|
| 1 | `tour` | guided mode is on and the stop has `focus` | the elements in `focus` |
| 2 | `selection` | an element is selected | the selected element and its direct neighbours, or the reachable set after a "depends on" action (section 2.1.2) |
| 3 | `step` | the view's cursor is on a position of 0 or later | every element the scenario on screen touches, plus `Step.focus` of the current beat |
| 4 | `filter` | at least one legend entry is on | the nodes that match an active entry |

- The active element of the current step, the selected element and the tour focus are never
  out of focus.
- While an owner is active, the focus chip at the top inline-end corner of the stage names
  it, for example «التركيز: الخطوة 4» (owner words in section 7), and has a clear button.
  Clearing the `tour` owner removes the spotlight until the next stop; clearing `selection`
  clears the selection; clearing `step` shows every element at full strength until the
  position changes; clearing `filter` turns every legend entry off. Pressing the clear
  button is a reader action outside the transport and pauses automatic playback
  (section 2.4.4).
- `emphasis: "muted"` is not dimming (section 3.1.1).

Each visual channel carries one kind of information:

| channel | encodes |
|---|---|
| border style and hue | node kind; added, removed, modified in a changes view |
| glyph | status, outcome, step kind, change mark |
| opacity | out of focus, and nothing else |
| ring | selection (focus-coloured ring) and activity (yellow ring) |
| hatch | the affected path of a failure |
| dash pattern of an edge | edge kind; long dashes for the temporary connector |

### 5.8 Overload guards

| what | limit | behaviour beyond it |
|---|---|---|
| scrubber | 60 positions | contiguous outcome segments, one per run of positions with the same outcome, in place of ticks |
| steps list and frame list | 200 rows | windowed: fixed row height, only the current row and 40 rows on each side are in the DOM |
| positions per scenario | 300 | `check` warns (`overview.md` section 7.5) |
| node `rows` | 12 | «+N أخرى» |
| JSON string | 2000 characters | starts collapsed |
| JSON depth | 3 levels | deeper nodes start collapsed |
| JSON array | 50 items | "show more" row |
| code line | 1000 characters | the excerpt is not coloured |
| packet label | 18 characters | cut with an ellipsis; the caption has the full label |
| tour | 15 stops | section 2.6.5 |
| live region | | announces only by the rule of section 2.11.6 |

A seek renders the final state synchronously. The validation warnings about document size
(nodes per view, steps per scenario) are in `format.md` section 11.2.

## 6. Error states

| situation | what the reader sees |
|---|---|
| scripts did not run (the file was modified, or opened in a restricted preview) | the static line that the page template carries and the engine removes on start (`overview.md` section 6) |
| the embedded document is invalid | a full-page panel headed by `error.document`, listing each finding with its code and JSON path; nothing else is rendered |
| a view throws while rendering | an error card inside the stage with `error.view`, the view id and the message; other views keep working; the error is added to `VX.errors` |
| the Worker cannot start | every view that needs author code shows the error card with `error.worker`; built-in views are unaffected; the error is added to `VX.errors` |
| author code exceeds a budget, throws, or returns something invalid | the view's error card with `error.budget` or the message; the Worker is restarted for the next request (`engine.md` section 7.5) |
| a simulation model diverges | section 3.6.3 |
| a template fails at run time | the placeholder of `template.failed` in place of the value (section 2.11.4) |
| a formula could not be converted | section 2.10.1, `formula` |
| a source file was not found | the code panel shows `origin.missing` in place of an excerpt |
| a link fails the link rules | plain text (section 2.10.2) |
| a capability is missing (PNG export, fullscreen, clipboard) | the control is not rendered |
| a view or a search has nothing to show | `empty.view` or `empty.search` |

Error cards and panels are built from text nodes only.

## 7. Interface wording

Every label that the interface itself shows is in the tables below, in Arabic and English.
Words that come from the document (titles, labels, texts) are not interface wording.

- The Arabic column is the default-language text: plain, clear, Saudi-friendly professional
  Arabic. Technical terms stay in English inside it (`Space`, `commit`, `PNG`, `SVG`).
- Transport controls are named with nouns. Calls to action are imperatives.
- `{name}` is a placeholder. The engine fills it with a left-to-right isolate when the value
  is a number, an id, a path or a key name, and by the rules of section 5.5.1 otherwise.
- "max" is the largest number of characters either language's string may have, counted with
  the placeholders as written. A change to a string must stay within it.
- A button that shows only an icon uses its string as accessible name and tooltip.
- A key is cited in this file as, for example, `origin.inline`.
- The static line shown when scripts did not run belongs to the page template
  (`overview.md` section 6).

**Levels and tabs**

| key | Arabic | English | max |
|---|---|---|---|
| `level.1` | الصورة الكبيرة | Big picture | 16 |
| `level.2` | المكوّنات | Components | 16 |
| `level.3` | المسار | Flow | 16 |
| `level.4` | الداخل | Internals | 16 |
| `level.5` | متقدّم | Advanced | 16 |
| `tab.step` | الآن | Now | 12 |
| `tab.item` | العنصر | Item | 12 |
| `tab.doc` | نظرة عامة | Overview | 12 |

**TopBar, ViewBar and stage tools**

| key | Arabic | English | max |
|---|---|---|---|
| `top.search` | بحث | Search | 16 |
| `top.tour` | جولة مع شرح | Guided tour | 16 |
| `top.lang` | English | العربية | 12 |
| `top.more` | خيارات أكثر | More options | 16 |
| `top.theme` | المظهر | Theme | 12 |
| `theme.auto` | تلقائي | Auto | 12 |
| `theme.light` | فاتح | Light | 12 |
| `theme.dark` | داكن | Dark | 12 |
| `top.fullscreen` | ملء الشاشة | Full screen | 16 |
| `top.help` | مساعدة | Help | 12 |
| `top.export` | تصدير | Export | 12 |
| `top.inspector` | اللوحة الجانبية | Side panel | 16 |
| `viewbar.all.code` | كل شي هنا مؤكَّد من الكود | Everything here is verified in the code | 48 |
| `viewbar.all` | كل شي هنا: {basis} | Everything here: {basis} | 48 |
| `viewbar.except` | ما عدا المعلَّم: {n} | except the marked: {n} | 32 |
| `tool.fit` | ملاءمة | Fit | 12 |
| `tool.zoomin` | تكبير | Zoom in | 12 |
| `tool.zoomout` | تصغير | Zoom out | 12 |
| `legend` | مفتاح الرموز | Legend | 16 |
| `focus.chip` | التركيز: {owner} | Focus: {owner} | 32 |
| `focus.tour` | الجولة | the tour | 20 |
| `focus.selection` | العنصر المحدَّد | the selection | 20 |
| `focus.step` | الخطوة {n} | step {n} | 20 |
| `focus.filter` | الفلتر | the filter | 20 |
| `focus.clear` | إلغاء التركيز | Clear focus | 20 |

**Status words**

| key | Arabic | English | max |
|---|---|---|---|
| `status.verified` | مؤكَّد | Verified | 24 |
| `status.inferred` | استنتاج | Inferred | 24 |
| `status.illustrative` | مثال توضيحي | Illustrative | 24 |
| `status.conceptual` | فكرة عامة | Conceptual | 24 |
| `status.proposed` | مقترح | Proposed | 24 |
| `status.hypothetical` | ماذا لو | What-if | 24 |
| `status.measured` | قياس فعلي | Measured | 24 |
| `status.assumed` | افتراض ما تحققنا منه | Assumed, not checked | 24 |
| `status.unknown` | غير معروف | Unknown | 24 |
| `status.missing` | ناقص | Missing | 24 |
| `status.checked` | فحصه المولِّد | Renderer-checked | 24 |

**Basis words**

| key | Arabic | English | max |
|---|---|---|---|
| `basis.illustrative` | مثال توضيحي | Illustrative | 24 |
| `basis.code-derived` | من الكود | From the code | 24 |
| `basis.runtime` | تشغيل فعلي | Live run | 24 |
| `basis.recorded` | تشغيل مسجَّل | Recorded run | 24 |
| `basis.hypothetical` | ماذا لو | What-if | 24 |
| `basis.conceptual` | فكرة عامة | Conceptual | 24 |
| `basis.proposed` | مقترح | Proposed | 24 |

**Outcomes**

| key | Arabic | English | max |
|---|---|---|---|
| `outcome.ok` | تم | OK | 16 |
| `outcome.error` | خطأ | Error | 16 |
| `outcome.warn` | تنبيه | Warning | 16 |
| `outcome.wait` | انتظار | Waiting | 16 |
| `outcome.retry` | إعادة محاولة | Retry | 16 |
| `outcome.skip` | تخطّي | Skipped | 16 |
| `outcome.info` | معلومة | Info | 16 |
| `scenario.success` | نجاح | Success | 16 |
| `scenario.failure` | فشل | Failure | 16 |
| `scenario.partial` | نجاح جزئي | Partial | 16 |
| `scenario.neutral` | محايد | Neutral | 16 |

**Playback bar**

| key | Arabic | English | max |
|---|---|---|---|
| `play.restart` | إعادة من البداية | Restart | 20 |
| `play.prev` | السابق | Previous | 20 |
| `play.play` | تشغيل | Play | 20 |
| `play.pause` | إيقاف مؤقت | Pause | 20 |
| `play.next` | التالي | Next | 20 |
| `play.replay` | إعادة التشغيل | Replay | 20 |
| `play.speed` | السرعة | Speed | 20 |
| `play.predict` | خمّن قبل | Predict first | 20 |
| `play.steps` | قائمة الخطوات | Steps list | 20 |
| `play.options` | خيارات التشغيل | Playback options | 20 |
| `sim.step` | خطوة واحدة | Single step | 20 |
| `sim.reset` | إعادة ضبط | Reset | 20 |
| `sim.slow` | أبطأ من الوقت الحقيقي | Slower than real time | 28 |
| `sim.diverged` | توقّف النموذج: قيمة غير منتهية | Model stopped: a value is not finite | 40 |
| `sim.assumptions` | الافتراضات | Assumptions | 16 |

**Caption strip**

| key | Arabic | English | max |
|---|---|---|---|
| `counter.step` | الخطوة {i} من {n} | Step {i} of {n} | 24 |
| `counter.stage` | المرحلة {i} من {n} | Stage {i} of {n} | 24 |
| `counter.moment` | اللحظة {i} من {n} | Moment {i} of {n} | 24 |
| `caption.invite` | اضغط تشغيل وتابع: {title} | Press play and follow: {title} | 40 |
| `caption.more` | المزيد | More | 12 |
| `caption.less` | أقل | Less | 12 |
| `caption.paused` | متوقف · Space يكمل | Paused · Space resumes | 28 |
| `caption.fork` | المسار يتغيّر بعد الخطوة {k} | The path changes after step {k} | 40 |
| `caption.fork.start` | المسار يختلف من أول خطوة | The path differs from the first step | 40 |
| `caption.outside` | خارج هذا العرض | Outside this view | 24 |
| `caption.attempt` | المحاولة {n} | Attempt {n} | 16 |
| `stepslist.off` | ما تنفّذ مع هذي المدخلات | Not run with these inputs | 32 |
| `caption.end` | انتهى المسار: {outcome} | Path finished: {outcome} | 40 |
| `recap.failure` | جرّب مسار الفشل | Try the failure path | 24 |
| `recap.inputs` | غيّر المدخلات | Change the inputs | 24 |
| `recap.again` | أعد | Replay | 12 |
| `template.failed` | تعذّر حساب القيمة | Value could not be computed | 32 |

**Scenario strip and inputs**

| key | Arabic | English | max |
|---|---|---|---|
| `why.auto` | السيناريو: {title}، لأن {because} | Scenario: {title}, because {because} | 48 |
| `why.auto.plain` | السيناريو: {title} | Scenario: {title} | 32 |
| `why.manual` | اختيارك أنت. بهذي المدخلات القواعد تختار: {title} | Picked by hand. With these inputs the rules choose: {title} | 64 |
| `why.follow` | اتبع المدخلات | Follow inputs | 20 |
| `why.fixed` | سيناريو ثابت في هذا العرض | Fixed scenario in this view | 32 |
| `strip.failure` | انتقل لنقطة الفشل | Jump to failure | 24 |
| `strip.compare` | قارن مع… | Compare with… | 16 |
| `strip.diverge` | هنا يفترق المساران | Paths diverge here | 24 |
| `strip.close` | إغلاق المقارنة | Close comparison | 20 |
| `inputs.open` | غيّر المدخلات ({n}) | Change inputs ({n}) | 24 |
| `inputs.apply` | طبّق | Apply | 12 |
| `inputs.random` | عشوائي | Random | 12 |
| `inputs.reset` | إعادة ضبط | Reset | 12 |
| `inputs.resetone` | رجّع الافتراضي | Back to default | 20 |
| `input.invalid` | قيمة غير صالحة | Invalid value | 24 |
| `input.down` | متوقف | Down | 12 |
| `failure.point` | نقطة الفشل | Failure point | 24 |
| `failure.suspected` | نقطة فشل محتملة | Suspected failure point | 24 |

**Inspector**

| key | Arabic | English | max |
|---|---|---|---|
| `item.empty` | اختر أي مكوّن | Pick any component | 24 |
| `item.details` | تفاصيل | Details | 12 |
| `item.open` | افتح من الداخل | Open inside | 20 |
| `item.what` | وش هو | What it is | 20 |
| `item.does` | وش يسوّي | What it does | 20 |
| `item.why` | ليش موجود | Why it exists | 20 |
| `item.receives` | يستقبل | Receives | 20 |
| `item.produces` | ينتج | Produces | 20 |
| `item.depends` | يعتمد على | Depends on | 20 |
| `item.usedby` | يستخدمه | Used by | 20 |
| `item.alldeps` | كل اللي يعتمد عليه | Everything this depends on | 32 |
| `item.allusers` | كل اللي يعتمد على هذا | Everything that depends on this | 32 |
| `item.reach` | وصول بنيوي، استنتاج | Structural reachability, inferred | 40 |
| `item.state` | حالته الآن | State now | 20 |
| `item.controls` | مفاتيح التجربة | What-if controls | 20 |
| `item.elsewhere` | يظهر أيضاً في | Also appears in | 20 |
| `item.absent` | مو ظاهر هنا · موجود في: {views} | Not shown here · found in: {views} | 40 |
| `item.internals` | الداخل | Internals | 16 |
| `item.advanced` | متقدّم | Advanced | 16 |
| `item.code` | وين في الكود | Where in the code | 20 |
| `item.more` | +{n} أخرى | +{n} more | 12 |
| `item.members` | {n} عناصر | {n} items | 12 |
| `data.base` | مقارنة مع الخطوة {n}: {label} | Compared with step {n}: {label} | 48 |
| `data.changes` | إظهار التغييرات | Show changes | 20 |
| `data.plain` | بدون تعليم | Plain | 20 |
| `data.types` | الأنواع | Types | 12 |
| `data.showmore` | عرض المزيد | Show more | 16 |
| `mark.added` | مضاف | Added | 12 |
| `mark.removed` | محذوف | Removed | 12 |
| `mark.modified` | معدَّل | Modified | 12 |
| `mark.transformed` | محوَّل | Transformed | 12 |
| `mark.rejected` | مرفوض | Rejected | 12 |
| `mark.masked` | محجوب | Masked | 12 |
| `code.copy` | نسخ المسار | Copy path | 16 |
| `code.copied` | تم النسخ | Copied | 16 |
| `code.expand` | عرض كل الأسطر | Show all lines | 20 |
| `origin.disk.commit` | مقروء من الملف عند commit {sha} | Read from disk at commit {sha} | 40 |
| `origin.disk` | مقروء من الملف | Read from disk | 40 |
| `origin.inline` | مقطع كتبه المؤلف | Inline snippet written by the author | 40 |
| `origin.snapshot` | نسخة مضمَّنة، ما أُعيدت قراءتها | Embedded snapshot, not re-read | 40 |
| `origin.cite` | مرجع خارجي | Citation | 40 |
| `origin.reference` | تطبيق مرجعي | Reference implementation | 40 |
| `origin.missing` | الملف غير موجود | File not found | 40 |
| `origin.approx` | تلوين تقريبي | Approximate colouring | 40 |

**Overview tab and start card**

| key | Arabic | English | max |
|---|---|---|---|
| `start.title` | ابدأ من هنا | Start here | 20 |
| `frame.what` | وش هو | What it is | 20 |
| `frame.does` | وش يسوّي | What it does | 20 |
| `frame.solves` | وش يحل | What it solves | 20 |
| `frame.why` | ليش يهم | Why it matters | 20 |
| `frame.fits` | وين مكانه | Where it fits | 20 |
| `analogy.limits` | وين يوقف التشبيه | Where the analogy stops | 24 |
| `start.play` | شغّل: {title} | Play: {title} | 40 |
| `start.tour` | جولة مع شرح ({n}) | Guided tour ({n}) | 24 |
| `start.pick` | اختر أي مكوّن | Pick any component | 24 |
| `doc.objectives` | الأهداف | Objectives | 24 |
| `doc.caveats` | تنبيهات | Caveats | 24 |
| `doc.evidence` | ملخّص الأدلة | Evidence summary | 24 |
| `doc.glossary` | المصطلحات | Glossary | 24 |
| `doc.embedded` | المحتوى المضمَّن | Embedded content | 24 |
| `doc.facts` | عن المستند | About this document | 24 |
| `compare.criteria` | المعايير | Criteria | 24 |
| `compare.verdict` | الخلاصة | Verdict | 24 |
| `compare.when` | اختر هذا إذا | Choose this when | 24 |
| `compare.best` | الأفضل | Best | 12 |
| `compare.only` | هنا فقط | Only here | 12 |
| `changes.summary` | الملخّص | Summary | 24 |
| `changes.impact` | الأثر | Impact | 24 |
| `changes.verify` | التحقق | Verify | 24 |

**Guided mode, predictions and blocks**

| key | Arabic | English | max |
|---|---|---|---|
| `tour.next` | التالي | Next | 16 |
| `tour.prev` | السابق | Previous | 16 |
| `tour.exit` | خروج | Exit | 16 |
| `tour.reveal` | اكشف الجواب | Reveal the answer | 20 |
| `tour.resume` | كمّل من الوقفة {n} | Continue from stop {n} | 28 |
| `tour.start` | من البداية | From the start | 20 |
| `tour.recap` | وش تعلّمنا | What we covered | 24 |
| `tour.can` | أقدر أشرح {objective} | I can explain {objective} | 80 |
| `tour.deeper` | تعمّق أكثر | Go deeper | 16 |
| `quiz.right` | صح | Correct | 12 |
| `quiz.wrong` | مو صحيح | Not correct | 12 |
| `steps.clear` | مسح العلامات | Clear ticks | 16 |
| `hyp.confirmed` | مؤكَّدة | Confirmed | 16 |
| `hyp.suspected` | محتملة | Suspected | 16 |
| `hyp.ruled-out` | مستبعدة | Ruled out | 16 |
| `hyp.untested` | ما اختُبرت | Untested | 16 |
| `hyp.for` | يدعمها | For | 16 |
| `hyp.against` | ينفيها | Against | 16 |
| `log.illustrative` | مثال توضيحي، مو سجل حقيقي | Illustrative example, not a real log | 40 |
| `trace.ours` | كودنا | Our code | 12 |
| `figure.open` | افتح | Open | 12 |
| `diff.before` | قبل | Before | 16 |
| `diff.after` | بعد | After | 16 |
| `formula.failed` | تعذّر عرض المعادلة | The formula could not be drawn | 32 |
| `tone.info` | معلومة | Note | 16 |
| `tone.tip` | نصيحة | Tip | 16 |
| `tone.warn` | تنبيه | Warning | 16 |
| `tone.danger` | خطر | Danger | 16 |
| `tone.analogy` | تشبيه | Analogy | 16 |
| `tone.model` | الصورة الذهنية | Mental model | 16 |
| `tone.question` | سؤال | Question | 16 |
| `tone.conflict` | تعارض | Conflict | 16 |

**Views**

| key | Arabic | English | max |
|---|---|---|---|
| `timeline.illustrative` | توضيحي | Illustrative | 16 |
| `event.compare` | مقارنة | Compare | 16 |
| `event.swap` | تبديل | Swap | 16 |
| `event.write` | كتابة | Write | 16 |
| `event.read` | قراءة | Read | 16 |
| `event.visit` | زيارة | Visit | 16 |
| `event.push` | إضافة | Push | 16 |
| `event.pop` | سحب | Pop | 16 |
| `event.call` | استدعاء | Call | 16 |
| `event.return` | رجوع | Return | 16 |
| `event.found` | وُجد | Found | 16 |
| `event.not-found` | ما وُجد | Not found | 16 |
| `event.done` | انتهى | Done | 16 |
| `event.info` | ملاحظة | Note | 16 |
| `changes.side` | جنباً إلى جنب | Side by side | 16 |
| `changes.overlay` | فوق بعض | Overlay | 16 |
| `changes.files` | الملفات | Files | 16 |
| `changes.both` | الاثنين | Both | 12 |
| `changes.scope` | {m} من {n} ملفات متغيّرة معروضة | {m} of {n} changed files shown | 40 |
| `changes.withheld` | محجوب: ملف حسّاس | Withheld: sensitive file | 28 |
| `changes.untracked` | غير متتبَّع | Untracked | 28 |
| `changes.binary` | ملف ثنائي | Binary file | 28 |
| `changes.truncated` | مقتطع | Truncated | 28 |

**Search, help and export**

| key | Arabic | English | max |
|---|---|---|---|
| `search.placeholder` | ابحث عن مكوّن، عرض أو مصطلح | Search components, views or terms | 40 |
| `empty.search` | ما فيه نتائج | No results | 24 |
| `help.title` | اختصارات لوحة المفاتيح | Keyboard shortcuts | 28 |
| `help.keys` | اختصارات بمفتاح واحد | Single-key shortcuts | 28 |
| `export.png` | تنزيل PNG | Download PNG | 28 |
| `export.svg` | تنزيل SVG | Download SVG | 28 |
| `export.link` | نسخ الرابط | Copy link | 28 |
| `export.doc` | تنزيل المستند (.vx.json) | Download document (.vx.json) | 28 |

**Empty and error states**

| key | Arabic | English | max |
|---|---|---|---|
| `empty.view` | ما فيه شي يُعرض هنا | Nothing to show here | 40 |
| `error.document` | المستند فيه أخطاء وما يمكن عرضه | The document has errors and cannot be shown | 48 |
| `error.view` | تعذّر عرض هذا العرض | This view could not be shown | 48 |
| `error.worker` | تعذّر تشغيل الكود المخصّص لهذا العرض | The custom code of this view could not start | 48 |
| `error.budget` | الكود المخصّص تجاوز الحد المسموح وتوقّف | The custom code exceeded its limit and was stopped | 56 |

## 8. Not in this version

- PNG export from inside the page for views built from HTML (graph, sequence, timeline,
  data, algorithm, notes, compare, changes). A canvas view exports PNG, a chart exports SVG,
  and the CLI `shot` command makes a PNG of any view.
- A draggable bottom sheet and an inspector resized by dragging. The sheet has two states
  and the inspector has a collapse button.
- Search over steps and over source files. Search covers entities, views and glossary terms.
- Playback in the Overlay mode of a changes view or a compare view. Overlay has a switch
  for both, before and after.
- A picker for the diff base in the data panel. The base is set by `Step.against`.
- The history of one field or one watch variable across steps, and a channel history strip.
- Predicting by pointing at a node. Predictions use option buttons.
- Showing the other language of one text in place, and automatic underlining of glossary
  terms in running text.
- Synchronisation modes for compare views, phase alignment, and named phases on the
  scrubber. A compare view has one global position.
- A scenario menu or a transport inside a compare pane.
- Timelines derived from a flow. A timeline shows explicit spans or events.
- Activation bars in sequence views.
- A tree layout mode and collapsible tree nodes. A tree uses the `layered` layout.
- A hex-dump data format and an area chart.
- Drawings of memory regions (stack and heap).
- WebGL and 3D scenes. Depth is shown by 2D projection in a simulation or custom view.
- A ghost of the earlier path's next edge after a fork. The fork mark and the caption note
  show where the paths part.
- Showing a step that happens inside a drill view as a count on the parent node.
- A share copy of the page with the evidence removed.
