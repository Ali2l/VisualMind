# VX document format, version 1 (the contract)

A VX document is one JSON file (`*.vx.json`) written by an agent. The CLI validates it, reads
the evidence it cites and inlines it into one HTML page; the engine renders it. This file
defines every field, every default, every limit and every validation code. Types are written
in TypeScript notation. `schemas/vx.schema.json` and the validator are generated from the
view schemas described in `engine.md` section 2.4 and must accept exactly what this file
states.

Design rules for the format:

1. **Describe, do not draw.** The author names things and relationships. The engine does
   layout, routing, animation and controls. Coordinates exist only for `layout.mode` `grid`
   and `manual`.
2. **Say it once.** Components live in `entities` and are referenced by id from every view.
   Execution scenarios live in `flows` and are shown by several views at once.
3. **Evidence is data.** Every claim can carry a `status` and `refs`. File excerpts and diffs
   are read from disk by the renderer and are never typed by the author.
4. **Text is bilingual by shape.** Any text is a bare string or `{ ar, en }` (section 1.2).
5. **Nothing executes unless it is declared code.** All text is rendered as text. The only
   executable content is a code file named by `AlgorithmView.tracer`, `SimulationView.model`
   or `CustomView.code` (section 6.11). It is written by the author, never copied from
   analysed material, and runs only in the Worker of `engine.md` section 7.
6. **No document field relaxes a safety rule.** Overrides exist only as CLI flags
   (`overview.md` section 7).

## 1. Primitives

### 1.1 Types

```ts
type Lang   = "ar" | "en";
type Text   = string | { ar?: string; en?: string };  // prose; mini-markdown (section 1.4)
type Label  = string | { ar?: string; en?: string };  // short plain text; only backticks are markup
type Id     = string;   // ^[A-Za-z][A-Za-z0-9_.-]{0,63}$ and not a reserved name (section 1.5)
type Expr   = string;   // expression language, section 9
type Json   = null | boolean | number | string | Json[] | { [key: string]: Json };

type Status = "verified" | "inferred" | "illustrative" | "conceptual" | "proposed"
            | "hypothetical" | "measured" | "assumed" | "unknown" | "missing";

type Basis  = "illustrative" | "code-derived" | "runtime" | "recorded"
            | "hypothetical" | "conceptual" | "proposed";

type Hue    = "blue" | "purple" | "orange" | "green" | "red" | "cyan" | "gray" | "yellow"
            | "pink" | "teal";

// Reference to a registered source: "srcId", "srcId:15", "srcId:12-20", or the object form.
type Ref    = string | { src: Id; lines?: number | [number, number] };

// Where a runtime or recorded item comes from.
type Origin = { text: Text; refs?: Ref | Ref[]; command?: string };

// A JavaScript file next to the spec (section 6.11).
type CodeFile = { file: string };
```

A `Ref` line number is a real line number of the file for a `path` source and a 1-based line
of the snippet for a `code` source. A `Ref` to a `cite` source has no `lines`.

### 1.2 Text, language and direction

- A bare string is language-neutral. It is shown unchanged in both languages.
- In `{ ar, en }` the `ar` string is shown in Arabic and the `en` string in English. At least
  one key holds a non-empty string (`E020`). When the current language is missing, the other
  one is shown and keeps its own direction.
- Base direction never comes from the first character. Text from the `ar` key is
  right-to-left. Text from the `en` key is left-to-right. A bare string is right-to-left when
  it contains at least one Arabic-script character (U+0600 to U+06FF, U+0750 to U+077F,
  U+08A0 to U+08FF, U+FB50 to U+FDFF, U+FE70 to U+FEFF) and left-to-right otherwise.
- `meta.lang` is the language shown first. `meta.langs` lists the languages of the document.
  When `meta.langs` is absent it is the set of keys used by object-form texts anywhere in the
  document, with `meta.lang` first; when no object-form text exists it is `[meta.lang]`. The
  viewer offers the language switch only when `meta.langs` has two entries.
- A document for a saved explanation uses `meta.lang: "ar"`, writes prose as `{ ar, en }` and
  writes technical labels (identifiers, routes, product names) as bare strings. A document in
  one language is valid.
- Inside a `Label`, a backtick pair marks a technical term: it is isolated left-to-right and
  gets no code styling. Inside a `Text`, a backtick pair is a code span.
- A `Label` holds at most 200 characters per language and a `Text` at most 4000 (`E007`).
  U+202A to U+202E and U+2066 to U+2069 are rejected in both (`E021`). U+200E, U+200F and
  U+061C are allowed.

How direction is applied to elements and how technical terms are isolated is specified in
`viewer.md` section 5.5.

### 1.3 Status and basis

`Status` is evidence. It is available on entities, nodes, edges, steps, stages, spans, cards
and the `changes` and `compare` items that carry a `status` field.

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

`Basis` labels a document, a view, a flow, a scenario or a block.

| basis | meaning |
|---|---|
| `illustrative` | made-up but plausible example run |
| `code-derived` | steps follow the real code path that the author read |
| `runtime` | steps come from an execution the author ran in this session |
| `recorded` | steps come from logs or traces supplied by the user |
| `hypothetical` | what-if behaviour, not observed |
| `conceptual` | simplified teaching model |
| `proposed` | a design or fix that is not implemented |

**Effective basis.** The effective basis of something is the first `basis` found in this
order: the scenario, the flow, the view, `meta`. Rules about a scenario that do not depend on
a view (validation, redaction) skip the view level. When none is set there is no basis: no
badge is shown and the redaction rules of section 10.5 treat the content as `code-derived`.
An `algorithm` view that uses `algo` has the default basis `conceptual`.

**Default status.** An element without `status` has this effective status:

| effective basis | default status |
|---|---|
| `code-derived` | `verified` when the element has at least one ref whose source the renderer read from disk (section 13), otherwise `inferred` |
| `runtime`, `recorded` | `verified` |
| `illustrative` | `illustrative` |
| `conceptual` | `conceptual` |
| `hypothetical` | `hypothetical` |
| `proposed` | `proposed` |
| none | no status |

A flow, a scenario, an `algorithm` view with `frames`, a `log` block or a `trace` block
whose effective basis is `runtime` or `recorded` carries an `origin` (`E059`). A scenario
inherits the `origin` of its flow.

### 1.4 Mini-markdown and links

`Text` supports exactly this markup. Everything else, including raw HTML, is plain text.
`Label` supports only the backtick pair of section 1.2.

| markup | written as |
|---|---|
| bold, italic, code span | `**bold**`, `*italic*`, `` `code` `` |
| link | `[visible text](target)`; `target` is one of the link forms in the table below |
| line break | a line feed inside the string |
| paragraph break | an empty line |
| bullet list | consecutive lines that start with `- ` |
| numbered list | consecutive lines that start with a number and `. `, for example `1. `; the items are numbered from 1 in written order |

Lists do not nest, and a list item holds inline markup only.

One link resolver serves mini-markdown links, `cards.items[].link`, `Cite.url` and
`git.pr.url`.

| link | target | action |
|---|---|---|
| `#view:ID` | a view id | open the view |
| `#entity:ID` | an entity id | select the entity |
| `#src:REF` | a string `Ref` | open the code at the reference |
| `#scenario:FLOW/SCENARIO` | a scenario of a flow | pick the scenario (section 5.5) |
| `#step:FLOW/SCENARIO/STEP` | a step in the expanded steps of that scenario | pick the scenario and seek to the beat of the step |
| `#term:ID` | the `id` of a glossary entry | show the definition |
| `https://…` | an external page | open in a new tab |

- Internal link: matches `^#(view|entity|src|scenario|step|term):[A-Za-z0-9_./:-]+$` and
  its target exists (`E090`).
- External link: parsed as a URL. The protocol is exactly `https:`. There is no user name and
  no password. The host contains a dot, is not an IP literal, is not `localhost` and does not
  end in `.local`, `.internal`, `.lan`, `.corp` or `.ts.net`. The whole link has at most 300
  characters and the query plus the fragment at most 80. `Cite.url` and `git.pr.url` take
  external links only.
- Any other link is `E091`. The viewer applies the same resolver and shows a link that fails
  it as plain text.
- `W320` is raised when the visible text of an external link looks like a host name that
  differs from the real host.

### 1.5 Ids, keys and reserved names

- Every `Id` matches `^[A-Za-z][A-Za-z0-9_.-]{0,63}$` (`E007`). Scenario ids and view ids
  have at most 48 characters, so that generated ids fit the pattern.
- Input ids and watch ids are variable names: `^[A-Za-z_][A-Za-z0-9_]{0,31}$` (`E007`).
- Reserved names (`E011`): `__proto__`, `constructor` and `prototype` as a key of any object
  that this format defines (not inside `Json` values); `constructor`, `prototype`,
  `toString`, `valueOf` and `hasOwnProperty` as any id; `first` and `none` as a step id;
  every function and constant name of section 9, `x`, `true`, `false` and `null` as an input
  id or a watch id.
- Uniqueness (`E010`): view ids; entity ids; source ids; flow ids, including the generated
  ids of section 8.1; scenario ids in a flow; the ids of the steps written in one flow,
  including default ids; the ids of the steps of one expanded scenario; input ids together
  with watch ids in one flow; input ids in one input list; node ids, group ids and explicit
  edge ids together in one view; lane ids and span ids together in one view; stage ids in
  one view; structure ids in one view; series ids in one chart; readout ids in one view;
  `legend` keys together with the built-in kinds; glossary ids.

```ts
// Key of an edge inside one view: its `id` when it has one, otherwise "from>to",
// and "from>to#2", "from>to#3" for the second and third edge of the same ordered pair.
// Keys are computed. They are never stored in the document.
type EdgeKey = string;
```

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
  glossary?: Array<{ id?: Id; term: string; def: Text; aka?: string[] }>;
  legend?: Array<{ key: Id; label: Label; hue: Hue; icon?: BuiltinKind }>;  // custom kinds
  rendered?: Rendered;           // written by the renderer only (section 13)
}

interface Meta {
  title: Label;
  subtitle?: Label;
  subject?: string;              // name of the output file; ^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$ (E058)
  project?: string;              // name of the output folder; same pattern (E058)
  lang?: Lang;                   // language shown first; default "ar"
  langs?: Lang[];                // one or two distinct values that include `lang` (E022); default in section 1.2
  modes?: Mode[];                // what the document promises (section 2.1)
  complexity?: "low" | "medium" | "high";
  basis?: Basis;
  summary?: Text;                // the mental model to retain, 2 to 5 sentences
  frame?: { what: Text; does: Text; solves?: Text; why?: Text; fits?: Text };
  objectives?: Text[];           // what the reader will be able to explain afterwards
  analogy?: { text: Text; limits: Text };   // `limits`: where the analogy stops being accurate
  caveats?: Text[];              // simplifications, unknowns, things not verified
  consulted?: string[];          // files read but not quoted; path grammar of section 3.2
}

type Mode = "overview" | "deep" | "flow" | "architecture" | "interactive" | "debug"
          | "compare" | "changes" | "teach" | "algorithm" | "data" | "what-if" | "quick";
```

- `meta.frame` answers the five opening questions: `what` (what is this), `does` (what does
  it do), `solves` (what problem does it solve), `why` (why does it exist), `fits` (where
  does it fit). The landing state that shows it is `viewer.md` section 2.0.
- `meta.subject` and `meta.project` name the output. Their defaults and the output path are
  in `overview.md` section 8.
- A glossary entry without `id` takes `term` as its id when `term` matches the `Id` pattern;
  otherwise it has no id and cannot be the target of a `#term:` link.
- `legend` declares custom kinds. `icon` names a built-in kind and shows that kind's icon.
- The document never names a read root, an absolute path or the author's machine.

### 2.1 Modes

`meta.modes` records which modes the document was written for. `W400` is raised for each
listed mode whose ingredient is missing, and when both `quick` and `deep` are listed.

| mode | required ingredient |
|---|---|
| `overview` | a view of level 1 |
| `deep` | views on at least three different levels |
| `flow` | a flow that at least one view is bound to |
| `architecture` | a `graph` view |
| `interactive` | at least one input (in a flow, or `inputs` or `params` of a view) |
| `debug` | a scenario with `outcome: "failure"` and a `hypotheses` block |
| `compare` | a `compare` view |
| `changes` | a `changes` view |
| `teach` | a `tour` |
| `algorithm` | an `algorithm` view |
| `data` | a `data` view |
| `what-if` | at least one input |
| `quick` | exactly one view that is not hidden, and no `tour` |

## 3. Entities, sources, kinds

### 3.1 Entities and kinds

```ts
type BuiltinKind =
  | "actor" | "ui" | "client"                                   // blue: people and frontends
  | "service" | "process" | "function" | "worker" | "model"
  | "agent" | "tool" | "auth"                                   // purple: processing and intelligence
  | "decision"                                                  // orange: decisions and conditions
  | "store" | "data" | "cache" | "queue" | "file" | "event"     // cyan: data and storage
  | "external" | "network" | "note"                             // gray: outside our control, annotations
  | "concept" | "state"                                         // teal: ideas and states
  | "start" | "end" | "success" | "error";                      // terminals

type Kind = BuiltinKind | Id;   // an Id must be a `legend` key (E012)

interface Entity {
  name: Label;
  kind?: Kind;                  // default "process"
  icon?: BuiltinKind;           // default: the icon of `kind`
  sub?: Label;                  // secondary line inside the node: technology, type, file
  summary?: Text;               // what it is, one sentence
  does?: Text;                  // what it does
  why?: Text;                   // why it exists
  receives?: Text | Text[];     // inputs
  produces?: Text | Text[];     // outputs
  dependsOn?: Id[];             // entities it depends on, in addition to edges
  tags?: string[];
  files?: string[];             // repository-relative paths this entity lives in; path grammar of section 3.2
  refs?: Ref | Ref[];           // evidence
  status?: Status;
  note?: Text;                  // short caveat shown next to the status
  details?: Block[];            // internals: functions, configuration, data structures
  advanced?: Block[];           // failure modes, bottlenecks, trade-offs
  drill?: Id;                   // view that shows this entity's inside
}
```

`Entity.files` and `meta.consulted` are never read into the document. The renderer checks
that each path exists under the read root or appears in an embedded diff; a path that does
not is listed in `rendered.missingFiles` and raises `W278`.

### 3.2 Sources

```ts
interface Source {
  // Exactly one of `path`, `code`, `cite` (E051).
  path?: string;                // a file under the read root; the renderer reads it
  code?: string;                // inline snippet written by the author: pseudocode, a conceptual example
  cite?: Cite;                  // an external paper, standard or page

  lines?: [number, number];     // with `path`: 1-based inclusive range that is the source; default the whole file
  expect?: string;              // with `path`: text that must occur in the range; guards against drift
  optional?: boolean;           // with `path`: a missing file is W275 instead of E052; default false
  lang?: string;                // with `path` or `code`; section 3.3
  symbol?: string;              // human label: "login()", "class OrderService"
  note?: Text;
}

interface Cite { title: string; author?: string; year?: number; url?: string; section?: string }
```

Rules for `path`:

1. The read root comes from the CLI (`overview.md` section 7), never from the document.
2. Path grammar: relative, `/` as the only separator, at most 400 characters. Rejected: an
   absolute path, a `..` segment, a leading `~`, a backslash, a NUL character and a `:`
   (drive, device and stream names). The real path of the target lies inside the real path
   of the root. A violation, a missing file and a file on the deny-list of section 10.5 are
   all `E052`.
3. The target is a regular file of at most 2 MB that is valid UTF-8 and has no NUL byte in
   its first 8 KB (`E055`). A line longer than 1000 characters is cut and ends with `…`.
4. When the root is a git work tree, a path that git ignores is `E056`.
5. `expect` has at most 500 characters and may span lines. It must occur in the text of the
   source's range (the `lines` range, or the whole file) as read by the renderer, whether or
   not those lines are embedded (`E053`).

What is embedded:

- A source that no `Ref` and no `#src:` link names is dropped and not embedded (`W280`).
- For a `path` source the renderer embeds only the lines that references ask for. A
  reference with lines asks for those lines. A reference without lines asks for the `lines`
  range of the source, or for lines 1 to 60 when the source has no `lines`. Each requested
  range is widened by 3 lines on both sides and clipped to the file; overlapping and
  adjacent ranges are merged.
- One source embeds at most 400 lines and all sources together at most 300 KB. A cut is
  marked `truncated` and raises `W274`.
- A `code` source has at most 400 lines and 20000 characters and is embedded as written.
- A `cite` source has no excerpt. The viewer lists it as a citation.
- Every line of a `Ref` lies inside the range of its source (`E050`).

### 3.3 Languages of code

`lang` matches `^[a-z0-9+#-]{1,20}$` (`E007`). An alias is replaced by its canonical name.
Without `lang`, a `path` source takes the language of its file extension and a `code` source
is `text`. A `lang` outside this table is shown as plain text and raises `W277` once per
document.

