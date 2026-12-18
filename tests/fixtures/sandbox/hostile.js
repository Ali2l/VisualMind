vx.view({
  render(state, api) {
    let blocked = 0;
    try { fetch('https://example.invalid/probe'); } catch { blocked++; }
    try { importScripts('https://example.invalid/probe.js'); } catch { blocked++; }
    try { eval('1'); } catch { blocked++; }
    if (navigator === undefined) blocked++;
    if (blocked !== 4) throw new Error('Unexpected Worker capability.');
    api.select('item');
    return api.h('div', null,
      api.h('script', null, 'alert(1)'),
      api.h('button', { onclick: 'alert(2)', title: 'javascript:alert(3)' }, 'unsafe'),
      api.h('span', { style: { background: 'url(https://example.invalid/image)' } }));
  }
});
