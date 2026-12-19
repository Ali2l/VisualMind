import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from './bundle.mjs';
import { verifyVendor } from './vendor.mjs';

const registry = 'engine/src/generated/registry.js';
const sandbox = 'engine/src/sandbox/main.js';
const runtimeRoot = fileURLToPath(new URL('../../', import.meta.url));
const dagre = 'engine/vendor/dagre/dagre.min.js';
const prism = 'engine/vendor/prism/prism-custom-17.min.js';
const temml = 'engine/vendor/temml/Temml-Local.css';

function entries(dir) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [];
}

function filesWithSuffix(dir, suffix) {
  return entries(dir).filter(entry => entry.isFile() && entry.name.endsWith(suffix))
    .map(entry => entry.name).sort();
}

function version(rootDir) {
  return JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8')).version;
}

function fingerprint(data) {
  return { sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length };
}

// The architecture demo reads these five files as evidence from the installation.
const demoSources = new Set(['engine/src/main.js', 'engine/src/core/store.js', 'engine/src/ui/stage.js',
  sandbox, 'engine/src/sandbox/harden.js']);

// The Node registry imports schemas, their models and the built-in tracers.
export function runtimeFile(path) {
  if (!path.startsWith('engine/')) return true;
  if (demoSources.has(path)) return true;
  if (/^engine\/(dist|vendor)\//.test(path) || path === 'engine/template.html') return true;
  if (path === 'engine/src/version.js' || path.startsWith('engine/src/tracers/')) return true;
  if (path.startsWith('engine/src/shared/')) return !/\/(index|jsondiff|tour|unidiff)\.js$/.test(path);
  return /^engine\/src\/views\/(?:[^/]+\/schema|custom\/inputs|(?:algorithm|changes|chart|graph|sequence|timeline)\/model)\.js$/.test(path);
}

/** @param {string} rootDir */
export function computeInputsHash(rootDir, runtime = false) {
  const paths = [dagre, prism, temml, 'engine/template.html', 'package.json'];
  function collect(dir) {
    for (const entry of entries(join(rootDir, dir))) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) collect(path);
      else if (entry.isFile()) paths.push(path);
    }
  }
  collect('engine/src');
  collect('engine/styles');

  const hash = createHash('sha256');
  // A standalone page source tree may use the Worker shipped with this builder.
  if (!runtime && !existsSync(join(rootDir, sandbox))) hash.update(bundle({ entry: sandbox, rootDir: runtimeRoot }).code);
  for (const path of paths.sort()) {
    if (runtime && !runtimeFile(path)) continue;
    const data = path === 'package.json' ? Buffer.from(version(rootDir)) : readFileSync(join(rootDir, path));
    // Frame each input so adjacent paths and arbitrary file bytes cannot run together.
    hash.update(JSON.stringify([path, data.length])).update(data);
  }
  return hash.digest('hex');
}

/** @param {string} rootDir */
export function isDistFresh(rootDir) {
  const dist = join(rootDir, 'engine/dist');
  try {
    const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
    const runtime = !existsSync(join(rootDir, 'engine/styles/tokens.css'));
    const expectedHash = runtime ? manifest?.runtimeHash : manifest?.inputsHash;
    if (manifest?.version !== version(rootDir) || expectedHash !== computeInputsHash(rootDir, runtime)) return false;
    const outputs = ['vx.js', 'vx.css', 'vendor.js', 'schemas.node.mjs', 'sandbox.js'];
    return outputs.every(name => {
      const { sha256, bytes } = fingerprint(readFileSync(join(dist, name)));
      const expected = manifest.files?.[name];
      return expected?.sha256 === sha256 && expected.bytes === bytes;
    });
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return false;
    throw error;
  }
}

