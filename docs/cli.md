# Command line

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
