# VX document format, version 1 (the contract)

A VX document is one JSON file (`*.vx.json`) written by the AI model. The engine renders it;
the CLI validates and inlines it. This file is the single source of truth for
`schemas/vx.schema.json`, the validator, and the authoring references. Types are written in
TypeScript notation for precision; the real schema is JSON Schema draft 2020-12.

Design rules for the format:

1. **Describe, do not draw.** The author names things and relationships. The engine does
   layout, routing, animation, and controls. No coordinates unless `layout.mode` is `manual`.
2. **Say it once.** Components live in `entities` and are referenced by id from every view.
   Execution scenarios live in `flows` and are projected by several views at once.
3. **Evidence is data.** Every claim can carry a `status` and code `refs`. Code excerpts are
   read from disk by the renderer, never retyped by the model.
4. **Text is bilingual by shape.** Any text is a string or `{ar, en}`. The viewer toggles
   languages without another model call.
5. **Nothing executes unless it is declared code.** All text is rendered as text. The only
   executable content is a `code` file reference in a `custom`, `simulation`, `algorithm`
   or `flow.tracer` field, written by the model, never copied from analysed sources.

## 1. Primitives

```ts
type Lang   = "ar" | "en";
type Text   = string | { ar?: string; en?: string };  // at least one non-empty; mini-markdown allowed
type Label  = string | { ar?: string; en?: string };  // short plain text, no markdown
type Id     = string;   // ^[A-Za-z][A-Za-z0-9_.-]{0,63}$
type Expr   = string;   // safe expression language, section 9
type Json   = any;      // arbitrary JSON value shown in data inspectors

type Status = "verified" | "inferred" | "illustrative" | "conceptual" | "proposed"
            | "hypothetical" | "measured" | "assumed" | "unknown" | "missing";

type Basis  = "illustrative" | "code-derived" | "runtime" | "recorded"
            | "hypothetical" | "conceptual";

// Reference to a registered source: "srcId", "srcId:15", "srcId:12-20", or the object form.
type Ref    = string | { src: Id; lines?: number | [number, number] };

// A file next to the spec, inlined by the renderer. Path is relative to the spec file and
// must stay inside the spec's directory.
type CodeFile = { file: string };
```

`Status` meanings, shown as a badge with an icon and a word, never by colour alone:

| status | meaning |
|---|---|
| `verified` | confirmed in source code, a document, or a run that the author inspected |
| `inferred` | reasoned from names, structure, or partial evidence |
| `illustrative` | synthetic example chosen to make the point |
| `conceptual` | deliberately simplified model of something more complex |
| `proposed` | planned or suggested, not implemented |
| `hypothetical` | what-if outcome under stated assumptions |
| `measured` | number taken from a real measurement, with its source |
| `assumed` | assumption the author could not check |
| `unknown` | could not be determined |
| `missing` | referenced dependency or file was not found |

`Basis` labels a simulation or a whole document:

| basis | meaning |
|---|---|
| `illustrative` | made-up but plausible example run |
| `code-derived` | steps follow the real code path that the author read |
| `runtime` | steps come from an execution the author ran in this session |
| `recorded` | steps come from logs or traces supplied by the user |
| `hypothetical` | what-if behaviour, not observed |
| `conceptual` | simplified teaching model |

### Mini-markdown in `Text`

Supported: `**bold**`, `*italic*`, `` `code` ``, line breaks, `- ` bullet lines, `1. ` numbered
lines, and links. Raw HTML is escaped. Links:

| link | action |
|---|---|
| `[x](#view:ID)` | open a view |
| `[x](#entity:ID)` | select an entity (in the current view if present, else its first view) |
| `[x](#src:REF)` | open the code panel at a `Ref` |
| `[x](#scenario:FLOW/SCENARIO)` | switch scenario |
| `[x](#step:FLOW/SCENARIO/STEP)` | seek to a step |
| `[x](#term:TERM)` | show a glossary definition |
| `[x](https://…)` | external link, opens in a new tab with an external-link icon |

Inline code and identifiers are rendered left-to-right and isolated from surrounding Arabic.

## 2. Document

