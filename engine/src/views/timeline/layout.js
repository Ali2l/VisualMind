/** Place true-duration bars and give short bars their own label space.
 * @param {object} model @param {number} viewport
 */
export function timelineLayout(model, viewport) {
  const { events, items, lanes, moments } = model;
  const ordinal = events && !items.every(item => typeof item.start === 'number');
  const min = ordinal ? 0 : Math.min(...items.map(item => item.start));
  const max = ordinal ? Math.max(0, items.length - 1) : Math.max(...items.map(item => item.end));
  const gutter = events ? 16 : Math.max(96, Math.min(148, Math.floor(viewport * .2)));
  const label = Math.max(128, Math.min(212, Math.floor(viewport * .22)));
  const width = Math.max(240, viewport - gutter - label - 16, events ? (items.length - 1) * (label + 16) : 0);
  const scale = Math.max(1, Math.abs(min), Math.abs(max));
  const x = t => min === max ? 0 : width * ((t / scale - min / scale) / (max / scale - min / scale));
  const positions = moments.map((time, index) => x(ordinal ? index : time));
  const boxes = items.map(item => {
    const left = x(ordinal ? item.index : item.start);
    const bar = Math.max(8, x(ordinal ? item.index : item.end) - left);
    return { left, bar, width: Math.max(bar, label), index: item.index };
  });
  const tracks = [];
  for (const lane of lanes) {
    const sorted = boxes.filter(box => items[box.index].lane === lane.id).sort((a, b) => a.left - b.left);
    const ends = [];
    const first = tracks.length;
    for (const box of sorted) {
      let row = ends.findIndex(right => right + 16 <= box.left);
      if (row < 0) row = ends.length;
      ends[row] = box.left + box.width;
      box.row = first + row;
      if (!tracks[box.row]) tracks.push({ lane, boxes: [] });
      tracks[box.row].boxes.push(box);
    }
    if (!sorted.length) tracks.push({ lane, boxes: [] });
    tracks[first].span = Math.max(1, ends.length);
  }
  const ticks = [];
  if (!ordinal) {
    const count = min === max ? 0 : Math.floor(width / 120);
    for (let i = 0; i <= count; i++) {
      const t = count ? i / count : 0;
      const value = min * (1 - t) + max * t;
      ticks.push({ left: width * t, label: String(Number(value.toPrecision(6))) });
    }
  }
  return { tracks, boxes, ticks, positions, width, gutter, total: gutter + width + label + 16 };
}

/** @param {number[]} positions @param {number} x */
export function nearestMoment(positions, x) {
  return positions.reduce((best, value, i) =>
    Math.abs(value - x) < Math.abs(positions[best] - x) ? i : best, 0);
}

/** Route in the gaps above the rows and inside the lane gutter.
 * @param {object} model @param {object} layout @param {number[]} top
 */
export function dependencyRoutes(model, layout, top) {
  return model.dependencies.map(({ from, to }) => {
    const a = layout.boxes[from], b = layout.boxes[to];
    const x1 = a.left + a.bar, x2 = b.left + 4;
    const y1 = top[from], y2 = top[to];
    const points = [[x1, y1], [x1, y1 - 10]];
    if (y1 !== y2) points.push([-8, y1 - 10], [-8, y2 - 10]);
    points.push([x2, y2 - 10], [x2, y2]);
    return { from, to, points };
  });
}
