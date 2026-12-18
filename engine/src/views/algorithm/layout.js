/** Grid slots for linked structures. Visit a node at most once even with
 * shared children or cycles. Reserve two tracks per leaf in a tree.
 * @param {object} structure */
export function slots({ type, state, items, edges }) {
  const places = new Map();
  if (type === 'graph') {
    // No highlights, distances or weights enter the layout.
    const radius = Math.ceil(items.length / 3);
    items.forEach(({ key }, i) => {
      const angle = i * Math.PI * 2 / items.length;
      const x = Math.round(radius * Math.sin(angle));
      const y = Math.round(radius * Math.cos(angle));
      places.set(key, { x: 2 * (radius + x), y: radius - y });
    });
    return places;
  }
  const children = new Map(items.map(item => [item.key, []]));
  for (const { from, to } of edges) if (children.has(to)) children.get(from).push(to);
  let x = 0;
  for (const root of [state.root ?? state.head, ...children.keys()]) {
    if (!children.has(root) || places.has(root)) continue;
    const stack = [{ key: root, y: 0 }];
    while (stack.length) {
      const { key, y, finish } = stack.pop();
      if (finish) {
        const kids = children.get(key).map(id => places.get(id)).filter(p => p.y === y + 1);
        const center = kids.length && (kids[0].x + kids.at(-1).x) / 2;
        places.get(key).x = kids.length ? Math.round(center) : x;
        if (!kids.length) x += 2;
        continue;
      }
      if (places.has(key)) continue;
      places.set(key, { x, y });
      if (type === 'list') x += 2;
      else stack.push({ key, y, finish: true });
      for (const id of children.get(key).slice().reverse()) stack.push({ key: id, y: type === 'tree' ? y + 1 : 0 });
    }
  }
  return places;
}