```ts
interface VxDocument {
  vx: 1;
  meta: Meta;
  entities?: Record<Id, Entity>;
  sources?: Record<Id, Source>;
  flows?: Record<Id, Flow>;
  views: View[];                 // at least one
  tour?: Tour;
  glossary?: Array<{ term: string; def: Text; aka?: string[] }>;
  legend?: Array<{ key: string; label: Label; hue: Hue; icon?: string }>;  // custom kinds
}

type Hue = "blue" | "purple" | "orange" | "green" | "red" | "cyan" | "gray" | "yellow" | "pink" | "teal";

interface Meta {
  title: Label;
  subtitle?: Label;
  subject?: string;              // slug for the file name; derived from title when absent
  project?: string;              // folder name under the output directory
  lang?: Lang;                   // language shown first; default "ar"
  modes?: string[];              // informational: overview, deep, flow, debug, …
  complexity?: "low" | "medium" | "high";
  basis?: Basis;                 // default basis for flows without their own
  summary?: Text;                // the mental model to retain, 2 to 5 sentences
  objectives?: Text[];           // what the reader will be able to explain afterwards
  analogy?: { text: Text; limits: Text };   // where the analogy stops being accurate
  caveats?: Text[];              // simplifications, unknowns, things not verified
  root?: string;                 // absolute path used to resolve Source.path; never embedded
  // Filled by the renderer, do not write by hand:
  repo?: { name?: string; branch?: string; commit?: string; dirty?: boolean };
  created?: string;              // ISO date
  generator?: { name: string; version: string };
  evidence?: { files: Array<{ path: string; sha256: string }> };
}
```

## 3. Entities, sources, kinds

```ts
type Kind =
  | "actor" | "ui" | "client"                                   // blue: people and frontends
  | "service" | "process" | "function" | "worker" | "model"
  | "agent" | "tool" | "auth"                                   // purple: processing and intelligence
  | "decision"                                                  // orange: decisions and conditions
  | "store" | "data" | "cache" | "queue" | "file" | "event"     // cyan: data and storage
  | "external" | "network" | "note"                             // gray: outside our control, annotations
  | "concept" | "state"                                         // teal: ideas and states
  | "start" | "end" | "success" | "error"                       // terminals
  | string;                                                     // a key declared in `legend`

interface Entity {
  name: Label;
  kind?: Kind;                  // default "process"
  icon?: string;                // name from the built-in icon set; default by kind
  sub?: Label;                  // secondary line inside the node: technology, type, file
  summary?: Text;               // what it is, one sentence
  does?: Text;                  // what it does
  why?: Text;                   // why it exists
  receives?: Text | Text[];     // inputs
  produces?: Text | Text[];     // outputs
  dependsOn?: Id[];             // explicit dependencies, in addition to edges
  tags?: string[];
  files?: string[];             // repo-relative paths this entity lives in (links diffs to nodes)
  refs?: Ref[];                 // code evidence
  status?: Status;
  note?: Text;                  // short caveat shown next to the status badge
  details?: Block[];            // internals: functions, configuration, data structures
  advanced?: Block[];           // failure modes, bottlenecks, trade-offs
  drill?: Id;                   // view id that shows this entity's inside
}

interface Source {
  path?: string;                // relative to meta.root (or absolute); the renderer reads it
  lines?: [number, number];     // 1-based inclusive range to embed; whole file when absent (capped)
  code?: string;                // inline text when there is no file (pseudocode, conceptual snippet)
  lang?: string;                // inferred from the extension when absent; "pseudo" for pseudocode
  symbol?: string;              // human label: "login()", "class OrderService"
  expect?: string;              // substring that must occur in the range; guards against drift
  note?: Text;
  status?: Status;              // set to "verified" by the renderer when read from disk
  optional?: boolean;           // missing file becomes a warning and status "missing"
}
```

Rules: a `Source` has exactly one of `path` or `code`. Sources with `path` are resolved at
render time; the embedded result keeps `path`, `startLine`, `code`, `sha256`, `resolved: true`.
Files matching the secret deny-list are never embedded (section 10).

## 4. Rich blocks

Blocks appear in `Entity.details`, `Entity.advanced`, `View.notes`, `notes` views, tour stops.
A bare `Text` is accepted wherever a `Block` is and means a paragraph.

