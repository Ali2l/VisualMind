import { h, icon } from '../../core/dom.js';
import { renderLabel } from '../../core/rich.js';

function hue(kind) {
  switch (kind) {
    case 'actor': case 'auth': case 'ui': case 'client': return 'blue';
    case 'decision': case 'queue': case 'external': return 'orange';
    case 'store': case 'data': case 'cache': case 'file': case 'event': return 'purple';
    case 'network': case 'note': return 'gray';
    case 'concept': case 'state': return 'teal';
    case 'success': case 'start': return 'green';
    case 'end': case 'error': return 'red';
    default: return 'teal';
  }
}

// The full graph and aligned comparison panes share the same node face.
export function nodeFace(node, custom, kindName, ctx) {
  const kind = node.icon ?? custom?.icon ?? node.kind;
  const tile = h('span', { class: 'vg-icon' }, icon(kind === 'store' ? 'database' : kind));
  const copy = h('span', { class: 'vg-copy' },
    h('span', { class: 'vg-name' }, renderLabel(node.name, ctx)),
    h('span', { class: 'vg-sub' }, renderLabel(node.sub ?? kindName, ctx)));
  return { tile, copy, hue: custom?.hue ?? hue(node.kind) };
}
