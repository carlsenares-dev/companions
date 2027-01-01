#!/usr/bin/env node
// Every English text the menu and the companions show, each with its key, collected from where it
// lives: the menu's own (ui/strings.js); the companions' names, descriptions and own skins (their
// design.json); the catalog's actions, the labels of the abilities they use and of those a companion
// made in the editor can have (engine/made-moves.js), those of each move of an attack, the shared skins, outfits, parachute patterns,
// behavior levels and sizes (the keys ui/content.js lists); the things that are there to put into an animation
// (maker/objects.json) and their groups; and what companions say
// (engine/speech.js: the words in say() and speak() calls, in saying() and spoken(), and the desktop
// app's bubbles). It writes them as i18n/source/en.json, the English the translators work from, in
// the menu's order and then companion by companion (so each text stands near what it belongs to),
// and checks each language's table, i18n/<code>.json, against it.
//
//   node tools/strings.mjs                 writes i18n/source/en.json, says where each language is
//   node tools/strings.mjs --check         fails when en.json is out of date or a table has a problem
//   node tools/strings.mjs --todo <code>   what <code> still has to do, as JSON: missing (key: English),
//                                          changed (key: the English it was made from, the English
//                                          now, the translation), unsigned and gone
//   node tools/strings.mjs --sign <code> [key ...]
//                                          records that <code>'s translations (or just these keys)
//                                          follow today's English, and puts its table in en.json's order
//
// A table's problems: a key it lacks; a key that no longer exists; a translation whose English
// changed since it was made, or that was never signed (i18n/source/<code>.json keeps the English
// each translation was made from, written by --sign; pages never load it); a text that isn't one
// (empty, spaces at its ends, not a string); a counted text without its language's plural forms; a
// {name} the English has and the translation lacks, or the other way round; words in a bubble the
// pixel font can't write. Bubbles stay English in languages the font can't write (SPOKEN in
// engine/i18n.js): those tables have no say.* keys at all.
//
// New companions need nothing: their texts come from their design.json and their abilities once
// they're in companions/index.json. Plain Node 22+, no dependencies, no browser.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'i18n/source');
const ENGLISH = path.join(SOURCE, 'en.json');
const rel = file => path.relative(ROOT, file).split(path.sep).join('/');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};

// The desktop app's own bubbles: texts in its Rust code that its overlay says (desktop/app/overlay.js).
const HOST_SAYS = [
  ['desktop/src-tauri/src/panel.rs', 'CLICK_HINT'],
  ['desktop/src-tauri/src/panel.rs', 'FLASHING_NOTICE'],
  ['desktop/src-tauri/src/tray.rs', 'HINT'],
  ['desktop/src-tauri/src/macos/accessibility.rs', 'OFFER'],
  ['desktop/src-tauri/src/macos/accessibility.rs', 'AGAIN'],
];
// Where companions' words are looked for (their say() and speak() calls, saying() and spoken()).
const CODE = ['engine', 'runtime', 'ui', 'web', 'desktop/app', 'preview'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'demo', 'gallery']);

// ---------- the engine's modules, without a browser ----------
// They draw on canvases made at import time; a stand-in that does nothing is enough to read them.
const noCanvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {} }) });
globalThis.document ??= { createElement: noCanvas };
globalThis.window ??= { devicePixelRatio: 1 };
const engine = async file => import(pathToFileURL(path.join(ROOT, file)).href);

// ---------- reading code: string literals and calls ----------
// A small tokenizer, enough to find calls and the strings in their arguments: identifiers,
// punctuation, strings (decoded), template literals (whether they have ${...}) and regexes.
function decode(raw) {
  return raw.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|\r?\n|.)/g, (m, e) => {
    if (e[0] === 'u') return String.fromCodePoint(parseInt(e[1] === '{' ? e.slice(2, -1) : e.slice(1), 16));
    if (e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
    if (e === '\n' || e === '\r\n') return '';
    return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[e] ?? e;
  });
}
const PUNCT = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.',
  '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'];
