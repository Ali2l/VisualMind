# Technology decisions

## One JSON document and a fixed viewer

The agent writes a [`.vx.json` document](../references/format.md) so the CLI can
validate references, playback steps and inputs before assembling the HTML.
Every page uses the same viewer, so a fix to keyboard navigation, Arabic text or
the page policy applies to every explanation rendered with that version.

## Zero npm dependencies

Node.js 20 or newer supplies the CLI's runtime libraries, and the skill ships
[pinned browser and rendering assets](../THIRD_PARTY_NOTICES.md).
A copied installation works offline without a package registry or an install step.

## An in-house bundler

The [bundler](../scripts/lib/bundle.mjs) handles the small set of ES module
features the engine uses and emits classic scripts for the page and Worker.
That keeps rebuilds independent of external tools and lets a single local HTML
file load without fetching modules.

## Dagre for layered graphs

Dagre places directed graphs deterministically and accepts compound groups and
measured edge labels. Keeping it behind one layout adapter lets the viewer use
a grid fallback if a layout fails.

## HTML and SVG for diagrams

HTML controls give the browser responsibility for Arabic shaping, text wrapping,
keyboard focus and accessible names, while SVG keeps edges crisp at any zoom.
The layers share one transform, and Canvas 2D handles simulations that redraw
on every frame.

## Prism for tokens only

The viewer calls `Prism.tokenize` with a known grammar and builds spans from
text nodes. This keeps source excerpts inert even when they contain HTML, and
the original text remains readable if tokenization fails.

## Temml at render time

The [renderer](../scripts/lib/math.mjs) converts TeX to an allow-listed MathML
tree so the page needs no formula parser or HTML injection.
If conversion fails, the viewer displays the original TeX.

## Author code in a Blob Worker

A dedicated Worker lets a self-contained page run [author code](../references/custom-code.md)
away from the DOM, validate its replies and terminate slow requests.
The [content security policy](../scripts/lib/inline.mjs) blocks network connections
and restricts scripts by hash, while Trusted Types restricts Worker creation to
the viewer's approved Blob URL.

## Redaction fails closed

The CLI [scans whole source files](../scripts/lib/redact.mjs) before cutting
excerpts so multiline secrets remain detectable across excerpt boundaries.
It withholds denied diff content and masks a shared line when the two sides
disagree about which parts to hide, accepting false positives to reduce disclosure.

## A library outside the checkout

The default library at `~/VisualExplain/<project>/` keeps generated pages out
of source control and available after a project or the skill is removed.
`VISUAL_EXPLAIN_HOME` or the configured `home` can relocate it.

## One canonical installation

The [installer](../scripts/lib/install-lib.mjs) places the shared skill at
`~/.agents/skills/visual-explain` and links Claude Code's entry to it so both
hosts pick up the same updates. It uses a symlink on Unix, a junction on Windows
and a copy when linking is unavailable.
