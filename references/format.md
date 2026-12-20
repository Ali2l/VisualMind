# Author a VX document

## 1. Smallest valid document

The smallest shape is a single `notes` view. Its required `blocks` array can be
empty. [examples/minimal.vx.json](../examples/minimal.vx.json) adds one paragraph
for the reader. Save as UTF-8 JSON, with double quotes and no comments.

```json
{
  "vx": 1,
  "meta": { "title": "من الطلب إلى الرد" },
  "views": [
    {
      "id": "intro", "type": "notes", "title": "طلب واحد",
      "blocks": ["يرسل المتصفح طلبًا إلى الخادم وينتظر الرد."]
    }
  ]
}
```

Set `vx` to the number 1. Supply `meta.title` and a nonempty `views` array.
Every view needs a unique `id`, `type` and `title`. Add only fields for that type.
Optional top-level fields are `entities`, `sources`, `flows`, `tour`, `glossary`
and `legend`. The first three are objects keyed by id. Keep `rendered`, `mml`
and the `masked` mark out of authored input.

Use `meta.subject` for the output basename and `meta.project` for the folder.
Defaults are the spec filename without its extension and `general`. Each name
starts with a Unicode letter or number, followed by up to 79 letters, numbers,
spaces, dots, underscores or hyphens. Avoid paths and machine names.

Use `meta.subtitle` for a short second line and `meta.summary` for the mental model.
`meta.frame` requires `what` and `does` and accepts `solves`, `why` and `fits`.
The introduction shows up to three available facts in the order `what`, `does`,
`why`, `solves`, `fits`. The analogy opens on demand.
Use arrays of prose for `objectives` and `caveats`. An `analogy` requires `text`
and `limits`. `complexity` takes `low`, `medium` or `high`. See [modes.md](modes.md)
for `meta.modes`. Validate before rendering, then inspect the receipt.

```sh
node scripts/vx.mjs validate "<spec>" --all
node scripts/vx.mjs render "<spec>" --temp --json
```

Add `--root "<project>"` to render when using disk sources or Git. Use `--strict`
only when warnings should fail the command. `fmt "<spec>"` rewrites the file in
schema order. `fmt "<spec>" --check` reports changes without writing.

## 2. Text and the two languages

- Use a pair with `ar` and `en` for each translated label and paragraph. At least
  one value must be a nonempty string. A missing translation falls back to the
  other language and keeps that language's direction. A bare string stays the
  same in both languages and runs right to left if it contains Arabic script.
- `meta.lang` defaults to `ar`. For English only set it to `en`. `meta.langs`
  defaults to the initial language plus other keys found in translatable fields.
  If supplied, list one or two distinct languages including the initial one.
  Both entries enable the language switch. Keep data and identifiers literal.
- `Label` is short plain text. Backticks isolate technical tokens left to right.
  `Text` accepts backtick code, `**bold**`, `*italic*`, links, line breaks,
  blank lines and flat lists starting with `- ` or `1. `. HTML is literal.
  Avoid direction controls. Follow [arabic.md](arabic.md).
- A link looks like `[booking](#entity:api)`. Targets are `#view:ID`, `#entity:ID`,
  `#src:REF`, `#term:ID`, `#scenario:FLOW/SCENARIO` or `#step:FLOW/SCENARIO/STEP`.
  The target must exist. External links require public dotted HTTPS hosts, no
  credentials, IP literals or private suffixes, up to 300 characters total
  and 80 for query plus fragment. Review hosts or render with `--no-external-links`.
- For translation, run `i18n extract "<spec>" --to en` using the CLI prefix above.
  Translate the numbered values without changing keys or editing the source meanwhile.
  Run `i18n merge "<spec>" "<translations>" --to en`. Use `ar` for the reverse.
  Extraction treats bare prose as the initial language.

## 3. Entities, kinds, status and basis

An id matches `^[A-Za-z][A-Za-z0-9_.-]{0,63}$`. View and scenario ids stop at
48 characters. Keep ids unique in their collection. Never use `__proto__`,
`constructor` or `prototype` as structural keys, or those names, `toString`,
`valueOf` or `hasOwnProperty` as ids. Reserve `first` and `none` for comparisons.

Each `entities` entry requires `name`. Its key is its id. A graph node or
sequence participant with that id can reuse it. See [graph](../examples/graph.vx.json).

