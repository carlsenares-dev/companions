import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The Node loader puts listeners at engine entry points in memory. The same
// listeners run in either tree and never take a turn, draw or play an action.
const call = (path, name, hook, args) => ({ path, name, hook, args });
const entries = [
  call('engine/companion.js', 'drawCompanion', 'companion', 'args[0]'),
  call('engine/stage.js', 'drawBack', 'propBack', 'args[0]'),
  call('engine/stage.js', 'drawInFront', 'propFront', 'args[0]'),
  ...['nap', 'sleep', 'pestFight', 'swordAttack', 'happyHop', 'lookAround', 'wave', 'clicked', 'sunglasses',
    'think', 'chairBreak', 'shuffle', 'goHome', 'comeOut'].map(name =>
    call('engine/acts.js', name, 'action', `'ability', '${name}', args[0]${name === 'pestFight' ? ', args[2]' : ''}`)),
  call('engine/babies.js', 'spawnBabies', 'action', "'ability', 'spawnBabies', args[0]"),
  ...['duel', 'ultraOnce', 'turnEvil', 'hunt'].map(name =>
    call('engine/fights.js', name, 'action', `'ability', '${name}', args[0], args[1]?.me?.design.id`)),
  ...['party', 'danceAlong', 'dance'].map(name =>
    call('engine/together.js', name, 'action', `'ability', '${name}', args[0]`)),
  ...['jetpackTo', 'parachuteTo', 'hookTo', 'wormholeTo'].map(name =>
    call('engine/generalways.js', name, 'action', `'travel', '${name.slice(0, -2)}', args[1], args[0]?.ledge?.id`)),
  call('engine/skywindows.js', 'skyWindowsTo', 'action', "'travel', 'skywindows', args[1], args[0]?.ledge?.id"),
  call('engine/wander.js', 'wander', 'action', "'travel', 'wander', args[0]"),
  ...['travelTo', 'fallDown', 'hopTo', 'hopAlong', 'followRoute', 'ownTrip'].map(name => {
    const token = { travelTo: 1, fallDown: 0, hopTo: 1, hopAlong: 2, followRoute: 2, ownTrip: 2 }[name];
    const label = name === 'ownTrip' ? 'args[0]' : JSON.stringify(name);
    const route = { followRoute: ', args[0].map(step => step.to.id)', travelTo: ', args[0]?.ledge?.id' }[name] ?? '';
    return call('engine/travel.js', name, 'action', `'travel', ${label}, args[${token}]${route}`);
  }),
];
const bridge = 'globalThis[Symbol.for("companions.recording")]';
function instrument(path, source) {
  for (const { name, hook, args } of entries.filter(entry => entry.path === path)) {
    const declaration = new RegExp(`^(export )?(async )?function ${name}\\(`, 'm');
    if (!declaration.test(source)) continue;
    source = source.replace(declaration, (_, exported = '', asynchronous = '') =>
      `${exported}function ${name}(...args) { return ${bridge}.${hook}(${args})(() => recorded_${name}(...args)); }\n${asynchronous}function recorded_${name}(`);
  }
  if (path === 'engine/abilities.js') {
    source = source.replace('loaded.set(name, mod.default)', `loaded.set(name, ${bridge}.ability(name, mod.default))`)
      .replace('loaded.set(name, ab)', `loaded.set(name, ${bridge}.ability(name, ab))`);
  }
  if (path === 'engine/travel.js') {
    source = source.replace('export const walkOn =', 'const recorded_walkOn =')
      + `\nexport const walkOn = ${bridge}.wrap(recorded_walkOn, 'travel', 'walk', 2);\n`;
  }
  if (path === 'web/embed.js') {
    // Use the embed's actual choice of roster, size and pace. The recorder supplies the page geometry.
    source = source.slice(0, source.indexOf('// One copy per page:')) + '\nexport { choose };\n';
  }
  return source;
}
const sources = new Set([...entries.map(({ path }) => path), 'engine/abilities.js', 'web/embed.js']);
export function installLoader(root, override, webRecords = false) {
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      return webRecords && found.url === new URL('engine/records.js', root).href
        ? { ...found, url: new URL('web/records-later.js', root).href }
        : found;
    },
    load(url, context, next) {
      const path = url.startsWith(root.href) && url.slice(root.href.length);
      if (!sources.has(path) && path !== override?.path) return next(url, context);
      const source = readFileSync(path === override?.path ? override.file : fileURLToPath(url), 'utf8');
      if (path === 'web/embed.js' && !source.includes('// One copy per page:')) throw new Error('Cannot locate the website startup options');
      return { format: 'module', source: instrument(path, source), shortCircuit: true };
    },
  });
}