const KEYWORDS_BEFORE_REGEX = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await']);
function tokenize(src) {
  const tokens = [];
  const regexMayStart = () => {
    const t = tokens.at(-1);
    if (!t) return true;
    if (t.type === 'punct') return !/^[)\]}]$/.test(t.value);
    return t.type === 'id' && KEYWORDS_BEFORE_REGEX.has(t.value);
  };
  // Skips a template literal from its opening backtick; returns its end and whether it has ${...}.
  const template = i => {
    let j = i + 1, expr = false, raw = '';
    while (j < src.length && src[j] !== '`') {
      if (src[j] === '\\') { raw += src.slice(j, j + 2); j += 2; continue; }
      if (src[j] === '$' && src[j + 1] === '{') {
        expr = true;
        let depth = 1;
        j += 2;
        while (j < src.length && depth) {
          const c = src[j];
          if (c === '`') { j = template(j).end; continue; }
          if (c === '"' || c === "'") { j = quoted(j).end; continue; }
          if (c === '{') depth++;
          if (c === '}') depth--;
          j++;
        }
        continue;
      }
      raw += src[j++];
    }
    return { end: j + 1, expr, raw };
  };
  const quoted = i => {
    const q = src[i];
    let j = i + 1;
    while (j < src.length && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
    return { end: j + 1, raw: src.slice(i + 1, j) };
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '"' || c === "'") {
      const q = quoted(i);
      tokens.push({ type: 'str', value: decode(q.raw), start: i });
      i = q.end;
      continue;
    }
    if (c === '`') {
      const t = template(i);
      tokens.push({ type: 'tmpl', value: decode(t.raw), expr: t.expr, start: i });
      i = t.end;
      continue;
    }
    if (c === '/' && regexMayStart()) {
      let j = i + 1, inClass = false;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) { j++; break; }
        j++;
      }
      while (/[a-z]/i.test(src[j] || '')) j++;
      tokens.push({ type: 'regex', start: i });
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (/[\w$]/.test(src[j] || '')) j++;
      tokens.push({ type: 'id', value: src.slice(i, j), start: i });
      i = j;
      continue;
    }
    if (/\d/.test(c)) {
      let j = i + 1;
      while (/[\w.]/.test(src[j] || '')) j++;
      tokens.push({ type: 'num', start: i });
      i = j;
      continue;
    }
    const op = PUNCT.find(p => src.startsWith(p, i)) || c;
    tokens.push({ type: 'punct', value: op, start: i });
    i += op.length;
  }
  return tokens;
}
const OPEN = new Set(['(', '[', '{']), CLOSE = new Set([')', ']', '}']);
// The arguments of the call whose '(' is tokens[open]: an array of token arrays.
function argsOf(tokens, open) {
  const args = [[]];
  let depth = 0;
  for (let k = open + 1; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.type === 'punct' && OPEN.has(t.value)) depth++;
    if (t.type === 'punct' && CLOSE.has(t.value)) {
      if (depth === 0) return args;
      depth--;
    }
    if (depth === 0 && t.type === 'punct' && t.value === ',') args.push([]);
    else args.at(-1).push(t);
  }
  return args;
}
const COMPARE = new Set(['===', '!==', '==', '!=']);
// The words in an argument: its strings, except those compared with something (a === 'santa' ?
// ... : ...) or used as an index. A template with ${...} is put together in code: an error.
function wordsIn(arg, problem) {
  const words = [];
  arg.forEach((t, k) => {
    if (t.type !== 'str' && t.type !== 'tmpl') return;
    const before = arg[k - 1], after = arg[k + 1];
    if ([before, after].some(n => n?.type === 'punct' && COMPARE.has(n.value))) return;
    if (before?.value === '[' && after?.value === ']') return;
    if (t.type === 'tmpl' && t.expr) { problem(t, 'a text put together in code can\'t be translated: write it out, with {name} and vars'); return; }
    words.push(t);
  });
  return words;
}

// ---------- what companions say ----------
function codeFiles() {
  const out = [];
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name)); continue; }
      if (/\.m?js$/.test(e.name)) out.push(path.join(dir, e.name));
    }
  };
  for (const dir of CODE) if (fs.existsSync(path.join(ROOT, dir))) walk(path.join(ROOT, dir));
  return out.sort();
}
const lineOf = (src, at) => src.slice(0, at).split('\n').length;

