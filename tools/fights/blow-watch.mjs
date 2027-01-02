// Who strikes at what in a duel: how far away the other one is at every single blow, and what became of it. Only looks on: call frame() after
// every frame. Distances in pixels at screen size: `gap` between the two as they stand there, `air` between them as they are drawn at that
// moment, a raised arm and what it holds included (null: one is over the other); `near` the least of that in the last moments before it, while
// the arm still came down.
import { duelOn } from '../../engine/duel.js';
import { env } from '../../engine/core.js';
import { clockNow } from '../../engine/clock.js';
import { spanOf } from '../../engine/companion.js';
import { airBeside, outline } from '../../engine/bodies.js';

const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, whole = v => Math.round(10 * v) / 10, MOMENTS = 130;   // (ms)
export function watcher() {
  const attacks = new Map(), airs = [];
  let D = null, t0 = 0;
  const gap = (a, b) => whole((Math.abs(a.x - b.x) - half(a) - half(b)) / env.S);
  const air = (a, b) => { const now = clockNow(), P = outline(a, now), Q = outline(b, now), v = b.x > a.x ? airBeside(P, Q) : airBeside(Q, P); return Number.isFinite(v) ? whole(v / env.S) : null; };
  // Told of each blow the moment it falls: before it is judged where the two are, and after it whether it landed.
  function listen(S, one, me, foe) {
    for (const [key, falls] of [['hit', v => v && !S.hit], ['alive', v => !v && S.alive]]) {
      const { get, set } = Object.getOwnPropertyDescriptor(S, key);
      Object.defineProperty(S, key, { configurable: true, enumerable: true, get, set(v) {
        const o = D.f.get(foe), blow = falls(v) && !D.result && { t: Math.round(clockNow() - t0), kind: key === 'hit' ? 'blow' : 'end', gap: gap(me, foe), air: air(me, foe), high: whole((Math.abs(me.y - me.jump - foe.y + foe.jump)) / env.S),
          held: S.mode === 'held' || !!o.heldBy, was: S.connected ? 'hit' : S.missed ? 'missed' : '', foe: String(o.doing).replace(/^(quick|big|again): /, '').replace(/, \w*$/, ''), dodging: o.dodging, seen: foe.alpha >= 0.5, down: o.down, hits: D.hits, hp: o.hp };
        if (blow) { airs.push({ t: clockNow(), v: blow.air }); const some = airs.filter(q => clockNow() - q.t <= MOMENTS && q.v !== null).map(q => q.v); blow.near = some.length ? Math.min(...some) : null; }
        set.call(S, v);
        // A second blow within 200 ms may make no sparks (D.hits). The stand-in still freezes on a miss.
        if (blow) {
          if (S.final && S.flinch) one.finalFlurry = true;
          const { hits, hp, ...rest } = blow;
          one.blows.push({ ...rest, damage: hp - o.hp, contact: !!S.connected && S.mode !== 'off', lands: !!(S.connected && !blow.was) || D.hits > hits });
        }
      } });
    }
  }
  function frame() {
    const on = duelOn();
    if (!D && on) { D = on; t0 = clockNow(); }
    if (!D || D.result) return;
    for (const [i, me] of D.fighters.entries()) {
      const f = D.f.get(me), foe = D.fighters[1 - i], S = f.attack;
      if (!S || attacks.has(S)) continue;
      const one = { by: me.design.id, t: Math.round(clockNow() - t0), id: S.id, plain: !!S.hits, close: S.close, reach: S.hits ? null : S.reach ?? null, how: /^(quick|big|again): /.exec(f.doing)?.[1] ?? '', fate: S.fate, way: S.way ?? null, from: gap(me, foe), foe: String(D.f.get(foe).doing), blows: [] };
      attacks.set(S, one);
      listen(S, one, me, foe);
    }
    if (D.fighters.some(me => D.f.get(me).attack)) { airs.push({ t: clockNow(), v: air(...D.fighters) }); while (clockNow() - airs[0].t > MOMENTS) airs.shift(); }
    for (const [S, one] of attacks) Object.assign(one, { lands: !!S.connected, ...(S.broken && { broken: S.broken }) });
  }
  return { frame, attacks: () => [...attacks.values()], result: () => D?.result ?? null, begun: () => D?.start - t0 };
}
