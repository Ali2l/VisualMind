# visual-explain: architecture overview

This file records what the skill is made of, why each part was chosen, and the conventions
every contributor (human or agent) follows. `format.md` is the document contract,
`viewer.md` is the reader-facing behaviour, `engine.md` is the internal module contract.

## 1. Three layers

| layer | who | input | output |
|---|---|---|---|
| Intelligence | the agent, guided by `SKILL.md` and `references/` | the user's request, the conversation, a repository, a diff | one VX document (`*.vx.json`), plus optional code files |
| Contract | `docs/design/format.md`, `schemas/vx.schema.json`, the validator | a VX document | findings with stable codes, or a normalised document |
| Rendering | the CLI (`scripts/vx.mjs`) and the engine (`engine/`) | a valid VX document | one self-contained offline HTML file |

The agent never writes HTML, CSS or layout coordinates. The engine never decides what is
true about the subject. Evidence (code excerpts, diffs) is read from disk by the CLI, so the
agent cannot mistype it.

## 2. Directory layout

The repository is the installed skill: one canonical directory, no second copy.

```
visual-explain/
  SKILL.md                 agent instructions; portable frontmatter only
  agents/openai.yaml       Codex picker metadata (ignored by other agents)
  references/              loaded on demand by the agent, one level deep
  schemas/vx.schema.json   JSON Schema for editors and external tools
  scripts/
    vx.mjs                 CLI entry point
    lib/                   CLI modules (Node only)
    build.mjs              bundles engine/src and engine/styles into engine/dist
    install.mjs            links the skill into agent directories and verifies discovery
    package.mjs            writes a portable archive
  engine/
    src/shared/            pure logic that runs in Node and in the browser
    src/core/              browser runtime: DOM helper, store, i18n, theme, motion, keys
    src/ui/                shell, inspector, playback bar, JSON and code viewers, blocks
    src/views/<type>/      one folder per view type (schema.js, view.js, strings.js)
    src/tracers/           built-in algorithm tracers
    styles/                tokens.css, shell.css, components.css, views/<type>.css
    vendor/                dagre, Prism, Temml (Node only), optional font, with licences
    template.html          page skeleton with placeholders
    dist/                  built bundle and manifest; committed, so users need no build
  examples/                small valid documents: authoring examples and test fixtures
  tests/unit/              node:test suites for shared logic and the CLI
  tests/browser/           headless-Chrome suites driven over the DevTools protocol
  tests/fixtures/          stress and edge-case documents, the fixture-repository builder
  docs/design/             this contract
  docs/                    decisions.md, extending.md
  README.md CHANGELOG.md LICENSE THIRD_PARTY_NOTICES.md package.json
```

Rules that keep the directory safe as an installed skill:

- Exactly one file named `SKILL.md`, at the root. Never create another at any depth.
- No file named `metadata.json` anywhere (the `skills` installer drops such files).
- No `node_modules`, no `.claude-plugin`, `.codex-plugin` or `.cursor-plugin` folder.
- Development leftovers live in `.dev/` (git-ignored, hidden from skill scanners).
- Test output goes to `tests/.out/` (git-ignored) or to the system temp directory.
- Every script is invoked through its interpreter (`node scripts/vx.mjs …`); nothing relies
  on an executable bit.
- All text files are UTF-8 without BOM, LF line endings.

## 3. Technology decisions

