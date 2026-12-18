import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

export class BundleError extends Error {
  constructor(file, line, message) {
    super(`${file}:${line}: ${message}`);
    this.name = 'BundleError';
    this.file = file;
    this.line = line;
  }
}

const identifier = /[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*/uy;
const beforeExpression = new Set([
  'return', 'throw', 'case', 'delete', 'void', 'typeof', 'in', 'instanceof',
  'of', 'yield', 'await', 'else', 'do', 'default', 'new'
]);
const control = new Set(['if', 'while', 'for', 'with', 'switch', 'catch']);

// Keep offsets into the original text. Only the module declarations need rewriting.
export function scan(source, fail) {
  let i = 0;

  function literal(quote, token) {
    const start = i++;
    let inClass = false;
    while (i < source.length) {
      const ch = source[i++];
      if (ch === '\\') {
        i++;
      } else if (quote === '`' && ch === '$' && source[i] === '{') {
        i++;
        token.substitutions ??= [];
        token.substitutions.push(region(true));
      } else if (quote === '/' && ch === '[') {
        inClass = true;
      } else if (quote === '/' && ch === ']') {
        inClass = false;
      } else if (ch === quote && !inClass) {
        if (quote === '/') while (/[a-z]/i.test(source[i] ?? '')) i++;
        return;
      }
    }
    fail(start, `Close the ${quote} literal.`);
  }

  // Recurse for template substitutions so their strings, regexes and nested
  // templates cannot end the outer template or change the module's depth.
  function region(substitution) {
    const tokens = [];
    const groups = [];
    let previous;
    let regexAllowed = true;
    while (i < source.length) {
      const start = i;
      const ch = source[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (source.startsWith('//', i)) {
        while (i < source.length && !/[\r\n]/.test(source[i])) i++;
        continue;
      }
      if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2);
        if (end === -1) fail(i, 'Close the block comment with */.');
        i = end + 2;
        continue;
      }

      const token = { start };
      identifier.lastIndex = i;
      if (ch === '"' || ch === "'" || ch === '`' || (ch === '/' && regexAllowed)) {
        literal(ch, token);
        token.string = ch === '"' || ch === "'";
        regexAllowed = false;
      } else if (identifier.test(source)) {
        i = identifier.lastIndex;
        token.word = true;
        regexAllowed = beforeExpression.has(source.slice(start, i)) && previous?.text !== '.';
      } else if (/\d/.test(ch)) {
        while (/[\w.]/.test(source[i] ?? '')) i++;
        regexAllowed = false;
      } else if ('([{'.includes(ch)) {
        i++;
        token.control = ch === '(' && control.has(previous?.text);
        token.body = ch === '{' && (previous?.text === '=>' ||
          (previous?.text === ')' && !previous.open.control));
        token.block = ch === '{' && (!previous || previous.text === ')' ||
          [';', '}', 'else', 'do', 'try', 'finally'].includes(previous.text));
        regexAllowed = true;
      } else if (')]}'.includes(ch)) {
        i++;
        if (substitution && !groups.length && ch === '}') return tokens;
        const open = groups.pop();
        if (!open || '([{'.indexOf(open.text) !== ')]}'.indexOf(ch)) {
          fail(start, `Check the opening delimiter for ${ch}.`);
        }
        token.open = open;
        open.close = tokens.length;
        regexAllowed = open.control || open.block;
      } else {
        const pair = source.slice(i, i + 2);
        const doubled = pair === '++' || pair === '--';
        i += doubled || pair === '=>' ? 2 : 1;
        regexAllowed = !doubled && ch !== '.';
      }
      token.end = i;
      token.text = source.slice(start, i);
      token.depth = groups.length;
      tokens.push(token);
      if ('([{'.includes(ch)) groups.push(token);
      previous = token;
    }
    if (groups.length) fail(groups.at(-1).start, 'Close the unmatched delimiter.');
    return tokens;
  }

  return region(false);
}