| Entity fields | Write |
|---|---|
| `name`, `sub` | Main and secondary labels |
| `kind`, `icon` | Built-in kind or legend key, default `process`. Override the icon with a built-in kind only. |
| `summary`, `does`, `why`, `note` | Purpose, behavior, motivation and evidence caveat |
| `receives`, `produces` | Text or arrays of text |
| `dependsOn`, `tags` | Array of entity ids and array of strings, respectively |
| `files`, `refs`, `status` | Relative paths, supporting references and certainty |
| `details`, `advanced`, `drill` | Block lists for internals and trade-offs, and a view id for deeper exploration |

Built-in kinds are `actor`, `ui`, `client`, `service`, `process`, `function`,
`worker`, `model`, `agent`, `tool`, `auth`, `decision`, `store`, `data`, `cache`,
`queue`, `file`, `event`, `external`, `network`, `note`, `concept`, `state`,
`start`, `end`, `success` and `error`.

`status` labels an individual claim on an entity, node, edge, step, span,
stage, card, change behavior or impact. `basis` labels the model. Set it on
`meta` and override on a view, flow or scenario. Nearest wins in the order
scenario, flow, view, document. Flow validation and redaction skip the view.
With no basis there is no default badge and redaction stays conservative.

| `basis` | Meaning and default `status` |
|---|---|
| `illustrative`, `conceptual`, `hypothetical`, `proposed` | Synthetic example, simplified model, conditional behavior or unbuilt design. Default status matches the basis. |
| `code-derived` | Path read in code. Defaults to `inferred` unless a disk ref is already resolved. Explicitly mark checked claims. |
| `runtime`, `recorded` | Observed run or supplied output. Default status is `verified`. |

## 4. Sources and evidence labels

Each `sources` entry has exactly one of the following fields. Optional `symbol`
is a string and `note` is prose. See [evidence.md](evidence.md) for a disk example.

| Field | Value and options |
|---|---|
| `path` | File relative to `--root`. Optional `lines` is an inclusive pair, starting at 1. `expect` is exact text in that range or the whole file. `optional` defaults to false. `lang` defaults from the extension. |
| `code` | Inline teaching snippet. `lang` defaults to `text`. Use `pseudo` for pseudocode. |
| `cite` | Object with string `title`, optional string `author`, `section`, HTTPS `url` and integer `year` from 1 to 9999. Omit `lang` and line numbers. |

`refs` accepts one reference or an array. Use `reserve`, `reserve:2`,
`reserve:1-3` or an object with `src` and optional `lines` (one integer or
an inclusive pair). Use actual file line numbers or 1-based snippet lines.
Stay inside the source range. The renderer drops unused sources. It embeds
requested excerpts with context, defaulting to the first 60 lines without a range.
Use `meta.consulted` for paths read but never quoted.

Cite `verified` and `measured` claims. Explain `inferred` conclusions.
Distinguish `illustrative` examples, `conceptual` models, `proposed` work,
`hypothetical` outcomes, `assumed` premises, `unknown` answers and `missing`
dependencies. A source has no status field. Use `origin` on `runtime` or
`recorded` flows, scenarios, logs and traces. Supply `text`, optionally `refs`
and `command`. A scenario can inherit its flow's origin.

## 5. Flows

Use [sequence](../examples/sequence.vx.json) for a complete bound flow.
[flow-notes](../examples/flow-notes.vx.json) shows watch values, sources,
shared prefixes and a tour. Its notes-only presentation gives `W280` for
`flows.booking`. To bind it explicitly, add a sequence with `flow` set to `booking`.

### Inputs

A flow needs `scenarios`. Add `title`, `basis`, `origin`, `inputs`, `watch` and
`select` as needed. Each input needs `id`, `label`, `type` and `value`.
Input and watch ids share one namespace. They match `^[A-Za-z_][A-Za-z0-9_]{0,31}$`.
Avoid reserved ids, `x` and all built-in expression functions and constants.

| `type` | Default value you supply and additional fields |
|---|---|
| `number` | Finite number within optional `min` and `max`. Positive `step` defaults to 1. Optional `unit`. |
| `range` | Number with required `min` and `max`. Use increasing bounds. Positive `step` defaults to `(max - min) / 100`. |
| `text` | String. `maxLength` is 1 to 2000, default 200. |
| `toggle` | Boolean. |
| `select` | One of 2 to 50 `options`. Each option has a string, number or boolean `value` and a `label`. Match the type too. |
| `list` | Array with `itemType` of `number` (default) or `string`. `maxItems` is 1 to 200, default 24. Numeric bounds apply per item. String `maxLength` defaults to 40. |