| need | choice | why | rejected |
|---|---|---|---|
| Runtime dependency policy | zero npm dependencies; Node ≥ 20 built-ins only | works offline, in sandboxes, on a new machine after a plain copy | any install step |
| Diagrams | HTML nodes over an SVG edge layer, one shared pan and zoom transform | the browser does text wrapping, Arabic shaping, bidi and focus correctly; edges stay crisp | pure SVG text (manual wrapping, fragile mixed-direction labels); Canvas (no accessibility tree) |
| Layered layout | vendored `@dagrejs/dagre` 3.1.5 (MIT, 51 KB), plus in-house lanes, tree, radial, grid and a simple layered fallback | deterministic, compound clusters, edge-label boxes, 30 ms for 78 nodes in Chrome | ELK (1.6 MB, EPL), Cytoscape (444 KB), Mermaid (2.7 MB, own DSL), React Flow (needs React), d3-dag |
| Animation | in-house step player on `requestAnimationFrame`; state is a pure function of the step index | exact backward seeking, reduced-motion and test mode become trivial | GSAP (proprietary licence), anime.js, Motion (size, no reversible step state) |
| Code colouring | vendored Prism 1.30.0 core + 17 languages (MIT, 49 KB), used through `Prism.tokenize` only | robust grammars; we build DOM spans from tokens, no HTML strings | highlight.js (2.8× size), Shiki (needs WASM and a bundler) |
| Charts | in-house SVG (line, area, bar, scatter, heatmap, function) | 10 to 15 KB, accessible, themable, bilingual | Chart.js, uPlot, Observable Plot (size, canvas) |
| Continuous simulations | Canvas 2D host with a fixed time step and a small drawing kit | smooth for particles and fields; the model is author-written code | Three.js and WebGL (size, no global build, not needed for teaching diagrams) |
| Formulas | optional: Temml 0.14.1 (MIT) runs in the CLI and emits MathML; falls back to plain text | zero runtime cost, accessible output | KaTeX (560 KB with fonts), MathJax (1.8 MB) |
| Fonts | system stacks; optional embedded Vazirmatn Arabic subset (OFL, 46 KB) with `--embed-font` | macOS and Windows already ship good Arabic UI fonts | always embedding (size), named legacy fonts (they hijack Arabic glyphs) |
| Bundling | in-house bundler: ES modules → one classic script | no external tool is needed to rebuild after an edit | esbuild or bun as a required dependency |
| Validation | hand-written validator with stable codes and hints; JSON Schema ships for editors | messages written for an agent to repair from; shared by CLI and viewer | ajv (dependency, generic messages) |
| Browser tests | zero-dependency Chrome DevTools Protocol driver over `--remote-debugging-pipe` | no orphan browsers, no npm install, same code for `vx check` and the test suite | Playwright as a requirement (version and browser cache mismatch on this machine) |

Neighbouring skills are complements, not dependencies: Archify (static validated diagrams,
no right-to-left support, no step state), Codex `visualize` (inline visuals inside the Codex
app), `dataviz` (data charts). `SKILL.md` routes to them by intent; nothing here calls them.

## 4. Source conventions (engine and CLI)

These rules exist so the in-house bundler stays tiny and every module can be imported by
Node for validation and unit tests.

1. ES modules, `.js` extension in every import, relative paths only.
2. Named exports only. No default exports, no `export *`, no dynamic `import()`, no
   top-level `await`, no import cycles (the bundler fails the build on a cycle).
3. Imports are the first statements of a file. Export forms allowed: `export function`,
   `export class`, `export const`, and one trailing `export { a, b }`.
4. No DOM or `window` access at module top level; only inside functions. Vendored globals
   (`dagre`, `Prism`) are read from `globalThis` at call time.
5. Document content is inserted as text nodes. `innerHTML`, `insertAdjacentHTML`,
   `document.write`, `eval`, `new Function`, `setTimeout(string)` are forbidden everywhere;
   a unit test greps the source for them.
6. Every user-visible string in the chrome comes from a strings table with `ar` and `en`.
7. DOM hooks for tests and deep links are `data-vx-*` attributes, never class names.
8. Plain modern JavaScript, no TypeScript, no JSX. JSDoc types on exported functions.
9. `engine/src/shared/` imports nothing from `core/`, `ui/` or `views/*/view.js`.
10. A view type lives entirely in `engine/src/views/<type>/` and `engine/styles/views/<type>.css`;
    adding one never requires editing another view or a central registry (the build scans
    the folders).

## 5. Build

`node scripts/build.mjs` writes:

