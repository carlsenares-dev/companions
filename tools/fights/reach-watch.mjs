// Who strikes at what in a duel: how far away the other one is at every chop of a sword and at the first blow of everything else, and which blow
// settled it. Only looks on: call frame() after every frame.
import { duelOn } from '../../engine/duel.js';
import { env } from '../../engine/core.js';
import { spanOf } from '../../engine/companion.js';
import { along, fist, gripAngle, itemPx, reachOf } from '../../engine/abilities/weapons.js';

const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, body = me => (me.shape.bw / 2) * me.s, whole = v => Math.round(10 * v) / 10;
export function watcher(pair, clock) {
  const chops = [], attacks = new Map(), was = pair.map(() => ({}));
  let D = null, t0 = 0;
  const gap = () => whole((Math.abs(pair[0].x - pair[1].x) - half(pair[0]) - half(pair[1])) / env.S);
  // From the point of the blade to the nearer edge of the other one's body, along the ground (0: it is there).
  const blade = (me, foe) => {
    if (!me.rig) return null;
    const name = me.design.moves?.weapon && itemPx(me, me.design.moves.weapon).length ? me.design.moves.weapon : 'swordUp', dir = me.target.face, tip = along(me, fist(me), gripAngle(me), reachOf(itemPx(me, name)));
    return whole(Math.max(0, (dir * (foe.x - tip.x) - body(foe)) / env.S));
  };
  function frame() {
    const on = duelOn();
    if (!D && on) { D = on; t0 = clock(); }
    if (!D || D.result) return;
    const t = Math.round(clock() - t0);
    for (const [i, me] of pair.entries()) {
      const f = D.f.get(me), foe = pair[1 - i], o = D.f.get(foe), S = f.attack, st = was[i];
      if (S && !attacks.has(S)) attacks.set(S, { by: me.design.id.slice(5), t, id: S.id, how: /^(quick|big|again): /.exec(f.doing)?.[1] ?? '', fate: S.fate, way: S.way ?? null, final: !!S.final, from: gap(), hit: false, hp: whole(o.hp) });
      const one = S && attacks.get(S);
      if (one && S.firstAt && one.at === undefined) Object.assign(one, { at: gap(), hit: !!S.connected });
      if (S?.id === 'sword' && me.pose.grip && typeof me.pose.armR === 'number') {
        if (st.S !== S) Object.assign(st, { S, n: 0, up: false });
        if (me.pose.armR > 2.6) st.up = true;
        else if (st.up && me.pose.armR < 0.22) {
          st.up = false; st.n++;
          const { connected, missed, mode } = st.before ?? {}, side = D.beds?.sides?.find(q => q.me === foe);
          chops.push({ by: me.design.id.slice(5), t, n: st.n, how: one.how, fate: one.fate, way: one.way, before: connected ? 'hit' : missed ? 'missed' : mode, hit: !connected && !!S.connected, from: one.from, gap: gap(), tip: blade(me, foe),
            foe: o.doing, does: [o.dodging && 'dodging', o.heldBy && 'held', foe.alpha < 0.5 && 'unseen', foe.jump > 4 * foe.s && 'up', Math.abs(me.y - foe.y) > 4 * env.S && 'elsewhere', side?.state === 'out' && 'to its bed', side?.raiding && 'at the bed'].filter(Boolean).join('+') });
        }
        st.before = { connected: !!S.connected, missed: !!S.missed, mode: S.mode };
      } else st.S = null;
    }
    for (const [S, one] of attacks) if (S.connected) one.hit = true;
  }
  function told() {
    const winner = D?.result?.winner, loser = winner && pair.find(me => me !== winner), S = loser && D.f.get(loser).seen, last = S && attacks.get(S);
    return { beds: !!D?.beds, end: Object.keys(D?.result ?? { none: 1 })[0], last: last ? { id: last.id, how: last.how, final: last.final } : null, chops, attacks: [...attacks.values()] };
  }
  return { frame, told };
}