```ts
type Block =
  | Text
  | { t: "h"; text: Label }
  | { t: "p"; text: Text }
  | { t: "list"; items: Text[]; ordered?: boolean }
  | { t: "callout"; tone: "info" | "tip" | "warn" | "danger" | "analogy" | "model" | "question";
      title?: Label; text: Text; limits?: Text }
  | { t: "kv"; rows: Array<[Label, Text]> }
  | { t: "table"; head: Label[]; rows: Text[][] }
  | { t: "code"; ref: Ref }
  | { t: "code"; code: string; lang?: string; highlight?: number[]; title?: Label }
  | { t: "json"; value: Json; title?: Label; marks?: Marks; format?: DataFormat }
  | { t: "diff"; before: Json; after: Json; title?: Label; marks?: Marks }
  | { t: "log"; lines: Array<string | { text: string; level?: "info" | "warn" | "error" | "debug"; highlight?: boolean }>;
      title?: Label; basis?: Basis }
  | { t: "steps"; title?: Label; items: Text[] }              // checklist: reproduction, verification
  | { t: "proscons"; pros: Text[]; cons: Text[]; title?: Label }
  | { t: "cards"; items: Array<{ title: Label; text?: Text; kind?: Kind; link?: string; status?: Status }> }
  | { t: "hypotheses"; items: Array<{ claim: Text; state: "confirmed" | "suspected" | "ruled-out" | "untested";
      for?: Text[]; against?: Text[]; refs?: Ref[] }> }
  | { t: "quiz"; q: Text; options: Text[]; answer: number; why?: Text }
  | { t: "formula"; tex: string; text?: Text }                // rendered left-to-right
  | { t: "figure"; view: Id; height?: number };               // embeds another (usually hidden) view

type DataFormat = "json" | "text" | "table" | "tokens" | "vector" | "matrix" | "bytes";
type Mark = "added" | "removed" | "modified" | "transformed" | "rejected" | "masked";
type Marks = Record<string /* JSON path: user.email, items[0].price */, Mark | { mark: Mark; note?: Text }>;
```

`log` blocks hold only text the user supplied or the author observed. Their `basis` must be
`runtime` or `recorded`, or else `illustrative`, in which case the viewer labels the block as
an illustrative example.

## 5. Flows: step-based execution scenarios

A flow is one operation described as scenarios made of steps. Any number of views can bind to
the same flow; they share the scenario, the current step, and the inputs, so switching from the
architecture graph to the sequence diagram keeps the reader at the same step.

```ts
interface Flow {
  title?: Label;
  basis?: Basis;
  inputs?: Input[];                              // editable example inputs and what-if switches
  presets?: Array<{ label: Label; values: Record<Id, Json> }>;
  select?: Array<{ when?: Expr; use: Id; because?: Text }>;   // first match wins; last may omit `when`
  watch?: Array<{ id: Id; label?: Label; init?: Json; unit?: string }>;  // tracked state variables
  scenarios?: Scenario[];                        // at least one unless `tracer` is given
  tracer?: CodeFile;                             // advanced: JS that generates steps from inputs
}

interface Scenario {
  id: Id;
  title: Label;
  outcome?: "success" | "failure" | "partial" | "neutral";
  desc?: Text;
  basis?: Basis;
  given?: Record<Id, Json>;      // input values that lead here; applied when picked by hand
  extends?: Id;                  // reuse the steps of another scenario …
  upto?: Id | number;            // … up to and including this step id or 0-based index
  steps: Step[];
}

interface Step {
  id?: Id;                       // default "s1", "s2", … in the expanded scenario
  // Exactly one of: (from and to) or at.
  from?: Id; to?: Id;            // something travels between two nodes
  at?: Id;                       // work happens inside one node
  label: Label;                  // short caption: "POST /orders", "validate body"
  text?: Text;                   // explanation shown in the inspector
  kind?: "request" | "response" | "call" | "return" | "event" | "query" | "result" | "compute"
       | "decision" | "wait" | "retry" | "store" | "emit" | "schedule" | "error" | "render";
  status?: "ok" | "error" | "warn" | "wait" | "retry" | "skip" | "info";   // default "ok"
  data?: Json;                   // payload travelling on a from/to step
  in?: Json; out?: Json;         // what an `at` step received and produced
  format?: DataFormat;
  marks?: Marks;                 // semantic field marks on the snapshot(s)
  channel?: string;              // snapshots in one channel are diffed against the previous one
  set?: Record<string, Json>;    // updates to watch variables; null removes
  badge?: Record<Id, Label | null>;   // sticky badge on nodes: {"cache": "HIT"}; null clears
  decision?: { q: Label; a: Label; options?: Label[] };   // branch taken and the alternatives
  ref?: Ref | Ref[];             // code evidence; highlighted in the code panel
  par?: string;                  // consecutive steps with the same key run at the same time
  async?: boolean;               // fire-and-forget: the sender does not wait
  phase?: string;                // alignment key for synchronised comparison
  focus?: Id[];                  // extra nodes to highlight
  dur?: number;                  // relative duration, default 1
  predict?: { q: Text; options: Text[]; answer: number; why?: Text };   // asked in guided mode
}

interface Input {
  id: Id;                        // also the variable name in expressions; must match ^[A-Za-z_][A-Za-z0-9_]*$
  label: Label;
  type: "number" | "range" | "text" | "toggle" | "select" | "list";
  value: Json;                   // default; "list" holds an array
  min?: number; max?: number; step?: number; unit?: string;
  options?: Array<{ value: Json; label: Label }>;
  itemType?: "number" | "string";       // for "list"
  maxItems?: number; maxLength?: number;
  validate?: Expr; error?: Text;        // shown when validate is falsy
  help?: Text;
}
```