export function hearRandom(root, next, events) {
  const toolRoot = new URL('tools/', root).href;
  Math.random = function recordedRandom() {
    const value = next(), holder = {};
    const prepare = Error.prepareStackTrace;
    Error.captureStackTrace(holder, recordedRandom);
    let at;
    try {
      Error.prepareStackTrace = (_, stack) => stack;
      for (const frame of holder.stack) {
        const file = frame.getFileName();
        if (!file?.startsWith(root.href) || file.startsWith(toolRoot)) continue;
        const path = file.slice(root.href.length);
        const fn = (frame.getFunctionName() || '').replace(/^recorded_/, '');
        const name = fn ? `${path}#${fn}` : path;
        at ??= name;
        if (path !== 'engine/core.js') { at = name; break; }
      }
    } finally { Error.prepareStackTrace = prepare; }
    at ??= 'host';
    events.push([at, value]);
    return value;
  };
}

export function observers(canvas, events) {
  const pictures = new WeakMap(), props = new WeakMap();
  const drawing = (map, entity, side) => go => {
    const ctx = canvas.context, outside = ctx.scope, scope = [0, 0];
    ctx.scope = scope;
    try { return go(); }
    finally {
      ctx.scope = outside;
      const hash = scope.map(n => (n >>> 0).toString(16)).join('.');
      if (side) (map.get(entity) ?? map.set(entity, {}).get(entity))[side] = hash;
      else map.set(entity, hash);
    }
  };
  const action = (kind, name, g, detail) => go => {
    if (!g?.me) return go();
    const record = [kind, name, g.me.design.id, ...(detail === undefined ? [] : [detail])];
    events.push(['begin', ...record]);
    const end = () => events.push(['end', ...record]);
    try {
      const result = go();
      if (result && typeof result.then === 'function') result.then(end, end);
      else end();
      return result;
    } catch (error) { end(); throw error; }
  };
  const wrap = (fn, kind, name, token = 0) => {
    if (typeof fn !== 'function') return fn;
    return function (...args) { return action(kind, name, args[token])(() => fn.apply(this, args)); };
  };
  const ability = (id, object) => {
    const add = (where, key, label, token = 0, kind = 'ability') => {
      if (typeof where?.[key] === 'function') where[key] = wrap(where[key], kind, `${id}.${label}`, token);
    };
    for (const key of ['idle', 'attack', 'ultra', 'fall', 'snow']) add(object, key, key);
    for (const key of ['travel', 'walk', 'hop']) add(object, key, key, key === 'walk' ? 2 : 1, 'travel');
    for (const key of ['fallAsleep', 'wakeUp', 'sleep']) add(object?.sleep, key, `sleep.${key}`);
    add(object?.together, 'play', 'together');
    add(object?.pointer, 'play', 'pointer');
    for (const move of object?.moves ?? []) add(move.move, 'attack', `attack.${move.id}`);
    return object;
  };
  globalThis[Symbol.for('companions.recording')] = {
    action, wrap, ability, companion: me => drawing(pictures, me),
    propBack: prop => drawing(props, prop, 'back'), propFront: prop => drawing(props, prop, 'front'),
  };
  return { pictures, props };
}