// Every text said, in the order found: [{ text, file, line }], and problems: [message].
function collectSpeech() {
  const said = [], problems = [];
  for (const file of codeFiles()) {
    if (rel(file) === 'engine/speech.js') continue;               // where they're defined
    const src = fs.readFileSync(file, 'utf8');
    if (!/speech\.js['"]/.test(src)) continue;
    // What this file imports from speech.js, by its local name.
    const local = new Map();
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*speech\.js['"]/g)) {
      for (const part of m[1].split(',')) {
        const [name, as] = part.trim().split(/\s+as\s+/);
        if (name) local.set((as || name).trim(), name.trim());
      }
    }
    if (!local.size) continue;
    const tokens = tokenize(src);
    const where = t => `${rel(file)}:${lineOf(src, t.start)}`;
    const problem = (t, why) => problems.push(`${where(t)}: ${why}`);
    const add = t => said.push({ text: t.value, file: rel(file), line: lineOf(src, t.start) });
    tokens.forEach((t, k) => {
      const fn = t.type === 'id' && local.get(t.value);
      if (!fn || tokens[k + 1]?.value !== '(') return;
      const prev = tokens[k - 1];
      if (prev && (prev.value === '.' || prev.value === 'function' || prev.value === '?.')) return;
      const args = argsOf(tokens, k + 1);
      if (fn === 'saying' || fn === 'spoken') {
        const [arg] = args;
        if (arg.length !== 1 || !['str', 'tmpl'].includes(arg[0].type) || arg[0].expr) {
          if (fn === 'saying' || arg.some(a => a.type === 'str' || a.type === 'tmpl')) problem(t, `${fn}() takes the words written out ('...')`);
          return;
        }
        add(arg[0]);
        return;
      }
      if (!['say', 'speak', 'bubbleOf'].includes(fn)) return;
      for (const w of wordsIn(args[1] || [], problem)) add(w);
      // Its choices: { options: ['Yes', 'No'] } (say's fourth argument, speak's third).
      const opts = args[fn === 'say' ? 3 : 2] || [];
      opts.forEach((o, j) => {
        if (o.type !== 'id' || o.value !== 'options' || opts[j + 1]?.value !== ':' || opts[j + 2]?.value !== '[') return;
        let depth = 0;
        for (let m = j + 2; m < opts.length; m++) {
          if (OPEN.has(opts[m].value)) depth++;
          if (CLOSE.has(opts[m].value) && --depth === 0) break;
          if (opts[m].type === 'str' || (opts[m].type === 'tmpl' && !opts[m].expr)) add(opts[m]);
        }
      });
    });
  }
  // The desktop app's bubbles.
  for (const [file, name] of HOST_SAYS) {
    const src = fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), 'utf8') : '';
    const found = [...src.matchAll(new RegExp(String.raw`const ${name}: &str = "((?:[^"\\]|\\.)*)";`, 'g'))];
    if (!found.length) problems.push(`${file}: no const ${name} with a text the app says (tools/strings.mjs, HOST_SAYS)`);
    for (const m of found) said.push({ text: decode(m[1]), file, line: lineOf(src, m.index), host: true });
  }
  for (const s of said) {
    if (!s.text.trim()) problems.push(`${s.file}:${s.line}: an empty text to say`);
  }
  return { said, problems };
}