Semantics:

- **Expansion.** `extends` + `upto` copies a prefix of another scenario's expanded steps, then
  appends `steps`. Chains are allowed, cycles are an error. Copied steps keep their ids.
- **Templates.** In `label`, `text`, and every string inside `data`, `in`, `out`, `set`,
  `badge`, `decision`, the form `{{ expr }}` is evaluated against input values and the watch
  state before the step. A string that is exactly one template keeps the value's type.
- **Selection.** When `inputs` and `select` exist, the scenario follows the inputs: the first
  rule whose `when` is truthy wins and the viewer shows its `because`. Picking a scenario by
  hand applies its `given` values to the inputs.
- **State.** The engine precomputes, for every step index, the cumulative watch values, badges,
  visited nodes and edges. Seeking to any index is therefore exact in both directions.
- **Virtual edges.** A `from`/`to` pair without an edge in a graph view is drawn as a temporary
  dashed connector and reported as a validation warning.
- **Tracer.** A custom tracer registers `vx.flow({ run(inputs, emit) })` and calls
  `emit(step)` for each step; the engine treats the result like one scenario and re-runs it
  when inputs change. Runs are capped at 2000 steps and 250 ms.

## 6. Views

```ts
type View = GraphView | SequenceView | TimelineView | DataView | AlgorithmView | SimulationView
          | ChartView | CompareView | ChangesView | NotesView | CustomView;

interface ViewBase {
  id: Id;
  type: string;
  title: Label;
  level: 1 | 2 | 3 | 4 | 5;      // 1 big picture, 2 components, 3 flow, 4 internals, 5 advanced
  intro?: Text;                  // lead shown when nothing is selected
  basis?: Basis;
  notes?: Block[];               // "About this view" in the inspector
  hidden?: boolean;              // not in navigation; reachable from compare, figure, drill
  parent?: Id;                   // breadcrumb parent for drill-down views
}
```

### 6.1 `graph`: architecture, components, dependencies, flowcharts, state machines, ERDs, trees, concept maps

```ts
interface GraphView extends ViewBase {
  type: "graph";
  variant?: "architecture" | "flowchart" | "state" | "dependency" | "concept" | "erd" | "class" | "tree" | "network";
  layout?: { mode?: "layered" | "lanes" | "tree" | "radial" | "grid" | "manual";   // default layered
             dir?: "TB" | "LR";                                                    // default TB
             spacing?: "compact" | "normal" | "roomy" };
  nodes: Array<Id | GraphNode>;  // a string is an entity id
  groups?: Group[];
  edges?: Edge[];
  flow?: Id | Flow;              // execution scenarios played on this graph
  scenario?: Id;                 // pin one scenario (used by compare panes)
}

interface GraphNode {
  id: Id;                        // when it matches an entity id, entity fields are inherited
  name?: Label; kind?: Kind; icon?: string; sub?: Label; summary?: Text;
  group?: Id;
  rows?: Array<{ name: string; type?: string; key?: "pk" | "fk" | "uk"; note?: Label }>;  // ERD, class, struct
  status?: Status;
  emphasis?: "primary" | "muted";
  x?: number; y?: number;        // only for layout.mode "manual" or "grid" (grid cells)
  drill?: Id;
}

interface Group {
  id: Id; label: Label;
  kind?: "boundary" | "layer" | "lane" | "zone";
  parent?: Id;                   // nesting
  collapsed?: boolean;           // start collapsed; the reader can expand
  summary?: Text;
}

interface Edge {
  id?: Id;                       // default "from>to" (plus "#n" when repeated)
  from: Id; to: Id;              // node or group ids
  label?: Label;
  kind?: "flow" | "sync" | "async" | "return" | "data" | "event" | "dependency"
       | "contains" | "inherits" | "implements" | "relation" | "transition";   // default "flow"
  card?: [string, string];       // ERD cardinalities: ["1", "N"]
  bidir?: boolean;
  status?: Status;
  text?: Text;                   // explanation when the edge is selected
  refs?: Ref[];
}
```

