# View recipes

All eleven view types below work in the offline viewer. Each JSON example is
a complete document. To try one, save it as a spec, validate it and render it
with `node scripts/vx.mjs render "<spec>" --temp`. For a file-based tracer,
simulation or custom view, also save the linked JavaScript beside the spec
in a private work folder as described in [custom-code.md](custom-code.md).

Use `node scripts/vx.mjs examples NAME` to print a [shipped document](../examples).
For runnable pages try `algorithm-binary-search`, `simulation-pendulum`,
`compare-rest-graphql` or `changes`. The shorter names `algorithm`, `simulation`
and `custom` open guides containing the spec and companion code as text.

All views require `id`, `type` and `title`. Optional fields are `intro`, `level`,
`basis`, `notes`, `hidden` and `parent`. A parent defaults the child's level to 4.
Views with a common `flow` id share playback. Add `scenario` for a private,
fixed path. Inline flows move to `flows` under `<viewId>.flow`.
See [format.md](format.md) for step and input fields.

## notes

Use for a definition, worked answer, quiz, comparison or investigation. For
message order use `sequence`. For state changes across a pipeline use `data`.
Default level 1. Supply `blocks`. A bare text or language pair is a paragraph.

[notes.vx.json](../examples/notes.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "ليش نعيد المحاولة؟", "en": "Why retry?" },
    "basis": "conceptual"
  },
  "views": [{
    "id": "retry", "type": "notes",
    "title": { "ar": "إذا تأخر الرد", "en": "When the reply is late" },
    "blocks": [
      {
        "ar": "لو تأخر تأكيد الحجز، يمكن الحجز تم والرد ما وصل. تحقّق من حالة الحجز قبل ما تعيد الطلب.",
        "en": "A booking may succeed even if its confirmation never arrives. Check its status before trying again."
      },
      {
        "t": "quiz",
        "q": { "ar": "وش نعرف إذا انتهت مهلة الانتظار؟", "en": "What does a timeout tell us?" },
        "options": [
          { "ar": "الحجز فشل", "en": "The booking failed" },
          { "ar": "ما وصلنا رد في الوقت المحدد", "en": "No reply arrived in time" }
        ],
        "answer": 1
      }
    ]
  }]
}
```

### Block fields

Choose a `t` from this table. Blocks also work in `notes` on any view, entity
`details` and `advanced`, step `blocks` and a tour stop's single `example`.
Block text is static. Put dynamic narration on the step. The connected list
shows each heading and expands the active step with its narration and data.

| `t` | Required content and useful options |
|---|---|
| `h`, `p` | `text` as a short heading label or paragraph text |
| `list`, `steps` | `items` of text. A list takes `ordered`. Steps take `title`. |
| `callout` | `text` and `tone` of `info`, `tip`, `warn`, `danger`, `analogy`, `model`, `question` or `conflict`. Use `limits` only for an analogy and at least two `refs` for a conflict. |
| `kv` | `rows` of two-element arrays containing a label and text |
| `table` | `head` of labels and `rows` of equally wide text arrays |
| `code` | `ref` alone, or inline `code` with optional `lang`, `title` and `highlight` line numbers |
| `json` | `value` and optional `title`, `format` and `marks` |
| `diff` | `before` and `after` JSON, optional two `labels`, `title` and `marks` |
| `log` | `basis` and `lines` of strings or objects with `text`, optional `level` (`info`, `warn`, `error`, `debug`) and `highlight` |
| `trace` | `basis`, `error` and `frames` with `fn` and optional `ref`, `at`, `ours`. Logs and traces of real runs need `origin`. |
| `proscons` | `pros` and `cons` as arrays of text |
| `cards` | `items` with `title`, optional `text`, `kind`, `link` and `status` |
| `hypotheses` | `items` with `claim` and `state` (`confirmed`, `suspected`, `ruled-out` or `untested`). Add `for`, `against` and `refs`. |
| `quiz` | `q`, `options`, zero-based `answer` and optional `why` |
| `formula` | `tex` and optional `text`. Let the renderer produce MathML. |
| `figure` | `view` and optional `height` from 120 to 2000, default 320. For `notes`, `custom` and `compare` targets, use a `#view:ID` link. |