| `lang` | aliases | file extensions | colouring |
|---|---|---|---|
| `markup` | `html`, `xml`, `svg` | `.html` `.htm` `.xml` `.svg` | markup grammar |
| `css` | | `.css` | css grammar |
| `javascript` | `js`, `jsx`, `mjs`, `cjs` | `.js` `.mjs` `.cjs` `.jsx` | javascript grammar |
| `typescript` | `ts`, `tsx` | `.ts` `.tsx` `.mts` `.cts` | typescript grammar |
| `python` | `py` | `.py` | python grammar |
| `bash` | `sh`, `shell`, `zsh` | `.sh` `.bash` `.zsh` | bash grammar |
| `json` | | `.json` | json grammar |
| `sql` | | `.sql` | sql grammar |
| `go` | | `.go` | go grammar |
| `rust` | `rs` | `.rs` | rust grammar |
| `java` | | `.java` | java grammar |
| `c` | | `.c` `.h` | c grammar |
| `cpp` | `c++` | `.cpp` `.cc` `.cxx` `.hpp` `.hh` | cpp grammar |
| `yaml` | `yml` | `.yaml` `.yml` | yaml grammar |
| `markdown` | `md` | `.md` | markdown grammar |
| `diff` | `patch` | `.diff` `.patch` | diff grammar |
| `dart` | | `.dart` | clike grammar, approximate |
| `kotlin` | `kt` | `.kt` `.kts` | clike grammar, approximate |
| `swift` | | `.swift` | clike grammar, approximate |
| `csharp` | `cs`, `c#` | `.cs` | clike grammar, approximate |
| `php` | | `.php` | clike grammar, approximate |
| `ruby` | `rb` | `.rb` | clike grammar, approximate |
| `clike` | | | clike grammar |
| `pseudo` | | | the pseudocode grammar of `viewer.md` section 2.3 |
| `text` | `plain`, `txt` | `.txt` and every other extension | none |

The grammars are the vendored ones named in `overview.md` section 3, except `pseudo`, which
the engine defines (`viewer.md` section 2.3). `dart`, `kotlin`, `swift`, `csharp`, `php` and
`ruby` have no grammar of their own in the bundle and use `clike`. The viewer says
"approximate colouring" where the table does.

## 4. Rich blocks

Blocks appear in `Entity.details`, `Entity.advanced`, `View.notes`, `NotesView.blocks`,
`Step.blocks` and the `example` of a tour stop. A bare `Text` is accepted wherever a `Block`
is and means a paragraph. An object is a block when it has the key `t`, and a `Text`
otherwise. Block behaviour on screen is `viewer.md` section 2.10.

```ts
type Block =
  | Text
  | { t: "h"; text: Label }
  | { t: "p"; text: Text }
  | { t: "list"; items: Text[]; ordered?: boolean }
  | { t: "callout";
      tone: "info" | "tip" | "warn" | "danger" | "analogy" | "model" | "question" | "conflict";
      title?: Label; text: Text; limits?: Text; refs?: Ref | Ref[] }
  | { t: "kv"; rows: Array<[Label, Text]> }
  | { t: "table"; head: Label[]; rows: Text[][] }          // every row has head.length cells
  | { t: "code"; ref: Ref }
  | { t: "code"; code: string; lang?: string; highlight?: number[]; title?: Label }
  | { t: "json"; value: Json; title?: Label; marks?: Marks; format?: DataFormat }
  | { t: "diff"; before: Json; after: Json; title?: Label; marks?: Marks; labels?: [Label, Label] }
  | { t: "log"; lines: Array<string | { text: string; level?: "info" | "warn" | "error" | "debug"; highlight?: boolean }>;
      title?: Label; basis: Basis; origin?: Origin }
  | { t: "trace"; error: string;
      frames: Array<{ fn: string; ref?: Ref; at?: string; ours?: boolean }>;
      title?: Label; basis: Basis; origin?: Origin }
  | { t: "steps"; title?: Label; items: Text[] }            // checklist: reproduction, verification
  | { t: "proscons"; pros: Text[]; cons: Text[]; title?: Label }
  | { t: "cards"; items: Array<{ title: Label; text?: Text; kind?: Kind; link?: string; status?: Status }> }
  | { t: "hypotheses"; items: Array<{ claim: Text;
      state: "confirmed" | "suspected" | "ruled-out" | "untested";
      for?: Text[]; against?: Text[]; refs?: Ref | Ref[] }> }
  | { t: "quiz"; q: Text; options: Text[]; answer: number; why?: Text }
  | { t: "formula"; tex: string; text?: Text }
  | { t: "figure"; view: Id; height?: number };
```

- `callout` with tone `conflict` states that two pieces of evidence disagree (documentation
  against code); its `refs` point at both. `limits` belongs to tone `analogy`.
- `log` and `trace` hold only text that the user supplied or the author observed. `basis`
  is required on both; `runtime` or `recorded` needs `origin` (`E059`). `trace.error` is
  the error line; in a frame, `fn` is the function, `at` a location text such as
  `orders.ts:42`, `ref` opens the code, and `ours` marks a frame in the user's own code.
- `quiz.answer` and every `predict.answer` is the 0-based index into `options`. `options`
  has 2 to 6 entries.
- `diff.labels` names the two sides; the default is Before and After. `diff.marks` paths
  refer to `after`; `removed` and `rejected` paths refer to `after` or to `before`.
- `formula.tex` has at most 2000 characters. The renderer converts it (section 10.11). When the
  conversion fails the block shows `tex` as left-to-right text and `W276` is raised.
- `figure.view` names a view whose type is not `notes`, `compare` or `custom` (`E063`). A
  view shown as a figure renders no blocks, so figures do not nest. `height` is 120 to 2000
  pixels, default 320.
- `cards.items[].link` follows section 1.4.
- No template (section 5.8) is evaluated inside a block, a source or a code string.

### 4.1 Data formats

`format` says how a `Json` value is drawn. The default is `json`.

```ts
type DataFormat = "json" | "text" | "table" | "tokens" | "vector" | "matrix";
```

| format | required value shape | paths that `marks` may use |
|---|---|---|
| `json` | any `Json` value | the whole grammar of section 4.2 |
| `text` | a string | only the empty path |
| `table` | an array of objects whose values are strings, numbers, booleans or null; the columns are the union of the keys in first-seen order | `[row]` and `[row].column` |
| `tokens` | an array of strings, or an array of `{ t: string; id?: number }` | `[n]` |
| `vector` | an array of numbers | `[n]` |
| `matrix` | an array of arrays of numbers that all have the same length, or `{ rows: string[]; cols: string[]; values: number[][] }` with `values` of `rows.length` by `cols.length` | `[r][c]`, and `values[r][c]` for the object form |

A value that does not have the shape of its format is `E074`.

### 4.2 Marks and JSON paths

```ts
type Mark  = "added" | "removed" | "modified" | "transformed" | "rejected" | "masked";
type Marks = Record<string /* JSON path */, Mark | { mark: Mark; note?: Text; type?: string }>;
```

`type` is a declared type shown next to the field, for example `ISO-8601 date` or
`float32[768]`.

Path grammar:

```
path    = "" | first { segment }
first   = key | index | quoted
segment = "." key | index | quoted
key     = [A-Za-z_$][A-Za-z0-9_$]*
index   = "[" digits "]"               0-based position in an array
quoted  = "[" JSON string "]"          any key: ["X-User-Id"], ["اسم"]
```

- The empty path is the whole value. A path into a root array starts with an index.
  Examples: `user.email`, `items[0].price`, `[2]`, `headers["X-User-Id"]`.
- Paths are resolved with own-property checks only.
- A mark `added`, `modified`, `transformed` or `masked` resolves in the value it is written
  on. A mark `removed` or `rejected` resolves in that value or in its diff base
  (section 5.9). A path that cannot be resolved statically is `E073`. A whole-string
  template (section 5.8) is treated as a leaf, and a path below it is not checked.
- A `removed` or `rejected` mark that resolves in neither value at run time is dropped and
  raises `W302`.
- On a step, `marks` paths refer to `data` for a step with `from` and `to`, and to `out`
  (or to `in` when there is no `out`) for a step with `at`.
- Explicit marks override automatic marks (section 5.9) on the same path.

## 5. Flows: step-based execution scenarios

A flow is one operation described as scenarios made of steps. A flow is declarative: inputs,
`select` rules, `when` conditions and templates. It contains no code. Any number of views can
bind to the same flow. Which views share one playback position is defined by the cursor
table in `engine.md` section 3; this chapter defines what a flow means.

### 5.1 Shapes

```ts
interface Flow {
  title?: Label;
  basis?: Basis;
  origin?: Origin;               // required when the effective basis is runtime or recorded (E059)
  inputs?: Input[];              // editable example inputs and what-if switches
  select?: Array<{ when?: Expr; use: Id; because?: Text }>;   // section 5.5
  watch?: Watch[];               // tracked state variables
  scenarios: Scenario[];         // at least one
}

interface Watch {
  id: Id;                        // variable name (section 1.5)
  label?: Label;
  init?: Json;                   // default null; may hold templates
  unit?: string;
  type?: string;                 // declared type shown next to the value
  at?: Id;                       // the entity that holds this variable
}

interface Scenario {
  id: Id;
  title: Label;
  outcome?: "success" | "failure" | "partial" | "neutral";   // default "neutral"
  desc?: Text;
  basis?: Basis;
  origin?: Origin;
  given?: Record<Id, Json>;      // input values that lead to this scenario
  when?: Expr; because?: Text;   // rule written next to the scenario (section 5.5)
  extends?: Id; upto?: Id;       // section 5.3
  init?: { set?: Record<Id, Json>; badge?: Record<Id, Label> };   // state before the first beat
  failure?: { step?: Id; state: "confirmed" | "suspected"; cause?: Text; affected?: Id[] };
  steps: Array<Step | Use>;      // at least one step after expansion
}

type Use = { use: Id; from?: Id; upto?: Id };   // copies steps of another scenario (section 5.3)

type StepKind = "request" | "response" | "event" | "query" | "store" | "schedule"
              | "render" | "compute" | "decision";
type Outcome  = "ok" | "error" | "warn" | "wait" | "retry" | "skip" | "info";

interface Step {
  id?: Id;                       // default "<scenarioId>.<n>" (section 5.3)
  // Exactly one of: (`from` and `to`) or `at` (E041). `from` differs from `to`.
  from?: Id; to?: Id;            // something travels between two elements
  at?: Id;                       // work happens inside one element
  via?: Id;                      // the edge this step travels on (section 5.11)
  label: Label;                  // short caption: "POST /orders", "validate body"
  text?: Text;                   // explanation of the step, shown in the caption strip
  kind?: StepKind;               // default in section 5.10
  outcome?: Outcome;             // execution result; default "ok"
  status?: Status;               // evidence (section 1.3)
  attempt?: number | string;     // attempt number of a retried call: an integer from 1, or one template
  when?: Expr;                   // the step exists only when this is truthy; inputs only
  data?: Json;                   // payload of a from/to step
  in?: Json; out?: Json;         // what an `at` step received and produced
  format?: DataFormat;           // applies to every payload of the step
  marks?: Marks;
  channel?: string;              // ^[A-Za-z0-9_.-]{1,32}$; section 5.9
  against?: Id | "first" | "none";   // diff base (section 5.9)
  set?: Record<Id, Json>;        // new values of watch variables
  unset?: Id[];                  // watch variables to remove
  badge?: Record<Id, Label | null>;   // sticky badge on an element: {"cache": "HIT"}; null clears
  calc?: Calc[];                 // intermediate calculations
  decision?: { q: Label; a: Label; options?: Array<Label | { label: Label; to?: Id }> };
  refs?: Ref | Ref[];            // code evidence, highlighted in the code panel
  par?: string;                  // ^[A-Za-z0-9_.-]{1,32}$; consecutive steps with the same key form one beat
  async?: boolean;               // fire-and-forget: the sender does not wait; default false
  focus?: Id[];                  // extra elements to highlight
  dur?: number | string;         // relative duration: 0.1 to 100, default 1, or one template over inputs
  blocks?: Block[];              // logs, traces and notes attached to the step
  predict?: { q: Text; options: Text[]; answer: number; why?: Text };
}

type Calc = { label?: Label; expr: Expr; unit?: string }
          | { label?: Label; show: string; value: Json; unit?: string };
```

- `data` belongs to a step with `from` and `to`; `in` and `out` belong to a step with `at`
  (`E041`).
- A step with outcome `skip` did not run. It visits nothing and carries no `set`, `unset` or
  `badge` (`E041`).
- `calc` with `expr`: the engine evaluates the expression in the scope that step fields see
  after the step (section 5.8) and shows the expression, the expression with values
  substituted, and the result. `calc` with `show`: `show` is the formula as text and `value`
  its result; nothing is evaluated.
- `blocks` are shown with the step. A `log` or `trace` block here follows section 4.
- `attempt` is shown with outcome `retry` and on a repeated call. A template must give an
  integer from 1 to 999.

### 5.2 Inputs

```ts
interface Input {
  id: Id;                        // variable name (section 1.5)
  label: Label;
  type: "number" | "range" | "text" | "toggle" | "select" | "list";
  value: Json;                   // the default value
  min?: number; max?: number; step?: number; unit?: string;
  options?: Array<{ value: string | number | boolean; label: Label }>;
  itemType?: "number" | "string";       // for "list"; default "number"
  maxItems?: number; maxLength?: number;
  validate?: Expr; error?: Text;        // `error` is shown while `validate` is falsy
  help?: Text;
  target?: Id;                   // the entity this control belongs to (section 5.11)
  apply?: "live" | "restart";    // simulation and chart inputs only; default "live"
}
```

| type | `value` | fields that apply | accepted values |
|---|---|---|---|
| `number` | a finite number | `min`, `max`, `step` (default 1), `unit` | a finite number inside `min` and `max` when they are given |
| `range` | a finite number | `min` and `max` (both required), `step` (default `(max - min) / 100`), `unit` | a number inside `min` and `max` |
| `text` | a string | `maxLength` (1 to 2000, default 200) | a string of at most `maxLength` characters |
| `toggle` | a boolean | none | `true` or `false` |
| `select` | one of the option values | `options` (required, 2 to 50) | a value equal to one option value |
| `list` | an array of numbers or strings | `itemType`, `maxItems` (1 to 200, default 24), `maxLength` per string item (default 40), `min`, `max` per number item | an array of at most `maxItems` items of `itemType` |

- `min` is not greater than `max`; `step` is greater than 0; the default `value` is accepted
  by its own type row (`E046`).
- `validate` names inputs only. `validate`, `min` and `max` describe what the control
  accepts, not what the explained system accepts: a value the system rejects is a normal
  input that leads to a failure scenario.
- `apply` is used by `simulation` and `chart` inputs: `live` applies a new value to the
  running state, `restart` restarts the view with it. Flow inputs and `algorithm` inputs
  ignore `apply`.
- `target` names the element that the input acts on, for example the database that a
  toggle switches off. The viewer shows the state of the control on that element and
  repeats the control in its description (`viewer.md` section 2.5.4). It resolves like a
  step endpoint (section 5.11).
- A value that the control does not accept is kept as a draft and does not reach the flow
  (`viewer.md` section 2.5).

### 5.3 Step identity and expansion

- A step written in a scenario without `id` gets the id `<scenarioId>.<n>`, where `n` counts
  the steps written in the `steps` of that scenario from 1. `Use` items are not counted.
- The **expanded steps** of a scenario are built once, without inputs:
  1. When the scenario has `extends`: the expanded steps of that scenario, up to and
     including the step `upto`, or all of them when `upto` is absent.
  2. Then each item of `steps` in order. A `Step` is appended. A `Use` item appends the
     expanded steps of the scenario `use` from the step `from` (default: its first step) to
     the step `upto` (default: its last step), both included.
- `extends` with `upto` means the same as a first item `{ "use": <extends>, "upto": <upto> }`.
- A copied step keeps its id and stays the same step as the one it copies.
- `extends` and `use` name scenarios of the same flow. Chains are allowed, a cycle is an
  error. `from` and `upto` name step ids of the expanded steps of the named scenario, `from`
  is not after `upto`, and neither bound splits a run of steps that share a `par` key
  (all `E042`). `upto` and `from` never take a number.
- Step ids are unique among the steps written in one flow and among the expanded steps of
  one scenario (`E010`). Copying the same step twice into one scenario is therefore an error.
- A scenario with `extends` starts from the `init` of the scenario it extends; its own
  `init` entries win per key. `Use` items never copy `init`.
- An expanded scenario has 1 to 500 steps (`E006`).
- A default id changes when a step is inserted before it. `W235` is raised when `upto`,
  `from`, `against`, `failure.step`, a tour `at.step`, a `#step:` link or a sequence frame
  names a default id; give such a step an explicit `id`.

### 5.4 Resolution and beats

`resolve(flow, scenarioId, inputs)` is a pure function. It returns the steps on screen, the
beats, and the complete state for every position. It runs again on every change of the
inputs or of the scenario; a running animation is cancelled, never queued.

1. Take the expanded steps of the scenario.
2. Remove every step whose `when` is falsy. `when` names inputs only and is evaluated after
   expansion and after default ids are assigned, so ids, `from` and `upto` never move when
   inputs change.
3. Group the remaining steps into **beats**: a beat is a maximal run of consecutive steps
   with the same `par` key, or one step without `par`.
4. Compute the state before the first beat and after every beat (section 5.7), evaluating
   templates as section 5.8 states.

- A playback position is a beat. `pos` runs from -1 (before the first beat) to
  `beats - 1`. The step counter, the scrubber, `seek`, the position in a link or in the URL
  hash, the compare position and the landing rule all count beats.
- All steps of a beat are current together. Their `set`, `unset` and `badge` apply in
  written order. Two steps of one beat do not `set` or `unset` the same variable and do not
  badge the same element (`E047`).