### 6.2 `sequence`

```ts
interface SequenceView extends ViewBase {
  type: "sequence";
  flow: Id | Flow;
  scenario?: Id;
  participants?: Array<Id | { id: Id; name?: Label; kind?: Kind }>;  // default: actors in order of first use
  frames?: Array<{ kind: "loop" | "alt" | "opt" | "par" | "critical"; label: Label; from: Id; to: Id }>;  // step ids
  reveal?: "progressive" | "all";   // progressive hides messages after the current step; default progressive
}
```

### 6.3 `timeline`: execution timelines, waterfalls, async and parallel work, chronologies

```ts
interface TimelineView extends ViewBase {
  type: "timeline";
  variant?: "execution" | "waterfall" | "chronology";
  flow?: Id | Flow; scenario?: Id;     // derive lanes and spans from a flow: one span per step
  lanes?: Array<Id | { id: Id; label: Label }>;
  spans?: Span[];
  events?: Array<{ at: string | number; title: Label; text?: Text; kind?: Kind; entity?: Id }>;  // chronology
  unit?: string;                       // "ms", "ticks", "years"
  measured?: boolean;                  // true only for real measurements; otherwise the axis says "illustrative"
}

interface Span {
  id?: Id; lane: Id; start: number; end: number; label: Label;
  kind?: Step["kind"]; status?: Step["status"]; text?: Text;
  after?: Id[];                        // dependency arrows from other spans
  data?: Json; ref?: Ref;
}
```

### 6.4 `data`: how data changes through a pipeline

```ts
interface DataView extends ViewBase {
  type: "data";
  stages?: Stage[];                    // explicit stages …
  flow?: Id | Flow; scenario?: Id;     // … or derive one stage per step that has data/in/out
  lineage?: Array<{ from: string; to: string; op?: Label }>;   // "stageId.path" → "stageId.path"
}

interface Stage {
  id: Id; label: Label;
  at?: Id;                             // entity that holds the data at this stage
  op?: Label;                          // transformation that produced this stage: "tokenize", "bcrypt"
  text?: Text;
  value: Json;
  format?: DataFormat;
  marks?: Marks;
  ref?: Ref;
}
```

### 6.5 `algorithm`