| file | content |
|---|---|
| `engine/dist/vx.js` | all modules reachable from `engine/src/main.js`, wrapped in one IIFE |
| `engine/dist/vx.css` | `styles/tokens.css`, `shell.css`, `components.css`, then `views/*.css` in name order |
| `engine/dist/vendor.js` | `vendor/dagre/dagre.min.js`, then a `Prism = {manual: true}` guard and the Prism bundle |
| `engine/dist/manifest.json` | engine version, SHA-256 and byte size of each output, and `inputsHash`: one SHA-256 over every input file |

`vx doctor` and the unit tests recompute `inputsHash` and fail when `dist` is stale.
No minification: the output stays readable and diff-friendly. Vendor files are verified
against the SHA-256 values in `engine/vendor/VENDOR.json` before they are bundled.

## 6. The generated page

```
<!doctype html>
<html lang dir data-theme>
<head>
  charset, viewport, referrer=no-referrer, generator, color-scheme, theme-color
  Content-Security-Policy (meta)
  <title>
  <style> engine CSS, optional @font-face with a data: URL </style>
</head>
<body>
  <div id="vx-root"> static fallback: title, summary, objectives (visible until boot) </div>
  <script type="application/json" id="vx-doc"> the resolved document </script>
  <script> vendor </script>
  <script> engine </script>
  <script> one per author code file, wrapped in a registration function </script>
  <script> boot </script>
</body>
</html>
```

- The resolved document is the validated input after render-time resolution: code excerpts,
  diffs, MathML and code files are embedded; absolute paths and `meta.root` are removed.
- JSON embedding escapes `<`, `>`, `&`, U+2028, U+2029. Inlined scripts escape `</script`.
- Content-Security-Policy: `default-src 'none'`; `script-src` lists the SHA-256 of each
  inline script and nothing else; `style-src 'unsafe-inline'`; `img-src data: blob:`;
  `font-src data:`; `media-src data: blob:`; `connect-src 'none'`; `base-uri 'none'`;
  `form-action 'none'`; `object-src 'none'`. No network request is possible from the page.
- The page works from `file://`, needs no server, and prints a readable static summary.

## 7. Command-line interface

`node <skill>/scripts/vx.mjs <command>`. Every command accepts `--json` (one JSON object on
stdout, diagnostics on stderr) and exits 0 on success, 1 on failure, 2 when the work was
done but a requested check could not run, 64 on a usage error.

| command | purpose |
|---|---|
| `new <slug> [--project P]` | create a fresh working directory outside any repository and print its path and the spec path |
| `validate <spec>` | normalise and validate; print findings as `CODE path: message (hint)` |
| `render <spec> [--out PATH] [--open] [--check] [--embed-font] [--strict]` | validate, resolve evidence, redact, inline, write atomically, print a receipt |
| `check <html> [--shots DIR] [--mobile]` | headless Chrome: load, collect errors, run the layout self-check on every view, step through every scenario, take screenshots |
| `shot <html> --out PNG [--view ID] [--step N] [--lang L] [--theme T] [--size WxH] [--mobile]` | one screenshot of a chosen state |
| `open <html>` | open in the default browser; prints the `file://` URL either way |
| `extract <html>` | print the embedded document (re-render or edit later) |
| `keep <html>` | copy a temporary render into the personal library |
| `git-summary [--root DIR] [--mode working\|staged\|range\|commit] [--base REF] [--head REF]` | changed files with statistics, read-only git commands only |
| `repo-map [--root DIR] [--depth N] [--max N]` | compact tree with sizes and languages, honouring `.gitignore`, skipping secret files |
| `evidence <spec-or-html> [--root DIR]` | compare the recorded file hashes with the files on disk and report drift |
| `index` | rebuild the library index page |
| `doctor` | environment report: Node, bundle freshness, browser found, library writable, sandbox, skill links |
| `config [get\|set KEY VALUE]` | read or change `~/.config/visual-explain/config.json` |
| `examples [NAME]` | list or print example documents |

`render` pipeline, in order: read → resolve code files → normalise → validate → resolve
sources from disk → resolve git diffs → redact → convert formulas → validate render-time
rules → inline → write → receipt → optional check → optional open. A failure at any stage
stops the pipeline and writes nothing.

