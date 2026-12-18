import * as C from './caps.js';
import { ID_RE } from './ids.js';

// Field order is also the print order. Strings refer to other named shapes.
/** @param {object} fields @param {string} [required] @param {object} [aliases] @returns {object} */
export function object(fields, required = '', aliases = {}) {
  return { kind: 'object', fields, required: required ? required.split(' ') : [], aliases };
}

/** @param {object|string} items @param {number} [max] @param {number} [min] @returns {object} */
export function array(items, max, min) {
  return { kind: 'array', items, max, min };
}

/** @param {string} values @returns {object} */
export function enumeration(values) {
  return { kind: 'enum', values: values.split(' ') };
}

const dict = (items, keys, max) => ({ kind: 'dict', items, keys, max });
const tuple = (...items) => ({ kind: 'tuple', items });
const union = (...items) => ({ kind: 'union', items });
const number = (min, max, integer = false) => ({ kind: 'number', min, max, integer });
const integer = (min, max) => number(min, max, true);
const string = (max, pattern, code = 'E007') => ({ kind: 'string', max, pattern, code });
const repeat = (pattern, n) => new RegExp('^' + pattern + '{1,' + n + '}$');
const outcome = enumeration('ok error warn wait retry skip info');
const lang = enumeration('ar en');
const stepKind = enumeration('request response event query store schedule render compute decision');
const format = enumeration('json text table tokens vector matrix');
const nameAliases = { label: 'name', title: 'name' };
const titleAliases = { name: 'title', label: 'title' };
const labelAliases = { name: 'label', title: 'label' };
const textAliases = { description: 'text', desc: 'text' };
const line = integer(C.FIRST_LINE);
const index = integer(C.MIN_INDEX);
const range = tuple(line, line);
const code = string(C.MAX_INLINE_CHARS, undefined, 'E006');
const options = array('Text', C.MAX_QUIZ_OPTIONS, C.MIN_QUIZ_OPTIONS);
const quiz = { q: 'Text', options, answer: index, why: 'Text' };
const blocks = array('Block', C.MAX_BLOCKS);
const height = integer(C.MIN_HEIGHT, C.MAX_HEIGHT);
const inputs = array('Input', C.MAX_INPUTS);
const values = dict('Json', 'Variable', C.MAX_INPUTS);
const vars = dict('Json', 'Variable', C.MAX_WATCH);
const key = string(C.MAX_VARIABLE, repeat('[A-Za-z0-9_.-]', C.MAX_VARIABLE));
const count = integer(C.MIN_DIFF_COUNT);
const shortText = string(C.MAX_LOG_LINE, undefined, 'E006');