## graph

Use for ownership, service boundaries, states, routes and dependencies.
Use `sequence` when repeated calls and reply order matter. Default level 2.

[graph.vx.json](../examples/graph.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "وين ينحفظ الحجز؟", "en": "Where is a booking saved?" },
    "basis": "illustrative", "modes": ["architecture"]
  },
  "entities": {
    "app": { "name": { "ar": "تطبيق الحجز", "en": "Booking app" }, "kind": "client" },
    "api": { "name": "Booking API", "kind": "service" },
    "db": { "name": { "ar": "سجل الحجوزات", "en": "Booking ledger" }, "kind": "store" }
  },
  "views": [{
    "id": "system", "type": "graph",
    "title": { "ar": "من التطبيق للسجل", "en": "From app to ledger" },
    "nodes": ["app", "api", "db"],
    "edges": [
      { "from": "app", "to": "api", "label": { "ar": "يطلب مقعد", "en": "Requests a seat" } },
      { "from": "api", "to": "db", "kind": "data", "label": { "ar": "يحفظ الحجز", "en": "Saves booking" } }
    ]
  }]
}
```

- Each node is an entity id or an object with `id`. A local node needs `name`.
  It can override `kind`, `icon`, `sub`, `summary`, `status` and `drill`.
  `emphasis` is `primary` or `muted`. `rows` takes records with `name`,
  optional `type`, `key` (`pk`, `fk`, `uk`) and `note`.
- `covers` maps other endpoint ids to a node. Each covered id can appear
  once and cannot also be a node. If you omit `nodes`, the engine collects
  group members and flow endpoints. Declare entities for those ids.
- `groups` take `id`, `label`, optional `nodes`, `parent`, `summary`, `collapsed`
  (false) and `kind` (`boundary` by default, `layer`, `lane` or `zone`).
  Alternatively set `group` on the node. Use one parent, no cycles and no
  empty groups. Node, group and explicit edge ids share one namespace.
- Each edge needs `from` and `to` node or group ids. Add `id` for `via` or
  focus, `label`, `text`, `refs`, `status`, `bidir` (false) and `card` (two
  strings). Kinds are `flow`, `async`, `return`, `data`, `event`, `dependency`,
  `contains`, `inherits`, `implements`, `relation` and `transition`. `sync`
  normalizes to `flow`.
- Without `edges`, a bound flow generates one edge per unordered pair, in
  the first transfer's direction. All-async or event transfers yield `async`.
  An explicit empty array disables generation.
- `variant` defaults to `architecture`. Defaults below apply before layout
  overrides. A node inherits its entity's kind when available.

| Variant | Layout and direction | Edge | Local node |
|---|---|---|---|
| `architecture`, `flowchart` | `layered` `TB` | `flow` | `process` |
| `state` | `layered` `LR` | `transition` | `state` |
| `dependency` | `layered` `LR` | `dependency` | `process` |
| `concept` | `radial` `TB` | `relation` | `concept` |
| `erd` | `layered` `LR` | `relation` | `data` |
| `class` | `layered` `TB` | `relation` | `data` |
| `tree` | `layered` `TB` | `contains` | `process` |
| `network` | `layered` `LR` | `flow` | `network` |

Set `layout.mode` to `layered`, `radial`, `lanes`, `grid` or `manual`.
`dir` is `TB` or `LR`. `spacing` is `compact`, `normal` (default) or `roomy`.
`sameAs` names another graph without creating a cycle. For `grid` give every
node integer `x` and `y` from 0 to 99. For `manual` use pixel coordinates from
-100000 to 100000.

## sequence

Use for requests, local processing, replies and branches. Use `timeline`
for elapsed time. Default level 3. Supply `flow` as an id or inline flow.

[sequence.vx.json](../examples/sequence.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "هل فيه مقاعد؟", "en": "Any seats left?" },
    "basis": "illustrative", "modes": ["flow", "interactive"]
  },
  "flows": {
    "lookup": {
      "inputs": [
        { "id": "left", "type": "number", "label": { "ar": "المقاعد المتاحة", "en": "Free seats" },
          "min": 0, "max": 8, "value": 2 }
      ],
      "select": [{ "when": "left == 0", "use": "full" }, { "use": "open" }],
      "scenarios": [
        {
          "id": "open", "title": { "ar": "فيه مقاعد", "en": "Seats available" },
          "outcome": "success", "given": { "left": 2 },
          "steps": [
            {
              "id": "ask", "from": "app", "to": "api",
              "label": { "ar": "استعلام عن المقاعد", "en": "Check availability" },
              "text": { "ar": "التطبيق يسأل عن المقاعد قبل الحجز.", "en": "The app checks for seats before booking." }
            },
            {
              "id": "count", "from": "api", "to": "app",
              "label": { "ar": "المتاح الآن {{left}}", "en": "{{left}} available" },
              "text": { "ar": "الحين تقدر تختار مقعد.", "en": "You can now pick a seat." },
              "data": { "available": "{{left}}" }
            }
          ]
        },
        {
          "id": "full", "title": { "ar": "اكتمل العدد", "en": "Sold out" },
          "outcome": "failure", "given": { "left": 0 }, "extends": "open", "upto": "ask",
          "steps": [{
            "id": "closed", "from": "api", "to": "app", "outcome": "warn",
            "label": { "ar": "ما بقي مقاعد", "en": "No seats left" },
            "text": { "ar": "التطبيق يوقف الحجز لهالموعد.", "en": "The app disables booking for this slot." },
            "data": { "available": "{{left}}" }
          }]
        }
      ]
    }
  },
  "views": [{
    "id": "exchange", "type": "sequence", "flow": "lookup",
    "title": { "ar": "جرّب تغيّر عدد المقاعد", "en": "Try changing the seat count" },
    "participants": [{ "id": "app", "name": { "ar": "التطبيق", "en": "App" } }, { "id": "api", "name": "Booking API" }]
  }]
}
```