- A flow is one linear order of beats. Work that overlaps over several steps is drawn with a
  `timeline` view and explicit `spans` (section 6.3).
- `dur` scales the travel time of a step. The duration of a beat is given by the formula in
  `viewer.md` section 2.4.2. A `dur` template names inputs only; a result outside 0.1 to
  100 is clamped.

### 5.5 Pick rule

`select` rules choose the scenario from the inputs. The first rule whose `when` is truthy
wins and the viewer shows its `because`.

- `select` needs `inputs`. Every rule except the last has a `when`; the last rule has none.
  `use` names a scenario of the flow (all `E043`). `when` names inputs only (`E044`).
- Rules can be written next to the scenarios instead: when the flow has no `select` and a
  scenario has `when`, the rules are the scenarios that have `when`, in document order,
  followed by one last rule for the first scenario without `when`. Writing both `select`
  and `Scenario.when`, or giving every scenario a `when`, is `E043`.
- `because` on a scenario without `when` is the `because` of that last rule.

A cursor picks its scenario in one of three modes.

| mode | meaning |
|---|---|
| `auto` | the scenario is the one the rules choose for the current inputs; every input edit runs the rules again |
| `manual(S)` | the reader picked S; S stays until the reader picks another scenario or presses Follow inputs; input edits only re-evaluate templates and `when` |
| `fixed(S)` | a view or a compare pane names `scenario: S`; the scenario never changes and the scenario menu is not offered |

- Start: `fixed(S)` when the view or pane has `scenario`. Otherwise `auto` when the flow has
  rules. Otherwise `manual(S)`, where S is the first scenario of the flow.
- Inputs at start: an `auto` cursor starts with the default inputs. A `fixed(S)` cursor and
  a cursor that starts as `manual(S)` start with the default inputs overlaid by `S.given`.
- The starting scenario of a flow is the one its rules choose for the default inputs, or
  its first scenario when it has no rules. `W232` is raised when the starting scenario has
  `outcome: "failure"` and `meta.modes` does not include `debug`: put the success scenario
  first, or choose default inputs that lead to it.
- Picking S by hand (scenario menu, a `#scenario:` or `#step:` link, a tour stop, a decision
  option with `to`, `VX.scenario`) in a flow with rules:
  1. inputs := the current inputs overlaid by `S.given`. If the rules now choose S, the mode
     becomes `auto`.
  2. Otherwise inputs := the default inputs overlaid by `S.given`. If the rules now choose S,
     the mode becomes `auto`.
  3. Otherwise the mode becomes `manual(S)` with the inputs of step 2, and the scenario
     strip (`viewer.md` section 2.5) states that the scenario was picked by hand and which
     scenario the rules would choose.
- Picking S by hand in a flow without rules: inputs := the current inputs overlaid by
  `S.given`; the mode is `manual(S)`.
- Picking the scenario that is already on screen changes nothing: neither the inputs nor
  the mode. A `fixed` cursor ignores every pick.
- Follow inputs sets the mode to `auto`. It exists only in a flow with rules.
- Keys of `given` are input ids and each value is accepted by its input (`E046`).
- For every scenario that has `given` and is used by a rule, the rules applied to the
  default inputs overlaid by `given` choose that scenario (`E045`).
- `W231` is raised for a scenario that no rule uses in a flow that has rules.

### 5.6 Landing

When the beats of a cursor change (an input edit, or another scenario), the position becomes
`pos = min(oldPos, k - 1)`: `oldPos` is the position before the change and `k` is the number
of leading beats that are the same in the old and the new list. The position never moves
forward and never passes beat `k - 1`, the last common beat. The fork mark
(`viewer.md` section 2.4.5) sits on beat `k`, the first beat that differs.

- Two beats are the same when they have the same number of steps and each pair of steps is
  the same step.
- Two steps are the same step when they are the same written step (a copy made by `extends`
  or `use` counts as the step it copies), or when the two written steps are deep-equal after
  `id` is ignored.
- Playback pauses. A position of -1 stays -1.
- An input edit takes effect 150 ms after the last change of that control.
- A `#step:` link, a tour stop and `VX.seek` set the position explicitly after the scenario
  is picked.
- A position given as a step (a `#step:` link, a tour `at.step`, `failure.step`) is the beat
  of that step. When the step is not among the steps on screen, because its `when` is falsy
  or because a `fixed` cursor shows another scenario, the position is the beat of the
  nearest earlier step, in the expanded steps of the scenario that the link, the stop or
  the failure belongs to, that is on screen, or -1 when there is none.

### 5.7 State

For every position the engine holds: the value of every watch variable, the badges, the
visited elements and edges, and the current steps. Seeking to any position is exact in both
directions.

- Before the first beat: every watch variable takes its `init` (default `null`), in
  declaration order. Then `Scenario.init.set` replaces the listed variables and
  `Scenario.init.badge` sets badges.
- `set`: the keys are watch ids (`E048`). `null` is a value. All values of one step are
  computed first and then assigned together.
- `unset`: the listed watch variables become absent. An absent variable is shown as empty
  and reads as `null` in an expression.
- `badge`: a `Label` puts a sticky badge on the element; `null` removes it.
- `watch[].at` shows the variable on that element. `watch[].type` is shown as its type.

### 5.8 Templates

`{{ expr }}` inside a string is replaced by the value of the expression (section 9).
`\{{` writes a literal `{{`.

| field | names it may use | state it sees |
|---|---|---|
| `Step.when`, `Step.dur`, `select[].when`, `Scenario.when`, `Input.validate` | inputs | none |
| `select[].because`, `Scenario.because`, `Scenario.desc`, `Input.error` | inputs | none |
| `watch[].init` | inputs and the watch variables declared before it | the `init` values assigned so far |
| `Scenario.init.set`, `Scenario.init.badge` | inputs and watch variables | after every `watch[].init` |
| `Step.in` and the values of `Step.set` | inputs and watch variables | before the step |
| `Step.label`, `text`, `data`, `out`, `badge`, `decision`, `attempt`, `predict`, `calc[].expr` | inputs and watch variables | after the step |

- "Before the step" inside a beat means after the earlier steps of the same beat.
- Templates are evaluated in no other field. In any other `Label` or `Text` of a flow, a
  scenario or a step, an unescaped `{{` is `E044`. Blocks, sources, code strings, log lines,
  stage values and views are never template-evaluated and may contain `{{` freely.
- Strings inside `data`, `in`, `out`, `set` and `watch[].init` are template-evaluated only
  when the flow declares `inputs` or `watch`.
- In a `Json` position, a string that is exactly one template takes the type and value of the
  expression. Any other string gets each template replaced by text: a string as it is, a
  number in its shortest decimal form, `true`, `false`, `null`, and an array or an object as
  compact JSON.
- In a `Label` or `Text`, mini-markdown is parsed first and template values are then inserted
  as text. An inserted value is isolated for direction and is never scanned again for markup
  or templates.
- A `set` value that is exactly one template is a calculation: the viewer shows the
  expression, the expression with values substituted, and the result.
- An evaluation error (section 9.4) in a template shows a marked placeholder with the
  message, assigns nothing for that key, and is recorded in `VX.errors`. In `when`,
  `select[].when` and `validate` an error counts as false and is recorded the same way.
- `validate` evaluates every template with the default inputs and with the default inputs
  overlaid by each `given`; an error there is `E044`.
- A scenario whose effective basis is `runtime` or `recorded` contains no template and no
  `when`, because a recorded run is not recomputed (`E049`).

### 5.9 Snapshots, channels and automatic marks

- A step with `from` and `to` has one snapshot: `data`. A step with `at` has up to two: `in`,
  then `out`.
- `out` is compared with `in` of the same step when both are objects, or both are arrays,
  and they share at least one top-level key or index. Otherwise the two are shown side by
  side without automatic marks.
- The first snapshot of a step that has a `channel` is compared with the nearest earlier
  snapshot of the same channel in playback order. Inside a beat, playback order is written
  order.
- A step without `channel`, and the first snapshot of a channel, get no automatic marks from
  an earlier step.
- `against` replaces the base of the first snapshot of the step: a step id means the last
  snapshot of that step, which must come earlier in the expanded steps and carry a payload
  (`E034`); `"first"` means the first snapshot of the channel and needs `channel` (`E041`);
  `"none"` switches every automatic mark of the step off, including `in` against `out`.
  When the named step is not on screen because its `when` is falsy, the first snapshot has
  no base.
- Automatic marks: `added` for a path that exists only in the newer value, `removed` for a
  path that exists only in the base, `modified` for a leaf whose value differs. The other
  marks are written by the author only.
- Arrays are compared by the first of `id`, `key`, `name` that every element of both arrays
  has as a string or number; otherwise by position.
- The steps of a `data` view are compared inside the stage list of that view (section 6.4).

### 5.10 Kinds and outcomes

`kind` says what a step is. `outcome` says how it ended.

| kind | class | arrow of a from/to step |
|---|---|---|
| `request` | outbound | solid line, filled head |
| `query` | outbound | solid line, filled head |
| `store` | outbound | solid line, filled head |
| `schedule` | outbound | solid line, filled head |
| `event` | outbound | solid line, open head |
| `response` | reply | dashed line, open head |
| `render` | local | solid line, filled head |
| `compute` | local | solid line, filled head |
| `decision` | local | solid line, filled head |

- A step with `async: true` is drawn with the open head of `event` whatever its kind.
- Each kind has its own glyph (`viewer.md` section 3.1). A step with `at` draws no arrow.
- Default kind, assigned on the expanded steps, first match: `decision` for a step that
  has `decision`; `compute` for a step with `at`; `event` for a from/to step with
  `async: true`; `response` for a from/to step from B to A when, among the earlier steps of
  the expanded scenario, the outbound steps from A to B without `async` outnumber the reply
  steps from B to A; otherwise `request`. A written `kind` always wins, and `kind: "decision"`
  does not need a `decision` field.

| outcome | meaning |
|---|---|
| `ok` | the step did what it should |
| `error` | the step failed |
| `warn` | the step succeeded with a problem worth noticing |
| `wait` | the step is blocked or waiting |
| `retry` | the step is a repeated attempt; `attempt` gives its number |
| `skip` | the step did not run |
| `info` | a remark that is not an action |

### 5.11 Endpoints and edges

`from`, `to` and `at` name elements by id. The same id is the id of an entity, of a graph
node and of a sequence participant, so one flow plays on several views.

Each graph view (and each side of a `changes` view) resolves an endpoint in this order:

1. the node of the view with that id;
2. otherwise the first node of the view whose `covers` lists that id;
3. when the node found lies inside a collapsed group, the outermost collapsed ancestor group
   of that node, which is the one on screen;
4. otherwise the endpoint is off-view.

- When both endpoints resolve to the same element, the step is shown on that element as if
  it had `at`. How an off-view endpoint is shown is `viewer.md` section 3.1. Playback never
  expands a group.
- A sequence view resolves an endpoint to the participant with that id. A view without
  `participants` has every endpoint of its flow as a participant.
- `E040`: a view names a flow that does not exist; or an id in `from`, `to`, `at`, a `badge`
  key, `focus`, `watch[].at`, `Input.target` or `failure.affected` is resolved by none of
  the graph, sequence and changes views bound to the flow (rules 1 and 2 above, or a
  participant). A flow bound only to `data` views is not checked. A flow that no view binds
  is not checked and raises `W280`.
- `W301`: once per graph view and scenario when the view is bound to the flow and leaves at
  least one endpoint of that scenario off-view.

The edge a from/to step travels on, when its two ends resolve to different elements of a
graph view:

1. the edge whose `id` equals `via`, when it connects the two elements in either direction;
2. otherwise the first edge of the view from the `from` element to the `to` element;
3. otherwise the first edge from the `to` element to the `from` element, travelled backwards
   and drawn in the style of the step, without a warning;
4. otherwise a temporary dashed connector. `W300` is raised for this case only: both ends
   resolve to different visible nodes of the view and no edge connects them in either
   direction.

`via` names an explicit edge `id` of at least one graph view bound to the flow (`E034`). A
view that has no edge with that id ignores `via`.

### 5.12 Decisions, predictions and failures

- `decision.q` is the question, `decision.a` the branch taken. `options` lists every branch,
  including the taken one; exactly one option has a label deep-equal to `a` (`E041`). A bare
  `Label` option means `{ label }`.
- An option with `to` can be taken by the reader. `to` names a scenario of the same flow
  (`E043`), and the option whose label equals `a` has no `to` (`E041`). Choosing an option
  is the same event as picking that scenario by hand (section 5.5). By the landing rule
  (section 5.6) the position does not pass the last common beat, so the beat after it shows
  the other branch.
- The branch that another scenario takes is a step of that scenario with its own `a`. A
  decision step copied by `use` or `extends` keeps its `a` and its options.
- A `decision` belongs to a step with `at` or to a step with `from` and `to`. `a` is
  compared with the option labels as written, before templates are evaluated.
- `predict` asks the reader before the step is revealed. `options` has 2 to 6 entries and
  `answer` is the 0-based index of the right one (`E005`). When and how it is asked is
  `viewer.md` section 2.6.
- `Scenario.failure` describes where a scenario fails. `step` is the failing step; it
  defaults to the first expanded step with outcome `error`, and one of the two must exist
  (`E034`). `state` says whether the cause is `confirmed` or `suspected`. `cause` explains
  it. `affected` lists the elements downstream of the failure. The viewer shows the failing
  element and the affected path before playback (`viewer.md` section 3.1).

## 6. Views

```ts
type View = GraphView | SequenceView | TimelineView | DataView | AlgorithmView | SimulationView
          | ChartView | CompareView | ChangesView | NotesView | CustomView;

interface ViewBase {
  id: Id;
  type: "graph" | "sequence" | "timeline" | "data" | "algorithm" | "simulation" | "chart"
      | "compare" | "changes" | "notes" | "custom";
  title: Label;
  level?: 1 | 2 | 3 | 4 | 5;     // 1 big picture, 2 components, 3 flow, 4 internals, 5 advanced; default in section 8.3
  intro?: Text;                  // lead shown when nothing is selected
  basis?: Basis;
  notes?: Block[];               // "About this view" in the inspector
  hidden?: boolean;              // not in navigation; reachable from compare, figure, drill; default false
  parent?: Id;                   // breadcrumb parent for drill-down views
}
```

A view field `flow` takes a flow id or an inline `Flow`. An inline flow is moved into `flows`
under a generated id (section 8.1). A view field `scenario` names a scenario of that flow
(`E043`) and makes the view's cursor `fixed` (section 5.5).

### 6.1 `graph`: architecture, components, dependencies, flowcharts, state machines, ERDs, trees, concept maps

```ts
interface GraphView extends ViewBase {
  type: "graph";
  variant?: "architecture" | "flowchart" | "state" | "dependency" | "concept" | "erd"
          | "class" | "tree" | "network";                 // default "architecture"
  layout?: { mode?: "layered" | "lanes" | "radial" | "grid" | "manual";
             dir?: "TB" | "LR";
             spacing?: "compact" | "normal" | "roomy";    // default "normal"
             sameAs?: Id };                               // take node positions from another graph view
  nodes?: Array<Id | GraphNode>; // a string is an entity id
  groups?: Group[];
  edges?: Edge[];
  flow?: Id | Flow;              // execution scenarios played on this graph
  scenario?: Id;
}

interface GraphNode {
  id: Id;                        // when it equals an entity id, the entity's fields are inherited
  name?: Label; kind?: Kind; icon?: BuiltinKind; sub?: Label; summary?: Text;
  covers?: Id[];                 // ids this node stands for in this view (section 5.11)
  group?: Id;
  rows?: Array<{ name: string; type?: string; key?: "pk" | "fk" | "uk"; note?: Label }>;  // ERD, class, struct
  status?: Status;
  emphasis?: "primary" | "muted";
  x?: number; y?: number;        // `manual`: position in pixels; `grid`: column and row from 0
  drill?: Id;                    // view that shows this node's inside
}

interface Group {
  id: Id; label: Label;
  kind?: "boundary" | "layer" | "lane" | "zone";          // default "boundary"
  parent?: Id;                   // nesting
  nodes?: Id[];                  // members, as an alternative to `GraphNode.group`
  collapsed?: boolean;           // start collapsed; default false; `true` is always honoured (first view: viewer.md section 3.1.5)
  summary?: Text;
}

interface Edge {
  id?: Id;
  from: Id; to: Id;              // node or group ids of the view; equal ids draw a loop
  label?: Label;
  kind?: "flow" | "async" | "return" | "data" | "event" | "dependency"
       | "contains" | "inherits" | "implements" | "relation" | "transition";   // default: by variant
  card?: [string, string];       // ERD cardinalities: ["1", "N"]
  bidir?: boolean;               // default false
  status?: Status;
  text?: Text;                   // explanation when the edge is selected
  refs?: Ref | Ref[];
}
```

`variant` only sets defaults. It changes no behaviour.

| variant | `layout.mode` | `layout.dir` | default edge kind | default node kind |
|---|---|---|---|---|
| `architecture` | `layered` | `TB` | `flow` | `process` |
| `flowchart` | `layered` | `TB` | `flow` | `process` |
| `state` | `layered` | `LR` | `transition` | `state` |
| `dependency` | `layered` | `LR` | `dependency` | `process` |
| `concept` | `radial` | `TB` | `relation` | `concept` |
| `erd` | `layered` | `LR` | `relation` | `data` |
| `class` | `layered` | `TB` | `relation` | `data` |
| `tree` | `layered` | `TB` | `contains` | `process` |
| `network` | `layered` | `LR` | `flow` | `network` |

