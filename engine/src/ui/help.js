import { h, icon } from '../core/dom.js';
import { createKeys } from '../core/keys.js';
import { strings } from './strings.js';
import { basisBadge, statusBadge } from './status.js';

// Probe physical positions through the real dispatcher, including its modifier
// and guided-mode rules. No separate key-to-command mapping lives in Help.
function bindings() {
  const rows = new Map();
  let cap;
  const handlers = Object.create(null);
  for (const action of [...Object.keys(labels), 'level', 'playPause']) {
    handlers[action] = n => {
      const name = action === 'level' ? 'level.' + n : action;
      if (!rows.has(name)) rows.set(name, []);
      rows.get(name).push(cap);
    };
  }
  const keys = createKeys(handlers, { guided: () => true });
  const positions = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter',
    'PageDown', 'PageUp', 'Home', 'End', 'Escape', 'Tab', 'Backspace', 'Delete', 'Minus', 'Equal',
    'BracketLeft', 'BracketRight', 'Slash', 'Backslash', 'Backquote', 'Quote', 'Period', 'Comma',
    'Semicolon', 'NumpadAdd', 'NumpadSubtract', 'NumpadMultiply', 'NumpadDivide',
    ...[...'0123456789'].map(n => 'Digit' + n), ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c)];
  for (const code of positions) {
    const key = keycaps[code] ?? code.replace(/^(Key|Digit)/, '');
    for (const [prefix, mod] of [['', {}], ['Shift + ', { shiftKey: true }],
      ['Ctrl + ', { ctrlKey: true }], ['Cmd + ', { metaKey: true }]]) {
      cap = prefix + key;
      keys.dispatch({ code, ...mod, preventDefault() {} });
    }
  }
  return rows;
}

const keycaps = {
  ArrowRight: '→', ArrowLeft: '←', Equal: '=', Minus: '-', Slash: '/', BracketLeft: '[', BracketRight: ']',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadEnter: 'Num Enter'
};

const labels = {
  next: 'play.next', prev: 'play.prev', restart: 'play.restart', fit: 'tool.fit', zoomIn: 'tool.zoomin',
  zoomOut: 'tool.zoomout', prevView: 'help.prevView', nextView: 'help.nextView', search: 'top.search',
  help: 'top.help', tour: 'top.tour', language: 'top.lang', theme: 'top.theme', nextStop: 'tour.next',
  prevStop: 'tour.prev', closeOverlay: 'help.close'
};

function edges(ctx) {
  const list = h('div', { class: 'vx-choices' });
  for (const kind of ['flow', 'async', 'return', 'data', 'event', 'dependency', 'contains', 'inherits',
    'implements', 'relation', 'transition', 'temporary']) {
    const head = ['inherits', 'implements'].includes(kind) ? '▷' :
      ['flow', 'data', 'transition'].includes(kind) ? '▶' : ['async', 'return', 'event', 'dependency'].includes(kind) ? '›' : '';
    list.append(h('span', { class: 'vx-chip' }, h('span', { class: 'vx-edge-key', dir: 'ltr' },
      kind === 'contains' && '◇', h('i', { dataset: { vxLineStyle: kind } }), head,
      kind === 'data' && icon('database'), kind === 'event' && 'ϟ', kind === 'temporary' && icon('unknown')),
    ctx.t(kind === 'temporary' ? 'help.temporary' : 'graph.' + kind)));
  }
  return list;
}

/** @param {object} ui */
export function help({ ctx, actions, get }) {
  const { t } = ctx;
  const table = h('dl', { class: 'vx-shortcuts' });
  for (const [command, caps] of bindings()) {
    const label = command === 'playPause' ? t('play.play') + ' / ' + t('play.pause') : t(labels[command] ?? command);
    table.append(h('dt', null, label), h('dd', { dir: 'ltr' }, ...caps.map(cap => h('kbd', null, cap))));
  }
  const badges = prefix => Object.keys(strings.en).filter(key => key.startsWith(prefix + '.')).map(key => {
    const value = key.split('.')[1];
    return prefix === 'basis' ? basisBadge(value, ctx) : statusBadge(value, ctx);
  });
  return h('section', { class: 'vx-help' }, h('h2', null, t('help.title')),
    h('label', { class: 'vx-check' }, h('input', { role: 'switch', type: 'checkbox', checked: get().keys,
      dataset: { vxAction: 'keys' }, onchange: e => actions.setKeys(e.target.checked) }), t('help.keys')),
    table, h('p', null, t('help.playback')),
    h('h3', null, t('help.status')), h('div', { class: 'vx-choices' }, ...badges('status')),
    h('h3', null, t('help.basis')), h('div', { class: 'vx-choices' }, ...badges('basis')),
    h('h3', null, t('help.edges')), edges(ctx));
}