function checkExpressions(tokens, fail, insideFunction = false) {
  // A concise arrow ends at a separator or when its containing group ends.
  const scopes = [];
  for (const [index, token] of tokens.entries()) {
    const { depth, text, start } = token;
    const prev = tokens[index - 1]?.text;
    const next = tokens[index + 1];
    while (scopes.length) {
      const scope = scopes.at(-1);
      const separator = scope.concise && depth === scope.depth && (text === ';' || text === ',');
      if (depth >= scope.depth && !separator) break;
      scopes.pop();
    }
    if (token.body) scopes.push({ depth: depth + 1 });
    if (text === '=>' && next?.text !== '{') scopes.push({ depth, concise: true });
    // Substitutions contain executable expressions but never module statements.
    for (const expression of token.substitutions ?? []) {
      checkExpressions(expression, fail, insideFunction || scopes.length > 0);
    }
    if (prev === '.' || next?.text === ':') continue;
    if (next?.text === '(' && tokens[next.close + 1]?.text === '{') continue;
    if (text === 'import' && next?.text === '(') {
      fail(start, 'Replace the dynamic import with a static import at the start of the module.');
    }
    if (text === 'await' && !insideFunction && !scopes.length) {
      fail(start, 'Move top-level await into an async function.');
    }
  }
}

function parse(file, source) {
  function fail(offset, message) {
    const line = source.slice(0, offset).split('\n').length;
    throw new BundleError(file, line, message);
  }
  const tokens = scan(source, fail);
  checkExpressions(tokens, fail);
  const imports = [];
  const exports = [];
  const edits = [];
  let i = 0;
  let importsDone = false;
  let statement;

  function take(text) {
    if (tokens[i]?.text !== text) return false;
    i++;
    return true;
  }

  function requireToken(text) {
    if (!take(text)) fail(statement.start, `Use ${text} in this ${statement.text} statement.`);
  }

  function name() {
    if (tokens[i]?.text === 'default') {
      fail(statement.start, 'Replace the default binding with a named binding.');
    }
    if (!tokens[i]?.word) fail(statement.start, 'Use a plain identifier for the binding.');
    return tokens[i++].text;
  }

  function bindings() {
    const list = [];
    requireToken('{');
    while (!take('}')) {
      const local = name();
      const alias = take('as') ? name() : local;
      list.push({ local, alias });
      if (!take(',')) {
        requireToken('}');
        break;
      }
    }
    return list;
  }

  function replace(render) {
    edits.push({ start: statement.start, end: tokens[i - 1].end, render });
  }

  function readImport() {
    if (importsDone) fail(statement.start, 'Move imports before all other statements.');
    let binding;
    if (take('*')) {
      requireToken('as');
      binding = name();
    } else if (tokens[i]?.text === '{') {
      const names = bindings().map(({ local, alias }) => local === alias ? local : `${local}: ${alias}`);
      binding = `{ ${names.join(', ')} }`;
    } else if (!tokens[i]?.string) {
      fail(statement.start, 'Use a named or namespace import instead of a default import.');
    }
    if (binding) requireToken('from');
    if (!tokens[i]?.string) fail(statement.start, 'Import from a quoted relative .js path.');
    const specifier = tokens[i++].text.slice(1, -1);
    if (!/^\.\.?\//.test(specifier) || !specifier.endsWith('.js')) {
      fail(statement.start, `Use a relative path ending in .js for '${specifier}'.`);
    }
    const path = posix.join(posix.dirname(file), specifier);
    const offset = statement.start;
    imports.push({ path, error: message => fail(offset, message) });
    take(';');
    replace(id => binding ? `const ${binding} = ${id(path)};` : '');
  }

  function readExport() {
    if (tokens[i]?.text === '{') {
      exports.push(...bindings());
      if (take('from')) fail(statement.start, 'Import bindings first, then export them by name.');
      take(';');
      replace(() => '');
      return;
    }
    if (take('default') || take('*')) {
      fail(statement.start, 'Replace default or star exports with named exports.');
    }
    if (take('let') || take('var')) {
      fail(statement.start, 'Replace export let or export var with export const.');
    }
    if (take('const')) {
      if (!tokens[i]?.word) fail(statement.start, 'Export a single plain const identifier without destructuring.');
      if (tokens[i + 1]?.text !== '=') fail(statement.start, 'Initialize the exported const with =.');
      for (let j = i + 2; j < tokens.length; j++) {
        if (tokens[j].depth) continue;
        if (tokens[j].text === ';') break;
        if (tokens[j].text === ',') fail(statement.start, 'Use one export const per binding.');
      }
    } else if (take('function')) {
      take('*');
    } else if (take('async')) {
      requireToken('function');
    } else if (!take('class')) {
      fail(statement.start, 'Export a named function, class, const or list of bindings.');
    }
    const local = name();
    exports.push({ local, alias: local });
    const end = source[statement.end] === ' ' ? statement.end + 1 : statement.end;
    edits.push({ start: statement.start, end, render: () => '' });
  }

  while (i < tokens.length) {
    statement = tokens[i];
    const previous = tokens[i - 1];
    const boundary = !previous || previous.text === ';' || previous.text === '}' ||
      (previous.text !== '.' && source.slice(previous.end, statement.start).includes('\n'));
    if (!statement.depth && boundary && take('import')) {
      readImport();
    } else {
      importsDone = true;
      if (!statement.depth && boundary && take('export')) readExport();
      else i++;
    }
  }

  function render(id) {
    let body = '';
    let cursor = 0;
    for (const edit of edits) {
      body += source.slice(cursor, edit.start) + edit.render(id);
      cursor = edit.end;
    }
    body += source.slice(cursor);
    const fields = exports.map(({ local, alias }) => local === alias ? local : `[${JSON.stringify(alias)}]: ${local}`);
    const result = fields.length ? `{ ${fields.join(', ')} }` : '{}';
    return `// ${file}\nconst ${id(file)} = (function () {\n${body}\nreturn ${result};\n})();`;
  }

  return { imports, render };
}