Receipt (`--json`): `{ ok, html, url, bytes, sha256, saved: "library"|"temp"|"custom",
warnings: [], redactions: n, check: { status: "passed"|"failed"|"skipped", reason, findings,
screenshots }, opened: true|false, notes: [] }`.

## 8. Output location and privacy

- Library root: `--out` > `VISUAL_EXPLAIN_HOME` > `config.home` > `~/VisualExplain`.
- Path: `<root>/<project>/<YYYY-MM-DD>-<subject>.html`. `<project>` is `meta.project` (the
  repository name for code topics, a subject area such as `algorithms` otherwise), default
  `general`. `<subject>` is `meta.subject`, an ASCII slug.
- Re-rendering the same spec file overwrites its previous output; a different spec with the
  same name gets a numeric suffix. Nothing else is ever overwritten.
- One file per explanation. The document travels inside the HTML (`extract` recovers it).
- When the library is not writable (for example inside the Codex sandbox) the file is
  written under the system temp directory and the receipt says `saved: "temp"`; `keep`
  moves it later. The CLI never falls back to writing inside a repository.
- Working files (the spec, code files) live in a directory from `vx new` under the system
  temp directory, or in the agent's own scratch directory. Never inside the user's project.
- The CLI runs only read-only git commands (`rev-parse`, `status --porcelain`, `diff`,
  `show`, `log`, `ls-files`) with `--no-optional-locks`, never `add`, `stash`, `checkout`,
  `reset` or `commit`. It never changes the index or the working tree.
- Nothing is uploaded, published or added to git. No telemetry, no update check.
- No analysis cache is kept. Every render re-reads the files it cites and records their
  hashes and the commit, so an explanation can be checked for drift (`evidence`) but can
  never be silently stale.

## 9. Language and fonts

- Default document language is Arabic; English is used for technical terms, identifiers,
  code and formulas. The toggle appears when the document carries both languages.
- UI font stack: `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic",
  "Noto Sans", sans-serif`. Never add Arial, Tahoma or Helvetica: one legacy name makes
  Chrome draw Arabic with it.
- Code font stack: `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas,
  "Cascadia Mono", "Liberation Mono", "DejaVu Sans Mono", "Geeza Pro", "Segoe UI", monospace`.
- With `--embed-font`, the Vazirmatn Arabic subset is embedded as a `data:` URL with its
  `unicode-range` and placed first in the UI stack, for files sent to Linux or Android.
- Layout measures real rendered text, so it adapts to whatever font the reader's system has.

## 10. Testing strategy

| layer | tool | covers |
|---|---|---|
| Shared logic | `node --test tests/unit` | expression language, normalisation, validation codes, flow compilation and backward-exact state, scenario selection, redaction, escaping, diff parsing, bundler, built-in tracers |
| Page behaviour | `node tests/browser/run.mjs` over the DevTools protocol | every view type renders with zero page errors; playback, seeking, scenario and input changes; keyboard shortcuts; language and theme; inspector; search; guided mode; deep links; layout self-check; CSP blocks an injected script; zero non-`file:` requests |
| Visual | screenshots at 1440×900 and 390×844, light and dark, Arabic and English | reviewed by a person or an agent; never compared pixel-for-pixel across machines |
| Stress | `tests/fixtures/stress-*.vx.json` | 80-node graph, 400-step flow, very long labels, mixed-direction text, empty and minimal documents, hostile strings |
| Skill | fresh agent sessions in both hosts | discovery, explicit invocation, natural-language activation, end-to-end authoring |

The viewer has a static mode (`VX.configure({ motion: false })`, also set by
`prefers-reduced-motion`) in which every tween completes at once, and `VX.settled()` resolves
when nothing is pending. Tests and screenshots use it.

Browser checks cannot run inside the Codex sandbox (Chrome cannot start there). In that case
`check` exits 2 with `status: "skipped"`; it is never reported as a pass.

## 11. Versions

- `vx: 1` is the document format version. The viewer refuses a newer major version with a
  clear message.
- The skill version lives in `package.json` and `SKILL.md` metadata; `CHANGELOG.md` lists
  changes. The engine version is stamped into every generated page.