Use `help` for guidance and `target` for the affected endpoint id.
The graph shows the input label and value when it differs from the default.
To mark an outage, author the state in the scenario or step badges. An off
toggle by itself says nothing about service availability.
`validate` is a bare input expression. `error` explains invalid entries.
Allow inputs that produce a modeled failure so the reader can try them.
`apply` defaults to `live`. Flow controls ignore the simulation option `restart`.

### Scenarios and reuse

Each scenario requires `id`, `title` and `steps`. Optional `desc` explains
the result. Choose `outcome` from `success`, `failure`, `partial` or `neutral`
(default). `given` maps input ids to valid values for this path.
For an optional `failure` object set `state` to `suspected` or `confirmed`.
Explain `failure.cause` and use `failure.affected` for downstream endpoint ids.
`failure.step` defaults to the first expanded error step. Supply an explicit
step if there is none.

1. `extends` copies another scenario's expanded steps through `upto` inclusive,
   or all steps by default. It inherits `init.set` and `init.badge` per key.
   Append the child's own steps. `upto` requires `extends` at scenario level.
2. Inside `steps` a reuse item has `use` naming a scenario and optional `from`
   and `upto` step ids. It copies the inclusive slice, omitting initial state.
3. Keep chains acyclic within the flow. Never split a parallel group or
   include a step twice. Give referenced steps stable ids. Defaults are
   `scenarioId.1`, `scenarioId.2` and so on, counting authored steps only.

### Steps and state

Every step needs `label` and exactly one of the two endpoint forms below.
Give it a concise `text` explaining the effect.
For a transfer use distinct `from` and `to` with optional `data`. For local work
use `at` with optional `in` and `out`. Use endpoint ids present in a bound graph
or sequence. `via` names an explicit graph edge. `focus` lists extra targets.
Add `refs` for evidence, `status` for certainty and `blocks` for detail.

- `kind` accepts `request`, `response`, `event`, `query`, `store`, `schedule`,
  `render`, `compute` or `decision`. Inference checks for a decision, local work,
  an async event and a reply to an outstanding call, then defaults to request.
- `outcome` is `ok` by default, or `error`, `warn`, `wait`, `retry`, `skip` or
  `info`. `skip` cannot change state or badges. `async` defaults to false.
  `attempt` is an integer from 1 to 999. `dur` is relative, 0.1 to 100,
  default 1. Both fields accept a single numeric template.
- Step `when` filters expanded steps by inputs. Consecutive surviving steps
  with the same `par` play as one beat. Use 1 to 32 letters, digits, underscores,
  dots or hyphens for `par` and `channel`. Position -1 precedes the first beat.
  After a branch change playback returns at most to the last shared beat.
- Each `watch` entry needs `id`. Optional fields are `label`, `init` (default
  null), `type`, `unit` and `at`. Initialize in order, then apply scenario
  `init.set` and `init.badge`. A step's `set` maps watch ids to new values,
  computed together. `unset` lists ids to remove. Null remains a value.
  `badge` maps endpoint ids to sticky labels or null to clear.
- Steps in one beat apply in written order. Each watch and each badge may
  change in only one step of that beat. Use `timeline` for longer overlaps.
- `calc` is an array. Each entry takes `expr` or both `show` and `value`,
  plus optional `label` and `unit`. `decision` needs `q` and `a`. If present,
  `options` contains labels or objects with `label` and optional `to` scenario.
  Exactly one label equals `a` and that option has no `to`.

A step fragment for `booking` in `flow-notes` can replace `save`. It uses the
existing `requested` and `saved` watch ids.

```json
{
  "id": "save", "from": "api", "to": "db", "kind": "store",
  "label": { "ar": "حفظ الحجز", "en": "Save booking" },
  "text": { "ar": "نحفظ عدد المقاعد المطلوب.", "en": "Store the requested seat count." },
  "when": "seats > 0", "set": { "saved": "{{requested}}" },
  "data": { "seats": "{{saved}}" }, "refs": "reserve:2"
}
```

### Payloads and comparisons

`format` defaults to `json`. Other choices are `text` (string), `table` (array
of flat records), `tokens` (strings or objects with `t` and optional numeric
`id`), `vector` (numeric array) and `matrix` (rectangular numeric rows, or
`values` with matching string arrays `rows` and `cols`).

With `channel`, the step's first snapshot compares with the nearest earlier
snapshot on that channel. Within a beat, written order applies. Use `against`
to choose the last snapshot of an earlier step by id, or `first` for the
channel's first snapshot. Local `out` compares with `in` for containers with
overlapping keys or indices. `against` set to `none` disables both comparisons.

