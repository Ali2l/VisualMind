# Author tracers, models and custom views

## What works in this build

The CLI validates file references and embeds programs at render time.
The viewer runs author tracers, simulations and custom views in a dedicated
Worker. Built-in algorithms and precomputed frames need no companion file.
Try the [pendulum](../examples/simulation-pendulum.vx.json) directly with
`node scripts/vx.mjs render examples/simulation-pendulum.vx.json --temp`.

The files [algorithm](../examples/algorithm.vx.json),
[simulation](../examples/simulation.vx.json) and [custom](../examples/custom.vx.json)
are readable notes pages. Each shows a complete program example as two inert
blocks. The first block's `value` is the spec. The second block's `code` is the
program named by its `title`. The same specs appear in [views.md](views.md).

To check a pair, run the commands from the skill directory. Substitute
`simulation` or `custom` for `algorithm` to check another pair.

```sh
node scripts/vx.mjs new algorithm --json
node scripts/vx.mjs examples algorithm
```

Write the spec from [views.md](views.md#algorithm) at the returned `spec` path
and save the corresponding JavaScript below in `dir` using its exact filename.
Use the raw source, without Markdown fences. Then run both commands.

```sh
node scripts/vx.mjs validate "<spec>"
node scripts/vx.mjs render "<spec>" --temp --json
```

Check `embedded.codeFiles` for 1 and review warnings and redactions. Validation
does not open the companion file. Rendering scans and embeds it without running
it. A successful render alone cannot establish the program's behavior.

## Sandbox rules

- Write the program yourself. Never copy or adapt executable code from the
  subject, run an analysed file, load external assets, or put secrets in code.
  Disclose author code when delivering an explanation.
- A program must be a regular UTF-8 `.js` file under the spec folder. Keep both
  outside every Git worktree and outside `--root`. Use a relative path with
  forward slashes and no parent traversal or symlinks. `E100` means to check
  location, file type and size. Use a fresh `new` directory. Only the running
  tool's own shipped examples have an exception to the Git worktree rule.
- Each file registers once at top level through the supplied `vx` argument.
  Write strict, synchronous JavaScript without imports or exports. Use local
  variables and plain data. Code runs in one dedicated Worker. Its messages,
  frames, drawing commands and trees are validated before use.
- `E101` rejects forbidden identifiers, dynamic imports, URL-scheme literals,
  encoded hex or base64 literals over 200 characters and some escape syntax.
  Avoid URLs, encoded data, dynamic execution, network, storage, browser globals,
  workers and messaging. Timers and animation callbacks are unavailable.
- Forbidden names include `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`,
  `WebTransport`, `RTCPeerConnection`, `importScripts`, `Worker`, `SharedWorker`,
  `ServiceWorker`, `eval`, `Function`, `location`, `document`, `window`, `globalThis`,
  `localStorage`, `indexedDB`, `self`, `top`, `parent`, `frames`, `navigator`,
  `postMessage`, `onmessage`, `BroadcastChannel` and `caches`.
- Return plain structures with finite numbers. Avoid cycles, sparse arrays,
  functions, getters, `__proto__`, `constructor` and `prototype` in messages.
  State can stay in the Worker. Never rely on access to the document or DOM.

## Tracer

Pair [the algorithm spec](views.md#algorithm) with `total.js`. The input list
of 2, 1 and 3 gives running totals of 2, 3 and 6. The final frame retains 6.

```js
vx.tracer({
  structures: [{ id: 'bookings', type: 'array' }],
  run({ seats }, t) {
    let total = 0;
    for (let i = 0; i < seats.length; i++) {
      total += seats[i];
      t.frame({
        event: 'read', vars: { i, total },
        text: { ar: 'نضيف مقاعد الحجز للمجموع.', en: 'Add this booking to the total.' },
        s: { bookings: { values: seats, ptr: { i }, hl: { [i]: 'read' } } }
      });
    }
    t.frame({ event: 'done', vars: { total } });
  }
});
```

`vx.tracer` takes `structures` and `run(input, t)`. Declare a unique `id`,
`type` and optional `label` on each structure. `input` maps input ids to values.
Call `t.frame(frame)` for each snapshot. It clones immediately. The return
value of `run` is ignored.

- A frame can have `text`, `event`, `vars` (up to 40 keys), `counters` (finite
  numbers), `calc`, `line` (1-based number or list) and `s` keyed by structure id.
- Events are `compare`, `swap`, `write`, `read`, `visit`, `push`, `pop`, `call`,
  `return`, `found`, `not-found`, `done` and `info`.
- First supply the content field. Use `values` for `array` or numeric `bars`,
  `rows` for `matrix`, `nodes` for `list`, `tree` or `graph`, `items` for `stack`
  or `queue`, `entries` for `map` and `frames` for `callstack`. Omitted persistent
  fields retain their values. Refresh highlights `hl` and edge highlights `ehl`
  on every frame. `ptr` maps names to positions for structures with pointers.
- For arrays, `range` is inclusive. Use zero-based indices as `hl` keys.
  Highlight values are `active`, `compare`, `swap`, `write`, `read`, `visited`,
  `frontier`, `sorted`, `found`, `pivot`, `min`, `dim` and `error`.

## Simulation

Pair [the simulation spec](views.md#simulation) with `tank.js`. At the supplied
rate of two litres per second, eight steps of 0.01 seconds add 0.16 litres.
The volume stops increasing at ten litres.

```js
vx.simulation({
  init() { return 0; },
  step(litres, { rate }, dt) {
    return Math.min(10, litres + rate * dt);
  },
  readouts(litres) { return { litres }; },
  draw(g, litres, params, view) {
    const h = view.height * litres / 10;
    g.fill('blue');
    g.stroke(null);
    g.rect(0, view.height - h, view.width, h);
    g.fill(null);
    g.stroke('text', 2);
    g.rect(0, 0, view.width, view.height);
  }
});
```

`vx.simulation` requires `init(params)`, `step(state, params, dt, time)` and
`draw(g, state, params, view)`. `init` returns initial state. `time` is simulated
time in seconds before the step. Return new state or mutate and return nothing.
Optional `pointer(state, event, params)` processes queued `down`, `move` and `up`
events with `x` and `y` before stepping. Optional `readouts(state, params)` must
supply a finite number for each declared readout id.

`view` holds `width`, `height`, `lang` and `dark`. Use world coordinates, or CSS
pixels without a world. The origin is top left. Positive y points down.
`g` records commands. It never exposes a canvas.

- Set state with `fill(color)`, `stroke(color, width?)`, `alpha(a)`, `dash(on, off)`
  and `font(size, {bold, mono})`. Colors are legend hues, `text`, `muted`, `line`,
  `surface`, `accent`, `#rgb` or `#rrggbb`. Use null to disable fill or stroke.
  Alpha is 0 to 1, stroke width 0.5 to 20 (default 1.5), font 8 to 72 (default 12).
- Use `save()`, `restore()`, `translate(x,y)`, `rotate(radians)` and `scale(sx,sy)`.
- Draw with `line(x1,y1,x2,y2)`, `arrow(x1,y1,x2,y2)`, `rect(x,y,w,h,radius?)`,
  `circle(x,y,r)`, `ellipse(x,y,rx,ry)`, `arc(x,y,r,a0,a1)` and
  `poly(points,closed?)` with coordinate pairs.
- `text(s,x,y,opts?)` accepts `align` of `start`, `center` or `end` and `baseline`
  of `top`, `middle` or `bottom`. `vx.kit.diamond(g,x,y,size)` records a closed
  polygon. `vx.kit.measureText(s,size)` returns an estimated `width`.

## Custom view

Pair [the custom spec](views.md#custom) with `seat.js`. Clicking 1B replaces
the prior choice and makes only the 1B button pressed.

```js
vx.view({
  init() { return null; },
  on: {
    choose(state, event) { return event.data; }
  },
  render(selected, { h, data, t }) {
    return h('div', null,
      h('p', null, t({ ar: 'اختر مقعد واحد', en: 'Pick one seat' })),
      ...data.map(seat => h('button', {
        key: seat, data: seat, 'aria-pressed': seat === selected,
        on: { click: 'choose' }
      }, seat === selected ? '✓ ' + seat : seat))
    );
  }
});
```

`vx.view` requires `render(state, api)`. Optional `init(data, inputs)` supplies
the state, otherwise null. `on` maps handler names to functions of
`(state, event, api)`. Returning a value replaces state before the next render.

- `api` supplies `data`, `inputs`, `lang`, `dark`, `width`, `height`, `t(text)`
  for the active language and `select(id)` for a known entity.
- Return one tree. `h(tag, attrs, ...children)` creates HTML nodes and
  `svg(tag, attrs, ...children)` creates SVG nodes. Pass null for no attributes.
  Children are trees, strings or numbers. Null children are omitted.
- HTML tags are `div span p ul ol li strong em code pre small h3 h4 br hr table
  thead tbody tr th td button`. SVG tags are `svg g path rect circle ellipse
  line polyline polygon text tspan title`. Use input declarations for controls.
- Attributes include `key`, `title`, `dir`, `lang`, `role`, `aria-label`,
  `aria-hidden`, `aria-pressed`, `tabindex` (0 or -1), `class`, `style`, `on`,
  and `data`. Use a stable `key` for focus, `disabled` on buttons and
  `colspan` or `rowspan` from 1 to 50 on table cells.
- `on` maps events to registered handler names, up to 40 characters starting
  with a letter. Use `click`, `pointerdown`, `pointermove`, `pointerup`,
  `pointerenter`, `pointerleave` or `keydown`. The event includes `name`, `type`,
  optional `data` and pointer `x` and `y` or the physical `key` code.
- Use `style` as a property map. Only the CSS and SVG allowlists in
  [protocol.js](../engine/src/shared/protocol.js) apply. Keep values simple,
  for example `display` set to `flex` and `gap` set to `8px`. No URLs, HTML
  strings or inline event code. One invalid node or attribute fails the tree.

## Budgets

| Resource | Limit |
|---|---|
| Programs | 12 files per document, each strictly below 200,000 bytes |
| Worker | 3000 ms for all registrations. 500 ms per trace, model start, tick, event or render. A timeout terminates the Worker. Two request overruns disable that file. |
| Tracer | 1 to 8 structures, 5000 frames, 200,000 JSON bytes per frame, depth 32. Overflow invalidates the run. |
| Simulation | `dt` from 0.0001 to 1 second, default 1/120. At most 8 steps per tick. Elapsed frame time is capped at 100 ms. |
| Drawing | 5000 commands, 2000 points per polygon, 20,000 points per draw, 64 nested saves, 200 characters per text command |
| Tree | 5000 elements, depth 40, 5000 text children of at most 5000 characters each |
| Attributes | 2000 characters, 20,000 for `d` or `points`, 100 per style value |
