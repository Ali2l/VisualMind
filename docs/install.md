# Install, update and remove

Start with the [README](../README.md#install). This page covers the remaining options.

## With the skills CLI

```sh
npx skills add Ali2l/VisualMind -g -a claude-code -a codex -a opencode
npx skills update visual-explain -g
npx skills remove visual-explain -g
```

Keep only the `-a` options you need. `-g` installs for your user account. Without it, the
skill goes into the current project.

## As a Claude Code plugin

```text
/plugin install visual-explain --marketplace Ali2l/VisualMind
```

This needs Claude Code 2.1.275 or later. The command becomes `/visual-explain:visual-explain`.
Use the plugin or the skills CLI, not both. Update and remove it from a terminal:

```sh
claude plugin update visual-explain@visualmind
claude plugin marketplace remove visualmind
```

## From a clone

Use this to work on the engine, or with Node.js 20. The installer covers Claude Code and
Codex. OpenCode reads the same folder.

```sh
git clone https://github.com/Ali2l/VisualMind.git
cd VisualMind
node scripts/install.mjs
node scripts/vx.mjs doctor
```

It puts the shared skill in `~/.agents/skills/visual-explain` and links
`~/.claude/skills/visual-explain` to it, with a copy fallback on Windows. `doctor` can
exit 2 if it finds no supported browser or the Codex sandbox is active.

## Update a clone install

Run the installer from an updated checkout. It replaces the managed copy,
so keep local edits outside the installation directory.

```sh
node scripts/install.mjs
node scripts/install.mjs --check
```

## Uninstall a clone install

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