```ts
interface AlgorithmView extends ViewBase {
  type: "algorithm";
  algo?: BuiltinAlgo;                  // one of the built-in tracers …
  tracer?: CodeFile;                   // … or custom tracer code …
  frames?: Frame[];                    // … or precomputed frames
  structures?: Structure[];            // required with `frames`; tracers declare their own
  inputs?: Input[];                    // override or extend the built-in inputs
  values?: Record<Id, Json>;           // initial input values, e.g. {"array":[5,2,9], "target":9}
  code?: Ref | { code: string; lang?: string };   // override the built-in pseudocode
}

type BuiltinAlgo = "linear-search" | "binary-search" | "bubble-sort" | "selection-sort"
  | "insertion-sort" | "merge-sort" | "quick-sort" | "heap-sort" | "bfs" | "dfs" | "dijkstra"
  | "tree-traversal" | "fibonacci" | "factorial" | "stack-queue";

interface Structure {
  id: Id; label?: Label;
  type: "array" | "bars" | "matrix" | "list" | "tree" | "graph" | "stack" | "queue" | "map" | "callstack";
}

interface Frame {
  line?: number | number[];            // highlighted line(s) of `code`
  text?: Text;                         // what happens in this frame
  event?: "compare" | "swap" | "write" | "read" | "visit" | "push" | "pop" | "call" | "return"
        | "found" | "not-found" | "done" | "info";
  vars?: Record<string, Json>;         // variable watch; changed values are highlighted
  s?: Record<Id, StructureState>;      // state per structure; omitted structures keep their last state
  counters?: Record<string, number>;   // comparisons, swaps, writes, visits
}

type CellState = "active" | "compare" | "swap" | "write" | "read" | "visited" | "frontier"
               | "sorted" | "found" | "pivot" | "min" | "dim" | "error";

type StructureState =
  | { values: Json[]; ptr?: Record<string, number>; hl?: Record<string, CellState>;
      range?: [number, number]; sorted?: number[] }                                   // array, bars
  | { rows: Json[][]; ptr?: Record<string, [number, number]>; hl?: Record<string, CellState>;
      rowLabels?: string[]; colLabels?: string[] }                                    // matrix; hl key "r,c"
  | { nodes: Array<{ id: Id; value: Json; next?: Id | null }>; head?: Id | null;
      ptr?: Record<string, Id | null>; hl?: Record<Id, CellState> }                   // list
  | { nodes: Array<{ id: Id; value: Json; children?: Id[]; left?: Id; right?: Id }>; root?: Id;
      ptr?: Record<string, Id | null>; hl?: Record<Id, CellState> }                   // tree
  | { nodes: Array<{ id: Id; label?: string }>; edges: Array<{ from: Id; to: Id; w?: number; directed?: boolean }>;
      hl?: Record<Id, CellState>; ehl?: Record<string, CellState>; labels?: Record<Id, string> }   // graph; ehl key "a>b"
  | { items: Json[]; hl?: Record<string, CellState> }                                 // stack, queue
  | { entries: Array<[string, Json]>; hl?: Record<string, CellState> }                // map
  | { frames: Array<{ fn: string; vars?: Record<string, Json>; ret?: Json; state?: CellState }> };  // callstack
```

Built-in tracers supply inputs, pseudocode, structures, bilingual frame captions and counters.
A custom tracer registers `vx.tracer({ structures, run(input, t) })` and calls `t.frame(frame)`.
Runs are capped at 5000 frames and 500 ms; exceeding either shows a clear message in the view.

### 6.6 `simulation`: continuous, parameter-driven models

```ts
interface SimulationView extends ViewBase {
  type: "simulation";
  model: CodeFile;                     // registers vx.simulation({ init, step, draw, readouts })
  params?: Input[];                    // sliders, toggles, selects
  presets?: Array<{ label: Label; values: Record<Id, Json>; text?: Text }>;
  readouts?: Array<{ id: Id; label: Label; unit?: string; digits?: number; text?: Text }>;
  plots?: Array<{ id: Id; label: Label; y: Id; window?: number }>;   // strip chart of a readout over time
  dt?: number;                         // fixed simulated seconds per tick, default 1/120
  world?: { width: number; height: number; unit?: string };          // world box mapped to the canvas
  assumptions?: Text[];                // what the model ignores; always shown
}
```

### 6.7 `chart`

```ts
interface ChartView extends ViewBase {
  type: "chart";
  kind: "line" | "area" | "bar" | "scatter" | "heatmap" | "function";
  x?: Axis; y?: Axis;
  series?: Array<{ id?: Id; name: Label; hue?: Hue;
                   points?: Array<[number | string, number] | { x: number | string; y: number; label?: string; text?: Text; group?: string }>;
                   fn?: Expr }>;                                     // fn of `x` and params
  matrix?: { rows: string[]; cols: string[]; values: number[][]; unit?: string };   // heatmap
  params?: Input[];
  annotations?: Array<{ x?: number | string; y?: number; label: Label; text?: Text }>;
  source?: { status: Status; note?: Text; refs?: Ref[] };            // where the numbers come from
}
interface Axis { label?: Label; unit?: string; min?: number; max?: number; scale?: "linear" | "log"; domain?: [number, number] }
```

### 6.8 `compare`

```ts
interface CompareView extends ViewBase {
  type: "compare";
  panes: Array<{ title: Label; view: Id; scenario?: Id; values?: Record<Id, Json>; hue?: Hue }>;   // 2 to 4
  sync?: "index" | "phase" | "none";   // default index
  criteria?: Array<{ name: Label; values: Text[]; best?: number | null; note?: Text }>;   // one value per pane
  verdict?: Text;
  chooseWhen?: Array<{ pick: Label; when: Text }>;
}
```

