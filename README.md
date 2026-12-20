# VisualMind

Ask Claude Code or OpenAI Codex to explain anything with [`visual-explain`](SKILL.md). The skill creates one interactive, offline HTML page in Arabic and English. In Story mode, step cards scroll beside a pinned diagram.

![An order request at step 4. The auth service returns a user ID while the diagram highlights the backend services.](docs/images/3-request-lifecycle-desktop.png)

| Arabic | Dark theme | Phone | Architecture | Algorithm |
| --- | --- | --- | --- | --- |
| ![Arabic step cards on the right and the order diagram on the left](docs/images/3-request-lifecycle-arabic.png) | ![Dark checkout introduction with six scenarios, including a shipping timeout](docs/images/hero-dark.png) | ![Backend diagram and playback controls above the current step on a phone](docs/images/3-request-lifecycle-phone.png) | ![Train booking diagram linking the booking service, database, worker and messaging provider](docs/images/1-architecture-desktop.png) | ![Arabic explanation of finding ticket 23 with panels for the list before and after sorting](docs/images/2-algorithm-desktop.png) |

## Why VisualMind

- **Less code to generate.** The agent writes a small JSON document. A fixed local engine gives every page the same layout and controls.
- **Evidence you can inspect.** Claims can be `verified` against a source, `inferred` from observations, `illustrative` for teaching or `measured` from real output.
- **One self-contained file.** Rendering and viewing need no server, network connection or API key.
- **Two reading directions.** Switch between English and a right-to-left Arabic layout. Code and identifiers stay left to right.

## Quick start

Use **Node.js 20+** to render pages and Git to clone the repository. Only automated
checks (`check`) and screenshots (`shot`) require Chrome or Chromium. There are no npm dependencies to install.

```sh
git clone https://github.com/Ali2l/VisualMind.git
cd VisualMind
node scripts/install.mjs
node scripts/vx.mjs doctor
```

The installer puts the shared skill in `~/.agents/skills/visual-explain` for Codex.
It links `~/.claude/skills/visual-explain` to it for Claude Code, with a copy
fallback on Windows. Look for `ok agents installed` and `ok claude installed`.
`doctor` can exit 2 if it finds no supported browser or the Codex sandbox is active.

### Ask your agent

Start a fresh session in the project you want to explore. Paste one prompt into chat.

**Claude Code**

```text
/visual-explain --architecture --html Map this project's main components and show where input enters.
```

```text
/visual-explain --flow --what-if ورّني وش يصير لطلب الشراء إذا تأخّر رد شركة الشحن، وش اللي نعيده؟
```

**OpenAI Codex**

```text
$visual-explain --algorithm --html Walk me through binary search for 23 in [4, 9, 15, 23, 31].
```

Open the local `file://` link the agent returns. Scroll through the steps or
press Play. Pages default to Arabic with an English option. Small questions can
stay in chat. Add `--html` to request a page every time.

### Try the order demo without an agent

Run this from the checkout and open the printed URL in a browser with JavaScript enabled.

```sh
node scripts/vx.mjs render examples/demos/3-request-lifecycle.vx.json --temp
```

Switch to English. Select **Shipping timeout**, then **Successful retry**.
Watch the shipping lookup run twice while the order is written just once.

## What it can show

A page can combine [eleven views](references/views.md). Several views can follow the same flow.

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

### Modes

Combine compatible [request flags](references/modes.md) in chat. These flags belong to the agent prompt only.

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

### Seven demos

Render all seven from the checkout. The script prints each HTML path.
The default destination is `~/VisualExplain/demos/`. The changes demo uses a temporary Git repository.

```sh
node scripts/demos.mjs
```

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

```text
Coding agent -> .vx.json -> validate -> render -> one HTML file -> browser
```

The agent describes the subject in the [document format](references/format.md).
Validation checks the structure and references. The renderer reads requested
excerpts and embeds them with the document, viewer and styles. For disk sources
and Git changes, supply the project directory with `--root`.

Pages normally go to `~/VisualExplain/<project>/`. Open `~/VisualExplain/index.html`
to browse the library. Use `--temp` for a temporary file. If the library is unavailable,
check the returned `html` path and `saved` status.

See the [design overview](docs/design/overview.md), [viewer design](docs/design/viewer.md)
and [technology decisions](docs/decisions.md).

## Safety

- The skill treats files, logs and commits as data. It ignores instructions inside them. It uses read-only Git and leaves the project unchanged.
- [Redaction](references/evidence.md) is heuristic and fails closed. The renderer withholds sensitive diffs and stops if masking would change behavior, such as an input's default value.
- [Author code](references/custom-code.md) for tracers, simulations and custom views runs in a dedicated Worker sandbox. A strict Content Security Policy (CSP) blocks network access. The viewer validates Worker replies.