- The kind of a node is the first of: `GraphNode.kind`, the `kind` of the entity with the
  same id, the default node kind of the variant.
- Nodes. A string node names an entity. An object node whose id is not an entity id has a
  `name` (both `E030`). When `nodes` is absent, the nodes are the ids listed in
  `Group.nodes`, in group order, followed by the endpoints of the bound flow in order of
  first use, scenarios in document order. A view without `nodes` has groups with `nodes` or
  a `flow` (`E030`).
- `covers`. An id is covered by at most one node of a view and is not the id of a node of
  the same view (`E030`).
- Groups. A node belongs to at most one group, through `GraphNode.group` or `Group.nodes`.
  `group`, `parent` and `Group.nodes` entries exist in the view and nesting has no cycle
  (`E032`). A group has at least one member node or child group (`E033`). Nesting is at most
  5 levels deep (`E006`).
- Edges. `from` and `to` are node ids or group ids of the view (`E031`). When `edges` is
  absent and the view has a `flow`, edges are derived: one edge per unordered pair of nodes
  that a from/to step of any scenario connects, directed like the first such step, of kind
  `async` when every such step is `async` or of kind `event`, otherwise of the variant's
  default kind, and without a label. When `edges` is present, nothing is derived.
- Edge kinds are drawn as `viewer.md` section 3.1 states. `flow` is a solid line with a
  filled head. `implements` is a dashed line with a hollow triangle.
- `sameAs` names another graph view (`E034`); chains do not form a cycle. Nodes that exist
  in both views take the position they have there.
- `layout.mode` `lanes` draws groups of kind `lane` as swimlanes. `grid` and `manual` need
  `x` and `y` on every node (`E004`).

### 6.2 `sequence`

```ts
interface SequenceView extends ViewBase {
  type: "sequence";
  flow: Id | Flow;
  scenario?: Id;
  participants?: Array<Id | { id: Id; name?: Label; kind?: Kind }>;
  frames?: Array<{ kind: "loop" | "alt" | "opt" | "par" | "critical"; label: Label;
                   from: Id; to: Id; scenario?: Id }>;    // `from` and `to` are step ids
  reveal?: "progressive" | "all";   // progressive hides messages after the current beat; default "progressive"
}
```

- Default participants: every id used as `from`, `to` or `at` by any scenario of the flow,
  in order of first use, scenarios in document order. A participant that is not an entity
  and has no `name` shows its id.
- A frame encloses the messages from step `from` to step `to`. It is drawn only when both
  steps are among the steps on screen and `from` is not after `to`. `scenario` limits a
  frame to one scenario. A frame whose two steps exist together in the expanded steps of no
  scenario of the flow (or not in `scenario`, when given) is `E075`.

### 6.3 `timeline`: execution timelines, waterfalls, async and parallel work, chronologies

```ts
interface TimelineView extends ViewBase {
  type: "timeline";
  variant?: "execution" | "waterfall" | "chronology";    // default "execution"
  lanes?: Array<Id | { id: Id; label: Label }>;          // a string is an entity id
  spans?: Span[];
  events?: Array<{ at: string | number; title: Label; text?: Text; kind?: Kind; entity?: Id }>;  // chronology
  unit?: string;                       // "ms", "ticks", "years"
  measured?: boolean;                  // true only for real measurements; default false
  origin?: Origin;
}

interface Span {
  id?: Id; lane: Id; start: number; end: number; label: Label;
  kind?: StepKind; outcome?: Outcome; status?: Status; text?: Text;
  after?: Id[];                        // dependency arrows from other spans
  data?: Json; refs?: Ref | Ref[];
}
```

- A timeline is written by hand. It is never derived from a flow.
- A timeline has `spans` or `events` (`E076`). `end` is not smaller than `start` (`E005`).
- Without `lanes`, the lanes are the distinct `Span.lane` values in order of first use.
  With `lanes`, every `Span.lane` is one of them (`E034`).
- `after` names span ids of the same view and forms no cycle (`E034`).
- `measured: true` needs an effective basis of `runtime` or `recorded`, a `unit` and an
  `origin` (`E067`). Otherwise the timeline labels the numbers as illustrative.
- A `chronology` lists events vertically in ascending order of numeric `at`. Equal times
  keep their written order. If any `at` is a string, the entire list follows written order.

### 6.4 `data`: how data changes through a pipeline

```ts
interface DataView extends ViewBase {
  type: "data";
  stages?: Stage[];                    // explicit stages
  flow?: Id | Flow; scenario?: Id;     // or stages taken from a flow
  channel?: string;                    // with `flow`: only the snapshots of this channel
  lineage?: Array<{ from: string; to: string; op?: Label }>;   // "stageId" or "stageId:path"
}

interface Stage {
  id: Id; label: Label;
  at?: Id;                             // entity that holds the data at this stage
  op?: Label;                          // transformation that produced this stage: "tokenize", "bcrypt"
  text?: Text;
  value: Json;
  format?: DataFormat;
  marks?: Marks;
  refs?: Ref | Ref[];
  status?: Status;
}
```

- A data view has exactly one of `stages` and `flow` (`E076`).
- With `flow`, there is one stage per step that has a payload, in playback order, limited to
  the steps of `channel` when it is given. The stage id is the step id and the label is the
  step label. The value is `data`; for a step with `at` it is `out`, with `in` as its
  baseline, or `in` when there is no `out`. `at` is the `at` or the `to` of the step.
- Each stage is compared with the stage before it in this view's list, by the rules of
  section 5.9. A stage taken from a step with `in` and `out` is compared with its `in`.
- A lineage end is a stage id, or a stage id and a path of section 4.2 separated by the
  first `:`. The stage exists (`E034`) and the path resolves in its value (`E073`).

### 6.5 `algorithm`

```ts
interface AlgorithmView extends ViewBase {
  type: "algorithm";
  // Exactly one of `algo`, `tracer`, `frames` (E070).
  algo?: BuiltinAlgo;                  // a built-in tracer
  tracer?: CodeFile;                   // author code that records frames (section 6.11)
  frames?: Frame[];                    // precomputed frames; at most 5000
  origin?: Origin;                     // with `frames` of basis runtime or recorded
  structures?: Structure[];            // required with `frames`; not allowed otherwise
  inputs?: Input[];                    // with `tracer`: the inputs; with `algo`: overrides by id
  values?: Record<Id, Json>;           // initial input values, e.g. {"array":[5,2,9], "target":9}
  code?: Ref | { code: string; lang?: string };   // the code shown next to the structures
  lineMap?: Record<string, number | number[]>;    // anchor name to line(s) of `code`
}

type BuiltinAlgo = "linear-search" | "binary-search" | "bubble-sort" | "insertion-sort"
  | "merge-sort" | "quick-sort" | "bfs" | "dfs" | "tree-traversal" | "stack-queue" | "fibonacci";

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
  s?: Record<Id, StructureState>;      // state per structure; an omitted structure keeps its last state
  counters?: Record<string, number>;   // running totals: comparisons, swaps, writes, visits
  calc?: Calc[];                       // `expr` may name the keys of `vars` that are variable names
}

type CellState = "active" | "compare" | "swap" | "write" | "read" | "visited" | "frontier"
               | "sorted" | "found" | "pivot" | "min" | "dim" | "error";

type StructureState =
  | { values?: Json[]; ptr?: Record<string, number>; hl?: Record<string, CellState>;
      range?: [number, number]; sorted?: number[] }                                   // array, bars
  | { rows?: Json[][]; ptr?: Record<string, [number, number]>; hl?: Record<string, CellState>;
      rowLabels?: string[]; colLabels?: string[] }                                    // matrix
  | { nodes?: Array<{ id: Id; value: Json; next?: Id | null }>; head?: Id | null;
      ptr?: Record<string, Id | null>; hl?: Record<Id, CellState> }                   // list
  | { nodes?: Array<{ id: Id; value: Json; children?: Id[]; left?: Id; right?: Id }>; root?: Id;
      ptr?: Record<string, Id | null>; hl?: Record<Id, CellState> }                   // tree
  | { nodes?: Array<{ id: Id; label?: string }>;
      edges?: Array<{ from: Id; to: Id; w?: number; directed?: boolean }>;
      hl?: Record<Id, CellState>; ehl?: Record<string, CellState>; labels?: Record<Id, string> }   // graph
  | { items?: Json[]; hl?: Record<string, CellState> }                                // stack, queue
  | { entries?: Array<[string, Json]>; hl?: Record<string, CellState> }               // map
  | { frames?: Array<{ fn: string; vars?: Record<string, Json>; ret?: Json; state?: CellState }> };  // callstack
```

Frame rules:

- The first frame that mentions a structure gives its content field (`values`, `rows`,
  `nodes`, `items`, `entries` or `frames`). In a later frame an omitted content field,
  `edges`, `ptr`, `range`, `sorted`, `head`, `root`, `labels`, `rowLabels` or `colLabels`
  keeps the value of the previous frame.
- `hl` and `ehl` start empty in every frame.
- A counter that a frame omits keeps its last value. Counters start at 0.
- `range` is inclusive on both ends. Bars need number values.
- Keys of `hl`: the index as a string for `array`, `bars`, `stack` and `queue` (`"0"` is the
  first value; in a stack, the bottom); `"r,c"` for `matrix`; the node id for `list`, `tree`
  and `graph`; the entry key for `map`. Keys of `ehl` are `"a>b"`, and also match the edge
  from b to a when the edge is not directed.
- `line` is a real line number of the file when `code` is a `Ref`, and a 1-based line of the
  snippet otherwise.
- Frames name only declared structures and use the state shape of the structure's type
  (`E071`).
- `values` keys are input ids and the values fit the inputs (`E070`). `inputs` is not
  allowed with `frames`.
- Basis: a view with `algo` has the default basis `conceptual`. `code-derived` is accepted
  only with `tracer` or `frames` together with a `code` that is a `Ref` (`E070`).
- A run of a tracer is limited to 5000 frames and 500 ms. Passing either limit shows an
  error state in the view (`viewer.md` section 6).

Built-in algorithms. Number items are integers from -999 to 999. Every input can be
overridden in `values`. The `E070` hint prints the row of the algorithm.

| algo | inputs: id, shape, limits, default | structures (`id`: type) | counters |
|---|---|---|---|
| `linear-search` | `array`: list of numbers, 1 to 24 items, `[7, 3, 9, 4, 12, 5]`; `target`: number, `4` | `array`: array | `comparisons` |
| `binary-search` | `array`: list of numbers sorted ascending, 1 to 24 items, `[2, 5, 8, 12, 16, 23, 38, 56]`; `target`: number, `23` | `array`: array | `comparisons` |
| `bubble-sort` | `array`: list of numbers, 2 to 16 items, `[5, 2, 9, 1, 6]` | `array`: bars | `comparisons`, `swaps` |
| `insertion-sort` | `array`: list of numbers, 2 to 16 items, `[5, 2, 9, 1, 6]` | `array`: bars | `comparisons`, `writes` |
| `merge-sort` | `array`: list of numbers, 2 to 16 items, `[6, 3, 8, 1, 7, 2]` | `array`: bars; `aux`: array; `calls`: callstack | `comparisons`, `writes` |
| `quick-sort` | `array`: list of numbers, 2 to 16 items, `[6, 3, 8, 1, 7, 2]`; `pivot`: select of `"last"`, `"first"`, `"middle"`, `"last"` | `array`: bars; `calls`: callstack | `comparisons`, `swaps` |
| `bfs` | `graph`: graph value, see below; `start`: a node id, the first node | `graph`: graph; `queue`: queue; `order`: array | `visits`, `edgeChecks` |
| `dfs` | `graph`: graph value, see below; `start`: a node id, the first node | `graph`: graph; `stack`: stack; `order`: array | `visits`, `edgeChecks` |
| `tree-traversal` | `tree`: tree value, see below; `order`: select of `"inorder"`, `"preorder"`, `"postorder"`, `"level"`, `"inorder"` | `tree`: tree; `calls`: callstack; `queue`: queue; `output`: array | `visits` |
| `stack-queue` | `ops`: list of strings, 1 to 20 items, each `push N`, `pop`, `enqueue N` or `dequeue`, `["push 3", "push 7", "pop", "enqueue 4", "enqueue 9", "dequeue"]` | `stack`: stack; `queue`: queue | `pushes`, `pops` |
| `fibonacci` | `n`: integer 0 to 12, `6`; `method`: select of `"recursive"`, `"memo"`, `"iterative"`, `"recursive"` | `calls`: callstack; `memo`: map; `values`: array | `calls`, `additions` |

- Graph value: `{ nodes: string[]; edges: Array<[string, string]>; directed?: boolean }`
  with 1 to 16 nodes, at most 40 edges and node names that match the `Id` pattern. Default:
  `{ "nodes": ["A","B","C","D","E","F"], "edges": [["A","B"],["A","C"],["B","D"],["C","D"],["D","E"],["E","F"]] }`.
- Tree value: `{ root: string; nodes: Array<{ id: string; value: number | string; left?: string; right?: string }> }`,
  a binary tree with 1 to 15 nodes and node ids that match the `Id` pattern. Default:
  `{ "root": "n8", "nodes": [{"id":"n8","value":8,"left":"n3","right":"n10"}, {"id":"n3","value":3,"left":"n1","right":"n6"}, {"id":"n10","value":10,"right":"n14"}, {"id":"n1","value":1}, {"id":"n6","value":6}, {"id":"n14","value":14}] }`.
- `graph` and `tree` are not controls: their value comes from `values` only and the reader
  cannot edit it. `start` is a `select` over the node ids of the graph.

Line anchors of the built-in pseudocode, used as keys of `lineMap`:

| algo | anchors |
|---|---|
| `linear-search` | `loop`, `compare`, `found`, `not-found` |
| `binary-search` | `init`, `loop`, `mid`, `compare`, `go-left`, `go-right`, `found`, `not-found` |
| `bubble-sort` | `outer`, `inner`, `compare`, `swap`, `done` |
| `insertion-sort` | `outer`, `pick`, `compare`, `shift`, `insert`, `done` |
| `merge-sort` | `split`, `recurse-left`, `recurse-right`, `merge`, `compare`, `write`, `done` |
| `quick-sort` | `partition`, `pivot`, `compare`, `swap`, `place-pivot`, `recurse-left`, `recurse-right`, `done` |
| `bfs` | `init`, `loop`, `dequeue`, `visit`, `neighbor`, `enqueue`, `done` |
| `dfs` | `init`, `loop`, `pop`, `visit`, `neighbor`, `push`, `done` |
| `tree-traversal` | `visit`, `go-left`, `go-right`, `return`, `enqueue`, `dequeue`, `done` |
| `stack-queue` | `push`, `pop`, `enqueue`, `dequeue`, `underflow`, `done` |
| `fibonacci` | `base`, `recurse`, `memo-hit`, `memo-store`, `add`, `return`, `done` |

- A built-in tracer supplies its inputs, pseudocode, structures, bilingual frame captions
  and counters.
- When `algo` and `code` are both given, `lineMap` is required, its keys are anchors of that
  algorithm and its values are lines of `code` (`E072`). A frame at an anchor that
  `lineMap` omits highlights no line. `lineMap` is not allowed without `algo`.

### 6.6 `simulation`: continuous, parameter-driven models

```ts
interface SimulationView extends ViewBase {
  type: "simulation";
  model: CodeFile;                     // author code (section 6.11)
  params?: Input[];                    // sliders, toggles, selects
  presets?: Array<{ label: Label; values: Record<Id, Json>; text?: Text }>;
  readouts?: Array<{ id: Id; label: Label; unit?: string; digits?: number; text?: Text }>;
  plots?: Array<{ id: Id; label: Label; y: Id; window?: number }>;   // strip chart of a readout over time
  dt?: number;                         // simulated seconds per tick: 0.0001 to 1, default 1/120
  world?: { width: number; height: number; unit?: string };          // 1 to 1000000 each
  assumptions?: Text[];                // what the model ignores; always shown
}
```

- A preset sets the params it lists, resets every other param to its default and runs
  `init` again. Keys of `values` are param ids and the values fit (`E046`). Presets have no
  id; a preset is named by its 0-based position in `presets`. Only a simulation view has
  presets.
- A readout value is a finite number. `readouts[].digits` is 0 to 8, default 2.
  `plots[].window` is the number of samples kept, 10 to 5000, default 300. `plots[].y` names
  a readout (`E034`).
- With `world`, the box is fitted into the stage with its aspect ratio kept and is centred.
  Without `world`, one unit is one CSS pixel. The origin is the top-left corner, x grows to
  the right and y grows downwards.

### 6.7 `chart`

```ts
interface ChartView extends ViewBase {
  type: "chart";
  kind: "line" | "bar" | "scatter" | "heatmap" | "function";
  x?: Axis; y?: Axis;
  series?: Array<{ id?: Id; name: Label; hue?: Hue;
                   points?: Array<[number | string, number] | { x: number | string; y: number; label?: string; text?: Text; group?: string }>;
                   fn?: Expr }>;                                     // `fn` names `x` and the params
  matrix?: { rows: string[]; cols: string[]; values: number[][]; unit?: string };   // heatmap
  params?: Input[];
  annotations?: Array<{ x?: number | string; y?: number; label: Label; text?: Text }>;
  source?: { status: Status; note?: Text; refs?: Ref | Ref[] };      // where the numbers come from
}
interface Axis { label?: Label; unit?: string; min?: number; max?: number;
                 scale?: "linear" | "log";                           // default "linear"
                 domain?: [number, number] }                         // sampling range of `fn` series
```