- `participants` fixes column order. Each entry is an id or an object with
  `id`, optional `name` and `kind`. Without a list, endpoints appear in first-use
  order across expanded scenarios. Names fall back to the entity name, then id.
- `reveal` is `progressive` by default. Use `all` for an overview of the path.
  `frames` groups rows with `kind` (`loop`, `alt`, `opt`, `par` or `critical`),
  `label`, `from` and `to` step ids. A frame can specify `scenario`. Both
  bounds must occur together, in order for display. Frames only annotate.
  Use step `par` to synchronize playback.

## timeline

Use to show work that overlaps, dependencies, waits or a chronology.
Use `sequence` for a logical journey with no timing information. Default
level 3. Author spans or events explicitly. A flow cannot supply them.

[timeline.vx.json](../examples/timeline.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "متى نعرض ملخص الحجز؟", "en": "When can we show the booking summary?" },
    "basis": "illustrative"
  },
  "views": [{
    "id": "wait", "type": "timeline",
    "title": { "ar": "ننتظر السعر والمقاعد", "en": "Waiting for price and availability" },
    "unit": "ticks",
    "spans": [
      { "id": "price", "lane": "Pricing", "start": 0, "end": 2,
        "label": { "ar": "حساب السعر", "en": "Price the booking" } },
      { "id": "seats", "lane": "Inventory", "start": 0, "end": 4,
        "label": { "ar": "فحص المقاعد", "en": "Check seats" } },
      { "id": "show", "lane": "UI", "start": 4, "end": 5, "after": ["price", "seats"],
        "label": { "ar": "عرض الملخص", "en": "Show summary" } }
    ]
  }]
}
```

- `variant` defaults to `execution`. Choices also include `waterfall` and
  `chronology`. Use one nonempty list, `spans` or `events`.
- Each span needs `lane`, numeric `start` and `end`, and `label`. End must be
  at least start. Add `id` for dependencies. `after` lists earlier span ids
  without cycles. Optional `kind`, `outcome`, `status`, `text`, `data` and
  `refs` follow step conventions. Defaults are `compute` and `ok`.
- `lanes` defaults to first use. Explicit entries are entity ids or objects
  with `id` and `label`. Cover every span. Keep span ids distinct from lanes.
- For `chronology` use `events` with `at` (number or string), `title` and
  optional `text`, `kind` and `entity`. Write events in playback order. The viewer
  shows one row per event, sorted by time when all times are numbers. String
  labels keep the list in written order.
- `measured` defaults to false. Use abstract `ticks` for an illustrative
  schedule. Set true only with real measurements, `unit`, `origin` and
  `runtime` or `recorded` basis. Never guess actual timings.

## data

Use for a payload crossing boundaries, a transformation or before and after
values. Use `graph` for owners and `sequence` for control flow.
Default level 3. Choose an explicit `stages` list or a `flow`.

[data.vx.json](../examples/data.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "كيف نحسب قيمة الحجز؟", "en": "How much is the booking?" },
    "basis": "illustrative", "modes": ["data"]
  },
  "views": [{
    "id": "quote", "type": "data",
    "title": { "ar": "من سعر المقعد للمجموع", "en": "From seat price to total" },
    "stages": [
      { "id": "cart", "label": { "ar": "مقعدان", "en": "Two seats" },
        "value": { "seats": 2, "unitSAR": 45 } },
      { "id": "bill", "label": { "ar": "قيمة الحجز", "en": "Booking total" },
        "value": { "seats": 2, "totalSAR": 90 }, "marks": { "totalSAR": "transformed" } }
    ],
    "lineage": [
      { "from": "cart:unitSAR", "to": "bill:totalSAR",
        "op": { "ar": "نضرب السعر في عدد المقاعد", "en": "Multiply by the seat count" } }
    ]
  }]
}
```