export const SHAPES = {
  Document: object({
    vx: { kind: 'const', value: 1 }, meta: 'Meta',
    entities: dict('Entity', 'Id', C.MAX_ENTITIES), sources: dict('Source', 'Id', C.MAX_SOURCES),
    flows: dict('Flow', 'Id', C.MAX_FLOWS), views: array('View', C.MAX_VIEWS, C.MIN_VIEWS),
    tour: 'Tour', glossary: array('Glossary', C.MAX_GLOSSARY), legend: array('Legend', C.MAX_LEGEND),
    rendered: 'Rendered'
  }, 'vx meta views'),
  Meta: object({
    title: 'Label', subtitle: 'Label', subject: 'FileName', project: 'FileName', lang, langs: array(lang),
    modes: array(enumeration('overview deep flow architecture interactive debug compare changes teach algorithm data what-if quick')),
    complexity: enumeration('low medium high'), basis: 'Basis', summary: 'Text',
    frame: object({ what: 'Text', does: 'Text', solves: 'Text', why: 'Text', fits: 'Text' }, 'what does'),
    objectives: array('Text'), analogy: object({ text: 'Text', limits: 'Text' }, 'text limits'),
    caveats: array('Text'), consulted: array('Path')
  }, 'title'),
  Glossary: object({ id: 'Id', term: 'String', def: 'Text', aka: array('String') }, 'term def',
    { definition: 'def', description: 'def', text: 'def' }),
  Legend: object({ key: 'Id', label: 'Label', hue: enumeration('blue purple orange green red cyan gray yellow pink teal'),
    icon: 'BuiltinKind' }, 'key label hue'),
  Id: string(C.MAX_ID, ID_RE),
  ScenarioId: string(C.MAX_SCENARIO_ID, ID_RE),
  ViewId: string(C.MAX_VIEW_ID, ID_RE),
  Variable: string(C.MAX_VARIABLE, /^[A-Za-z_]\w*$/),
  StepId: string(C.MAX_ID, ID_RE),
  FileName: string(undefined, /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u, 'E058'),
  Path: string(C.MAX_PATH, undefined, 'E052'),
  String: string(), Number: number(), Boolean: { kind: 'boolean' }, Null: { kind: 'null' },
  Json: { kind: 'json' }, Expr: string(C.MAX_EXPR, undefined, 'E044'),
  Label: { kind: 'text', max: C.MAX_LABEL }, Text: { kind: 'text', max: C.MAX_TEXT },
  Basis: enumeration('illustrative code-derived runtime recorded hypothetical conceptual proposed'),
  Status: enumeration('verified inferred illustrative conceptual proposed hypothetical measured assumed unknown missing'),
  BuiltinKind: enumeration('actor ui client service process function worker model agent tool auth decision store data cache queue file event external network note concept state start end success error'),
  Kind: string(C.MAX_ID, ID_RE),
  Lang: string(C.MAX_LANG, repeat('[a-z0-9+#-]', C.MAX_LANG)),
  Ref: union('String', object({ src: 'Id', lines: union(line, range) }, 'src')),
  Refs: union('Ref', array('Ref')),
  Origin: object({ text: 'Text', refs: 'Refs', command: 'String' }, 'text'),
  Entity: object({
    name: 'Label', kind: 'Kind', icon: 'BuiltinKind', sub: 'Label', summary: 'Text', does: 'Text', why: 'Text',
    receives: union('Text', array('Text')), produces: union('Text', array('Text')), dependsOn: array('Id'),
    tags: array('String'), files: array('Path'), refs: 'Refs', status: 'Status', note: 'Text',
    details: blocks, advanced: blocks, drill: 'Id'
  }, 'name', { ...nameAliases, description: 'summary', desc: 'summary', text: 'summary' }),
  Source: object({
    path: 'Path', code, cite: 'Cite', lines: range, expect: string(C.MAX_EXPECT, undefined, 'E006'),
    optional: 'Boolean', lang: 'Lang', symbol: 'String', note: 'Text'
  }),
  Cite: object({ title: 'String', author: 'String', year: integer(C.MIN_YEAR, C.MAX_YEAR),
    url: 'External', section: 'String' }, 'title'),
  External: string(), Link: string(),
  Flow: object({
    title: 'Label', basis: 'Basis', origin: 'Origin', inputs, select: array('Rule', C.MAX_SELECT_RULES),
    watch: array('Watch', C.MAX_WATCH), scenarios: array('Scenario', C.MAX_SCENARIOS, C.MIN_SCENARIOS)
  }, 'scenarios', { params: 'inputs' }),
  Rule: object({ when: 'Expr', use: 'Id', because: 'Text' }, 'use'),
  Watch: object({ id: 'Variable', label: 'Label', init: 'Json', unit: 'String', type: 'String', at: 'Id' }, 'id'),
  Scenario: object({
    id: 'ScenarioId', title: 'Label', outcome: enumeration('success failure partial neutral'), desc: 'Text',
    basis: 'Basis', origin: 'Origin', given: values, when: 'Expr', because: 'Text',
    extends: 'Id', upto: 'Id', init: object({ set: vars, badge: dict('Label', 'Id') }),
    failure: object({ step: 'Id', state: enumeration('confirmed suspected'), cause: 'Text', affected: array('Id') }, 'state'),
    steps: array('StepOrUse', C.MAX_STEPS)
  }, 'id title steps', { ...titleAliases, description: 'desc', text: 'desc', summary: 'desc' }),
  StepOrUse: union('Step', 'Use'),
  Use: object({ use: 'Id', from: 'Id', upto: 'Id' }, 'use'),
  Step: object({
    id: 'StepId', from: 'Id', to: 'Id', at: 'Id', via: 'Id', label: 'Label', text: 'Text',
    kind: stepKind, outcome, status: 'Status', attempt: union(integer(C.MIN_ATTEMPT, C.MAX_ATTEMPT), 'String'),
    when: 'Expr', data: 'Json', in: 'Json', out: 'Json', format, marks: 'Marks', channel: key,
    against: 'Id', set: vars, unset: array('Variable'), badge: dict(union('Label', 'Null'), 'Id'),
    calc: array('Calc'), decision: 'Decision', refs: 'Refs', par: key, async: 'Boolean',
    focus: array('Id'), dur: union(number(C.MIN_DURATION, C.MAX_DURATION), 'String'), blocks, predict: 'Predict'
  }, 'label', { ...labelAliases, ...textAliases }),
  Calc: object({ label: 'Label', expr: 'Expr', show: 'String', value: 'Json', unit: 'String' }),
  Decision: object({ q: 'Label', a: 'Label', options: array('DecisionOption') }, 'q a'),
  DecisionOption: union('Label', object({ label: 'Label', to: 'Id' }, 'label')),
  Predict: object(quiz, 'q options answer'),
  Input: object({
    id: 'Variable', label: 'Label', type: enumeration('number range text toggle select list'), value: 'Json',
    min: 'Number', max: 'Number', step: { ...number(), exclusiveMin: C.MIN_STEP_EXCLUSIVE }, unit: 'String',
    options: array(object({ value: union('String', 'Number', 'Boolean'), label: 'Label' }, 'value label'),
      C.MAX_OPTIONS, C.MIN_OPTIONS),
    itemType: enumeration('number string'), maxItems: integer(C.MIN_ITEMS, C.MAX_ITEMS),
    maxLength: integer(C.MIN_INPUT_LENGTH, C.MAX_INPUT_LENGTH), validate: 'Expr', error: 'Text',
    help: 'Text', target: 'Id', apply: enumeration('live restart')
  }, 'id label type value', labelAliases),
  ViewBase: object({
    id: 'ViewId', type: 'String', title: 'Label', level: integer(C.MIN_LEVEL, C.MAX_LEVEL), intro: 'Text',
    basis: 'Basis', notes: blocks, hidden: 'Boolean', parent: 'Id'
  }, 'id type title', titleAliases),
  Tour: object({ title: 'Label', autostart: 'Boolean', stops: array('Stop', C.MAX_STOPS, C.MIN_STOPS) }, 'stops'),
  Stop: object({
    view: 'Id', title: 'Label', text: 'Text', focus: array('Id'),
    at: object({ scenario: 'Id', step: 'String', frame: union(index,
      object({ event: 'String', nth: integer(C.MIN_FRAME_NTH) }, 'event')), values }),
    play: 'Boolean', example: 'Block', predict: 'Predict'
  }, 'view title text', { ...titleAliases, ...textAliases }),

  Marks: dict(union('Mark', object({ mark: 'Mark', note: 'Text', type: 'String' }, 'mark'))),
  Mark: enumeration('added removed modified transformed rejected masked'),
  Card: object({ title: 'Label', text: 'Text', kind: 'Kind', link: 'Link', status: 'Status' }, 'title',
    { ...titleAliases, ...textAliases }),
  Hypothesis: object({ claim: 'Text', state: enumeration('confirmed suspected ruled-out untested'),
    for: array('Text'), against: array('Text'), refs: 'Refs' }, 'claim state'),
  Mml: union(object({ text: 'String' }, 'text'), object({
    tag: enumeration('math mrow mi mn mo mtext mspace mfrac msqrt mroot msup msub msubsup munder mover munderover mtable mtr mtd mstyle mpadded mphantom menclose semantics annotation'),
    attrs: object({ mathvariant: 'String', display: 'String', displaystyle: 'String', scriptlevel: 'String',
      lspace: 'String', rspace: 'String', stretchy: 'String', fence: 'String', separator: 'String',
      columnalign: 'String', class: string(undefined, /^tml-[a-zA-Z0-9_-]+(?: tml-[a-zA-Z0-9_-]+)*$/) }),
    children: array('Mml')
  }, 'tag attrs children')),
  Rendered: object({
    docId: 'String', created: 'String', generator: 'String',
    repo: object({ branch: union('String', 'Null'), commit: union('String', 'Null'), dirty: 'Boolean' }, 'branch commit dirty'),
    sources: dict('RenderedSource', 'Id', C.MAX_SOURCES), diffs: dict('RenderedDiff', 'Id'),
    missingFiles: array('Path'), redactions: array(object({ rule: 'String', count }, 'rule count')),
    code: dict('String', 'Path', C.MAX_CODE_FILES), externalLinks: 'Boolean'
  }, 'docId created generator sources'),
  RenderedSource: union(object({ origin: enumeration('missing') }, 'origin'), object({
    origin: enumeration('disk snapshot'), lines: array(object({ n: line, s: string(C.MAX_SOURCE_LINE) }, 'n s'), C.MAX_EXCERPT_LINES),
    startLine: count, endLine: count, totalLines: count, truncated: 'Boolean',
    excerptSha256: 'String', checked: 'Boolean'
  }, 'origin lines startLine endLine totalLines truncated excerptSha256 checked')),
  RenderedDiff: object({ mode: enumeration('working unstaged staged range commit'), base: 'String', head: 'String',
    scope: object({ changed: count, shown: count }, 'changed shown'), files: array('FileDiff') }, 'mode scope files'),
  FileDiff: object({ path: 'Path', oldPath: 'Path', status: enumeration('added modified deleted renamed'),
    lang: 'Lang', binary: 'Boolean', truncated: 'Boolean', stats: object({ added: count, removed: count }, 'added removed'),
    hunks: array(object({ header: 'String', lines: array(object({ t: { kind: 'enum', values: [' ', '+', '-'] },
      old: count, new: count, s: 'String' }, 't s'), C.MAX_DIFF_LINES) }, 'header lines')),
    untracked: { kind: 'const', value: true }, withheld: { kind: 'const', value: true },
    skipped: enumeration('denied E052 E056')
  }, 'path status')
};

