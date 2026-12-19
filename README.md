# visual-explain

A skill for Claude Code and Codex that explains code, changes and concepts in
Arabic and English. The agent reads the relevant material and writes a
`.vx.json` document. A local Node.js command embeds the document, viewer,
styles and supporting excerpts in one offline HTML file. Small explanations
can stay in chat.

See [Technology decisions](docs/decisions.md) for the reasoning behind the
document format, viewer, security controls and installation layout.

## Install

Use Node.js 20 or newer. Run these commands from the unpacked skill directory
or a checkout. The installer rebuilds stale bundles in a checkout. A release
includes the prebuilt viewer and the modules used by the CLI. There is no npm
dependency installation, API key or external rendering service.

```sh
node scripts/install.mjs --dry-run
node scripts/install.mjs
node scripts/install.mjs --check
node scripts/vx.mjs doctor
```

The installer places the shared copy at `~/.agents/skills/visual-explain`.
Claude Code uses `~/.claude/skills/visual-explain`, a symlink on Unix or a
junction on Windows with a copy fallback. The installer leaves `~/.codex`
alone. A duplicate there can make skill selection ambiguous.

`--check` compares files to the installation marker. Host discovery may be
skipped, including the Claude Code probe. Start a fresh host session and try
an invocation below. `doctor` checks Node, built files, vendor hashes, the
browser, library and skill entries. Read the individual results if it exits 2.

### Update or remove

Run `node scripts/install.mjs` from the new checkout or extracted release,
then `node scripts/install.mjs --check`. This replaces the managed copy.
Keep local work outside the installed directory. A foreign entry without the
installer marker is protected. To uninstall, preview the paths first.

```sh
node scripts/install.mjs --uninstall --dry-run
node scripts/install.mjs --uninstall
```

Uninstall keeps generated explanations and configuration. If using custom
skill parent directories, pass the same `--agents-dir DIR` and `--claude-dir DIR`
on install, check, update and uninstall.

## Use in either host

Type a request in chat. The flags below belong to the skill.

**Claude Code**

```text
/visual-explain --flow --interactive ورّني كيف يتغير مسار الحجز إذا ما بقي مقاعد
```

**Codex**

```text
$visual-explain --architecture --html Explain how the viewer loads a document in this repo.
```

Without a subject the agent uses recent context or the current folder.
By default the page opens in Arabic with an English version of the prose.
Identifiers and code stay in English. The agent can inspect the project
without running or editing it. See [host behavior](references/hosts.md).

| Request flags | Result |
|---|---|
| `--overview`, `--deep` | Main parts only, or all five levels through internals and trade-offs |
| `--architecture` | A `graph` of components, dependencies, boundaries and stores |
| `--flow` | Follow calls and replies in a `sequence`, with an optional `timeline` for timing |
| `--interactive`, `--what-if` | Edit inputs to change a path, explore a `chart`, run a `simulation` or interact with a `custom` view |
| `--debug` | Expected and failing paths with impact and ranked hypotheses in `notes` |
| `--changes` | A `changes` review with before and after, file diffs, risks and verification steps |
| `--compare` | A `compare` view with two to four panes and shared criteria |
| `--algorithm` | An `algorithm` trace with code, changing variables and data structures |
| `--data` | A `data` view of field transformations and lineage |
| `--teach` | Guided stops, predictions and knowledge checks |
| `--quick` | Compact explanation in one language if useful |
| `--arabic`, `--english` | One language only |
| `--html`, `--inline` | Require an offline page or keep the answer in chat |
| `--save` | Keep a library page even for a quick request |

See [modes](references/modes.md) for combinations and evidence requirements.

## Try a page from the command line

From the skill directory, render an example, open the returned `url` locally
and change the free seat count to zero. The sequence switches to the sold-out
path. Use the returned `html` filesystem path for subsequent commands.

```sh
node scripts/vx.mjs help
node scripts/vx.mjs examples
node scripts/vx.mjs validate examples/sequence.vx.json
node scripts/vx.mjs render examples/sequence.vx.json --temp --json
node scripts/vx.mjs check "<html>" --mobile
node scripts/vx.mjs open "<html>"
```

To check the desktop layout and open the page in one command, run
`node scripts/vx.mjs render examples/sequence.vx.json --temp --check --open --json`.
Read `check.status`, `opened` and `notes` in the receipt. A failed check exits 1
and leaves the page on disk. Use the separate `check --mobile` for both sizes.

For a new explanation, `node scripts/vx.mjs new booking --json` creates a
private work directory and prints a spec path. Follow the [format guide](references/format.md)
and [view recipes](references/views.md). To cite disk files or read Git changes,
pass an explicit `--root "<project>"` to render. Never put secrets or real
personal data in a document. Review the [evidence rules](references/evidence.md)
and render receipt before using a page. Local files can contain code and paths.