### 6.9 `changes`: before and after

```ts
interface ChangesView extends ViewBase {
  type: "changes";
  summary?: Text; why?: Text;
  git?: { root?: string; base?: string; head?: string; mode?: "range" | "working" | "staged" | "commit";
          paths?: string[] };                                        // the renderer embeds the real diff
  files?: FileDiff[];                                                // or supply diffs directly
  before?: { nodes: Array<Id | GraphNode>; edges?: Edge[]; groups?: Group[]; flow?: Id | Flow; scenario?: Id };
  after?:  { nodes: Array<Id | GraphNode>; edges?: Edge[]; groups?: Group[]; flow?: Id | Flow; scenario?: Id };
  modified?: Id[];                     // nodes present on both sides whose behaviour changed
  layout?: GraphView["layout"];
  behavior?: Array<{ topic: Label; before: Text; after: Text }>;
  impacts?: Array<{ entity?: Id; text: Text; risk?: "low" | "medium" | "high" }>;
  regressions?: Text[];
  verify?: Text[];
}

interface FileDiff {
  path: string; oldPath?: string; status: "added" | "modified" | "deleted" | "renamed";
  lang?: string; binary?: boolean; truncated?: boolean;
  stats?: { added: number; removed: number };
  hunks?: Array<{ header: string; lines: Array<{ t: " " | "+" | "-"; old?: number; new?: number; s: string }> }>;
}
```

Element status is computed: a node or edge only in `after` is added, only in `before` is
removed, in `modified` is modified, otherwise unchanged. One layout is computed for the union
of both graphs, so a node sits at the same position on both sides.

### 6.10 `notes`, `custom`

```ts
interface NotesView extends ViewBase { type: "notes"; blocks: Block[] }

interface CustomView extends ViewBase {
  type: "custom";
  code: CodeFile;                      // registers vx.view({ mount(el, api), update?(api), unmount?() })
  data?: Json;
  inputs?: Input[];
  height?: number;                     // preferred height in px; the view fills the stage by default
}
```

## 7. Tour (guided teaching mode)

```ts
interface Tour {
  title?: Label;
  stops: Array<{
    view: Id;
    title: Label;
    text: Text;
    focus?: Id[];                      // elements to spotlight
    seek?: string;                     // "FLOW/SCENARIO/STEP" or "FLOW/SCENARIO" to position a flow
    play?: boolean;                    // play one step after showing the stop
    example?: Block;                   // concrete example shown before the abstraction
    predict?: { q: Text; options: Text[]; answer: number; why?: Text };
  }>;
}
```

Without a `tour`, the viewer builds one: summary and analogy, then each level's views in
order, then the entities of the first level-2 graph, then the steps of the first scenario.

## 8. Defaults and normalisation

The engine and the CLI run the same `normalize(doc)`:

1. Inline flows get ids `<viewId>.flow` and move into `flows`.
2. String nodes become `{ id }`; node fields fall back to the entity with the same id.
3. Scenarios are expanded (`extends`, `upto`); steps get ids.
4. Edge ids default to `from>to`; repeated pairs get `#2`, `#3`.
5. `Ref` strings are parsed into `{ src, lines }`.
6. Missing `meta.lang` becomes `"ar"`; missing `level` is an error, not a default.
7. Available languages are detected from the texts. The toggle appears when both exist.
   A missing translation falls back to the other language and keeps that language's direction.

## 9. Expression language

Used by `select.when`, `Input.validate`, templates, and chart `fn`. It is parsed and
interpreted by the engine. It never reaches `eval` or `Function`.

- Literals: numbers, `'single'` or `"double"` quoted strings, `true`, `false`, `null`.
- Names: input ids, watch ids, `x` in chart functions. Member access `a.b`, index `a[0]`.
- Operators by precedence: `!` unary `-`; `* / %`; `+ -`; `< <= > >=`; `== !=`; `&&`; `||`;
  `c ? a : b`. Parentheses group.
- Functions: `len lower upper trim contains startsWith endsWith matches isEmail isNumber int
  float str min max abs round floor ceil sqrt pow exp log sin cos tan atan2 clamp`.
  Constants `PI`, `E`.
