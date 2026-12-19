vx.view({
  render(state, { h, svg, t, inputs, data, dark }) {
    const { temperature, draw } = inputs;
    const maximum = Math.max(...data.map(item => item.logit));
    const weights = data.map(item => Math.exp((item.logit - maximum) / temperature));
    const total = weights.reduce((sum, w) => sum + w, 0);
    const colors = dark ? ['#75c3ff', '#6fdfbe', '#e8b875'] : ['#1264ab', '#08795f', '#a35209'];
    const percent = p => (100 * p).toFixed(1) + '%';
    const intervals = [];
    let end = 0;
    let chosen;
    const rows = data.map((item, i) => {
      const start = end;
      end = i === data.length - 1 ? 1 : start + weights[i] / total;
      const active = start <= draw && draw < end;
      if (active) chosen = item;
      intervals.push(svg('rect', {
        x: start * 500, y: 10, width: (end - start) * 500, height: 20, fill: colors[i]
      }));
      return h('div', { key: item.word, dir: 'ltr', style: { margin: '12px 0' } },
        h('div', { style: { display: 'flex', 'justify-content': 'space-between', 'flex-wrap': 'wrap', gap: '6px' } },
          h('strong', null, (active ? '✓ ' : '') + item.word),
          h('code', null, 'z = ' + item.logit),
          h('code', null, percent(end - start)),
          h('small', null, '[' + start.toFixed(3) + ', ' + end.toFixed(3) + ')')),
        h('div', { style: { background: dark ? '#273143' : '#e4ebf1', 'border-radius': '4px' } },
          h('div', { style: { width: percent(end - start), background: colors[i], height: '16px', 'border-radius': '4px' } })));
    });
    return h('div', { style: { padding: '12px', 'max-width': '640px', margin: '0 auto' } },
      h('h3', null, t({ ar: 'احتمالات توضيحية للجزء التالي', en: 'Illustrative next-token probabilities' })),
      h('p', null, t({ ar: 'كل شريط يبيّن الاحتمال. المجال بجانبه يحدّد متى نختار الكلمة.', en: 'Each bar shows a probability. The interval beside it determines when that word wins.' })),
      ...rows,
      h('hr', null),
      h('p', { dir: 'ltr' }, h('code', null, 'T = ' + temperature.toFixed(2) + '     u = ' + draw.toFixed(2))),
      h('small', null, t({
        ar: 'صفّينا الاحتمالات جنب بعض من اليسار. الخط يبيّن وين وقعت قيمة السحب.',
        en: 'Read the intervals from left to right. The marker shows where the draw falls.'
      })),
      svg('svg', { viewBox: '-3 0 506 40', width: '100%', 'aria-hidden': true },
        ...intervals,
        svg('line', { x1: draw * 500, x2: draw * 500, y1: 2, y2: 38, stroke: dark ? '#151b25' : '#fff', 'stroke-width': 6 }),
        svg('line', { x1: draw * 500, x2: draw * 500, y1: 2, y2: 38, stroke: dark ? '#fff' : '#151b25', 'stroke-width': 3 })),
      h('p', { dir: 'ltr', role: 'status', style: { 'font-size': '22px' } }, 'The train is ', h('strong', null, chosen.word)),
      h('small', null, t({ ar: 'ثبّت قيمة السحب وغيّر الحرارة. حدود المجالات معروضة بالتقريب.', en: 'Keep the draw fixed and change temperature. Displayed bounds are rounded.' })));
  }
});