function generateRegistry(rootDir) {
  const imports = [];
  const nodeImports = [];
  const nodeRows = ['export const SCHEMAS = Object.create(null);'];
  const rows = [
    'export const VIEWS = Object.create(null);',
    'export const SCHEMAS = Object.create(null);',
    'export const TRACERS = Object.create(null);'
  ];
  const base = join(rootDir, 'engine/src');
  function binding(name, path) {
    const alias = `binding${imports.length}`;
    imports.push(`import { ${name} as ${alias} } from ${JSON.stringify('../' + path)};`);
    return alias;
  }
  const types = entries(join(base, 'views')).filter(entry => entry.isDirectory()).map(entry => entry.name);
  for (const type of types.sort()) {
    const dir = `views/${type}`;
    const files = filesWithSuffix(join(base, dir), '.js');
    if (!files.includes('schema.js')) continue;
    const key = JSON.stringify(type);
    const local = 'schema' + nodeImports.length;
    nodeImports.push(`import { schema as ${local} } from ${JSON.stringify('../src/' + dir + '/schema.js')};`);
    nodeRows.push(`SCHEMAS[${key}] = ${local};`);
    if (!files.includes('view.js')) continue;
    const view = binding('view', `${dir}/view.js`);
    const schema = binding('schema', `${dir}/schema.js`);
    const strings = files.includes('strings.js') ? binding('strings', `${dir}/strings.js`) : 'null';
    rows.push(`VIEWS[${key}] = { view: ${view}, schema: ${schema}, strings: ${strings} };`);
    rows.push(`SCHEMAS[${key}] = ${schema};`);
  }
  for (const name of filesWithSuffix(join(base, 'tracers'), '.js')) {
    const tracer = binding('tracer', `tracers/${name}`);
    rows.push(`TRACERS[${JSON.stringify(name.slice(0, -3))}] = ${tracer};`);
  }
  return {
    page: [...imports, ...rows].join('\n'),
    schemas: [...nodeImports, ...nodeRows].join('\n') + '\n'
  };
}

// A fresh module graph picks up changes to both the static registry and
// the individual schemas on every build, including consecutive builds.
function writeSchema(rootDir) {
  if (!existsSync(join(rootDir, 'engine/src/shared/shapes.js'))) return;
  const json = execFileSync(process.execPath, ['scripts/lib/schema-gen.mjs'], { cwd: rootDir, shell: false });
  const dir = join(rootDir, 'schemas');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'vx.schema.json'), json);
}

function temmlStyles(css) {
  // Match leaf rules, including those inside @supports. Dropping the SVG mask
  // in .tml-cancelto means \cancelto is drawn without its arrow.
  return css.replace(/\/\*[\s\S]*?\*\/|([^{};]+)\{([^{}]*)\}/g, (rule, selector, declarations) => {
    if (!selector) return rule;
    const name = selector.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (/^(?:@font-face|body)$/i.test(name) || /url\s*\(/i.test(declarations)) return '';
    return rule;
  }).replace(/[ \t]+$/gm, '').trimEnd();
}

function styles(rootDir) {
  const base = join(rootDir, 'engine/styles');
  const views = filesWithSuffix(join(base, 'views'), '.css').map(name => 'views/' + name);
  const files = ['tokens.css', 'shell.css', 'components.css', ...views]
    .filter(name => existsSync(join(base, name)))
    .map(name => 'engine/styles/' + name);
  return [...files, temml].map(file => {
    const source = readFileSync(join(rootDir, file), 'utf8');
    const css = file === temml ? temmlStyles(source) : source;
    const forbidden = /url\s*\(|@import|@font-face/i.exec(css);
    if (forbidden) throw new Error(`Cannot inline ${file}: forbidden CSS "${forbidden[0]}".`);
    return `/* ${file} */\n${css}\n`;
  }).join('\n');
}

function vendorCode(rootDir) {
  const sources = [dagre, prism].map(file => {
    const source = readFileSync(join(rootDir, file), 'utf8');
    if (/<\/script/i.test(source)) throw new Error(`Cannot inline ${file}: contains </script.`);
    return source;
  });
  const guard = 'globalThis.Prism = globalThis.Prism || {}; globalThis.Prism.manual = true;';
  return `${sources[0]}\n${guard}\n${sources[1]}\n`;
}

/** @param {string} rootDir */
export function build(rootDir) {
  const { ok, problems } = verifyVendor(rootDir);
  if (!ok) {
    const details = problems.map(({ file, reason }) => `${file}: ${reason}`);
    throw new Error(`Vendor verification failed:\n${details.join('\n')}`);
  }
  const generated = generateRegistry(rootDir);
  const virtual = { [registry]: generated.page };
  const script = entry => bundle({ entry, rootDir, virtual }).code;
  const outputs = {
    'vx.js': script('engine/src/main.js'),
    'sandbox.js': bundle({ entry: sandbox, rootDir: existsSync(join(rootDir, sandbox)) ? rootDir : runtimeRoot }).code,
    'vx.css': styles(rootDir),
    'vendor.js': vendorCode(rootDir),
    'schemas.node.mjs': generated.schemas
  };

  const dist = join(rootDir, 'engine/dist');
  const manifest = { version: version(rootDir), files: {}, inputsHash: computeInputsHash(rootDir),
    runtimeHash: computeInputsHash(rootDir, true) };
  mkdirSync(dist, { recursive: true });
  for (const [name, content] of Object.entries(outputs)) {
    const data = Buffer.from(content);
    manifest.files[name] = fingerprint(data);
    writeFileSync(join(dist, name), data);
  }
  writeSchema(rootDir);
  writeFileSync(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}
