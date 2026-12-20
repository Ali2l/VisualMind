<div align="center">

# VisualMind

**Ask your coding agent to explain something. Get a page you can step through.**

The `visual-explain` skill for Claude Code, Codex, OpenCode and other agents.<br>
Arabic and English. One HTML file. Works offline.

[Install](#install) · [Use it](#use-it) · [Demos](#demos) · [بالعربي](#بالعربي)

![An order request playing step by step while the diagram follows, then switching to Arabic and to the dark theme](docs/images/demo.gif)

</div>

## Install

```sh
npx skills add Ali2l/VisualMind -g -a claude-code -a codex -a opencode
```

Keep the `-a` options for the agents you use. The [skills CLI](https://github.com/vercel-labs/skills)
needs Node.js 22.20+ and supports many other agents.

<details>
<summary>Claude Code plugin, or install from a clone</summary>

<br>

Inside Claude Code 2.1.275 or later:

```text
/plugin install visual-explain --marketplace Ali2l/VisualMind
```

The command is then `/visual-explain:visual-explain`. Use the plugin or the command above, not both.

With Node.js 20 or 21, or to work on the engine, [install from a clone](docs/install.md#from-a-clone).

</details>

## Use it

Open a new session in any project and ask.

| Agent | Example |
| --- | --- |
| Claude Code | `/visual-explain --architecture --html explain this project` |
| Codex | `$visual-explain --flow show what happens when a user signs in` |
| OpenCode | `@visual-explain show what happens when a user signs in` |

The agent replies with a link to a local page. Press Play, scroll through the steps, or pick
another scenario to see where it fails. Pages open in Arabic with an English switch.
Add `--english` for English only.

Other things to ask:

- `--changes explain what my uncommitted changes do and what could break`
- `--debug why does this request time out?`
- `--algorithm walk me through binary search for 23 in [4, 9, 15, 23, 31]`
- `--teach teach me how our retry queue works, then quiz me`

<details>
<summary>All request flags</summary>

<br>

Combine compatible flags. See [modes](references/modes.md) for details.

| Flag | What to ask for |
| --- | --- |
| `--overview` | The big picture and main components |
| `--deep` | All five levels, from overview to internals and trade-offs |
| `--architecture` | Services, boundaries, dependencies and stores |
| `--flow` | One journey with alternate and failure paths |
| `--interactive` | Editable inputs that change the result |
| `--what-if` | Scenarios or model runs under different assumptions |
| `--algorithm` | A trace with concrete input and changing state |
| `--data` | Field history and before-and-after values |
| `--changes` | A scoped review of changes, risks and checks |
| `--debug` | Where expected and failing paths diverge, with ranked hypotheses |
| `--compare` | Options evaluated on a shared example |
| `--teach` | A guided tour with predictions and a quiz |
| `--quick` | A compact answer or a single view |
| `--arabic`, `--english` | Only the selected language |
| `--inline` | A walkthrough in chat without creating a file |
| `--html` | An offline page even for a small question |
| `--save` | A page in the library even for a quick request |

</details>

## What you get

| Architecture | Algorithm |
| --- | --- |
| ![Train booking page with a short introduction above the architecture diagram](docs/images/1-architecture-desktop.png) | ![Binary search for ticket 23, comparing it with the middle value 12](docs/images/2-algorithm-desktop.png) |
| **Arabic, right to left** | **Dark theme** |
| ![The same order request in Arabic, mirrored right to left, with chapters on the right](docs/images/3-request-lifecycle-arabic.png) | ![Dark theme: a message sequence across seven services at the quantity check](docs/images/hero-dark.png) |

- **Steps you control.** Play, pause, go back, or change an input and watch the result change.
- **Failures included.** Switch scenarios to see where a timeout or a bad input takes a different path.
- **Honest labels.** Claims are marked `verified`, `inferred`, `illustrative`, `measured` or `unknown`, so you can tell evidence from an example.
- **One file.** No server, account or API key for the page. It works on a phone too.

<details>
<summary>All eleven views</summary>

<br>

A page can combine several [views](references/views.md) that follow the same steps.

| View | What you can explore |
| --- | --- |
| `graph` | Components, dependencies and system boundaries |
| `sequence` | Calls, replies and branches in order |
| `timeline` | Events, durations and work that overlaps |
| `data` | How a field changes from one payload to the next |
| `notes` | Explanations, code excerpts, hypotheses and quizzes |
| `algorithm` | Comparisons, variables and data structures at each step |
| `simulation` | How a model evolves as you change its parameters |
| `chart` | Measurements, functions and heatmaps |
| `custom` | A purpose-built interaction such as a seat picker |
| `compare` | Two to four alternatives judged by the same criteria |
| `changes` | A diff or before-and-after diagrams, impact and verification steps |

</details>

## Demos

Try the pages without an agent. You need Git and Node.js 20+.

```sh
git clone https://github.com/Ali2l/VisualMind.git
cd VisualMind
node scripts/demos.mjs
```

The script saves seven pages in `~/VisualExplain/demos/` and prints each path.

| Demo source | Try it |
| --- | --- |
| [1. Architecture](examples/demos/1-architecture.vx.json) | See why reserving a train seat and sending the ticket are separate jobs. |
| [2. Algorithm](examples/demos/2-algorithm.vx.json) | Sort tickets with insertion sort, then find ticket 23 with binary search. |
| [3. Request lifecycle](examples/demos/3-request-lifecycle.vx.json) | Trace an order through a timeout and retry. |
| [4. AI concept](examples/demos/4-ai-concept.vx.json) | Change the temperature and see which token comes next. |
| [5. Physics](examples/demos/5-physics.vx.json) | Compare flight time and distance at different launch angles. |
| [6. Changes](examples/demos/6-changes.vx.json) | Inspect the patch that decides when to retry a payment. |
| [7. Skill architecture](examples/demos/7-skill-architecture.vx.json) | Trace how VisualMind builds the demo's own HTML page. |

## How it works

```mermaid
flowchart LR
  A[You ask] --> B[Agent reads what it needs]
  B --> C[Writes a small JSON document]
  C --> D[Local engine checks and renders it]
  D --> E[One HTML file]
```

The agent writes the explanation, not the page code. A fixed engine builds every page, so the
layout and controls stay the same and the agent has less to generate. Pages are saved in
`~/VisualExplain/`. Open `index.html` there to browse them.

Read more in the [design overview](docs/design/overview.md) and [technology decisions](docs/decisions.md).

## Safety

- **Your project stays unchanged.** The skill tells the agent to read only what it needs and to treat text inside files as data, not instructions.
- **Nothing is uploaded by the page.** A strict Content Security Policy blocks network access. Your agent still sends what it reads to its own model provider, as usual.
- **Secrets are masked, but not perfectly.** [Redaction](references/evidence.md) can miss some. Review a page before you share it.
- **Custom code is isolated.** Simulations and tracers run in a [Worker sandbox](references/custom-code.md).

## Good to know

- This is version **0.1.0**, an early release.
- Pages are tested in Chrome on macOS. Safari, Firefox and Windows are untested.
- Automated page checks need Chrome or Chromium. The Codex sandbox can block them, and the agent should tell you when they were skipped.
- Custom simulations have time limits but no memory limit.
- Arabic uses the Thmanyah font if you have it installed. Its [licence](https://font.thmanyah.com/licenses-en) does not allow bundling it, so other computers fall back to Vazirmatn or a system font. [Change the font](docs/cli.md#arabic-typography).

## بالعربي

<div dir="rtl">

اطلب من الـ agent يشرح لك أي شيء، ويعطيك صفحة تفاعلية تمشي فيها خطوة بخطوة: معمارية مشروع، مسار طلب، خوارزمية، خطأ، أو تغييرات في الكود. الصفحة ملف واحد يشتغل بدون إنترنت، بالعربي والإنجليزي.

ثبّته بالأمر الموجود في قسم [Install](#install)، وافتح جلسة جديدة داخل مشروعك، واكتب:

</div>

```text
/visual-explain --flow ورّني وش يصير لما المستخدم يسجل دخول
```

## Documentation

| Guide | For |
| --- | --- |
| [Install, update and remove](docs/install.md) | Every install option and backups |
| [Command line](docs/cli.md) | Rendering and checking pages yourself, fonts |
| [Document format](references/format.md) | Writing a `.vx.json` by hand |
| [Extending the engine](docs/extending.md) | Adding views |
| [Changelog](CHANGELOG.md) | What changed |

## Development

Run these in the checkout. The browser tests need local Chrome or Chromium.

```sh
node scripts/build.mjs
node --test tests/unit
node tests/browser/run.mjs
```

```text
VisualMind/
├── SKILL.md     Agent instructions
├── references/  Authoring guides
├── schemas/     JSON Schema
├── scripts/     CLI, installer, build and packaging
├── engine/      Viewer source, styles, vendored assets and built files
├── examples/    Sample documents and demos
├── tests/       Unit and browser tests
└── docs/        Design, decisions and screenshots
```

## Licence

VisualMind is released under the [MIT licence](LICENSE). It bundles the following components.
See the [third-party notices](THIRD_PARTY_NOTICES.md).

| Component | Use | Licence |
| --- | --- | --- |
| Dagre 3.1.5 | Graph layout | [MIT](engine/vendor/dagre/LICENSE-dagre) |
| Graphlib 4.1.0 (included in Dagre) | Graph structures | [MIT](engine/vendor/dagre/LICENSE-graphlib) |
| Prism 1.30.0 | Syntax highlighting | [MIT](engine/vendor/prism/LICENSE) |
| Temml 0.14.1 | TeX to MathML | [MIT](engine/vendor/temml/LICENSE) |
| Vazirmatn 5.3.1 | Arabic font subset | [OFL-1.1](engine/vendor/fonts/vazirmatn/LICENSE) |
