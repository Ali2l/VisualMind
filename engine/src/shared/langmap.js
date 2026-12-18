// Keys include the leading dot. An absent extension defaults to "text".
// A null grammar means plain text, as does an unknown language.
export const LANG_BY_EXT = new Map();
export const GRAMMAR_BY_LANG = new Map();

function language(lang, extensions, aliases = [], grammar = lang) {
  for (const ext of extensions) LANG_BY_EXT.set('.' + ext, lang);
  GRAMMAR_BY_LANG.set(lang, grammar);
  for (const alias of aliases) GRAMMAR_BY_LANG.set(alias, grammar);
}

language('markup', ['html', 'htm', 'xml', 'svg'], ['html', 'xml', 'svg']);
language('css', ['css']);
language('javascript', ['js', 'mjs', 'cjs', 'jsx'], ['js', 'jsx', 'mjs', 'cjs']);
language('typescript', ['ts', 'tsx', 'mts', 'cts'], ['ts', 'tsx']);
language('python', ['py'], ['py']);
language('bash', ['sh', 'bash', 'zsh'], ['sh', 'shell', 'zsh']);
language('json', ['json']);
language('sql', ['sql']);
language('go', ['go']);
language('rust', ['rs'], ['rs']);
language('java', ['java']);
language('c', ['c', 'h']);
language('cpp', ['cpp', 'cc', 'cxx', 'hpp', 'hh'], ['c++']);
language('yaml', ['yaml', 'yml'], ['yml']);
language('markdown', ['md'], ['md']);
language('diff', ['diff', 'patch'], ['patch']);
language('dart', ['dart'], [], 'clike');
language('kotlin', ['kt', 'kts'], ['kt'], 'clike');
language('swift', ['swift'], [], 'clike');
language('csharp', ['cs'], ['cs', 'c#'], 'clike');
language('php', ['php'], [], 'clike');
language('ruby', ['rb'], ['rb'], 'clike');
language('clike', []);
language('pseudo', []);
language('text', ['txt'], ['plain', 'txt'], null);