`marks` maps paths to `added`, `removed`, `modified`, `transformed` or `rejected`,
or to an object with `mark` and optional `note` and `type`. Paths start at the
payload, for example `items[0].price` or `["unit-price"]`. The empty string
names the root. Removed and rejected fields can refer to the earlier value.
Use `[i]` for vectors and tokens, `[i].field` for tables and `[r][c]` for matrices.

### Selection rules

- `select` needs inputs. Each rule has a scenario id in `use` and optional
  `because`. Give every rule except the last a bare `when` expression.
  First truthy rule wins. The unconditional final rule catches the remainder.
- Alternatively put `when` and `because` on scenarios. Conditions run in
  document order and the first unconditional scenario is the fallback.
  Never combine both forms. Defaults overlaid by each ruled scenario's
  `given` must select that scenario.
- Rules start on default inputs. Without rules the first scenario starts with
  its `given` applied. A view with `scenario` fixes its own playback to that
  scenario. Picking a scenario tries current inputs plus `given`, then defaults
  plus `given` if needed to satisfy rules. Otherwise the pick stays manual.

## 6. Views

Use [views.md](views.md) for complete documents, blocks, layouts and defaults.
The offline viewer supports all eleven types.

| Type | When to use | Key fields |
|---|---|---|
| `notes` | Explanation, comparison or quiz | `blocks` |
| `graph` | Parts and links | `nodes`, `edges`, `groups`, `variant`, `layout`, optional `flow` |
| `sequence` | Message order | `flow`, optional `participants`, `frames`, `reveal` |
| `timeline` | Overlap or chronology | `spans` and optional `lanes`, or `events` |
| `data` | Field transformations | `stages` or `flow`, optional `channel` with flow, `lineage` |
| `algorithm` | Discrete execution trace | `algo`, `tracer.file` or `structures` with `frames` |
| `simulation` | Time-based model | `model.file`, `params`, `dt`, `world`, `readouts` |
| `chart` | Trends, functions and heatmaps | `kind`, `series` or `matrix`, `x`, `y`, `params` |
| `custom` | Bounded interactive element tree | `code.file`, `inputs`, `data`, `height` |
| `compare` | Side-by-side alternatives | `panes`, `criteria`, `verdict` |
| `changes` | Review a patch or changed behavior | `git`, `files` or `before` and `after`, `behavior`, `impacts` |

Order views by `level` from 1 (big picture) through 2 (components), 3 (flow),
4 (internals) and 5 (advanced). `parent` names a view and defaults the child
level to 4. Keep parent chains acyclic. `hidden` defaults to false. Use
`intro` for prose and `notes` for supporting blocks.

## 7. Tour, glossary and legend

- `tour` takes optional `title` and `autostart` (false) and requires `stops`.
  Each stop needs `view`, `title` and `text`. Add `focus` with displayed ids,
  `example` with one block, and `play` (false) or `predict` to reveal a step.
  `at.scenario` picks the path, `at.values` sets inputs, then `at.step` seeks
  a step of the bound flow. Use explicit step ids. Avoid `at.frame` in browser pages.
- `predict` on a step or stop needs `q`, 2 to 6 text `options`, zero-based
  `answer` and optional `why`. A `quiz` block uses these same fields.
- `glossary` is an array. Each entry needs a string `term` and prose `def`.
  Add `aka` as an array of strings. An omitted `id` defaults to `term` only
  when it is a valid id. Supply an id to link a multiword term.
- `legend` is an array of custom kinds. Supply a unique `key` distinct from
  built-ins, a `label`, a `hue` and optionally a built-in `icon`. Hues are
  `blue`, `purple`, `orange`, `green`, `red`, `cyan`, `gray`, `yellow`, `pink` and `teal`.

## 8. Expressions and templates

Write bare expressions for `when`, `validate` and `calc[].expr`. Write
`{{seats * 2}}` in template positions. An entire template in a JSON value
keeps the result type. Surrounding text turns it into a string. In JSON
source, `\\{{` escapes the opening braces. No evaluation inside blocks,
sources, code, view titles or explicit stage values.

| Where | Available values |
|---|---|
| Input `validate` and `error`, rule or scenario `when` and `because`, scenario `desc`, step `when` and `dur` | Inputs only |
| `watch[].init` | Inputs and earlier watches |
| Scenario `init.set` and `init.badge` | Inputs and completed watch initializers |
| Step `in` and `set` values | Inputs and watches just before the step |
| Step `label`, `text`, `data`, `out`, `badge`, `decision`, `attempt`, `predict` and `calc[].expr` | Inputs and watches just after the step |

