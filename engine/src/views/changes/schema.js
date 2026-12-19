import { SHAPES, object, array, enumeration, list, record } from '../../shared/shapes.js';
import { MAX_GIT_PATHS, MAX_PATH } from '../../shared/caps.js';
import { schema as graph } from '../graph/schema.js';
import { filesFor, fileId } from './model.js';

const base = SHAPES.ViewBase;
const fields = graph.shape.fields;
const sides = ['before', 'after'];
const side = object({ nodes: fields.nodes, edges: fields.edges, groups: fields.groups,
  flow: fields.flow, scenario: 'Id' });
const git = object({ root: 'Path', mode: SHAPES.RenderedDiff.fields.mode,
  base: 'String', head: 'String', mergeBase: 'Boolean', paths: array('String', MAX_GIT_PATHS),
  pr: object({ number: { kind: 'number', min: 1, integer: true }, title: 'String', url: 'External' }) });
// The shared FileDiff also describes resolved Git files. Those flags are never author fields.
const file = SHAPES.FileDiff.fields;
const authored = object({ path: file.path, oldPath: file.oldPath, status: file.status, lang: file.lang,
  binary: file.binary, truncated: file.truncated, stats: file.stats, hunks: file.hunks }, 'path status');
const shape = object({ ...base.fields, type: { kind: 'const', value: 'changes' },
  summary: 'Text', why: 'Text', git, files: array(authored),
  labels: object({ before: 'Label', after: 'Label' }, 'before after'),
  before: side, after: side, modified: array('Id'), layout: fields.layout,
  behavior: array(object({ topic: 'Label', before: 'Text', after: 'Text', status: 'Status' }, 'topic before after')),
  impacts: array(object({ entity: 'Id', text: 'Text', risk: enumeration('low medium high'), status: 'Status' }, 'text')),
  regressions: array('Text'), verify: array('Text')
}, 'id type title', base.aliases);

function normalize(view, ctx) {
  if (view.level === undefined) view.level = 5;
  if (record(view.git) && view.git.mode === undefined) view.git.mode = 'working';
  for (const name of sides) {
    const part = view[name];
    if (!record(part)) continue;
    if (record(part.flow)) part.flow = ctx.addFlow(view.id + '.' + name, part.flow);
    // Reuse graph defaults without adding graph-only fields to a Side.
    const proxy = { ...part, id: view.id, basis: view.basis, layout: view.layout };
    graph.normalize(proxy, ctx);
    part.nodes = proxy.nodes;
    if (proxy.edges !== undefined) part.edges = proxy.edges;
    if (view.layout === undefined) view.layout = proxy.layout;
  }
}

function validPath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= MAX_PATH &&
    !/^[/~]|[\\:\0]/.test(path) && !path.split('/').includes('..');
}

function validateGit(git, report) {
  if (git.root !== undefined && !validPath(git.root)) report('E054', 'git.root', git.root);
  if (git.mode === 'range' && git.base === undefined) report('E064', 'git.base', 'Missing range base');
  if (git.mergeBase !== undefined && (git.mode !== 'range' || !git.head)) report('E064', 'git.mergeBase', git.mergeBase);
  for (const key of ['base', 'head']) {
    const rev = git[key];
    if (rev === undefined) continue;
    if (typeof rev !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/@^~-]{0,199}$/.test(rev) || rev.includes('..')) {
      report('E064', 'git.' + key, rev);
    }
  }
  if (list(git.paths).length > MAX_GIT_PATHS) report('E064', 'git.paths', git.paths.length);
  else list(git.paths).forEach((path, i) => {
    if (!validPath(path) || path.startsWith('-')) report('E064', 'git.paths[' + i + ']', path);
  });
}

function validate(view, ctx) {
  if (!view.git && !view.files && !(view.before && view.after)) ctx.report('E061', '', view.id);
  if (record(view.git)) validateGit(view.git, ctx.report);
  const nodes = new Set();
  for (const name of sides) {
    const part = view[name];
    if (!record(part)) continue;
    graph.validate({ ...part, id: view.id, level: view.level, layout: view.layout }, {
      ...ctx, report: (code, path, ...args) => ctx.report(code, path.startsWith('layout.') ? path : name + '.' + path, ...args)
    });
    for (const n of list(part.nodes)) nodes.add(n?.id);
  }
  list(view.modified).forEach((id, i) => {
    if (!nodes.has(id)) ctx.report('E034', 'modified[' + i + ']', id);
  });
  list(view.impacts).forEach((item, i) => {
    if (item?.entity !== undefined && !nodes.has(item.entity)) ctx.report('E034', 'impacts[' + i + '].entity', item.entity);
  });
}

export const schema = {
  type: 'changes', modes: ['changes'], figure: true, shape, normalize, validate,
  refs(view) {
    return sides.flatMap(name => record(view[name]) ? graph.refs(view[name]).map(ref => ({
      ...ref, path: name + '.' + ref.path, flowId: view[name].flow
    })) : []);
  },
  addressables(view, ctx) {
    const elements = new Map();
    for (const name of sides) {
      if (!record(view[name])) continue;
      for (const el of graph.addressables(view[name], ctx)) elements.set(el.type + ':' + el.id, el);
    }
    filesFor(view, ctx.doc.rendered).forEach((file, i) => {
      elements.set('file:' + i, { type: 'file', id: fileId(i), label: file?.path });
    });
    return [...elements.values()];
  },
  cursors(view) {
    return sides.filter(name => typeof view[name]?.flow === 'string').map(name => ({
      key: view.id + '#' + name, flowId: view[name].flow, scenario: view[name].scenario
    }));
  },
  endpoint(view, id, ctx, collapsed) {
    for (const name of sides) {
      if (!record(view[name])) continue;
      const result = graph.endpoint(view[name], id, ctx, collapsed);
      if (result.how !== 'off') return result;
    }
    return { how: 'off', id: null };
  }
};
