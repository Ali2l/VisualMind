# Request flags

Read flags from the user's request. Pass only actual CLI options to `vx.mjs`.
Set `meta.modes` to an array of the fulfilled content modes below, dropping the
leading `--`. Omit language and delivery flags. A mode describes content you supply.
It creates no views or controls by itself.

| Flag | Views and depth | Evidence and checks |
|---|---|---|
| `--overview` | Open at level 1 with `notes` or a `graph` of up to nine parts. If the page has a flow, open with a graph bound to it. Stop at level 2. | Identify real components and cite their definitions. Label simplifications. Include a level 1 view. |
| `--deep` | Cover levels 1 through 5. Add a `sequence`, `data` snapshots, internals and failure analysis. | Cite code paths, assumptions and gaps. Validation looks for at least three distinct levels. |
| `--flow` | Open with a `graph` bound to the flow so the step list and player appear immediately. Bind a `graph`, `sequence` or `data` view to one flow at level 3. Include a success and relevant alternatives. | Check each hop and branch. Cite steps on a code-derived path. Separate observed runs from possible paths. |
| `--architecture` | Show a level 2 `graph` with groups for boundaries and labeled edges. Drill into one subsystem if needed. | Trace each dependency. Mark inferred links and unknown external behavior. |
| `--interactive` | Give the reader an input that changes a flow, an algorithm trace or a chart. Use `custom` for interactions that need a new control. | Include explicit `inputs` or `params`. Check that changing a value has a visible effect. |
| `--debug` | At levels 3 to 5 compare expected and failing scenarios. Add a `notes` view with a `hypotheses` block and impact. | Include `outcome` of `failure`. Rank claims, cite evidence for and against, and keep suspected causes `suspected`. |
| `--compare` | Use a `compare` view with two to four panes, a common example and one value per pane for each criterion. | Cite comparable facts and call out unknowns. Explain when each option fits. |
| `--changes` | Use a `changes` view with a diff or paired graphs. Explain effects, risks and verification steps. | Scope a read-only Git comparison with `--root` or use supplied files. Label proposals clearly. |
| `--teach` | Guide the reader from level 1 to a worked example. Supply `tour.stops`, a prediction and a `quiz` in `notes`. | State analogy limits. Ground the correct answer and explain it. The mode requires an explicit tour. |
| `--algorithm` | Use an `algorithm` view at level 3 or 4 with a built-in algorithm, precomputed frames or an author tracer. | Check the initial input, key comparisons and final state. Cite the implementation for code-derived traces. |
| `--data` | Use `data` at level 3 or 4. Show before and after, marks and field lineage. | Cite real transformations. Use synthetic records and explain any masked fields. |
| `--what-if` | Use flow inputs to switch scenarios, `chart` parameters to vary a curve or `simulation` presets to compare model runs. | Include an input or parameter, state assumptions and label imagined outcomes `hypothetical`. |
| `--quick` | Give a compact inline answer or exactly one visible view, usually level 1, without a tour. One language is enough. | Keep the evidence labels and material uncertainties. Never declare both `quick` and `deep`. |
| `--arabic` | Write Arabic only. Set `meta.lang` to `ar` and list only `ar` in `meta.langs`. Keep technical tokens in English. | Preserve source text and labels of certainty. |
| `--english` | Write English only. Use `en` for both the initial language and the only language in the list. | Keep identifiers and citations verbatim. |
| `--html` | Build an offline page even for a small question. Use the subject's depth. | Validate and use `render --check` for desktop or `check --mobile` for both sizes. Add `--open` to render where permitted. Disclose skipped checks. |
| `--inline` | Answer in chat. Give a text diagram, three to six steps and the mental model. Create no file. | Cite relevant files and lines in chat. Qualify uncertainty. |
| `--save` | Produce a page and use plain `render` even for a quick answer. Inspect `saved` in the receipt. | Review redactions before keeping a page. Report temporary storage if the library was unavailable. |

## Combining flags

- Without flags, use Arabic first with English alongside it. Answer a single small
  question inline. Build a page for structure, state, sequence, data or comparison.
- Combine subject, depth, language and output. For `--flow --what-if` a single
  sequence can cover both. Declare both modes when the flow is bound and has inputs.
  A request to keep the answer in chat takes priority over saving a file.
- `W400` means a declared ingredient is missing. Add the required view or
  interaction, or remove the unfulfilled mode. See [views.md](views.md) for
  examples of all eleven views. A view type such as `chart` is distinct from a
  request flag such as `--what-if`.
- Evidence rules apply at every depth. Read [evidence.md](evidence.md) before
  describing a real system. Read [format.md](format.md) for the exact field shapes.