/**
 * @param {{entry: string, rootDir: string, virtual?: Map<string, string> | Record<string, string>}} options
 * @returns {{code: string, modules: string[]}}
 */
export function bundle({ entry, rootDir, virtual = {} }) {
  const sources = new Map();
  for (const [path, source] of virtual instanceof Map ? virtual : Object.entries(virtual)) {
    sources.set(posix.normalize(path), source);
  }
  const ordered = new Map();
  const stack = [];
  let prefix = '__vx';

  function visit(file, error) {
    if (ordered.has(file)) return;
    const cycle = stack.indexOf(file);
    if (cycle !== -1) {
      const chain = [...stack.slice(cycle), file].join(' -> ');
      error(`Import cycle: ${chain}. Break the cycle by extracting shared code.`);
    }
    let source = sources.get(file);
    if (source === undefined) {
      try {
        source = readFileSync(join(rootDir, file), 'utf8');
      } catch (cause) {
        if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(cause.code)) throw cause;
        error(`Missing file ${file}. Create it or correct the module path.`);
      }
    }
    while (source.includes(prefix)) prefix += '_';
    const module = parse(file, source);
    stack.push(file);
    for (const dependency of module.imports) visit(dependency.path, dependency.error);
    stack.pop();
    ordered.set(file, module);
  }

  visit(posix.normalize(entry), message => { throw new BundleError(entry, 1, message); });
  const modules = [...ordered.keys()];
  const ids = new Map(modules.map((file, i) => [file, prefix + i]));
  const bodies = [...ordered.values()].map(module => module.render(file => ids.get(file)));
  const code = `(function () {\n'use strict';\n\n${bodies.join('\n\n')}\n})();\n`;
  return { code, modules };
}