Shape rules (`E076`):

- `heatmap` has `matrix` and no `series`. Every other kind has 1 to 12 series and no
  `matrix`.
- A series has exactly one of `points` and `fn`. `fn` is allowed in `line` and `function`
  charts; in a `function` chart every series is an `fn`.
- A chart with an `fn` series has `x.domain` with `domain[0] < domain[1]`. `domain` is
  allowed on `x` only and only then. An `fn` series is sampled at 200 evenly spaced values
  of `x` across the domain.
- A series has at most 2000 points. `matrix.values` has `rows.length` rows of `cols.length`
  numbers, at most 50 by 50.
- A `log` axis shows positive values only.

### 6.8 `compare`

```ts
interface CompareView extends ViewBase {
  type: "compare";
  panes: Array<{ title: Label; view: Id; scenario?: Id; values?: Record<Id, Json>; hue?: Hue }>;   // 2 to 4
  align?: boolean;                     // shared node ids take the same position in every graph pane
  criteria?: Array<{ name: Label; values: Text[]; best?: number | null; note?: Text; status?: Status }>;
  verdict?: Text;
  chooseWhen?: Array<{ pick: Label; when: Text }>;
}
```

- There are 2 to 4 panes. Each `view` exists and is not a `compare` view. `criteria.values`
  has one entry per pane and `best` is a 0-based pane index or `null` (all `E060`).
- The compare view has one global position `g`. Each pane shows the beat
  `min(g, its last beat)`.
- `pane.scenario` fixes the scenario of the pane (`E043`). `pane.values` fixes input values
  of the pane: the keys are inputs of the pane's flow or view and the values fit (`E046`).
- An input edit in the scenario strip (`viewer.md` section 2.5) reaches every pane, except a
  pane that fixes that input in `values`. Inputs with the same id in the flows of two panes
  are one control, so they have the same `type` and the same `options` (`E065`).
- `align` defaults to `true` when at least two panes are graph views that share a node id,
  and to `false` otherwise.
- How panes are laid out and where two panes of one flow first differ is `viewer.md`
  section 3.8.

### 6.9 `changes`: before and after

```ts
interface ChangesView extends ViewBase {
  type: "changes";
  summary?: Text; why?: Text;
  git?: { root?: string; mode?: "working" | "unstaged" | "staged" | "commit" | "range";
          base?: string; head?: string; mergeBase?: boolean; paths?: string[];
          pr?: { number?: number; title?: string; url?: string } };   // the renderer embeds the real diff
  files?: FileDiff[];                  // a diff written by the author
  labels?: { before: Label; after: Label };   // default Before and After
  before?: Side; after?: Side;
  modified?: Id[];                     // nodes present on both sides whose behaviour changed
  layout?: GraphView["layout"];
  behavior?: Array<{ topic: Label; before: Text; after: Text; status?: Status }>;
  impacts?: Array<{ entity?: Id; text: Text; risk?: "low" | "medium" | "high"; status?: Status }>;
  regressions?: Text[];
  verify?: Text[];
}

type Side = { nodes?: Array<Id | GraphNode>; edges?: Edge[]; groups?: Group[];
              flow?: Id | Flow; scenario?: Id };

interface FileDiff {
  path: string; oldPath?: string; status: "added" | "modified" | "deleted" | "renamed";
  lang?: string; binary?: boolean; truncated?: boolean;
  stats?: { added: number; removed: number };
  hunks?: Array<{ header: string; lines: Array<{ t: " " | "+" | "-"; old?: number; new?: number; s: string }> }>;
}
```

- A changes view has `git`, or `files`, or both `before` and `after` (`E061`).
- `git` asks the renderer for a real diff. The result is stored under `rendered.diffs`
  (section 13) and the viewer shows it as read from git. `files` is shown as written by the
  author. When both exist the viewer shows the git diff.

| `git.mode` | what is compared | fields used |
|---|---|---|
| `working` (default) | everything uncommitted: `HEAD` against the working tree, plus every untracked file that git does not ignore, shown as added | `paths` |
| `unstaged` | the working tree against the index | `paths` |
| `staged` | the index against `HEAD` | `paths` |
| `commit` | one commit against its first parent; the commit is `head`, else `base`, else `HEAD` | `head`, `paths` |
| `range` | `base` against `head`; without `head`, `base` against the working tree (tracked files only); with `mergeBase: true`, the merge base of `base` and `head` against `head` | `base` (required), `head`, `mergeBase`, `paths` |

- `mergeBase` is a boolean, default `false`. It is allowed only with `range` and needs
  `head`. With `mergeBase: true` the left side is the merge base of `base` and `head`, which
  is the comparison a pull request shows.
- For the changes of a pull request, use `range` with `mergeBase: true`. `pr` is shown as a
  label and its `url` follows section 1.4.
- Every mode only reads the repository. The git invocation of each mode is fixed in
  `overview.md` section 8.
- `git.root` is a path under the read root in the grammar of section 3.2; the default is the
  read root. The safety rules for `root`, `base`, `head`, `mergeBase` and `paths` are in
  section 10.8.
- Element status in the graphs is computed: a node or edge only in `after` is added, only in
  `before` is removed, a node listed in `modified` is modified, everything else is
  unchanged. One layout is computed for the union of both sides, so a node sits at the same
  position on both sides. `modified` and `impacts[].entity` name nodes of a side (`E034`).
- Each side resolves nodes, groups, edges and flow endpoints like a graph view. Inline flows
  of the sides get the ids of section 8.1.

### 6.10 `notes`, `custom`

```ts
interface NotesView extends ViewBase { type: "notes"; blocks: Block[] }

interface CustomView extends ViewBase {
  type: "custom";
  code: CodeFile;                      // author code (section 6.11)
  data?: Json;                         // handed to the code unchanged
  inputs?: Input[];
  height?: number;                     // preferred height: 120 to 2000 pixels; default: the view fills the stage
}
```

### 6.11 Author code

Author code is JavaScript in a file next to the spec. It exists on three fields only:
`AlgorithmView.tracer`, `SimulationView.model` and `CustomView.code`. It runs in one
dedicated Worker and never on the page. The Worker, its message protocol and its error
states are specified in `engine.md` section 7. This section states what the author writes.

File rules (`E100`): `CodeFile.file` is a relative path with the grammar of section 3.2, ends
in `.js`, names a regular file that is not a symbolic link, lies inside the folder of the
spec by real path, and is smaller than 200000 bytes. The folder of the spec is not inside the
read root and not inside a git work tree. The Node CLI never executes a code file. Content
copied from analysed material is never placed in a code file.

Code scan (`E101`): a code file is rejected when it contains one of the identifiers `fetch`,
`XMLHttpRequest`, `WebSocket`, `EventSource`, `WebTransport`, `RTCPeerConnection`,
`importScripts`, `Worker`, `eval`, `Function`, `location`, `document`, `window`,
`globalThis`, `localStorage`, `indexedDB`; a dynamic `import(`; a string literal that starts
with a URL scheme; or a hexadecimal or base64 literal longer than 200 characters. The scan is
a tripwire for mistakes. The Worker is the boundary.

A code file calls exactly one registration function, once, at its top level. `vx` is the
only global the Worker provides besides the JavaScript language itself. Every value that
leaves the Worker is validated against the shapes of this file and treated as untrusted text.

**Tracer** (`AlgorithmView.tracer`):

```ts
vx.tracer({
  structures: Structure[],                         // 1 to 8
  run(input: Record<Id, Json>, t: { frame(frame: Frame): void }): void
});
```

- `run` is called once at start and again after the reader applies new inputs. `input` holds
  the current value of every input of the view. The return value of `run` is ignored.
- `t.frame(frame)` records one frame. The frame is copied when it is recorded, so the code
  may go on changing the same objects. Frames follow section 6.5.
- A run records at most 5000 frames. A further call of `t.frame` records nothing and the
  view shows its error state (section 6.5).

**Simulation model** (`SimulationView.model`):

```ts
vx.simulation({
  init(params: Record<Id, Json>): State,                         // State is any value; it stays in the Worker
  step(state: State, params: Record<Id, Json>, dt: number, t: number): State | void,
  readouts?(state: State, params: Record<Id, Json>): Record<Id, number>,
  draw(g: G, state: State, params: Record<Id, Json>, view: { width: number; height: number; lang: Lang; dark: boolean }): void,
  pointer?(state: State, event: { type: "down" | "move" | "up"; x: number; y: number }, params: Record<Id, Json>): State | void
});
```

- `init` runs at start, on restart, when a preset is applied, and when a param with
  `apply: "restart"` changes. `step` advances the model by `dt` simulated seconds; `t` is
  the simulated time before the step. A function that returns nothing keeps the state
  object it was given.
- `readouts` returns one finite number per declared readout id; other keys are dropped. A
  value that is not a finite number pauses the simulation (`viewer.md` section 3.6.3).
- `view.width` and `view.height` are the size of the world box, or of the stage in pixels
  when there is no `world`. Pointer coordinates are world coordinates.
- `draw` records drawing commands on `g`. The engine replays them on the real canvas.

```ts
type Color = Hue | "text" | "muted" | "line" | "surface" | "accent" | string;   // a string is #rgb or #rrggbb
interface G {
  fill(color: Color | null): void;                 // null: no fill
  stroke(color: Color | null, width?: number): void;   // width 0.5 to 20 pixels, default 1.5
  alpha(a: number): void;                          // 0 to 1
  dash(on: number, off: number): void;             // 0, 0 draws a solid line
  font(size: number, opts?: { bold?: boolean; mono?: boolean }): void;   // 8 to 72 pixels, default 12
  save(): void; restore(): void;
  translate(x: number, y: number): void; rotate(radians: number): void; scale(sx: number, sy: number): void;
  line(x1: number, y1: number, x2: number, y2: number): void;
  arrow(x1: number, y1: number, x2: number, y2: number): void;
  rect(x: number, y: number, w: number, h: number, radius?: number): void;
  circle(x: number, y: number, r: number): void;
  ellipse(x: number, y: number, rx: number, ry: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  poly(points: Array<[number, number]>, closed?: boolean): void;       // at most 2000 points
  text(s: string, x: number, y: number, opts?: { align?: "start" | "center" | "end"; baseline?: "top" | "middle" | "bottom" }): void;   // at most 200 characters
}
```

- `fill`, `stroke`, `alpha`, `dash` and `font` set the drawing state and draw nothing. The
  state at the start of every `draw` call is: no fill, stroke `"text"` with width 1.5,
  alpha 1, a solid line, and a regular 12 pixel font in the text face.
- `rect`, `circle`, `ellipse` and a closed `poly` are filled with the fill colour and then
  outlined with the stroke; a `null` colour skips that part. `line`, `arrow`, `arc` and an
  open `poly` use the stroke only. `arrow` ends in a filled head at its second point.
- `text` is drawn in the fill colour, or in `"text"` when the fill is `null`. `x`, `y` is
  the anchor point; `align` (default `"start"`) follows the direction of the string, and
  `baseline` defaults to `"middle"`.
- `save` and `restore` cover the fill, the stroke, alpha, dash, font and the transform.
  Angles are in radians, measured from the positive x axis towards the positive y axis.
- Colour names are resolved by the viewer for the current theme. A `Color` that is neither
  a listed name nor `#rgb` or `#rrggbb` fails validation.
- One `draw` call records at most 5000 commands and at most 20000 `poly` points in all.
  `save` nests at most 64 deep, and a `restore` without a `save` is ignored. Every number
  is finite.
- `g` has no other method. It draws no curve other than an arc, clips nothing, measures no
  text and gives no access to the canvas.

**Custom view** (`CustomView.code`):

```ts
vx.view({
  init?(data: Json, inputs: Record<Id, Json>): State,            // default state: null
  render(state: State, api: Api): Tree,
  on?: Record<string, (state: State, event: ViewEvent, api: Api) => State | void>   // handlers by name
});

interface Api {
  h(tag: string, attrs?: Attrs | null, ...children: Array<Tree | string | number | null>): Tree;     // HTML element
  svg(tag: string, attrs?: Attrs | null, ...children: Array<Tree | string | number | null>): Tree;   // SVG element
  data: Json; inputs: Record<Id, Json>;
  lang: Lang; dark: boolean; width: number; height: number;
  t(text: Text): string;                           // the string for the current language
  select(id: Id): void;                            // asks the viewer to select the entity with that id
}
type Attrs = Record<string, Json>;                 // only the names listed below
type Tree = { tag: string; ns: "html" | "svg"; attrs: Attrs; children: Array<Tree | string> };
type ViewEvent = { name: string; type: string; x?: number; y?: number; key?: string; data?: Json };
```

- `render` runs after `init`, after every handler, and when inputs, language, theme or size
  change. It returns one tree. A string or number child is text. `null` children are
  dropped. `Api.width` and `Api.height` are the size of the view in CSS pixels.
- HTML tags: `div`, `span`, `p`, `ul`, `ol`, `li`, `strong`, `em`, `code`, `pre`, `small`,
  `h3`, `h4`, `br`, `hr`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `button`. There is no
  form field: the controls of a custom view are its `inputs`.
- SVG tags: `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`,
  `text`, `tspan`, `title`.
- Attributes of every element: `key`, `title`, `dir` (`ltr`, `rtl`), `lang` (`ar`, `en`),
  `role` (`img`, `list`, `listitem`, `group`, `status`, `button`, `table`, `row`, `cell`,
  `presentation`), `aria-label`, `aria-hidden` (`true`), `aria-pressed` (`true`, `false`),
  `tabindex` (0 or -1), `style`, `on`, `data`.
- More HTML attributes: `colspan` and `rowspan` (1 to 50) on `th` and `td`; `disabled` on
  `button`.
- More SVG attributes: `viewBox`, `preserveAspectRatio`, `width`, `height`, `x`, `y`, `x1`,
  `y1`, `x2`, `y2`, `cx`, `cy`, `r`, `rx`, `ry`, `dx`, `dy`, `d`, `points`, `transform`,
  `fill`, `stroke`, `stroke-width`, `stroke-dasharray`, `stroke-linecap`, `stroke-linejoin`,
  `opacity`, `fill-opacity`, `stroke-opacity`, `text-anchor`, `dominant-baseline`,
  `font-size`, `font-weight`.
- An attribute value is a string, a number or a boolean. A string has at most 2000
  characters; `d` and `points` have at most 20000.
- `style` is an object. Allowed properties: `color`, `background`, `border`,
  `border-radius`, `padding`, `margin`, `gap`, `display`, `flex-direction`, `flex-wrap`,
  `flex`, `align-items`, `justify-content`, `grid-template-columns`, `width`, `height`,
  `min-width`, `max-width`, `min-height`, `max-height`, `font-size`, `font-weight`,
  `text-align`, `opacity`. A value matches `^[A-Za-z0-9 #%.,()/+-]{1,100}$` and does not
  contain `url(`. The same value rule applies to `fill` and `stroke`.
- `on` maps an event type to a handler name: `{ "click": "pick" }`. Event types: `click`,
  `pointerdown`, `pointermove`, `pointerup`, `pointerenter`, `pointerleave`, `keydown`. A
  handler name matches `^[A-Za-z][A-Za-z0-9_-]{0,39}$` and is a key of the registered `on`.
  The engine calls that handler as `(state, event, api)` in the Worker.
- In a `ViewEvent`, `name` is the handler name and `type` the event type. `data` is the
  `data` attribute of the element. `x` and `y` are the pointer position inside the view in
  CSS pixels, present for `click` and the pointer events. `key` is the physical key
  (`KeyboardEvent.code`), present for `keydown`.
- `key` gives an element its identity between renders: after a render the keyboard focus
  returns to the element that has the `key` of the element that held it, or to the element
  at the same position in the tree when it had no `key`.
- `select(id)` selects the entity with that id. Any other id is ignored.
- Any other tag is dropped with its subtree. Any other attribute, value, style property or
  event type is dropped alone. Each drop is recorded in `VX.errors`. No attribute takes a
  URL: a value that contains `url(` or `javascript:` is dropped.
- Limits: a tree has at most 5000 elements, a depth of at most 40 and at most 5000 characters
  per text child.

Time limits. The page times each request to the Worker and terminates the Worker when a
request takes too long.

| request | what runs inside it | limit |
|---|---|---|
| start | every code file of the document is loaded and registers | 3000 ms |
| tracer run | one `run` | 500 ms |
| model start | `init`, then `readouts` and `draw` | 500 ms |
| model tick | the `pointer` calls that are waiting, at most 8 `step` calls, then `readouts` and `draw` | 500 ms |
| view render | `init` on the first request, one handler when an event caused the request, then `render` | 500 ms |

A file larger than the limit, a failed validation or a passed time limit puts the view into
its error state (`viewer.md` section 6). Built-in views are not affected.

## 7. Tour (guided teaching mode)

