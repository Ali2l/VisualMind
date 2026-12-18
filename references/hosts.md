# Claude Code and Codex

| Host | Invocation | Skill directory |
|---|---|---|
| Claude Code | `/visual-explain --flow how booking works` | Use `${CLAUDE_SKILL_DIR}` when expanded. The installer creates `~/.claude/skills/visual-explain`. |
| Codex | `$visual-explain --flow how booking works` | Use the directory of the loaded `SKILL.md`, normally `~/.agents/skills/visual-explain`. |

The hosts can also match the description in a normal request. In Claude Code use
`$ARGUMENTS` when expanded. Otherwise read the user's message. Replace `<SKILL_DIR>`
and file placeholders in the following commands, keeping the quotes.

## Files and permissions

```sh
node "<SKILL_DIR>/scripts/vx.mjs" new booking --json
node "<SKILL_DIR>/scripts/vx.mjs" validate "<spec>"
node "<SKILL_DIR>/scripts/vx.mjs" render "<spec>" --temp --json
```

- Write the document at the printed `spec` path in the private `dir`. The command
  creates the folder only. Keep work files outside Git, the project and the installation.
- Claude Code can save under the user's library when its permissions allow. Omit
  `--temp` for a library render. If Codex can write only to the workspace and temporary
  storage, use the system temporary folder through `new` and `render --temp`.
  Do not redirect the page into the project or change sandbox settings.
- Both hosts need read permission and an explicit `--root "<project>"` on render for
  `path` sources and Git changes. Use the narrowest suitable project root.
- Read `saved` and `html` from the receipt. The library defaults to `~/VisualExplain`.
  With library write access, `node "<SKILL_DIR>/scripts/vx.mjs" keep "<html>"`
  copies a temporary page there.

## Browser steps

```sh
node "<SKILL_DIR>/scripts/vx.mjs" check "<html>" --mobile --json
node "<SKILL_DIR>/scripts/vx.mjs" open "<html>"
```

Use the filesystem path for these commands. Give the reader the receipt's local
`file://` URL. Treat it as private because it can contain the username.

- With permission, `check` uses headless Chrome or Chromium and `open` asks the OS
  to open the default browser. The commands are independent. Use them separately
  after rendering. The combined render flags report unavailable in this build.
- The Codex sandbox cannot launch a browser. With `CODEX_SANDBOX` set, `check` and
  `shot` exit 2 with `status` of `skipped` and `reason` of `sandboxed`.
  `open` prints the URL and exits 2. Leave the environment intact.
- A skipped check means no browser verification took place, even if `ok` is true.
  State that in the reply. The reader can open the HTML locally in a browser.
  Exit 1 indicates a failure. Read the findings before retrying.