- Access to `__proto__`, `constructor`, `prototype` is rejected. Unknown names are errors at
  validation time. `matches(s, pattern)` limits `s` to 2000 characters and `pattern` to 200.

## 10. Safety rules enforced by the renderer

1. All text is inserted as text. The mini-markdown renderer builds DOM nodes; it never sets
   `innerHTML` from document content.
2. The JSON document is embedded in `<script type="application/json">` with `<`, `>`, `&`,
   U+2028 and U+2029 escaped.
3. The page ships a Content-Security-Policy: `default-src 'none'`, scripts allowed only by
   SHA-256 hash, inline styles allowed, images only `data:` and `blob:`. No network access.
4. Code files are inlined as separate hashed `<script>` blocks, wrapped in a registration
   function. Content read from analysed repositories is never placed in a code file.
5. Secret handling: files on the deny-list (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `*.p12`,
   `*.keystore`, `credentials*`, `secrets*`, `.npmrc`, `.netrc`) are refused. All embedded
   strings pass a redaction scan (private-key blocks, AWS, GitHub, Slack, Stripe, OpenAI,
   Anthropic and Google key shapes, JWTs, `password|secret|token|api_key = "…"` assignments,
   connection strings with credentials). A match is replaced by `«redacted»` and reported.
6. Source excerpts are capped at 400 lines each and 300 KB in total; diffs at 2000 lines per
   file and 600 KB in total. Truncation is marked in the output and reported.
7. `meta.root` and absolute paths are not embedded; paths are stored relative to the root.

## 11. Validation rules

Schema violations are errors. Semantic rules, each with a stable code:

| code | rule |
|---|---|
| E001 | `vx` is 1 |
| E010 | ids are unique: views; entities; sources; flows; scenarios in a flow; steps in an expanded scenario; nodes and groups in a view |
| E020 | every `Text` and `Label` has a non-empty string in at least one language |
| E030 | a string node names an existing entity; an object node without an entity has a `name` |
| E031 | `Edge.from` and `Edge.to` are nodes or groups of the view |
| E032 | `GraphNode.group` and `Group.parent` exist; group nesting has no cycle |
| E040 | a view's `flow` exists; every `from`, `to`, `at` of every scenario is a node of each graph view bound to the flow, and a participant of each sequence view that lists participants |
| E041 | a step has exactly one of (`from` and `to`) or `at` |
| E042 | `Scenario.extends` exists in the same flow, has no cycle, and `upto` resolves |
| E043 | `select.use`, `View.scenario`, pane `scenario` name existing scenarios |
| E044 | every expression and template parses and uses only known names |
| E050 | every `Ref` names an existing source and its lines lie inside the source's range |
| E051 | a source has exactly one of `path` and `code` |
| E052 | render time: the path exists inside `meta.root`, the range exists, the file is not on the deny-list |
| E053 | render time: `expect` occurs inside the range (evidence drift) |
| E060 | compare panes name existing non-compare views; 2 to 4 panes; `criteria.values` has one entry per pane |
| E061 | a changes view has `git` or `files` or both `before` and `after` |
| E070 | an algorithm view has exactly one of `algo`, `tracer`, `frames`; `frames` needs `structures`; `values` fit the inputs |
| E071 | frames mention only declared structures and use the state shape of the structure's type |
| E080 | tour stops name existing views, focus ids present in that view, and a resolvable `seek` |
| E090 | internal links in text resolve |
| E100 | render time: code files exist inside the spec directory and are under 200 KB |
| W200 | a text has only one language although other texts have both |
| W210 | a node name is longer than 48 characters; a step label longer than 64 |
| W220 | a graph has more than 25 nodes and no groups, or more than 60 nodes: split it or add drill-down views |
| W230 | a step has no `text` |
| W240 | `status: "verified"` without `refs` in a document whose basis is `code-derived` |
| W250 | a flow has no `basis` and neither has `meta` |
| W260 | `measured: true` or `status: "measured"` without a `source` note or refs |
| W270 | a secret was redacted |
| W280 | an entity or source is never used |
| W290 | view levels are not in non-decreasing order, or a high-complexity document uses a single level |
| W300 | a flow step uses a `from`/`to` pair that has no edge in a bound graph view |
| W310 | an `illustrative` log block, or a timeline without `measured`, presents numbers that look like measurements |

`validate` prints each finding as `CODE path: message (hint)` and supports `--json`.