// ---------- everything ----------
// The English texts by key, in order, each with where it belongs: { key: { text, part } }, part
// being 'menu', 'shared' or a companion's id (the first one it belongs to). And the problems found.
export async function collect() {
  const problems = [];
  const entries = new Map();
  const put = (key, text, part, extra = {}) => {
    if (entries.has(key)) {
      const had = entries.get(key);
      if (JSON.stringify(had.text) !== JSON.stringify(text)) problems.push(`${key}: two different English texts ("${had.text}" and "${text}")`);
      return;
    }
    if (text === undefined || text === null || text === '') { problems.push(`${key}: no English text`); return; }
    entries.set(key, { text, part, ...extra });
  };

  const { STRINGS } = await engine('ui/strings.js');
  const content = await engine('ui/content.js');
  const { ACTIONS, hasSwitch } = await engine('engine/catalog.js');
  const { SKINS, skinsFor, lookFor } = await engine('engine/skins.js');
  const { OUTFITS } = await engine('engine/outfits.js');
  const { CHUTE_PATTERNS } = await engine('engine/props.js');
  const { SIZES } = await engine('engine/companion.js');
  const { OWN_LEVELS } = await engine('engine/activity.js');
  const { loadAbilities, ability, abilityNames } = await engine('engine/abilities.js');
  const { PLANS } = await engine('engine/plans.js');
  const { MADE_MOVES } = await engine('engine/made-moves.js');

  // The menu, in ui/strings.js's order.
  for (const [key, text] of Object.entries(STRINGS)) put(`menu.${key}`, text, 'menu');

  // The companions in the menu (companions/index.json), their designs and abilities.
  const ids = readJson(path.join(ROOT, 'companions/index.json'));
  const designs = {};
  for (const id of ids) designs[id] = readJson(path.join(ROOT, 'companions', id, 'design.json'));
  const plans = Object.values(PLANS).map(plan => plan.adds);
  // The moves a companion made in the editor can have: all of them, whoever has them today.
  // (The engine's own styles aren't abilities: they have their words in ui/content.js.)
  const STYLES = { walk: content.WALKS, attack: content.ATTACKS, sleep: content.SLEEPS };
  const made = Object.keys(MADE_MOVES).filter(id => MADE_MOVES[id].as.some(list => !Object.hasOwn(STYLES[list] || {}, id)));
  await loadAbilities({ ...designs, ...plans, made: { moves: { idle: made } } });

  // What every companion shares.
  const groups = [...new Set([...content.GROUP_ORDER, ...ids.map(id => designs[id].group || 'Others')])];
  for (const group of groups) put(`group.${group}`, content.groupInEnglish(group), 'shared');
  for (const [key, { label }] of Object.entries(OWN_LEVELS)) put(`level.${key}`, label, 'shared');
  for (const step of Object.keys(SIZES).map(Number).sort((a, b) => a - b)) put(`size.${step}`, SIZES[step], 'shared');
  for (const [key, { label }] of Object.entries(SKINS)) put(`skin.${key}`, label, 'shared');
  for (const [key, label] of Object.entries(OUTFITS.head)) put(`hat.${key}`, label, 'shared');
  for (const [key, label] of Object.entries(OUTFITS.body)) put(`clothes.${key}`, label, 'shared');
  for (const [key, label] of Object.entries(CHUTE_PATTERNS)) put(`pattern.${key}`, label, 'shared');
  const objects = readJson(path.join(ROOT, 'maker/objects.json'));
  for (const { group } of objects) put(`objectGroup.${group}`, group, 'shared');
  for (const { id, object } of objects) put(`object.${id}`, object.name, 'shared');
  for (const a of ACTIONS) if (hasSwitch(a.id)) put(`action.${a.id}`, a.label, 'shared');
  for (const [kind, styles] of Object.entries(STYLES)) {
    for (const [key, label] of Object.entries(styles)) put(`style.${kind}.${key}`, label, 'shared');
  }

  // What companions say, and whose it is: a file belongs to the companions whose abilities are it
  // or import it (engine/abilities/ only; the engine's own files are everyone's).
  const speech = collectSpeech();
  problems.push(...speech.problems);
  const ABILITIES = path.join(ROOT, 'engine/abilities');
  const closure = (names) => {
    const seen = new Set();
    const visit = file => {
      if (seen.has(file) || !fs.existsSync(path.join(ROOT, file))) return;
      seen.add(file);
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
      for (const m of src.matchAll(/from\s+['"]\.\/([\w-]+\.js)['"]/g)) visit(`engine/abilities/${m[1]}`);
    };
    for (const name of names) visit(rel(path.join(ABILITIES, name + '.js')));
    return seen;
  };
  const owner = new Map();
  for (const id of ids) for (const file of closure(abilityNames(designs[id]))) if (!owner.has(file)) owner.set(file, id);

  // The moves an attack is made of: each is a switch of its own.
  const putMoves = (name, part) => { for (const { id, label, move } of ability(name)?.moves ?? []) put(`attack.${name}.${id}`, label ?? move.label, part); };

  // Each companion: its name, what it is, its description, own skins, its abilities' labels and what it says.
  for (const id of ids) {
    const d = designs[id];
    put(`companion.${id}.name`, d.name, id);
    if (d.kind) put(`companion.${id}.kind`, d.kind, id);
    put(`companion.${id}.about`, d.about, id);
    for (const [key, label] of Object.entries(d.clothes || {})) put(`clothes.${key}`, label, id);
    for (const key of skinsFor(d).filter(k => !SKINS[k])) put(`skin.${id}.${key}`, lookFor(d, key).label, id);
    for (const name of abilityNames(d)) {
      const label = ability(name)?.label;
      if (label) put(`ability.${name}`, label, id);
      else if (!entries.has(`ability.${name}`)) problems.push(`engine/abilities/${name}.js: no label (the menu would show "${name}")`);
      putMoves(name, id);
    }
    for (const s of speech.said.filter(s => owner.get(s.file) === id)) put(`say.${s.text}`, s.text, id);
  }
  // What the plans add (engine/plans.js), for every companion made from one: clothes, blocks, moves, and what's said doing them.
  for (const adds of plans) {
    const names = abilityNames(adds);
    for (const [key, label] of Object.entries(adds.clothes || {})) put(`clothes.${key}`, label, 'shared');
    for (const [key, label] of Object.entries(adds.blocks || {})) put(`block.${key}`, label, 'shared');
    for (const name of names) if (!entries.has(`ability.${name}`)) put(`ability.${name}`, ability(name).label, 'shared');
    for (const name of names) putMoves(name, 'shared');
    for (const file of closure(names)) if (!owner.has(file)) owner.set(file, 'plan');
  }
  for (const s of speech.said.filter(s => owner.get(s.file) === 'plan')) put(`say.${s.text}`, s.text, 'shared');
  // The labels of the moves only a companion made in the editor has, and what it says doing them.
  for (const name of made) { put(`ability.${name}`, ability(name)?.label, 'shared'); putMoves(name, 'shared'); }
  for (const file of closure(made)) if (!owner.has(file)) owner.set(file, 'made');
  for (const s of speech.said.filter(s => owner.get(s.file) === 'made')) put(`say.${s.text}`, s.text, 'shared');
  // Said by the engine for everyone, or by a host. (An ability no companion in the menu uses yet,
  // one being made, comes in with its companion.)
  for (const s of speech.said.filter(s => !owner.has(s.file) && !s.file.startsWith('engine/abilities/'))) put(`say.${s.text}`, s.text, s.host ? 'host' : 'shared');

  return { entries, problems, ids, designs };
}

// ---------- the languages ----------
const { LANGUAGES, SPOKEN } = await engine('engine/i18n.js');
const { canWrite } = await engine('engine/pixelfont.js');
const tableFile = code => path.join(ROOT, 'i18n', code + '.json');
const sourceFile = code => path.join(SOURCE, code + '.json');
const languagesStarted = () => Object.keys(LANGUAGES).filter(code => code !== 'en' && fs.existsSync(tableFile(code)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const varsOf = text => new Set((typeof text === 'string' ? [text] : Object.values(text || {})).flatMap(t => [...String(t).matchAll(/\{(\w+)\}/g)].map(m => m[1])));
const isSaid = key => key.startsWith('say.');

// What a language's table lacks or has wrong.
function review(code, english) {
  const r = { missing: [], gone: [], changed: [], unsigned: [], wrong: [] };
  let table, source = {};
  try { table = readJson(tableFile(code)); } catch (e) { r.wrong.push(`i18n/${code}.json is not valid JSON: ${e.message}`); return { ...r, table: {}, source }; }
  try { if (fs.existsSync(sourceFile(code))) source = readJson(sourceFile(code)); } catch (e) { r.wrong.push(`${rel(sourceFile(code))} is not valid JSON: ${e.message}`); }
  const speaks = SPOKEN.has(code);
  const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
  for (const [key, en] of english) {
    if (isSaid(key) && !speaks) continue;
    if (!Object.hasOwn(table, key)) { r.missing.push(key); continue; }
    if (!Object.hasOwn(source, key)) r.unsigned.push(key);
    else if (!same(source[key], en)) r.changed.push(key);
  }
  for (const [key, text] of Object.entries(table)) {
    if (!english.has(key)) { r.gone.push(key); continue; }
    if (isSaid(key) && !speaks) { r.wrong.push(`${key}: ${LANGUAGES[code]}'s bubbles stay English (SPOKEN in engine/i18n.js): leave it out`); continue; }
    const en = english.get(key);
    const texts = typeof text === 'string' ? [text] : (text && typeof text === 'object' && !Array.isArray(text) ? Object.values(text) : null);
    if (!texts || texts.some(t => typeof t !== 'string')) { r.wrong.push(`${key}: not a text`); continue; }
    if (typeof en === 'string' && typeof text !== 'string') r.wrong.push(`${key}: the English is one text, this is several`);
    if (typeof en === 'object' && typeof text === 'object') {
      const lacking = forms.filter(f => !Object.hasOwn(text, f)), extra = Object.keys(text).filter(f => !forms.includes(f));
      if (lacking.length || extra.length) r.wrong.push(`${key}: ${LANGUAGES[code]}'s counted forms are ${forms.join(', ')}${lacking.length ? ` (lacks ${lacking.join(', ')})` : ''}${extra.length ? ` (has ${extra.join(', ')})` : ''}`);
    }
    if (texts.some(t => !t.trim())) r.wrong.push(`${key}: empty`);
    else if (texts.some(t => t !== t.trim())) r.wrong.push(`${key}: spaces at its start or end`);
    const want = varsOf(en), have = varsOf(text);
    const lacks = [...want].filter(v => !have.has(v)), adds = [...have].filter(v => !want.has(v));
    if (lacks.length) r.wrong.push(`${key}: lacks ${lacks.map(v => `{${v}}`).join(', ')}`);
    if (adds.length) r.wrong.push(`${key}: has ${adds.map(v => `{${v}}`).join(', ')}, which the English doesn't`);
    const written = texts.map(t => t.replace(/\{\w+\}/g, ''));   // ({name} is filled in before it's drawn)
    if (isSaid(key) && written.some(t => !canWrite(t))) {
      const bad = [...new Set([...written.join('').toUpperCase()].filter(ch => !/\s/.test(ch) && !canWrite(ch)))];
      r.wrong.push(`${key}: the bubbles' pixel font can't write ${bad.map(c => `"${c}"`).join(' ')} (engine/pixelfont.js)`);
    }
  }
  return { ...r, table, source };
}
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function summary(code, r, english) {
  const total = [...english.keys()].filter(k => !isSaid(k) || SPOKEN.has(code)).length;
  const bits = [r.missing.length && `${r.missing.length} missing`, r.changed.length && `${r.changed.length} changed in English`,
    r.unsigned.length && `${r.unsigned.length} not signed`, r.gone.length && `${count(r.gone.length, 'key')} no longer in English`,
    r.wrong.length && count(r.wrong.length, 'problem')].filter(Boolean);
  return `${code.padEnd(7)} ${total - r.missing.length} of ${total} translated${bits.length ? ': ' + bits.join(', ') : ''}`;
}
const ok = r => !r.missing.length && !r.gone.length && !r.changed.length && !r.unsigned.length && !r.wrong.length;

// ---------- main ----------
async function main() {
  const args = process.argv.slice(2);
  const flag = name => args.includes(name);
  const value = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const { entries, problems } = await collect();
  const english = new Map([...entries].map(([key, e]) => [key, e.text]));
  const generated = JSON.stringify(Object.fromEntries(english), null, 2) + '\n';
  const current = fs.existsSync(ENGLISH) ? fs.readFileSync(ENGLISH, 'utf8') : null;

  const code = value('--todo') ?? value('--sign');
  if (code !== null && !Object.hasOwn(LANGUAGES, code ?? '')) { console.error(`Not a language: ${code} (${Object.keys(LANGUAGES).join(', ')})`); process.exit(2); }

  if (flag('--todo')) {
    const r = fs.existsSync(tableFile(code)) ? review(code, english) : { missing: [...english.keys()].filter(k => !isSaid(k) || SPOKEN.has(code)), changed: [], unsigned: [], gone: [], wrong: [], table: {}, source: {} };
    console.log(JSON.stringify({
      missing: Object.fromEntries(r.missing.map(k => [k, english.get(k)])),
      changed: Object.fromEntries(r.changed.map(k => [k, { was: r.source[k], now: english.get(k), yours: r.table[k] }])),
      unsigned: Object.fromEntries(r.unsigned.map(k => [k, { english: english.get(k), yours: r.table[k] }])),
      gone: Object.fromEntries(r.gone.map(k => [k, r.table[k]])),
      problems: r.wrong,
    }, null, 2));
    return;
  }

  if (flag('--sign')) {
    if (!fs.existsSync(tableFile(code))) { console.error(`There is no i18n/${code}.json yet.`); process.exit(2); }
    const keys = args.slice(args.indexOf('--sign') + 2).filter(a => !a.startsWith('--'));
    const r = review(code, english);
    const unknown = keys.filter(k => !Object.hasOwn(r.table, k) || !english.has(k));
    if (unknown.length) { console.error(`Not in both i18n/${code}.json and the English: ${unknown.join(', ')}`); process.exit(2); }
    const signing = keys.length ? keys : Object.keys(r.table).filter(k => english.has(k));
    const source = { ...r.source };
    for (const k of signing) source[k] = english.get(k);
    // The table in en.json's order (keys no longer in English last), and its source likewise.
    const order = [...english.keys(), ...Object.keys(r.table).filter(k => !english.has(k))];
    writeJson(tableFile(code), Object.fromEntries(order.filter(k => Object.hasOwn(r.table, k)).map(k => [k, r.table[k]])));
    writeJson(sourceFile(code), Object.fromEntries(order.filter(k => Object.hasOwn(source, k) && Object.hasOwn(r.table, k) && english.has(k)).map(k => [k, source[k]])));
    const was = new Set([...r.changed, ...r.unsigned]), news = signing.filter(k => was.has(k));
    console.log(`Signed ${count(signing.length, 'text')} of i18n/${code}.json${news.length ? `, ${news.length} of them new or changed in English (make sure they follow it): ${news.slice(0, 12).join(', ')}${news.length > 12 ? ', ...' : ''}` : ''}.`);
    return;
  }

  // Write the English (or, with --check, say whether it's current), then each language's state.
  const check = flag('--check');
  let failed = false;
  if (problems.length) { failed = true; for (const p of problems) console.error(`problem: ${p}`); }
  if (current !== generated) {
    if (check) { failed = true; console.error(`${rel(ENGLISH)} is out of date: run node tools/strings.mjs`); }
    else { writeJson(ENGLISH, Object.fromEntries(english)); console.log(`wrote ${rel(ENGLISH)}`); }
  }
  const said = [...english.keys()].filter(isSaid).length;
  console.log(`${english.size} texts in English (${said} said in bubbles), ${languagesStarted().length} other languages started`);
  for (const lang of languagesStarted()) {
    const r = review(lang, english);
    console.log(summary(lang, r, english));
    for (const w of r.wrong) console.log(`  ${w}`);
    if (!ok(r)) failed = true;
  }
  const unstarted = Object.keys(LANGUAGES).filter(c => c !== 'en' && !languagesStarted().includes(c));
  if (unstarted.length) console.log(`not started: ${unstarted.join(', ')}`);
  if (check) {
    console.log(failed ? 'Strings: not up to date (node tools/strings.mjs --todo <code> lists what a language lacks).' : 'Strings: up to date.');
    process.exitCode = failed ? 1 : 0;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack || e.message); process.exitCode = 2; });