function block(t, fields, required, aliases) {
  return object({ t: { kind: 'const', value: t }, ...fields }, required ? 't ' + required : 't', aliases);
}

export const BLOCKS = {
  h: block('h', { text: 'Label' }, 'text'),
  p: block('p', { text: 'Text' }, 'text'),
  list: block('list', { items: array('Text'), ordered: 'Boolean' }, 'items'),
  callout: block('callout', { tone: enumeration('info tip warn danger analogy model question conflict'),
    title: 'Label', text: 'Text', limits: 'Text', refs: 'Refs' }, 'tone text', textAliases),
  kv: block('kv', { rows: array(tuple('Label', 'Text'), C.MAX_TABLE_ROWS) }, 'rows'),
  table: block('table', { head: array('Label', C.MAX_TABLE_COLUMNS),
    rows: array(array('Text', C.MAX_TABLE_COLUMNS), C.MAX_TABLE_ROWS) }, 'head rows'),
  code: block('code', { ref: 'Ref', code, lang: 'Lang', highlight: array(line), title: 'Label' }, ''),
  json: block('json', { value: 'Json', title: 'Label', marks: 'Marks', format }, 'value'),
  diff: block('diff', { before: 'Json', after: 'Json', title: 'Label', marks: 'Marks', labels: tuple('Label', 'Label') }, 'before after'),
  log: block('log', { lines: array(union(shortText, object({ text: shortText, level: enumeration('info warn error debug'),
    highlight: 'Boolean' }, 'text')), C.MAX_LOG_LINES), title: 'Label', basis: 'Basis', origin: 'Origin' }, 'lines basis'),
  trace: block('trace', { error: 'String', frames: array(object({ fn: 'String', ref: 'Ref', at: 'String',
    ours: 'Boolean' }, 'fn'), C.MAX_TRACE_FRAMES), title: 'Label', basis: 'Basis', origin: 'Origin' }, 'error frames basis'),
  steps: block('steps', { title: 'Label', items: array('Text') }, 'items'),
  proscons: block('proscons', { pros: array('Text'), cons: array('Text'), title: 'Label' }, 'pros cons'),
  cards: block('cards', { items: array('Card') }, 'items'),
  hypotheses: block('hypotheses', { items: array('Hypothesis') }, 'items'),
  quiz: block('quiz', quiz, 'q options answer'),
  formula: block('formula', { tex: string(C.MAX_TEX, undefined, 'E006'), text: 'Text', mml: 'Mml' }, 'tex'),
  figure: block('figure', { view: 'Id', height }, 'view')
};