- Each explicit stage needs `id`, `label` and `value`. Add `at` (entity id),
  `op` (operation label), `text`, `format` (default `json`), `marks`, `refs`
  and `status`. Stages compare to the preceding stage.
- With a flow, optional `channel` filters payload steps. Stage ids and labels
  come from steps. Transfers show `data`. Local work shows `out` against `in`,
  or only `in` if there is no output. A card seeks the corresponding beat.
- Each `lineage` entry needs `from` and `to` and may include `op`. Write a
  stage id alone for its root or `stageId:path` for a real field. Paths are
  relative to the stage value. Links with absent endpoints cannot highlight.

## chart

Use a chart to see a trend, compare quantities or inspect how a function
responds to a parameter. Give the axes meaningful units. Default level 3.

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "الحجوزات حسب اليوم", "en": "Bookings by day" },
    "basis": "illustrative"
  },
  "views": [{
    "id": "bookings", "type": "chart", "kind": "bar",
    "title": { "ar": "متى زاد عدد الحجوزات؟", "en": "When did bookings rise?" },
    "x": { "label": { "ar": "اليوم", "en": "Day" } },
    "y": { "min": 0, "label": { "ar": "عدد الحجوزات", "en": "Bookings" } },
    "series": [{
      "name": { "ar": "مؤكدة", "en": "Confirmed" },
      "points": [[1, 12], [2, 18], [3, 15]]
    }]
  }]
}
```

- For `line`, `scatter` and `bar`, supply named series with `points` as
  `[x, y]` pairs or objects with `x`, `y` and optional `label` and `text`.
  Give measured results a `source` with status and references.
- For `function`, give each series a bare expression in `fn` and set
  `x.domain` to increasing bounds. Expressions can use `x` and `params` ids.
  A line chart can also include a function series.
- For `heatmap`, supply `matrix` with `rows`, `cols` and matching numeric
  `values`. Omit `series`.

## compare

Use two to four panes to answer the same question about several alternatives.
Each pane names an existing view. The supporting views can be hidden from the
view picker. Default level 5.

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "مساران للحجز", "en": "Two booking paths" },
    "basis": "illustrative", "modes": ["compare"]
  },
  "entities": {
    "app": { "name": { "ar": "التطبيق", "en": "App" } },
    "queue": { "name": { "ar": "الطابور", "en": "Queue" } },
    "store": { "name": { "ar": "السجل", "en": "Ledger" } }
  },
  "views": [
    {
      "id": "direct", "type": "graph", "hidden": true,
      "title": { "ar": "مباشر", "en": "Direct" }, "nodes": ["app", "store"],
      "edges": [{ "from": "app", "to": "store" }]
    },
    {
      "id": "queued", "type": "graph", "hidden": true,
      "title": { "ar": "عبر الطابور", "en": "Queued" }, "nodes": ["app", "queue", "store"],
      "edges": [{ "from": "app", "to": "queue" }, { "from": "queue", "to": "store" }]
    },
    {
      "id": "paths", "type": "compare",
      "title": { "ar": "من يستقبل الطلب أولاً؟", "en": "Who receives the request first?" },
      "panes": [
        { "view": "direct", "title": { "ar": "مباشر", "en": "Direct" } },
        { "view": "queued", "title": { "ar": "عبر الطابور", "en": "Queued" } }
      ],
      "criteria": [{
        "name": { "ar": "أول مستلم", "en": "First recipient" },
        "values": [{ "ar": "السجل", "en": "Ledger" }, { "ar": "الطابور", "en": "Queue" }]
      }]
    }
  ]
}
```

