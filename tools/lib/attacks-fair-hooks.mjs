import { AsyncLocalStorage } from 'node:async_hooks';
import { registerHooks } from 'node:module';

export const ink = { who: null, weapon: false, trial: null };
const context = new AsyncLocalStorage(), ignored = Symbol('replacement');
const source = path => new URL(path, import.meta.url).href;
const changes = new Map([
  [source('../../engine/clock.js'), [
    ['export const frame = cb => driver ? driver.frame(cb) : requestAnimationFrame(cb);',
      'export const frame = cb => { cb = fairProbe.bind(cb); return driver ? driver.frame(cb) : requestAnimationFrame(cb); };'],
    ['export const later = (cb, ms) => driver ? driver.later(cb, ms) : setTimeout(cb, ms);',
      'export const later = (cb, ms) => { cb = fairProbe.bind(cb); return driver ? driver.later(cb, ms) : setTimeout(cb, ms); };'],
  ]],
  [source('../../engine/fights.js'), [
    ['    if (there() || mode === \'held\') landed(D, A, B, S, fresh);\n    else {',
      `    const lands = there() || mode === 'held';
    const before = fB.hp;
    if (lands) fairProbe.outside(() => landed(D, A, B, S, fresh));
    fairProbe.trial?.blow({ S, lands, dodging: fB.dodging, damage: before - fB.hp, power: S.power ?? 1, t });
    if (!lands) {`],
    ['whoosh(at.x, at.y, B.s, dir());', 'fairProbe.outside(() => whoosh(at.x, at.y, B.s, dir()));'],
    ['    target.tint = litUp(target, 400);', '    fairProbe.outside(() => {\n    target.tint = litUp(target, 400);'],
    ['    if (target === foe) { Object.assign', '    });\n    if (target === foe) { Object.assign'],
    ['await m.move.attack(reaching, S);', 'await fairProbe.attack(me, S, () => m.move.attack(reaching, S));'],
    ['D.began?.({ D, S, at: clockNow(), tempo });\n      await blow.strike(k, T.first);',
      'D.began?.({ D, S, at: clockNow(), tempo });\n      await fairProbe.attack(me, S, () => blow.strike(k, T.first));'],
    ['    U.struck.add(target);', '    U.struck.add(target);\n    fairProbe.trial?.ultraBlow(U, target, clockNow());'],
    ['else await ability(fighterOf(D, me).ultra).ultra(g, U.targets, strike, slips);',
      'else await fairProbe.attack(me, U, () => ability(fighterOf(D, me).ultra).ultra(g, U.targets, strike, slips));'],
    ['  S.id = m.id; f.attack = S;', '  S.id = m.id; fairProbe.picked(D, me, S); f.attack = S;'],
    ['  D.alone = opts.alone;', '  D.alone = opts.alone; D.asks = opts.asks;'],
    ['  if (asked) { S.fate = asked.fate;', '  if (asked) { S.fate = asked.fate; S.way = asked.way;'],
    ["  if (S.fate === 'out' && !(S.way ??=", "  if (S.fate === 'out' && S.way && !wayOut(D, foe, S, S.way)) S.way = null;\n  if (S.fate === 'out' && !(S.way ??="],
    ['function wayOut(D, me, S) {', 'function wayOut(D, me, S, requested) {'],
    ["if (f.flies && !fits.through) return 'up';", "if (f.flies && !fits.through) return requested ? requested === 'up' : 'up';"],
    ['  return f.lastWay = weighted(Object.entries(fits),', "  if (requested) return !!(fits[requested] && can[requested]);\n  return f.lastWay = weighted(Object.entries(fits),"],
  ]],
  [source('../../engine/companion.js'), [
    ['    layers.push({ px: held });', '    layers.push({ px: held, heldItem: true });'],
    ['    if (layer.px) blit(layer.px, x, y, s, now, look, tint, ctx);\n    else drawLimb(ctx, layer.limb, x, y, s, now, look, tint, enlarged);',
      `    const paint = () => layer.px ? blit(layer.px, x, y, s, now, look, tint, ctx) : drawLimb(ctx, layer.limb, x, y, s, now, look, tint, enlarged);
    if (layer.heldItem || (layer.limb ?? layer.of)?.kind === 'item') fairProbe.item(paint);
    else paint();`],

  ]],
  [source('../../engine/particles.js'), [
    ['const all = () => paint(p, x, y, age);', 'const all = () => fairProbe.draw(p, () => paint(p, x, y, age));'],
    ['list.push({ vx: 0, vy: 0, g: 0, size: 1, ...p, born: clockNow(), behind });',
      'list.push(fairProbe.particle({ vx: 0, vy: 0, g: 0, size: 1, ...p, born: clockNow(), behind }, list));'],
  ]],
  [source('../../engine/stage.js'), [
    ['if (!prop.aboveFloor) return draw();', 'if (!prop.aboveFloor) return fairProbe.draw(prop, draw);'],
    ['try { draw(); } finally { ctx.restore(); }', 'try { fairProbe.draw(prop, draw); } finally { ctx.restore(); }'],
    ['    return super.add(p);', '    fairProbe.prop(p);\n    return super.add(p);'],
  ]],
  [source('../../runtime/index.js'), [
    ['cut(me.behind, () => (import.meta.companionsEmbed ? drawCompanion : drawWhole)(me, now),',
      'cut(me.behind, () => fairProbe.draw(me, () => (import.meta.companionsEmbed ? drawCompanion : drawWhole)(me, now)),'],
  ]],
]);

// Keep the runtime and its draw calls intact. These probes attach identities to those calls and
// report contacts before the next frame, even when several calls happen at the same clock time.
export function install() {
  const name = Symbol.for('companions.attacks-fair');
  globalThis[name] = Object.assign(ink, {
    outside: fn => context.exit(fn),
    replacement: fn => context.run(ignored, fn),
    bind: fn => context.getStore() ? AsyncLocalStorage.bind(fn) : fn,
    picked(duel, me, move) { if (context.getStore() !== ignored) ink.trial?.picked(duel, me, move); },
    item(fn) {
      const was = ink.weapon;
      ink.weapon = true;
      try { return fn(); } finally { ink.weapon = was; }
    },
    attack(me, move, fn) {
      const trial = ink.trial;
      if (trial?.attacker !== me || context.getStore() === ignored) return fn();
      trial.began(move);
      return context.run(trial, fn);
    },
    particle(particle, list) {
      context.getStore()?.particle?.(particle, list);
      return particle;
    },
    prop(prop) { context.getStore()?.prop?.(prop); },
    draw(who, fn) {
      if (!ink.trial) return fn();
      const last = ink.who;
      ink.who = who;
      try { return ink.trial.things.has(who) ? context.run(ink.trial, fn) : fn(); }
      finally { ink.who = last; }
    },
  });
  return registerHooks({ load(url, options, next) {
    const loaded = next(url, options);
    if (!changes.has(url)) return loaded;
    let code = Buffer.from(loaded.source).toString();
    for (const [before, after] of changes.get(url)) {
      if (code.split(before).length !== 2) throw new Error(`Attack probe could not find a unique draw or contact in ${url}: ${before}`);
      code = code.replace(before, after);
    }
    return { ...loaded, source: `const fairProbe = globalThis[Symbol.for('companions.attacks-fair')];\n${code}` };
  } });
}