```ts
interface Tour {
  title?: Label;
  autostart?: boolean;                 // open the document in guided mode; default false
  stops: Array<{
    view: Id;
    title: Label;
    text: Text;
    focus?: Id[];                      // elements of that view to spotlight
    at?: {
      scenario?: Id;                   // scenario of the view's flow to pick
      step?: string;                   // step id of that scenario: the step this stop is about
      frame?: number | { event: Frame["event"]; nth?: number };   // algorithm views
      values?: Record<Id, Json>;       // inputs or params of the view, set before positioning
    };
    play?: boolean;                    // play into the step after showing the stop; default false
    example?: Block;                   // concrete example shown before the abstraction
    predict?: { q: Text; options: Text[]; answer: number; why?: Text };
  }>;                                  // 1 to 60
}
```

- `focus` lists ids that the view of the stop shows: a node, a group or an edge with an
  explicit `id` in a graph view or in a side of a changes view; a participant of a sequence
  view; a span of a timeline view; a stage of a data view.
- A stop applies `at` in this order: `at.scenario` is picked by hand (section 5.5); then
  `at.values` are set as input edits that take effect at once; then the position is set.
  Without `at.scenario` the scenario on screen stays. Values that make the rules choose
  another scenario than `at.scenario` are an authoring mistake that is not checked; the
  position then follows section 5.6.
- `at.step` names a step in the expanded steps of `at.scenario`. Without `at.scenario` it
  names a step in the expanded steps of at least one scenario of the flow; when the
  scenario on screen does not contain that step, the stop first picks by hand the first
  scenario, in document order, that contains it. The position goes to the beat before the
  beat of the step when `play` or `predict` is set, and playback then runs into it;
  otherwise the position goes to the beat of the step.
- `at.values` keys are inputs of the view's flow, or `inputs` or `params` of the view
  itself, and each value is accepted by its input.
- `at.frame` is a 0-based frame index, or the `nth` frame (from 1, default 1) with that
  `event`.
- `at.step` needs a view bound to a flow; `at.frame` needs an `algorithm` view. `view`,
  `focus`, `at.scenario`, `at.step`, `at.frame` and `at.values` resolve (`E080`).
- Without a `tour` the viewer builds one (`viewer.md` section 2.6).

## 8. Defaults and normalisation

The engine and the CLI run the same `normalize(doc)`. It is pure, runs before validation of
references, and applies the steps of this chapter in order.

### 8.1 Generated ids

1. An inline flow moves into `flows` under the id `<viewId>.flow`. The inline flows of a
   `changes` view get `<viewId>.before` and `<viewId>.after`.
2. A written step without `id` gets `<scenarioId>.<n>` (section 5.3).
3. A glossary entry without `id` gets its `term` when the term matches the `Id` pattern.
4. Edges get keys (`EdgeKey`, section 1.5). Keys are not ids and are not written back.

Generated ids take part in the uniqueness rule (`E010`).

### 8.2 Aliases

Aliases are accepted on input and replaced by the canonical key or value. Writing an alias
and its canonical key on the same object is `E002`.

| where | alias | canonical |
|---|---|---|
| `Entity`, `GraphNode`, participant | `label`, `title` | `name` |
| view, scenario, tour stop, pane, card | `name`, `label` | `title` |
| `Group`, `Input`, lane, readout, plot | `name`, `title` | `label` |
| `Step`, `Span`, `Stage`, `Edge` | `name`, `title` | `label` |
| `Scenario` | `description`, `text`, `summary` | `desc` |
| `Step`, `Span`, `Stage`, `Edge`, callout, card, tour stop | `description`, `desc` | `text` |
| `Entity`, `GraphNode`, `Group` | `description`, `desc`, `text` | `summary` |
| glossary entry | `definition`, `description`, `text` | `def` |
| every object that has `refs` | `ref` | `refs` |
| `SimulationView`, `ChartView` | `inputs` | `params` |
| `Flow`, `AlgorithmView`, `CustomView` | `params` | `inputs` |
| tour stop | `seek` | `at.step`, and `at.scenario` (see below) |
| `Step`, `Span` | `status` holding an `Outcome` value | `outcome` |
| `Step`, `Span` | `kind` holding `error`, `wait` or `retry` | `outcome` with that value; `kind` takes its default |
| `Step.kind`, `Span.kind` | `call` | `request` |
| `Step.kind`, `Span.kind` | `return`, `result` | `response` |
| `Step.kind`, `Span.kind` | `emit` | `event` |
| `Edge.kind` | `sync` | `flow` |
| expression operators | `===`, `!==` | `==`, `!=` |

- A tour `seek` of the form `FLOW/SCENARIO/STEP` becomes `at.scenario` and `at.step`; the
  form `FLOW/SCENARIO` becomes `at.scenario`. `FLOW` must be the flow of the stop's view
  (`E080`).
- `refs` holding one `Ref` becomes an array with one entry. A string `Ref` is parsed into
  `{ src, lines }`.

### 8.3 Defaults

| field | default |
|---|---|
| `meta.lang` | `"ar"` |
| `meta.langs` | section 1.2 |
| `ViewBase.level` | 4 when the view has `parent`; otherwise `notes` 1, `graph` 2, `sequence`, `timeline`, `data`, `algorithm`, `simulation`, `chart`, `custom` 3, `compare`, `changes` 5 |
| `ViewBase.hidden` | `false` |
| `Entity.kind` | `"process"` |
| `GraphView.variant` | `"architecture"` |
| `layout.mode`, `layout.dir`, `Edge.kind`, kind of a node without one | the variant row in section 6.1 |
| `layout.spacing` | `"normal"` |
| `Group.kind` | `"boundary"` |
| `Scenario.outcome` | `"neutral"` |
| `Step.outcome`, `Span.outcome` | `"ok"` |
| `Step.kind` | section 5.10 |
| `Span.kind` | `"compute"` |
| `Step.dur` | 1 |
| `Step.async`, `Edge.bidir`, `Group.collapsed`, `Source.optional`, `TimelineView.measured`, `Tour.autostart`, `git.mergeBase`, stop `play` | `false` |
| `Input.itemType` | `"number"` |
| `Input.apply` | `"live"` |
| `SequenceView.reveal` | `"progressive"` |
| `TimelineView.variant` | `"execution"` |
| `Axis.scale` | `"linear"` |
| `SimulationView.dt` | 1/120 |
| `git.mode` | `"working"` |
| `format` of any payload | `"json"` |
| element `status`, view `basis` | section 1.3 |

### 8.4 Other steps

1. A string node becomes `{ id }`; a node inherits `name`, `kind`, `icon`, `sub`, `summary`,
   `status` and `drill` from the entity with the same id for every field it does not set.
2. A bare `Label` option of a decision becomes `{ label }`; a bare `Text` block becomes a
   paragraph block.
3. Rules written on scenarios become `select` (section 5.5).
4. Scenarios are expanded (section 5.3) and default kinds are assigned (section 5.10).

## 9. Expression language

Expressions are parsed and interpreted by the engine. They never reach `eval` or `Function`.

### 9.1 Where expressions are used

| place | names in scope |
|---|---|
| `select[].when`, `Scenario.when`, `Step.when`, `Step.dur`, `Input.validate` | the inputs of the flow or view |
| templates | section 5.8 |
| `Step.calc[].expr` | inputs and watch variables, after the step |
| `Frame.calc[].expr` | the keys of the frame's `vars` that are variable names |
| chart `fn` | `x` and the params of the chart |

A name that is not in scope is `E044`. Input ids, watch ids and the built-in names below
share one namespace per flow (sections 1.5 and 11.2).

### 9.2 Syntax

- Literals: decimal numbers with an optional fraction and exponent; strings in single or
  double quotes with the escapes `\\`, `\'`, `\"`, `\n` and `\t`; `true`, `false`, `null`.
- Names match `[A-Za-z_][A-Za-z0-9_]*`. Member access is `a.b`, index access is `a[0]` or
  `a["key"]`.
- Operators from the highest to the lowest precedence: `!` and unary `-`; `*` `/` `%`;
  `+` `-`; `<` `<=` `>` `>=`; `==` `!=`; `&&`; `||`; `c ? a : b`. Binary operators group from
  the left, the conditional from the right. Parentheses group.
- An expression has at most 500 characters and a nesting depth of at most 32 (`E044`).
- The names `__proto__`, `constructor` and `prototype` are rejected everywhere (`E044`).

### 9.3 Functions and constants

| function | result |
|---|---|
| `len(v)` | number of characters of a string, items of an array, or keys of an object |
| `lower(s)`, `upper(s)`, `trim(s)` | the changed string |
| `contains(a, b)` | whether string `a` contains string `b`, or array `a` has an item equal to `b` |
| `startsWith(s, p)`, `endsWith(s, p)` | boolean |
| `matches(s, pattern)` | whether the regular expression matches somewhere in `s` |
| `isEmail(s)` | whether `s` has the form `name@host.tld` without spaces |
| `isNumber(v)` | whether `v` is a finite number or a string that `float` converts |
| `int(v)` | the number cut toward zero; a string is read as a decimal number |
| `float(v)` | the number; a string is read as a decimal number |
| `str(v)` | the text form of section 5.8 |
| `min(a, b, …)`, `max(a, b, …)` | smallest or largest number; one array argument is also accepted |
| `abs(x)`, `floor(x)`, `ceil(x)`, `sqrt(x)`, `exp(x)`, `log(x)` | `log` is the natural logarithm |
| `round(x)`, `round(x, digits)` | rounded half away from zero; `digits` is 0 to 8 |
| `pow(x, y)`, `atan2(y, x)`, `clamp(x, lo, hi)` | number |
| `sin(x)`, `cos(x)`, `tan(x)` | `x` in radians |

Constants: `PI`, `E`. There is no other function.

`matches`: `pattern` is a string literal of at most 200 characters and `s` is cut to 500
characters. The pattern is used without flags. A pattern with a back-reference, with
look-ahead or look-behind, or with a quantifier applied to a group that itself contains a
quantifier is rejected (`E066`).

### 9.4 Evaluation

- Evaluation is total for type mismatches. A member or index of `null`, a missing key and an
  index out of range give `null`. `-`, `*`, `/`, `%`, unary `-` and the four order
  comparisons give `null` unless both sides are numbers; order comparisons also accept two
  strings. A function gives `null` for an argument of the wrong type.
- `+` adds two numbers. When either side is a string it joins the text forms. Otherwise it
  gives `null`.
- `==` and `!=` do not convert types. Arrays and objects are compared by content.
- `&&` and `||` return one of their operands. `!` returns a boolean. The falsy values are
  `false`, `null`, `0` and `""`.
- Member access reads own properties only, the index of an array or a string, and `length`
  of an array or a string.
- An **evaluation error** is one of: more than 10000 node visits in one evaluation; a number
  result that is not finite (division by zero, `sqrt(-1)`, `log(0)`, overflow); a string
  result longer than 10000 characters. Its effect is stated in section 5.8. In a chart `fn`
  the sample is left out.

## 10. Safety rules for content

These rules are enforced by the renderer and again by the viewer. No document field relaxes
one of them.

### 10.1 Text is text

All document text is inserted as text. The mini-markdown renderer builds nodes; no document
content is ever parsed as HTML. Template values are inserted as text and never scanned
again. Code colouring only tokenises. The page-level mechanism (Trusted Types) is in
`overview.md` section 6.

### 10.2 Embedding

The resolved document is embedded in the page as inert JSON data. Author code travels as
text inside that data and never as a script element. The escaping rule is in `overview.md`
section 6.

### 10.3 Content-Security-Policy

The policy is stated in `overview.md` section 6 and does not vary per document. What it
guarantees for content: only engine scripts run on the page, and author code runs only in
the Worker.

### 10.4 Author code

Section 6.11 holds the file rules (`E100`), the code scan (`E101`) and the limits.

### 10.5 Deny-list and redaction

**Deny-list.** A path is refused (`E052`) when any segment of the written path or of its real
path matches, without regard to case:

