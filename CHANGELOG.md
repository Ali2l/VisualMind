# Changelog

## Unreleased

- Added warning `W291` when a page declares a flow but opens on a static graph
  without a step list or player.
- Restored redaction of unfamiliar credential names such as `storepass` and
  `TOKENPROD`. Only complete benign words such as `passed` are exempt. Simple
  Python blocks keep ordinary statements readable while masking string literals
  and sensitive assignments.
- Kept sequence step numbers on one line in a reserved gutter for up to three digits.
- Changed chronology timelines to a vertical list with the time, title, status
  and entity on each row. Playback keeps the active event in view.
- Fixed phone comparisons that failed when a timeline started in a hidden pane.
  Pane layouts now wait for visible dimensions and refresh when shown.
- Preserved the document's declared evidence basis. Pages without a basis share
  a label only for unanimous evidence. Charts, panes and steps keep distinct labels.
- Adopted the Palm light and dark themes across all eleven views. Added a compact
  introduction, wrapping chapter sidebar, scenario picker, scroll-driven steps,
  inline inputs and a player that stays at the bottom on phones.
- Updated graph nodes, routing, visit and failure marks. Changed inputs show their
  authored labels and values. Disabled toggles no longer imply an outage.
- Added browser test file selection and parallel execution in isolated browsers.
- Added local Thmanyah families for Arabic and the `font.arabic` preference.
  Pages fall back to Vazirmatn and system Arabic fonts.

- Added algorithm, simulation, chart, custom, compare and changes views, bringing
  the viewer to eleven view types.
- Connected `render --check` and `render --open` to the browser commands.
- Updated Worker checks to report the view and failed operation, handle
  simulation restarts and exclude time spent in hidden tabs from budgets.
- Trimmed installations and portable archives to the CLI, prebuilt viewer,
  runtime dependencies, examples, reference material and licences.

## 0.1.0

- Added the Claude Code and Codex skill, shared installer and portable archive.
- Added VX v1 authoring, validation, formatting, translation and offline HTML rendering.
- Added graph, sequence, timeline, data and notes views with Arabic and English prose.
- Added scenario selection, editable inputs, playback, tours and quizzes.
- Added source excerpts, Git summaries, redaction, evidence checks and the local library.
- Added optional browser checks and PNG screenshots.
- Included bilingual examples and authoring guides.