/** @param {unknown} item @param {string} key @returns {any} */
export function own(item, key) {
  return item != null && typeof key === 'string' && Object.hasOwn(item, key) ? item[key] : undefined;
}

/** @param {unknown} value @returns {boolean} */
export function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @param {unknown} value @returns {Array} */
export function list(value) {
  return Array.isArray(value) ? value : [];
}

/** @param {object|Map} schemas @param {string} type @returns {object|undefined} */
export function registered(schemas, type) {
  return schemas instanceof Map ? schemas.get(type) : own(schemas, type);
}

/** @param {object|Map} schemas @returns {string[]} */
export function typesOf(schemas) {
  return schemas instanceof Map ? [...schemas.keys()] : Object.keys(schemas ?? {});
}

/** Resolve tagged unions before traversing their fields. @param {object|string} spec
 * @param {any} value @param {object|Map} [schemas] @returns {object|string|undefined}
 */
export function describe(spec, value, schemas) {
  if (spec === 'Block') return own(BLOCKS, own(value, 't'));
  if (spec === 'View') return registered(schemas, own(value, 'type'))?.shape;
  if (spec === 'StepOrUse') return own(value, 'use') === undefined ? SHAPES.Step : SHAPES.Use;
  const shape = typeof spec === 'string' ? own(SHAPES, spec) : spec;
  if (shape?.kind !== 'union') return shape;
  if (spec === 'RenderedSource') return shape.items[own(value, 'origin') === 'missing' ? 0 : 1];
  if (spec === 'Mml') return shape.items[own(value, 'text') !== undefined ? 0 : 1];
  if (spec === 'DecisionOption') return shape.items[own(value, 'label') !== undefined ? 1 : 0];
  for (const part of shape.items) {
    const option = describe(part, value, schemas);
    const kind = option?.kind;
    if ((kind === 'text' && (record(value) || typeof value === 'string')) ||
        (kind === 'enum' && typeof value === 'string') ||
        (Array.isArray(value) && (kind === 'tuple' || kind === 'array')) ||
        (value === null ? kind === 'null' : !Array.isArray(value) && kind === typeof value)) return part;
  }
  return shape.items[0];
}