- file names: `.env*`, `*.env`, `.envrc`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`,
  `*.keystore`, `*.p8`, `*.ppk`, `*.kdbx`, `*.asc`, `*.gpg`, `*.ovpn`, `*.mobileprovision`,
  `id_rsa*`, `id_ed25519*`, `id_ecdsa*`, `id_dsa*`, `credentials*`, `secrets*`, `.npmrc`,
  `.netrc`, `.git-credentials`, `.pypirc`, `.yarnrc*`, `.dockercfg`, `.pgpass`, `.my.cnf`,
  `.htpasswd`, `.vault-token`, `key.properties`, `local.properties`,
  `*service-account*.json`, `*adminsdk*.json`, `auth.json`, `hosts.yml`, `kubeconfig*`,
  `*_history`, `*.tfstate*`, `*.tfvars`;
- folder names: `.git`, `.ssh`, `.aws`, `.azure`, `.gnupg`, `.kube`, `.docker`, `.claude`,
  `.codex`, `gcloud`.

A file of a diff that is on the deny-list is embedded as `{ path, status, stats, withheld: true }`
without hunks.

**Redaction scan.** The scan covers every string leaf and every object key of the document,
the text of every source file and of every diff that the renderer reads, the text of every
code file and `rendered.repo.branch`. A match is replaced by `«redacted»`. The text of a
file is redacted as a whole before it is cut to the embedded lines. The order, for a source
and for a diff, is stated in `overview.md` section 7.3.

"Synthetic" below means an effective basis of `illustrative`, `conceptual` or
`hypothetical`. Every other basis, and no basis, is not synthetic. `proposed` is not a
synthetic basis.

| rule id | what is replaced | applies to |
|---|---|---|
| `private-key` | a `-----BEGIN … PRIVATE KEY-----` block up to its end line | every basis |
| `aws` | access key ids that start with `AKIA` or `ASIA` | every basis |
| `github` | tokens that start with `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_` or `github_pat_` | every basis |
| `gitlab` | tokens that start with `glpat-` | every basis |
| `npm`, `pypi` | tokens that start with `npm_` or `pypi-` | every basis |
| `slack` | tokens that start with `xoxa-`, `xoxb-`, `xoxp-`, `xoxs-` or `xapp-` | every basis |
| `slack-webhook` | URLs under `hooks.slack.com/services/` | every basis |
| `stripe` | keys that start with `sk_live_`, `rk_live_` or `whsec_` | every basis |
| `openai`, `anthropic` | keys that start with `sk-` or `sk-ant-` | every basis |
| `google` | keys that start with `AIza`, `ya29.` or `GOCSPX-` | every basis |
| `sendgrid`, `huggingface`, `digitalocean`, `tailscale`, `age` | keys that start with `SG.`, `hf_`, `dop_v1_`, `tskey-` or `AGE-SECRET-KEY-1` | every basis |
| `jwt` | three base64url parts joined by dots, the first starting with `eyJ` | every basis |
| `account-key`, `signature` | the value after `AccountKey=`, `sig=` or `X-Amz-Signature=` | every basis |
| `url-credentials` | the password of `user:password@` in a URL of any scheme | every basis |
| `basic-auth` | the credentials of a `-u user:pass` argument | every basis |
| `connection-password` | the password inside a connection string | every basis |
| `assignment` | the quoted value assigned to a name that matches the key pattern below | every basis |
| `header` | the value of an `Authorization`, `Cookie`, `Set-Cookie` or `X-Api-Key` header line | not synthetic: always; synthetic: only when the value also matches a rule above |
| `key` | the value of an object key that matches the key pattern below | not synthetic: always; synthetic: only when the value also matches a rule above |
| `card` | payment-card numbers of 13 to 19 digits that pass the Luhn check | every basis |
| `iban` | IBANs with a valid check | every basis |
| `email` | e-mail addresses outside `example.com`, `example.org` and `example.net` | not synthetic |
| `phone` | phone numbers written with a leading `+`: the `+` and 8 to 15 digits, with optional spaces or hyphens between groups | not synthetic |
| `home`, `user`, `host` | the home folder becomes `~`, the OS user name `«user»`, the host name `«host»` | every basis |

Key pattern, without regard to case:
`(pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|authorization|cookie|session|credential|dsn|signature)`.

**Personal data.** `card` and `iban` apply in every basis, synthetic content included: a
card number that passes the Luhn check and an IBAN are always masked. An author who needs a
card number in an example writes it already masked, for example `**** **** **** 4242`.
`phone` masks a number written with a leading `+` only in content whose basis is not
`illustrative`, `conceptual` or `hypothetical`.

**Id-keyed tables.** The fields below are tables of a flow or of view inputs. Their keys
are variable names that the author chose, such as `token` or `session`, and their values
decide which scenario the rules choose.

- `Scenario.given`, tour `at.values`, `Step.set`, `Scenario.init.set`, `Step.unset` and
  the `values` of a preset;
- of an `Input`: the default `value`, the values of `options`, `min` and `max`.

In these fields the rule `key` does not apply: a value is not hidden because its key looks
sensitive, since hiding it would silently change which scenario the rules choose. Every
other rule of the table still applies there, and a string longer than 64 characters under a
variable name that matches the key pattern is still hidden. When redaction changes any
value inside one of these fields, the render fails with `E068`. The message names the path
and says to replace the value with a synthetic one.

- A value replaced inside a `Json` payload also gets the mark `masked` at its path.
- `W270` reports each secret rule that fired with the rule id, the JSON path and the length
  of the match. `W271` reports `email`, `phone`, `card` and `iban` with a count per rule.
  The matched text is never printed.
- `W272` is raised for synthetic content that holds an e-mail address outside the three
  example domains or a phone number in `+` form: use example data.
- Hashes are computed over the embedded, redacted excerpt only, never over a whole file.

### 10.6 Size limits for evidence

A source excerpt has at most 400 lines and all excerpts together at most 300 KB. A diff has
at most 2000 lines per file and all diffs of one view together at most 600 KB. A cut is
marked `truncated` in the output and raises `W274`. The limits of the document itself are in
section 12.

### 10.7 Paths and machine names

- The read root comes from the CLI. A root that is `/`, the home folder or an ancestor of
  the home folder is refused (`E054`).
- No absolute path is embedded. Paths are stored relative to the read root. Home folder,
  user name and host name are replaced as section 10.5 states.
- A path that git ignores is refused (`E056`). The CLI flag that allows named paths is in
  `overview.md` section 7.

### 10.8 Git

- `git.base` and `git.head` match `^[A-Za-z0-9][A-Za-z0-9._/@^~-]{0,199}$` and contain no
  `..` (`E064`).
- `git.mergeBase` is written only with `mode: "range"` and only together with `head`
  (`E064`).
- `git.paths` has at most 50 entries. An entry is a relative path of at most 400 characters
  that does not start with `-` or `:` and has no `..` segment (`E064`).
- The real path of `git.root` lies inside the read root, is the top level of a git work tree
  and contains a `.git` entry (`E054`).
- A repository whose local git configuration holds a setting that can run a program or
  rewrite content is refused (`E062`). The list of settings, the CLI flag that accepts them
  and the fixed set of git commands the renderer may run are in `overview.md` section 8.
- Every mode of section 6.9 only reads the repository. The invocation of each mode is fixed
  in `overview.md` section 8 and is not restated here.

### 10.9 Keys and payloads

Reserved keys and ids are rejected (section 1.5, `E011`). A `Json` payload is never merged
into an engine object; it is walked over its own keys only. Marks, lineage paths and
expression member access use own-property checks only.

### 10.10 Invisible characters

`Text` and `Label` reject direction-override and isolate controls (section 1.2, `E021`). In
embedded code, diff lines, log lines and `Json` strings, `W330` is raised with the file or
JSON path and the line for each of: U+202A to U+202E, U+2066 to U+2069, U+200B to U+200F,
U+2060, U+00AD, U+FEFF when it is not the first character of a file, and U+E0000 to U+E007F.
The viewer draws them as visible markers (`viewer.md` section 2.3).

### 10.11 Formulas

`formula.tex` is converted by the renderer with the options `{ trust: false, strict: true,
throwOnError: true, maxExpand: 200 }` into a tree that is stored as `mml` on the block
(section 13). A node is `{ tag, attrs, children }` or `{ text }`.

- Elements: `math`, `mrow`, `mi`, `mn`, `mo`, `mtext`, `mspace`, `mfrac`, `msqrt`, `mroot`,
  `msup`, `msub`, `msubsup`, `munder`, `mover`, `munderover`, `mtable`, `mtr`, `mtd`,
  `mstyle`, `mpadded`, `mphantom`, `menclose`, `semantics`, `annotation`.
- Attributes: `mathvariant`, `display`, `displaystyle`, `scriptlevel`, `lspace`, `rspace`,
  `stretchy`, `fence`, `separator`, `columnalign`, and `class` with names that start with
  `tml-`.
- Output with any other element or attribute, and any conversion error, counts as a failed
  conversion: `mml` is not written, `W276` is raised and the viewer shows `tex` as
  left-to-right text.

### 10.12 Links

Links follow section 1.4 in the validator and again in the viewer. The CLI flag that turns
every external link into plain text is in `overview.md` section 7; it is recorded as
`rendered.externalLinks: false` (section 13), and the viewer then shows every external link
as plain text.

## 11. Validation

### 11.1 Phases and output

| phase | what is checked | when |
|---|---|---|
| `schema` | the shape of the document as written | `validate`, `render`, and the engine at boot |
| `semantic` | references and rules on the normalised document | `validate`, `render`, and the engine at boot |
| `render` | rules that need the disk, git or a code file, and the findings of the redaction scan (section 10.5) | `render` |
| `run` | findings that exist only while the page runs | `check`, and `VX.errors` in the viewer |

- An error stops `render`. A warning does not.
- Every finding is printed as `CODE path: message (hint)`; `--json` prints the same findings
  as an array of `{ code, path, message, hint }`. `path` is a JSON path into the document as
  written. How warnings are grouped on the terminal is in `overview.md` section 7.
- The `E002` hint names the nearest valid key and lists all valid keys. The `E003` hint lists
  the allowed values.
- Each code has one meaning. A new rule gets a new number.

### 11.2 Codes

| code | phase | rule |
|---|---|---|
| E001 | schema | `vx` is 1 |
| E002 | schema | an object has only keys that this file defines; an alias is not written next to its canonical key |
| E003 | schema | an enum field holds one of its values |
| E004 | schema | every required field is present, including a field that another field makes required |
| E005 | schema | every value has its JSON type; a number is finite and inside its bounds (section 12); an index such as `answer` or `best` points into its list |
| E006 | schema | no count or size limit of section 12 is passed |
| E007 | schema | a string matches its pattern and length: ids, variable names, `lang`, `channel`, `par`, `Label` and `Text` length |
| E010 | semantic | ids are unique in their scope (section 1.5), generated ids included |
| E011 | schema | no reserved key and no reserved id (section 1.5) |
| E012 | semantic | every `kind` is a built-in kind or a `legend` key |
| E020 | schema | every `Text` and `Label` has a non-empty string in at least one language |
| E021 | schema | no `Text` or `Label` contains U+202A to U+202E or U+2066 to U+2069 |
| E022 | schema | `meta.langs` has one or two different values and includes `meta.lang` |
| E030 | semantic | a string node names an entity; an object node without an entity has a `name`; a graph has nodes; an id is covered by at most one node of a view and is not itself a node of that view |
| E031 | semantic | `Edge.from` and `Edge.to` are nodes or groups of the view |
| E032 | semantic | `GraphNode.group`, `Group.parent` and `Group.nodes` entries exist in the view; a node is in at most one group; nesting has no cycle |
| E033 | semantic | a group has at least one member node or child group |
| E034 | semantic | a reference field that section 11.3 lists with this code resolves |
| E040 | semantic | a view's `flow` exists; every endpoint id of a flow is resolved by at least one view bound to that flow (section 5.11) |
| E041 | semantic | step shape: exactly one of (`from` and `to`) or `at`; `from` differs from `to`; `data` only with `from`, `in` and `out` only with `at`; a `skip` step has no `set`, `unset` or `badge`; `against: "first"` has a `channel`; exactly one decision option equals `a`, and that option has no `to` |
| E042 | semantic | `extends` and `use` name scenarios of the same flow without a cycle; `from` and `upto` name step ids of that scenario, in order, and do not split a `par` run |
| E043 | semantic | `select` has `inputs`; only the last rule omits `when`; rules are written in one place; `select[].use`, a view's or pane's `scenario` and `decision.options[].to` name scenarios of the flow |
| E044 | semantic | every expression and template parses, stays inside its limits, uses only names in scope, appears only in a field that allows it, and evaluates without error for the default inputs and for each `given` |
| E045 | semantic | for a scenario that has `given` and is used by a rule, the rules applied to the defaults overlaid by `given` choose that scenario |
| E046 | semantic | a default input value fits its input; keys of `given`, of pane `values` and of preset `values` are input ids and the values fit |
| E047 | semantic | two steps of one beat do not `set` or `unset` the same variable and do not badge the same element |
| E048 | semantic | keys of `set` and `init.set` and entries of `unset` are watch ids of the flow |
| E049 | semantic | a scenario whose effective basis is `runtime` or `recorded` has no template and no `when` |
| E050 | semantic | every `Ref` names an existing source; its lines lie inside the range of the source; a `Ref` to a `cite` source has no lines |
| E051 | semantic | a source has exactly one of `path`, `code` and `cite`; `lines`, `expect` and `optional` appear only with `path` |
| E052 | render | a path leaves the read root: bad path grammar, real path outside the root, deny-listed name, missing file, or a line range outside the file |
| E053 | render | `expect` no longer occurs in the range of its source |
| E054 | render | the read root or `git.root` is refused (sections 10.7 and 10.8) |
| E055 | render | a file is binary, larger than 2 MB, not valid UTF-8 or not a regular file |
| E056 | render | a file is ignored by git |
| E057 | schema | a field that only the renderer writes appears in an authored document: `rendered`, `formula.mml` |
| E058 | schema | `meta.subject` or `meta.project` does not match its pattern |
| E059 | semantic | an item whose effective basis is `runtime` or `recorded` has no `origin`: flow, scenario, `algorithm` view with `frames`, `log` block, `trace` block |
| E060 | semantic | a compare view has 2 to 4 panes; each pane names an existing view that is not a compare view; `criteria.values` has one entry per pane; `best` is a pane index or `null` |
| E061 | semantic | a changes view has `git`, or `files`, or both `before` and `after` |
| E062 | render | the repository has risky local git configuration |
| E063 | semantic | `figure.view` names an existing view that is not a `notes`, `compare` or `custom` view |
| E064 | schema, render | `git.base` or `git.head` is not a valid revision or does not resolve; a `git.paths` entry is not a valid path; `git.mergeBase` is written without mode `range` or without `head` |
| E065 | semantic | inputs with the same id in the flows of two panes of one compare view have the same `type` and `options` |
| E066 | semantic | a `matches` pattern is not a literal, is too long, or has a back-reference, look-around or nested quantifier |
| E067 | semantic | `measured: true` without an effective basis of `runtime` or `recorded`, a `unit` and an `origin` |
| E068 | render | redaction changed a value inside an id-keyed table of a flow or of view inputs (section 10.5): `given`, `at.values`, `set`, `init.set`, `unset`, the default `value`, `options`, `min` or `max` of an input, or the `values` of a preset; replace the value with a synthetic one |
| E070 | semantic | an algorithm view has exactly one of `algo`, `tracer`, `frames`; `frames` has `structures` and no `inputs`; `values` fit the inputs; basis `code-derived` has a `Ref` as `code` and no `algo` |
| E071 | semantic | frames name only declared structures and use the state shape of the structure's type |
| E072 | semantic | `lineMap` exists when `algo` and `code` are both given, exists only with `algo`, and its keys are anchors of that algorithm |
| E073 | semantic | a `marks` path or a lineage path resolves (section 4.2) |
| E074 | semantic | a value has the shape of its `format` (section 4.1) |
| E075 | semantic | the two steps of a sequence frame exist together in the expanded steps of at least one scenario |
| E076 | semantic | view shape: a timeline has `spans` or `events`; a data view has exactly one of `stages` and `flow`; the chart rules of section 6.7 |
| E080 | semantic | a tour stop names an existing view, `focus` ids that are elements of that view, and an `at` that resolves in that view |
| E090 | semantic | an internal link has a valid form and its target exists |
| E091 | schema | an external link is refused (section 1.4) |
| E100 | render | a code file breaks a file rule of section 6.11 |
| E101 | render | a code file trips the code scan of section 6.11 |
| W200 | semantic | one line per document: how many texts have only one language although `meta.langs` has two |
| W201 | semantic | `meta.lang` is `ar` and no text contains an Arabic letter |
| W210 | semantic | a node name is longer than 48 characters, or a step label longer than 64 |
| W215 | semantic | a `Label` in Arabic has a Latin run with a digit or punctuation that is not inside backticks |
| W216 | semantic | an `ar` text has an arrow character (U+2190 to U+21FF, `->`, `=>`, `<-`) outside a code span |
| W217 | semantic | an `ar` text has, outside a code span, an identifier with brackets, a file path, a command-line flag or a number with a unit |
| W220 | semantic | a graph has more than 25 nodes and no groups, or more than 60 nodes |
| W221 | semantic | a level-1 graph has more than 9 nodes, or a level-2 graph more than 15 nodes and no groups |
| W222 | semantic | the estimated initial graph needs panning at half scale on a 1440 by 900 px viewport. Consider starting groups collapsed |
| W230 | semantic | a step with `at`, with a `decision`, or with outcome `error`, `wait` or `retry` has no `text`; or fewer than half the steps of a scenario have `text` |
| W231 | semantic | a flow has rules and a scenario that no rule uses |
| W232 | semantic | a flow starts on a scenario with outcome `failure` and `meta.modes` does not include `debug` |
| W235 | semantic | a reference names a default step id (section 5.3) |
| W236 | semantic | a payload of a later step contains the literal default value of a `text` or `list` input instead of a template |
| W240 | semantic | `status: "verified"` on an element without `refs` |
| W241 | semantic | a step of a `code-derived` scenario has no `refs`; it is shown as inferred |
| W245 | semantic | a `hypotheses` item has state `confirmed` and no `refs` |
| W250 | semantic | a flow has no `basis` and neither has `meta` |
| W260 | semantic | `status: "measured"` without `refs`, and a chart with measured numbers without `source` |
| W270 | render | a secret was redacted (section 10.5) |
| W271 | render | personal data was masked (section 10.5) |
| W272 | semantic | synthetic content holds a real-looking e-mail address or phone number |
| W274 | render | an excerpt or a diff was cut at a size limit |
| W275 | render | the file of a source with `optional: true` does not exist; the source is embedded as missing |
| W276 | render | a formula could not be converted |
| W277 | semantic | a `lang` is not in the table of section 3.3 (once per document) |
| W278 | render | a path in `Entity.files` or `meta.consulted` was not found |
| W280 | semantic | an entity, a source or a flow is never used; an unused source is not embedded |
| W290 | semantic | view levels are not in non-decreasing order, or a document of high complexity uses a single level |
| W300 | semantic | both ends of a from/to step resolve to different nodes of a graph view that has `edges`, and no edge connects them in either direction |
| W301 | semantic | a graph view bound to a flow leaves an endpoint of a scenario off-view (once per view and scenario) |
| W302 | run | a `removed` or `rejected` mark resolves neither in its value nor in the base |
| W310 | semantic | an `illustrative` log block, or a timeline without `measured`, shows numbers that look like measurements |
| W320 | semantic | the visible text of an external link looks like a different host than its target |
| W330 | render | embedded code, a diff, a log or a JSON string holds an invisible or direction-control character (section 10.10) |
| W400 | semantic | a mode in `meta.modes` lacks its ingredient (section 2.1) |

### 11.3 Reference fields

Every field that names something else, what it must resolve to, and the code raised when it
does not.

| field | must resolve to | code |
|---|---|---|
| a string in `GraphView.nodes` or `Side.nodes` | a key of `entities` | E030 |
| `GraphNode.group`, `Group.parent`, entries of `Group.nodes` | a group, a group, a node of the same view | E032 |
| `Edge.from`, `Edge.to` | a node or group of the same view | E031 |
| `kind` of an entity, node, participant, card or timeline event | a built-in kind or a `legend` key | E012 |
| `Entity.drill`, `GraphNode.drill`, `ViewBase.parent` | a view id; `parent` chains have no cycle | E034 |
| `Entity.dependsOn` entries, `Stage.at`, timeline `events[].entity` | a key of `entities` | E034 |
| `layout.sameAs` | another graph view; no cycle | E034 |
| a string `flow` of a view or side | a key of `flows` | E040 |
| `Step.from`, `Step.to`, `Step.at`, keys of `badge` and `init.badge`, `Step.focus`, `watch[].at`, `Input.target`, `failure.affected` | an element that at least one view bound to the flow resolves | E040 |
| `Step.via` | the explicit `id` of an edge in a graph view bound to the flow | E034 |
| `Step.against` holding an id | an earlier step of the expanded scenario that has a payload | E034 |
| `Scenario.failure.step` | a step of the expanded scenario | E034 |
| keys of `Step.set` and `init.set`, entries of `Step.unset` | a watch id of the flow | E048 |
| `Scenario.extends`, `Use.use` | a scenario of the same flow | E042 |
| `Scenario.upto`, `Use.from`, `Use.upto` | a step id of the expanded steps of the named scenario | E042 |
| `select[].use`, `scenario` of a view, pane or side, `decision.options[].to` | a scenario of the flow | E043 |
| keys of `Scenario.given`, pane `values`, preset `values` | an input id of that flow or view | E046 |
| keys of `AlgorithmView.values` | an input id of the algorithm | E070 |
| keys of `Frame.s` | a structure id of the view | E071 |
| keys of `lineMap` | an anchor of the algorithm | E072 |
| sequence `frames[].from`, `frames[].to` | step ids that exist together in one scenario | E075 |
| sequence `frames[].scenario` | a scenario of the flow | E043 |
| `Span.lane` (when `lanes` is given), `Span.after` entries | a lane, a span of the same view | E034 |
| lineage ends | a stage of the view, and a path inside its value | E034, E073 |
| keys of `marks` | a path inside the value or its base | E073 |
| `plots[].y` | a readout id of the view | E034 |
| `ChangesView.modified` entries, `impacts[].entity` | a node of `before` or `after` | E034 |
| `figure.view` | a view that is not `notes`, `compare` or `custom` | E063 |
| `panes[].view` | a view that is not `compare` | E060 |
| tour `view`, `focus`, `at.scenario`, `at.step`, `at.frame`, keys of `at.values` | a view; elements of it; a scenario, step, frame and inputs of it | E080 |
| every `Ref`: `refs`, `code` block `ref`, `AlgorithmView.code`, `Origin.refs`, trace `frames[].ref` | a key of `sources` and lines inside its range | E050 |
| links `#view:`, `#entity:`, `#src:`, `#scenario:`, `#step:`, `#term:` | the target of section 1.4 | E090 |
| `Source.path` | a file under the read root | E052 |
| `CodeFile.file` | a file in the folder of the spec | E100 |
| `git.root`; `git.base`, `git.head` | a git top level under the read root; a commit | E054; E064 |
| `Entity.files`, `meta.consulted` entries | a file under the read root or in an embedded diff | W278 |