Declare `inputs` or `watch` for payload substitution. Keep `runtime` and
`recorded` scenarios literal, without conditions or templates. Validation
exercises defaults and each `given`. Check alternate inputs too.

- Use decimals, quoted strings, `true`, `false`, `null`, `PI` and `E`. Access
  own members via `item.name` or `items[0]`. Missing members give null.
- Precedence, high to low, is unary `! -`, then `* / %`, `+ -`, `< <= > >=`,
  `== !=`, `&&`, `||`, `test ? yes : no`. Use parentheses. Equality compares
  content without conversion. `+` joins text if either side is a string.
  False, null, zero and the empty string are falsy.
- Functions are `len`, `lower`, `upper`, `trim`, `contains`, `startsWith`,
  `endsWith`, `matches`, `isEmail`, `isNumber`, `int`, `float`, `str`, `min`,
  `max`, `abs`, `floor`, `ceil`, `sqrt`, `exp`, `log`, `round`, `pow`, `atan2`,
  `clamp`, `sin`, `cos` and `tan`. `round(n, digits)` accepts 0 to 8 digits.
  `matches(s, pattern)` needs a literal pattern of up to 200 characters,
  without backreferences, lookarounds or nested repetition. It reads 500 characters.
- Limit expressions to 500 characters, depth 32, 10,000 visits and 10,000
  result characters. Guard divisions and other non-finite results.

## 9. Limits

| Scope | Maximum unless a range is shown |
|---|---|
| Spec and individual JSON payload | 5,000,000 bytes per spec. 200,000 bytes and depth 32 per payload |
| Document | 1 to 60 views, 500 entities, 200 sources, 40 flows, 300 glossary entries, 24 legend entries |
| Flow | 1 to 24 scenarios, 1 to 500 expanded steps each, 24 inputs, 24 selection rules, 40 watches |
| Graph | 200 nodes, 60 groups, 5 levels of groups, 600 edges |
| Sequence and timeline | 24 participants, 40 lanes, 500 spans, 200 events |
| Data | 100 explicit stages, 300 lineage links |
| Teaching | 1 to 60 stops, 200 blocks per list, 200 rows and 12 columns per table |
| Text | 200 characters per label, 4000 per text per language, 2000 per formula |
| Inline content | 400 lines and 20,000 characters of code, 500 log lines of 1000 characters, 100 trace frames |
| Disk | Paths of 400 characters, 2,000,000 bytes per source, 1000 characters per embedded line, 400 lines per excerpt, 300,000 excerpt bytes total |
| Changes | 50 Git paths, 2000 diff lines per file, 600,000 bytes per diff |
| Author programs | 12 files, each under 200,000 bytes. See [custom-code.md](custom-code.md) for Worker budgets. |

## 10. Common validation mistakes

| Code | Mistake | Fix |
|---|---|---|
| `E002` | Invented field or duplicate alias | Keep only the canonical field named in the schema. |
| `E003` | Unknown view type or enum | Pick an exact listed value and check browser support. |
| `E004` | Missing required field | Add the field at the reported path, including `label` on steps. |
| `E005` | Wrong type, range or index | Use a finite number or the expected type and count answers from zero. |
| `E007` | Invalid id or overlong label | Start ids with a letter and stay within the field limit. |
| `E010` | Repeated id | Rename the declaration and fix its references, including copied steps. |
| `E011` | Reserved variable | Rename it everywhere, including expressions. |
| `E030` | Unnamed graph node | Add `name` or declare an entity of the same id. |
| `E040` | Unbound endpoint or missing flow | Use a declared flow and include the endpoint in a bound graph or sequence. |
| `E041` | Wrong payload for a step | Pair `data` with `from` and `to`, or `in` and `out` with `at`. |
| `E042` | Bad copy bounds or cycle | Use existing step ids in order and include complete parallel groups. |
| `E043` | Broken selection | Supply inputs, valid scenario targets and one unconditional last rule. |
| `E044` | Invalid expression or scope | Use bare conditions and keep watches out of input-only fields. |
| `E045` | `given` selects a different path | Apply it over defaults and fix rule order or values. |
| `E050` | Source id or lines do not resolve | Declare the source, check bounds and omit lines on citations. |
| `W291` | A page with a flow opens on a `graph` without `flow` | Bind that graph to a flow or put a flow-bound graph first at the lowest visible level. |
