import { MAX_GROUP_DEPTH, MAX_JSON_DEPTH } from './caps.js';
import { detached, ORIGIN, viewInfo } from './normalize.js';
import { SHAPES, describe, list, own, record } from './shapes.js';
import { resolve } from './flow.js';
import { effectiveBasis, evidenceCounts } from './evidence.js';
import { pickText } from './text.js';

const string = v => typeof v === 'string' ? v : '';
const entries = v => record(v) ? Object.entries(v) : [];

function referenceCount(doc) {
  // Follow only typed fields. An arbitrary payload or an id named "refs"
  // must never be interpreted as a reference.
  function count(value, spec, depth) {
    if (value == null || spec === 'Json' || depth > MAX_JSON_DEPTH) return 0;
    if (spec === 'Ref') return 1;
    const shape = spec === 'View' ? value[ORIGIN]?.schema?.shape : describe(spec, value);
    if (typeof shape === 'string') return count(value, shape, depth);
    if (shape?.kind === 'dict' || shape?.kind === 'array') {
      let total = 0;
      for (const item of Object.values(value)) total += count(item, shape.items, depth + 1);
      return total;
    }
    if (shape?.kind !== 'object' || !record(value)) return 0;
    let total = 0;
    for (const key of Object.keys(value)) {
      if (Object.hasOwn(shape.fields, key)) total += count(value[key], shape.fields[key], depth + 1);
    }
    return total;
  }
  return count(doc, 'Document', 0);
}

function tree(doc, view, tx, lines) {
  const groups = list(view.groups).filter(record);
  const nodes = list(view.nodes).map(v => typeof v === 'string' ? { id: v } : v).filter(record);
  const member = new Map();
  for (const group of groups) for (const id of list(group.nodes)) member.set(id, group.id);
  function print(parent, depth) {
    if (depth > MAX_GROUP_DEPTH + 1) return;
    const indent = '  '.repeat(depth);
    for (const group of groups) {
      if (!group.id || group.parent !== parent) continue;
      lines.push(indent + tx(group.label));
      print(group.id, depth + 1);
    }
    for (const item of nodes) {
      if ((item.group ?? member.get(item.id)) !== parent) continue;
      const entity = own(doc.entities, item.id);
      const name = tx(item.name ?? entity?.name ?? item.id);
      const kind = string(item.kind ?? entity?.kind);
      const status = string(item.status ?? entity?.status);
      lines.push(indent + name + ' [' + kind + ']' + (status ? ' (' + status + ')' : ''));
    }
  }
  print(undefined, 1);
  for (const edge of list(view.edges)) {
    if (record(edge)) lines.push(`  ${string(edge.from)} -> ${string(edge.to)}: ${tx(edge.label)}`);
  }
}

function suffix(n) {
  let out = '';
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(97 + (n - 1) % 26) + out;
  return out;
}

/** @param {object} doc @param {{view?:string,lang?:string}} [options] @returns {string} */
export function outline(doc, options = {}) {
  doc = detached(doc);
  if (!record(doc)) return '';
  const lang = own(options, 'lang') ?? doc.meta?.lang;
  const filter = own(options, 'view');
  const tx = value => pickText(value, lang).s.replace(/[\r\n]+/g, ' ');
  const counts = evidenceCounts(doc);
  const statuses = SHAPES.Status.values.filter(k => counts[k]).map(k => k + ' ' + counts[k]);
  const lines = [tx(doc.meta?.title), `entities: ${entries(doc.entities).length}   status: ${statuses.join(', ')}`];
  const selected = list(doc.views).filter(v => record(v) && (filter === undefined || filter === v.id));
  const bound = new Set();
  for (const v of selected) {
    for (const id of viewInfo(doc, v).flows) bound.add(id);
    lines.push(`view ${string(v.id)} (${string(v.type)}): ${tx(v.title)}`);
    tree(doc, v, tx, lines);
  }
  for (const [id, flow] of entries(doc.flows)) {
    if (filter !== undefined && !bound.has(id)) continue;
    for (const scenario of list(flow?.scenarios)) {
      if (!record(scenario)) continue;
      const { steps, beats } = resolve(flow, scenario.id, scenario.given);
      lines.push(`flow ${id} / scenario ${string(scenario.id)} (${string(scenario.outcome)}): ${steps.length} steps`);
      for (const [n, beat] of beats.entries()) {
        for (const [i, index] of beat.entries()) {
          const step = steps[index];
          const num = String(n + 1) + (beat.length > 1 ? suffix(i) : '');
          const where = step.at ? 'at ' + step.at : step.from + ' -> ' + step.to;
          const outcome = string(step.outcome);
          const mark = outcome && outcome !== 'ok' ? ' [' + outcome + ']' : '';
          lines.push(`   ${num}. ${where}: ${tx(step.label)}${mark}`);
        }
      }
    }
  }
  const basis = effectiveBasis(doc, { view: filter === undefined ? undefined : selected[0] });
  lines.push(`evidence: sources ${entries(doc.sources).length}, references ${referenceCount(doc)}, basis ${string(basis) || 'none'}`);
  return lines.join('\n');
}
