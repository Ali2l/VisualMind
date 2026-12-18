import { pathToFileURL } from 'node:url';
import { SHAPES, BLOCKS, registered, typesOf } from '../../engine/src/shared/shapes.js';
import { SCHEMAS } from './schemas.mjs';

function translate(shape) {
  if (typeof shape === 'string') return { $ref: '#/$defs/' + shape };
  const { kind, min, max, items } = shape;
  switch (kind) {
    case 'const': return { const: shape.value };
    case 'enum': return { enum: shape === SHAPES.Mark ? shape.values.filter(v => v !== 'masked') : shape.values };
    case 'string': return { type: 'string', maxLength: max, pattern: shape.pattern?.source };
    case 'boolean': case 'null': return { type: kind };
    case 'number': return { type: shape.integer ? 'integer' : 'number', minimum: min,
      maximum: max, exclusiveMinimum: shape.exclusiveMin };
    case 'array': return { type: 'array', items: translate(items), minItems: min, maxItems: max };
    case 'tuple': return { type: 'array', prefixItems: items.map(translate), minItems: items.length, items: false };
    case 'dict': return { type: 'object', propertyNames: shape.keys ? translate(shape.keys) : undefined,
      additionalProperties: translate(items), maxProperties: max };
    case 'union': return { anyOf: items.map(translate) };
    case 'json': return {};
    case 'text': {
      const text = { type: 'string', maxLength: max, pattern: '^[^\\u202a-\\u202e\\u2066-\\u2069]*$' };
      return { anyOf: [{ ...text, minLength: 1 }, {
        type: 'object', additionalProperties: false, properties: { ar: text, en: text },
        anyOf: ['ar', 'en'].map(k => ({ required: [k], properties: { [k]: { minLength: 1 } } }))
      }] };
    }
    case 'object': {
      const properties = Object.create(null);
      for (const [key, field] of Object.entries(shape.fields)) {
        if (key === 'rendered' || key === 'mml') continue;
        properties[key] = translate(field);
      }
      const required = [];
      const allOf = [];
      const aliases = new Map();
      for (const [alias, key] of Object.entries(shape.aliases)) {
        if (!aliases.has(key)) aliases.set(key, []);
        aliases.get(key).push(alias);
      }
      if (properties.refs) aliases.set('refs', ['ref']);
      for (const [key, names] of aliases) {
        const choices = [key, ...names];
        for (const name of names) properties[name] = properties[key];
        for (let i = 1; i < choices.length; i++) {
          for (const other of choices.slice(0, i)) allOf.push({ not: { required: [other, choices[i]] } });
        }
        if (shape.required.includes(key)) allOf.push({ anyOf: choices.map(k => ({ required: [k] })) });
      }
      for (const k of shape.required) if (!aliases.has(k)) required.push(k);
      if (shape === SHAPES.Stop) properties.seek = { type: 'string' };
      if (shape === SHAPES.Step) {
        properties.status = { anyOf: [properties.status, properties.outcome] };
        properties.kind.enum = [...properties.kind.enum, 'call', 'return', 'result', 'emit', 'error', 'wait', 'retry'];
        allOf.push({ oneOf: [
          { required: ['at'], not: { anyOf: ['from', 'to', 'data'].map(k => ({ required: [k] })) } },
          { required: ['from', 'to'], not: { anyOf: ['at', 'in', 'out'].map(k => ({ required: [k] })) } }
        ] });
      }
      if (shape === SHAPES.Source || shape === BLOCKS.code) {
        const keys = shape === SHAPES.Source ? ['path', 'code', 'cite'] : ['ref', 'code'];
        allOf.push({ oneOf: keys.map(key => ({ required: [key] })) });
        const extras = shape === SHAPES.Source ? ['lines', 'expect', 'optional'] : ['lang', 'highlight', 'title'];
        const condition = shape === SHAPES.Source ? 'path' : 'code';
        allOf.push({ if: { anyOf: extras.map(k => ({ required: [k] })) }, then: { required: [condition] } });
      }
      return { type: 'object', properties, required, additionalProperties: false,
        allOf: allOf.length ? allOf : undefined };
    }
    default: throw new Error('Unknown shape kind ' + kind);
  }
}

/** @param {object|Map} [schemas] @returns {object} */
export function generateSchema(schemas = SCHEMAS) {
  const defs = Object.create(null);
  for (const [name, shape] of Object.entries(SHAPES)) {
    if (name !== 'Document' && !['Rendered', 'RenderedSource', 'RenderedDiff', 'FileDiff', 'Mml'].includes(name)) {
      defs[name] = translate(shape);
    }
  }
  defs.Block = { anyOf: [translate('Text'), ...Object.values(BLOCKS).map(translate)] };
  const views = typesOf(schemas).sort().map(type => translate(registered(schemas, type).shape));
  defs.View = views.length ? { oneOf: views } : false;
  return { $schema: 'https://json-schema.org/draft/2020-12/schema',
    ...translate(SHAPES.Document), $defs: defs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(generateSchema(), null, 2) + '\n');
}