Use `scenario` or `values` on a pane to fix its example. A target cannot itself
be a comparison. Each criterion has one value per pane in display order.
An optional `best` uses a zero-based pane index. Explain trade-offs in `verdict`
or `chooseWhen`. See [REST and GraphQL](../examples/compare-rest-graphql.vx.json)
for a comparison with synchronized playback.

## changes

Use for an observed Git diff, a supplied patch or a proposed behavior change.
The example below is a proposal. Its file contents are supplied in the spec.

[changes.vx.json](../examples/changes.vx.json)

```json
{
  "vx": 1,
  "meta": {
    "title": { "ar": "تعديل مقترح لحد الحجز", "en": "Proposed booking limit" },
    "basis": "proposed", "modes": ["changes"]
  },
  "views": [{
    "id": "limit", "type": "changes", "level": 5,
    "title": { "ar": "نرفع الحد من أربعة مقاعد لستة", "en": "Raise the limit from four seats to six" },
    "files": [{
      "path": "booking.js", "status": "modified",
      "hunks": [{ "header": "@@ -1 +1 @@", "lines": [
        { "t": "-", "old": 1, "s": "const seatLimit = 4;" },
        { "t": "+", "new": 1, "s": "const seatLimit = 6;" }
      ] }]
    }],
    "verify": [{ "ar": "جرّب حجز ستة مقاعد، بعدها جرّب سبعة.", "en": "Try booking six seats, then seven." }]
  }]
}
```

- Supply `git`, `files` or a pair of `before` and `after` graphs. The graphs
  can share node ids. Use `modified` to flag changed nodes.
  Use `git.mode` of `working` (default), `unstaged`,
  `staged`, `commit` or `range`. Optional fields are `root` relative to the
  required CLI `--root`, `paths`, `base`, `head`, `mergeBase` and `pr` with
  `number`, `title` and `url`. See [evidence.md](evidence.md) for comparisons.
- Each file needs `path` and `status` (`added`, `modified`, `deleted` or
  `renamed`). Use `oldPath` for renames. Hunk lines take `t` of space, `+` or
  `-`, `s` and applicable `old` or `new` line numbers. Leave `withheld`,
  `skipped` and `untracked` to the renderer.
- Add `summary`, `why`, `labels` with `before` and `after`, `behavior` entries
  with `topic`, `before` and `after`, `impacts` with `text` and optional
  `entity` and `risk` (`low`, `medium` or `high`), and lists of text in
  `regressions` and `verify`. Behavior and impact entries accept `status`.
  Default level 5.