## Where files go

- Plain `render` saves under `~/VisualExplain/<project>/YYYY-MM-DD-<subject>.html`.
  `VISUAL_EXPLAIN_HOME` overrides the configured `home`, which overrides the default.
  The default project is `general`. The subject defaults to the spec basename.
  A matching document can replace its own page. Name collisions get numeric suffixes.
- Library renders refresh `index.html`. Run `node scripts/vx.mjs index` to rebuild it.
  `--temp` uses private system temporary storage. `--out PATH` chooses an HTML
  path or directory. Check `saved` in case a library write fell back to temporary
  storage. `node scripts/vx.mjs keep "<html>"` copies a temporary page to the library.
- `node scripts/vx.mjs extract "<html>"` prints embedded resolved JSON. Reuse
  a snapshot with `render "<html>" --from-resolved`. Edit the original spec to
  refresh citations. `node scripts/vx.mjs evidence "<html>" --root "<project>"`
  checks current excerpts for drift.
- `node scripts/vx.mjs config get` shows settings. Configuration lives in
  `visual-explain/config.json` under `XDG_CONFIG_HOME` or `~/.config` on Unix,
  or under `%APPDATA%` on Windows.

## Arabic fonts

Get [Thmanyah from its publisher](https://font.thmanyah.com/) and install it on
each machine that opens the HTML. Pages use local Thmanyah Sans, Serif Text,
Serif Display or Thmanyah. The project ships no Thmanyah files. If those families
are unavailable, the viewer tries Vazirmatn and then system Arabic fonts.
Use the render flag `--embed-font` to include the vendored Vazirmatn Arabic
subset for offline readers who do not have it installed.

To prefer other locally installed Arabic families on future renders, run
`node scripts/vx.mjs config set font.arabic "My Arabic, Noto Sans Arabic"`.
Supply comma-separated family names. URLs, file paths and CSS expressions are rejected.
The names travel with the HTML. Latin text keeps the system stack.

## Dependencies and licences

The skill is [MIT licensed](LICENSE). Git is needed for repository-aware
commands and Git reads. Chrome or Chromium is optional for automated browser
checks and screenshots. Open the result in a browser with JavaScript enabled.
Node.js is only needed on the authoring machine.

| Vendored component | Version | Use | Licence |
|---|---|---|---|
| Dagre | 3.1.5 | Layered graph layout | [MIT](engine/vendor/dagre/LICENSE-dagre) |
| Graphlib, bundled with Dagre | 4.1.0 | Graph structures | [MIT](engine/vendor/dagre/LICENSE-graphlib) |
| Prism | 1.30.0 | Code highlighting with 17 grammars | [MIT](engine/vendor/prism/LICENSE) |
| Temml | 0.14.1 | Convert TeX to MathML at render time | [MIT](engine/vendor/temml/LICENSE) |
| Vazirmatn Arabic subset | 5.3.1 | Optional font via `--embed-font` | [OFL-1.1](engine/vendor/fonts/vazirmatn/LICENSE) |

See [third-party notices](THIRD_PARTY_NOTICES.md) and the [vendor manifest](engine/vendor/VENDOR.json).

## Known limitations

- All eleven [views](references/views.md) run in the viewer. Author tracers,
  simulations and custom views require a browser with dedicated Workers, Blob
  URLs and Trusted Types. Restricted previews may disable scripts. See the
  [author code guide](references/custom-code.md) for file rules and budgets.
- The viewer limits how long author code can run and how much output it can
  return. It cannot cap Worker memory use. A large allocation may succeed or
  exhaust the browser's available memory.
- Browser checks require a local Chromium-based browser. The Codex sandbox skips
  browser launch. Exit 2 means a requested check or open could not run.
  A skipped check leaves layout and interaction unverified.
- Excerpts and diffs have size limits. Redaction can hide additional text,
  and cannot guarantee removal of every sensitive value. Use synthetic data.

## Move the skill to another machine

```sh
node scripts/package.mjs
```

This writes `visual-explain-0.1.0.tar.gz` and its `.sha256` file under
`_backup` in the library. To choose a different directory use
`node scripts/package.mjs --out "<backup-directory>"`. The archive contains the
skill files, including examples and vendored assets. Keep personal pages and
configuration separately.

Copy both files to a new empty directory on the destination. Verify the
checksum against the source digest. On macOS use `shasum -a 256 -c visual-explain-0.1.0.tar.gz.sha256`.
With Node.js 20 or newer installed, run these commands in that directory.

```sh
tar -xzf visual-explain-0.1.0.tar.gz
node visual-explain/scripts/install.mjs
node visual-explain/scripts/install.mjs --check
```

For engine changes, see `docs/extending.md` in the source checkout.