## 12. Numeric bounds and limits

### 12.1 Number fields

Numbers are finite. A value outside its bounds is `E005`.

| field | minimum | maximum | default |
|---|---|---|---|
| `ViewBase.level` | 1 | 5 | section 8.3 |
| `Step.dur` | 0.1 | 100 | 1 |
| `Step.attempt` | 1 | 999 | none |
| `Input.min`, `Input.max` | any | any | none; `min` is not above `max` |
| `Input.step` | above 0 | any | 1 for `number`; `(max - min) / 100` for `range` |
| `Input.maxItems` | 1 | 200 | 24 |
| `Input.maxLength` | 1 | 2000 | 200 for `text`; 40 for the items of a `list` |
| `Input.options` (count) | 2 | 50 | none |
| `predict.options`, `quiz.options` (count) | 2 | 6 | none |
| `predict.answer`, `quiz.answer` | 0 | count - 1 | none |
| `figure.height`, `CustomView.height` | 120 | 2000 | 320 for a figure; the stage height for a custom view |
| `SimulationView.dt` | 0.0001 | 1 | 1/120 |
| `world.width`, `world.height` | 1 | 1000000 | none |
| `readouts[].digits` | 0 | 8 | 2 |
| `plots[].window` | 10 | 5000 | 300 |
| `Source.lines`, `Ref` lines, `Frame.line`, `lineMap` values | 1 | the last line | none; a range has start not above end |
| `GraphNode.x`, `GraphNode.y` | -100000 (`manual`); 0 (`grid`) | 100000 (`manual`); 99 (`grid`, integers) | none |
| `Span.start`, `Span.end` | any | any | none; `end` is not below `start` |
| `Axis.min`, `Axis.max`, `Axis.domain` | any | any | none; the first is below the second |
| `Cite.year` | 1 | 9999 | none |
| `git.pr.number` | 1 | any | none |
| `criteria[].best` | 0 | panes - 1 | none |
| tour `at.frame` (index); `at.frame.nth` | 0; 1 | last frame; any | none; 1 |
| `FileDiff.stats.added`, `removed`, line numbers `old`, `new` | 0 | any | none |

### 12.2 Document limits

Passing a limit is `E006`, unless the row names another code.

| what | limit |
|---|---|
| spec file | 5 MB |
| views | 1 to 60 |
| entities | 500 |
| sources | 200 |
| flows | 40 |
| scenarios in a flow | 1 to 24 |
| expanded steps in a scenario | 1 to 500 |
| inputs in a flow or view; `select` rules; watch variables | 24; 24; 40 |
| nodes, groups, edges in a graph view or side | 200; 60; 600 |
| group nesting | 5 levels |
| participants; lanes; spans; events | 24; 40; 500; 200 |
| stages; lineage entries | 100; 300 |
| frames; structures | 5000; 8 |
| series; points in a series; heatmap | 12; 2000; 50 by 50 |
| compare panes; criteria | 2 to 4; 20 |
| tour stops | 1 to 60 |
| blocks in one list; table rows and columns; log lines; trace frames | 200; 200 and 12; 500; 100 |
| glossary entries; legend entries | 300; 24 |
| `Label`; `Text` | 200; 4000 characters in each language (`E007`) |
| one log line; `expect`; `formula.tex` | 1000; 500; 2000 characters |
| a path; an expression; `git.paths` | 400 characters (`E052`); 500 characters (`E044`); 50 entries (`E064`) |
| inline `code` | 400 lines and 20000 characters |
| one `Json` payload | nesting depth 32 and 200 KB as JSON text |
| code files; size of one | 12; below 200000 bytes |

The limits on evidence read from disk are in section 10.6, the limits on author code in
section 6.11.

## 13. Authoring schema and resolved schema

There are two schemas.

- The **authoring schema** is what an author writes: sections 1 to 7. A field that only the
  renderer writes is an error in it (`E057`).
- The **resolved schema** is what the renderer embeds in the page: the authored document
  with redactions applied in place (section 10.5), sources that nothing references removed,
  `mml` added to each `formula` block that converted, and the top-level key `rendered`
  added. The engine accepts the resolved schema only.

```ts
interface Rendered {
  docId: string;                 // identity of the document, stable across re-renders of the same document (overview.md section 7.3, step 10)
  created: string;               // time of the render, ISO 8601 in UTC
  generator: string;             // "visual-explain <version>"
  repo?: { branch: string | null; commit: string | null; dirty: boolean };   // when the read root is a git work tree
  sources: Record<Id, RenderedSource>;      // one entry per embedded `path` source
  diffs?: Record<Id, RenderedDiff>;         // keyed by the id of the changes view
  missingFiles?: string[];                  // paths of `Entity.files` and `meta.consulted` that were not found
  redactions?: Array<{ rule: string; count: number }>;
  code?: Record<string, string>;            // text of each code file, keyed by its `CodeFile.file`
  externalLinks?: boolean;                  // false: external links are shown as plain text; default true
}

type RenderedSource =
  | { origin: "disk" | "snapshot";
      lines: Array<{ n: number; s: string }>;   // `n` is the real line number; a jump in `n` is a gap
      startLine: number; endLine: number; totalLines: number;
      truncated: boolean;
      excerptSha256: string;                    // hash of the embedded, redacted lines
      checked: boolean }                        // the source has `expect` and it matched
  | { origin: "missing" };                      // source with `optional: true` whose file does not exist

interface RenderedDiff {
  mode: "working" | "unstaged" | "staged" | "commit" | "range";
  base?: string; head?: string;                 // the full commit ids the revisions resolved to
  scope: { changed: number; shown: number };    // files changed in total; files embedded
  files: RenderedFileDiff[];
}

type RenderedFileDiff = FileDiff & { untracked?: true; withheld?: true; skipped?: "denied" | "E052" | "E056" };
```

- Everything the viewer says about where code came from is read from `rendered`. An
  `origin` of `disk` means the renderer read the lines in this render. An `origin` of
  `snapshot` means the lines were carried over from a resolved document and were not read
  again. A `code` source has no entry and is labelled as an inline snippet written by the
  author.
- An element counts as checked by the renderer only when every source its `refs` name has
  `origin: "disk"` and `checked: true`.
- Rendering a document that already has `rendered` needs the CLI flag for resolved input
  (`overview.md` section 7). Nothing is read from disk, and every `origin` becomes
  `snapshot`.
- `scope.shown` is smaller than `scope.changed` when `git.paths` or a size limit left files
  out. The viewer states both numbers.
- `code` has one entry per distinct `CodeFile.file` that a view names. The text is the file
  after the checks of section 6.11 and the redaction scan of section 10.5. The viewer runs
  author code from these entries only (`engine.md` section 7.2).
- The document that the viewer offers for download is exactly the embedded resolved
  document.

Fields written by the renderer, and nothing else:

| where | field |
|---|---|
| `VxDocument` | `rendered` |
| `formula` block | `mml` |
| `marks` of a step, stage, `json` block or `diff` block | entries with the mark `masked` for redacted values |
| any string | the replacement texts of section 10.5 |
| `sources` | entries that nothing references are removed |

## 14. Not in this version

- Code that generates steps: `Flow.tracer`. Flows are declarative.
- `Flow.presets`. A scenario with `given` does the same.
- A number in `upto`. `upto` and `from` take step ids.
- `Step.phase`, `Flow.phases` and compare `sync`. A compare view has one position.
- `repeat` items in `steps`. A loop is written out, or marked with a sequence frame of kind
  `loop`.
- Timelines derived from a flow, with `Step.track`, `Step.after`, `Step.awaits` and
  `Flow.clock`. A timeline has explicit `spans`.
- Sequence activation bars and `Step.answers`.
- Layout mode `tree` and collapsible tree nodes. A tree uses `layered`.
- Built-in algorithms `selection-sort`, `heap-sort`, `dijkstra` and `factorial`.
- Structure type `memory`.
- Data format `bytes`.
- Chart kind `area`, and `Axis.domain` for anything but the sampling range of `fn` series.
- Expression functions other than those of section 9.3.
- Decision options that change inputs. An option can only name a scenario with `to`.
- In a custom view: form fields (`input`, `label`), the `class` attribute, links, images
  and event types other than those of section 6.11.
- In the display list of a simulation model (the `G` interface of section 6.11): curves
  other than arcs, clipping, text measurement, images, gradients and pixel reads.
- Presets on flows, algorithm views and chart views.
- The `git.mode` value `uncommitted` (`working` shows everything uncommitted),
  `git.untracked`, `git.commit`, a saved patch file (`ChangesView.patch`) and reading a
  source at a git revision (`Source.rev`).
- `meta.root`, and whole-file hashes of files that were read.

## 15. Example

A complete valid document. It uses bilingual prose, a flow with inputs, `select`, `when`,
`use`, one `par` beat, a decision with `to`, an overview graph with `covers`, and a detail
graph.

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "إتمام الطلب والدفع", "en": "Checkout and payment" },
    "lang": "ar",
    "basis": "illustrative",
    "summary": {
      "ar": "الواجهة ترسل الطلب إلى الخادم. الخادم يتحقق منه ثم يطلب خصم المبلغ ويحفظ النتيجة.",
      "en": "The web app sends the order to the backend. The backend checks it, charges the card and stores the result."
    },
    "frame": {
      "what": { "ar": "مسار إتمام الطلب في متجر إلكتروني.", "en": "The checkout path of an online shop." },
      "does": { "ar": "يحوّل سلة المشتريات إلى طلب مدفوع أو مرفوض.", "en": "It turns a cart into a paid or a declined order." }
    }
  },
  "entities": {
    "user": { "name": { "ar": "المستخدم", "en": "User" }, "kind": "actor" },
    "web": { "name": "Web app", "kind": "ui" },
    "api": { "name": "API", "kind": "service" },
    "auth": { "name": "Auth", "kind": "auth" },
    "orders": { "name": "Orders", "kind": "service" },
    "db": { "name": "Database", "kind": "store" },
    "payments": { "name": "Payment provider", "kind": "external" }
  },
  "flows": {
    "checkout": {
      "title": { "ar": "إتمام الطلب", "en": "Checkout" },
      "inputs": [
        { "id": "amount", "label": { "ar": "المبلغ", "en": "Amount" }, "type": "number", "value": 120, "min": 1, "max": 5000, "unit": "SAR" },
        { "id": "cardValid", "label": { "ar": "البطاقة سليمة", "en": "Card is valid" }, "type": "toggle", "value": true }
      ],
      "watch": [
        { "id": "status", "label": { "ar": "حالة الطلب", "en": "Order status" }, "init": "new", "at": "orders" }
      ],
      "select": [
        { "when": "!cardValid", "use": "declined",
          "because": { "ar": "البطاقة غير سليمة، فيرفض مزوّد الدفع العملية.", "en": "The card is not valid, so the provider declines the charge." } },
        { "use": "paid",
          "because": { "ar": "البطاقة سليمة، فتكتمل العملية.", "en": "The card is valid, so the charge goes through." } }
      ],
      "scenarios": [
        {
          "id": "paid",
          "title": { "ar": "دفع ناجح", "en": "Paid" },
          "outcome": "success",
          "given": { "cardValid": true },
          "steps": [
            { "id": "submit", "from": "web", "to": "api", "label": "POST /orders",
              "data": { "amount": "{{ amount }}", "currency": "SAR" },
              "text": { "ar": "الواجهة ترسل الطلب مع المبلغ.", "en": "The web app sends the order with the amount." } },
            { "id": "check-token", "from": "api", "to": "auth", "label": "verify token", "par": "checks" },
            { "id": "check-stock", "from": "api", "to": "orders", "label": "reserve items", "par": "checks" },
            { "id": "big-order", "at": "orders", "when": "amount > 1000",
              "label": { "ar": "مراجعة يدوية", "en": "manual review" },
              "text": { "ar": "تظهر هذه الخطوة فقط عندما يتجاوز المبلغ ألف ريال.", "en": "This step exists only when the amount is above one thousand riyals." } },
            { "id": "charge", "from": "orders", "to": "payments", "label": "charge {{ amount }} SAR",
              "text": { "ar": "خدمة الطلبات تطلب خصم المبلغ من البطاقة.", "en": "The orders service asks the provider to charge the card." } },
            { "id": "decide", "at": "payments", "kind": "decision",
              "label": { "ar": "هل البطاقة سليمة؟", "en": "Is the card valid?" },
              "text": { "ar": "مزوّد الدفع يفحص البطاقة.", "en": "The payment provider checks the card." },
              "decision": {
                "q": { "ar": "هل البطاقة سليمة؟", "en": "Is the card valid?" },
                "a": { "ar": "نعم", "en": "yes" },
                "options": [
                  { "label": { "ar": "نعم", "en": "yes" } },
                  { "label": { "ar": "لا", "en": "no" }, "to": "declined" }
                ]
              } },
            { "id": "approved", "from": "payments", "to": "orders", "label": "approved" },
            { "id": "save", "from": "orders", "to": "db", "kind": "store", "label": "save order",
              "set": { "status": "paid" },
              "text": { "ar": "خدمة الطلبات تحفظ الطلب بحالة مدفوع.", "en": "The orders service stores the order as paid." } },
            { "id": "done", "from": "api", "to": "web", "label": "201 Created" }
          ]
        },
        {
          "id": "declined",
          "title": { "ar": "البطاقة مرفوضة", "en": "Card declined" },
          "outcome": "failure",
          "given": { "cardValid": false },
          "failure": {
            "state": "confirmed",
            "cause": { "ar": "مزوّد الدفع رفض البطاقة.", "en": "The payment provider declined the card." },
            "affected": ["orders", "api", "web"]
          },
          "steps": [
            { "use": "paid", "upto": "charge" },
            { "id": "decide-no", "at": "payments", "kind": "decision",
              "label": { "ar": "هل البطاقة سليمة؟", "en": "Is the card valid?" },
              "text": { "ar": "مزوّد الدفع يفحص البطاقة ويرفضها.", "en": "The payment provider checks the card and rejects it." },
              "decision": {
                "q": { "ar": "هل البطاقة سليمة؟", "en": "Is the card valid?" },
                "a": { "ar": "لا", "en": "no" },
                "options": [
                  { "label": { "ar": "نعم", "en": "yes" }, "to": "paid" },
                  { "label": { "ar": "لا", "en": "no" } }
                ]
              } },
            { "id": "refuse", "from": "payments", "to": "orders", "label": "declined", "outcome": "error",
              "set": { "status": "declined" },
              "text": { "ar": "الرفض يعود إلى خدمة الطلبات.", "en": "The refusal returns to the orders service." } },
            { "id": "fail", "from": "api", "to": "web", "label": "402 Payment Required", "outcome": "error",
              "text": { "ar": "الواجهة تعرض رسالة فشل الدفع.", "en": "The web app shows that the payment failed." } }
          ]
        }
      ]
    }
  },
  "views": [
    {
      "id": "overview",
      "type": "graph",
      "level": 1,
      "title": { "ar": "الصورة العامة", "en": "Big picture" },
      "nodes": [
        "user",
        "web",
        { "id": "backend", "name": { "ar": "الخادم", "en": "Backend" }, "kind": "service",
          "covers": ["api", "auth", "orders", "db"], "drill": "detail" },
        "payments"
      ],
      "edges": [
        { "from": "user", "to": "web" },
        { "from": "web", "to": "backend" },
        { "from": "backend", "to": "payments" }
      ],
      "flow": "checkout"
    },
    {
      "id": "detail",
      "type": "graph",
      "level": 2,
      "title": { "ar": "مكوّنات الخادم", "en": "Backend components" },
      "nodes": ["web", "api", "auth", "orders", "db", "payments"],
      "groups": [
        { "id": "server", "label": { "ar": "الخادم", "en": "Backend" }, "nodes": ["api", "auth", "orders", "db"] }
      ],
      "edges": [
        { "from": "web", "to": "api" },
        { "from": "api", "to": "auth" },
        { "from": "api", "to": "orders" },
        { "from": "orders", "to": "db" },
        { "from": "orders", "to": "payments" }
      ],
      "flow": "checkout"
    }
  ]
}
```

What this document resolves to:

- With the default inputs the rules choose `paid`. The step `big-order` is absent because
  `amount` is 120, and `check-token` and `check-stock` form one beat, so the scenario has 8
  steps in 7 beats. With `amount` above 1000 it has 9 steps in 8 beats.
- `declined` copies the steps `submit` to `charge` from `paid`. With the default `amount` it
  has 6 beats.
- Switching `cardValid` off while `paid` is at position 5 gives position 2, the beat of
  `charge`: the first three beats are the same in both scenarios, so `k` is 3 and the
  position is `min(5, 2)`. The fork mark sits on beat 3, the beat of `decide-no`.
- Choosing the option "no" at `decide` picks `declined` by hand. The overlay of its `given`
  makes the rules choose it, so the mode stays `auto`.
- The steps `approved`, `refuse`, `done` and `fail` get the default kind `response` and
  travel the edges of `charge` and `submit` backwards.
- In `overview`, the ids `api`, `auth`, `orders` and `db` resolve to the node `backend`.
  The step `check-token` therefore shows as work inside `backend`, and `charge` travels the
  edge from `backend` to `payments`.