## algorithm

Use to step through decisions, variables and changes to a data structure.
Choose one source of frames. The [binary search example](../examples/algorithm-binary-search.vx.json)
uses the built-in `algo` named `binary-search` and supplies a sorted `values.array`
and a `values.target`. For a fixed recording use `structures` and `frames`
together and omit inputs and values. For a new executable trace use a
`tracer.file` as below. Default level 3.

[algorithm.vx.json](../examples/algorithm.vx.json) pairs this spec with `total.js`.

```json
{
  "vx": 1,
  "meta": {"title":{"ar":"مجموع المقاعد","en":"Seat total"},"basis":"illustrative"},
  "views": [
    {
      "id": "algorithmDemo",
      "type": "algorithm",
      "title": {"ar":"كم مقعد حجزنا؟","en":"How many seats did we reserve?"},
      "tracer": {"file":"total.js"},
      "inputs": [
        {
          "id": "seats",
          "type": "list",
          "label": {"ar":"عدد المقاعد لكل حجز","en":"Seats per booking"},
          "value": [2,1,3],
          "min": 1,
          "max": 8,
          "maxItems": 12
        }
      ]
    }
  ]
}
```

`inputs` declares controls. `values` maps input ids to initial values. Optional
`code` is a ref or an object containing `code` and optional `lang`. `lineMap`
maps anchors to line numbers.

## simulation

Use for a model whose state changes by a fixed time step. The reader can
play, pause, step, reset and edit parameters. Supply `model.file` and label
model assumptions. Default level 3. Try the [pendulum](../examples/simulation-pendulum.vx.json)
with the shipped [pendulum.js](../examples/pendulum.js).

[simulation.vx.json](../examples/simulation.vx.json) pairs this spec with `tank.js`.

```json
{
  "vx": 1,
  "meta": {"title":{"ar":"تعبئة الخزّان","en":"Filling a tank"},"basis":"illustrative"},
  "views": [
    {
      "id": "simulationDemo",
      "type": "simulation",
      "title": {"ar":"متى يمتلئ الخزّان؟","en":"When will the tank fill?"},
      "model": {"file":"tank.js"},
      "params": [
        {
          "id": "rate",
          "type": "range",
          "label": {"ar":"معدل التعبئة","en":"Inflow"},
          "unit": "L/s",
          "min": 1,
          "max": 5,
          "step": 1,
          "value": 2
        }
      ],
      "dt": 0.01,
      "world": {"width":120,"height":160},
      "readouts": [{"id":"litres","label":{"ar":"كمية الماء","en":"Volume"},"unit":"L"}],
      "assumptions": [{"ar":"ما فيه تسريب.","en":"No leaks."}]
    }
  ]
}
```

`params` uses input shapes. `presets` take `label`, `values` and optional `text`.
Give `readouts` an `id` and `label`, with optional `unit`, `digits` and `text`.
Each plot in `plots` needs `id`, `label` and `y` naming a readout. Use 10 to 5000
samples for `window`. Keep `world.width` and `world.height` between 1 and
1,000,000. Set `dt` explicitly and state simplifications in `assumptions`.

## custom

Use for a bounded interaction that needs a custom element tree. The Worker
returns a validated tree and receives events from named controls. Keep
external content and untrusted widgets out of the page.

[custom.vx.json](../examples/custom.vx.json) pairs this spec with `seat.js`.

```json
{
  "vx": 1,
  "meta": {"title":{"ar":"توزيع المقاعد","en":"Seat assignment"},"basis":"illustrative"},
  "views": [
    {
      "id": "customDemo",
      "type": "custom",
      "title": {"ar":"اختر مقعدك","en":"Pick a seat"},
      "code": {"file":"seat.js"},
      "data": ["1A","1B","1C"],
      "height": 180
    }
  ]
}
```

Supply `code.file`. Optional `data` is JSON and `inputs` declares controls.
Keep `height` between 120 and 2000 pixels if specified. Default level 3.
See [custom-code.md](custom-code.md) for program APIs and budgets.