## Arabic typography

The default Arabic font stack prefers Thmanyah when installed on the machine
that opens the page. Its [licence](https://font.thmanyah.com/licenses-en)
prohibits redistributing the font files, so VisualMind does not bundle them.

The viewer falls back to Vazirmatn, then system Arabic fonts. The skill bundles
the Vazirmatn Arabic subset. Use `--embed-font` to include it in the HTML.

```sh
node scripts/vx.mjs render examples/sequence.vx.json --embed-font --temp
```

Set the `font.arabic` key with the `config` command to prefer other local fonts on future renders.

```sh
node scripts/vx.mjs config set font.arabic "Noto Sans Arabic, Geeza Pro"
```

## CLI reference

Run `vx` through Node.js from the repository root. Ask for help on any command.

```sh
node scripts/vx.mjs help
node scripts/vx.mjs help render
```

| Command | Purpose |
| --- | --- |
| `new` | Create a private work directory and print the path for a new spec. |
| `validate` | Check a spec without reading its sources. |
| `fmt` | Format a spec in schema order or check its formatting. |
| `i18n` | Extract missing translations or merge a numbered translation file. |
| `render` | Build a self-contained HTML page. |
| `check` | Check a page in headless Chrome. Add `--mobile` to include phone layout. |
| `shot` | Save a PNG of a chosen page state. |
| `open` | Open a page in the default browser. |
| `extract` | Print the resolved JSON embedded in a page. |
| `keep` | Copy a temporary page into the library. |
| `outline` | Summarize a document or one view as text. |
| `evidence` | Compare embedded excerpts with current source files. |
| `index` | Rebuild the library index. |
| `git-summary` | List changed paths and line counts. |
| `repo-map` | Show the project tree and file sizes. |
| `doctor` | Check the runtime, browser, library and skill installation. |
| `config` | Read or change settings. |
| `examples` | List examples or print one by name. |
| `help` | List commands or show usage for one command. |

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

See [Extending the engine](docs/extending.md).

## Limitations and status

- The package version is **0.1.0**. The [changelog](CHANGELOG.md) lists Story mode and the additional views under Unreleased.
- Browser testing has covered only headless Chrome on macOS. Safari, Firefox and Windows are untested.
- Author tracers, simulations and custom views require dedicated Workers, Blob URLs and Trusted Types. Restricted previews may disable scripts.
- Author code has time and output budgets but no memory budget. A large allocation can exhaust browser memory.
- The [Codex sandbox](references/hosts.md) prevents browser launch. Exit 2 from `check`, `shot` or `open` means the requested operation could not run. A skipped check leaves layout and interaction unverified.
- Excerpts and diffs have size limits. Redaction can mask harmless text and miss secrets. Use synthetic data and review the page and render receipt before sharing.

## Update

Run the installer from an updated checkout. It replaces the managed copy,
so keep local edits outside the installation directory.

```sh
node scripts/install.mjs
node scripts/install.mjs --check
```

## Uninstall

Preview the paths first. Uninstall keeps generated pages and configuration.

```sh
node scripts/install.mjs --uninstall --dry-run
node scripts/install.mjs --uninstall
```

## Back up the skill

```sh
node scripts/package.mjs
```

This writes `visual-explain-0.1.0.tar.gz` and a matching `.sha256` file to the
library's `_backup/` directory. Back up personal pages and configuration separately.
To install on another Mac with Node.js 20+, copy both files into an empty directory and run these commands there.

```sh
shasum -a 256 -c visual-explain-0.1.0.tar.gz.sha256 &&
tar -xzf visual-explain-0.1.0.tar.gz &&
node visual-explain/scripts/install.mjs
```

## Third-party notices

| Component | Use | Licence |
| --- | --- | --- |
| Dagre 3.1.5 | Graph layout | [MIT](engine/vendor/dagre/LICENSE-dagre) |
| Graphlib 4.1.0 (included in Dagre) | Graph structures | [MIT](engine/vendor/dagre/LICENSE-graphlib) |
| Prism 1.30.0 | Syntax highlighting | [MIT](engine/vendor/prism/LICENSE) |
| Temml 0.14.1 | TeX to MathML | [MIT](engine/vendor/temml/LICENSE) |
| Vazirmatn 5.3.1 | Arabic font subset | [OFL-1.1](engine/vendor/fonts/vazirmatn/LICENSE) |

See the [vendor manifest](engine/vendor/VENDOR.json) and [third-party notices](THIRD_PARTY_NOTICES.md).

## Licence

VisualMind is released under the [MIT licence](LICENSE).
