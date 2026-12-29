// The outside of a window. Only a connected hit opens the way past its
// lip. The blocks below it are ordinary stacks of this duel, at a lower level.
import { clockNow } from '../clock.js';
import { animate, clamp, env, tick } from '../core.js';
import { surfaceBelow } from '../world.js';
import { drawBaseBlock } from './playerbaseparts.js';
import { FALLS } from './playerbedfeet.js';
import { pound, press } from './playersewing.js';

export function makeEdge(F, kit) {
  const { base, pair, feet, sword, ground, bedAt, tell, RULES, drawn } = F;
  const requested = kit.asked('fall') || kit.asked('save');
  let due = requested || !kit.only && drawn(51) < RULES.falls, chase = null;
  const save = requested ? kit.asked('save') : drawn(52) < RULES.saves;
  const lip = d => (d > 0 ? base.geom()?.x2 : base.geom()?.x1);
  function room(d, s) {
    if (base?.kind !== 'edge') return false;
    const g = base.geom();
    if (!g || lip(d) + d * 20 * s < 0 || lip(d) + d * 20 * s > env.W) return false;
    return [2, 10, 17].every(n => surfaceBelow(lip(d) + d * n * s, g.y + 3).g.y - g.y > 55 * s);
  }
  const side = d => pair[d > 0 ? 1 : 0];
  const distance = (q, d) => d * (lip(d) - q.me.x) / q.s;
  const can = (q, d) => room(d, q.s) && d * (lip(d) - bedAt(side(d))) / q.s < 88;
  const away = q => Math.sign(q.me.x - q.foe.me.x) || -q.dir;
  // Don't restart a failed chase from the very same step.
  let blocked = null;
  function wants(q, k) {
    if (chase || kit.live || kit.rider || k.walled || !k.there || k.stunned || k.o.cutting) return 0;
    if (blocked?.on === q && Math.abs(q.me.x - bedAt(q) - blocked.dx) < 9 * q.s && Math.abs(ground.feet(q.me) - blocked.up) < 6 * q.s) return 0;
    if (!due && q.foe.plan !== 'edge' || !can(q, away(q))) return 0;
    if (q.foe.plan === 'edge' && !k.bed && k.hits === 1) return Infinity;
    if (!due || !k.bed || !requested && (F.since() < 9300 || F.since() > 38500)) return 0;
    return requested || k.far < 4 ? Infinity : 8;
  }
  function starts(q, dir) {
    const edge = chase = kit.live = { kind: 'edge', dir, by: q.foe, on: q, x: () => lip(dir), start: clockNow() };
    q.b.edge = q.foe.b.edge = { dir, x: edge.x, get out() { return edge.out; } };
    return edge;
  }
  // A missing stair leaves a two-block face. Use the same step they
  // would put underfoot in the lane, on the side they are running to.
  async function climbs(g, q, edge) {
    if (q.b.air) return;
    // At the foot of two stairs the usual look ahead sees the higher
    // one too. Only the face against the toes needs a new step.
    const high = feet.rise(q, edge.dir, 1.5);
    if (high && !feet.canHop(high)) {
      const was = ground.feet(q.me);
      await F.raid.stepsUp(g, q, edge.dir);
      // The runner can occupy the only place for a step. Back off
      // before coming in again, instead of trying to build inside it.
      if (chase === edge && !q.b.air && ground.feet(q.me) <= was) feet.jumps(q, { blocks: 0.55, vx: -edge.dir * 48 });
    } else feet.jumps(q, { blocks: high ? 1.3 : 0.6, vx: edge.dir * 45 });
  }
  // Both go up the same steps. One turns to fend off the pursuer.
  async function backs(g, q) {
    const dir = away(q), o = q.foe, edge = starts(q, dir);
    tell('backs away', q);
    if (o.f.act) o.f.act.cut = true;
    try {
      const goal = () => edge.x() - dir * 7 * q.s;
      // The step at the toes can be low enough to jump, with a higher
      // block in the way overhead. Running checks for a stop on foot.
      // Compare the places on either side of a hop as well.
      let from, airborne = false, stuck = false;
      function landedBack() {
        if (q.b.air) { airborne = true; return false; }
        const far = distance(q, dir), up = ground.feet(q.me) / q.s;
        if (airborne && from && far >= from.far - 1 && Math.abs(up - from.up) < 1) stuck = true;
        airborne = false;
        from = { far, up };
        return stuck;
      }
      while (chase === edge && distance(q, dir) > 10) {
        const before = distance(q, dir);
        if (await feet.runs(g, q, goal, { ms: 1750, fast: 1.12, until: landedBack })) break;
        if (stuck || chase !== edge || edge.out) return;
        await climbs(g, q, edge);
        await feet.lands(g, q);
        if (distance(q, dir) > before - 2 && !feet.canHop(feet.rise(q, dir))) return;
        if (clockNow() - edge.start > 3200) return;
      }
      feet.face(q.me, o.me);
      while (chase === edge && clockNow() - edge.start < 3600) {
        q.b.go = dir * (distance(q, dir) > 11 ? 24 : -22);
        if (!q.b.air && !sword.inReach(o)) feet.jumps(q, { blocks: 0.6 });
        await tick(g);
      }
    } finally {
      q.b.go = 0;
      if (chase === edge && !edge.out) {
        blocked = { on: q, dx: q.me.x - bedAt(q), up: ground.feet(q.me) };
        clear();
      }
    }
  }
  async function follows(g, q) {
    const edge = chase, o = q.foe;
    if (!edge) return;
    if (edge.out) {
      await feet.runs(g, q, () => edge.x() - edge.dir * (edge.climbs ? 33 : 7) * q.s, { ms: 350, until: () => !chase });
      if (chase !== edge) return;
      feet.face(q.me, o.me);
      await animate(240, g, t => {
        if (chase !== edge) return;
        q.me.pose.eyes = 'down';
        q.b.lean = edge.dir * Math.sin(Math.PI * t) * 0.28;
        feet.aims(q, 0.75 + t, 2.4 - t);
      });
      q.me.pose.eyes = 'center';
      return;
    }
    await feet.runs(g, q, () => o.me.x - edge.dir * 10 * q.s, { fast: 1.26, ms: 500, until: () => edge !== chase || kit.over(q) && sword.inReach(q) });
    if (chase !== edge) return;
    if (kit.over(q) && sword.inReach(q)) await sword.cut(g, q, { raise: 70 });
    else if (!q.b.air && (feet.rise(q, edge.dir) || clockNow() - q.stuck < 60)) await climbs(g, q, edge);
    else if (!q.b.air) {
      // Ten pixels behind is close horizontally even with the runner
      // a whole roof below. Follow it down, or give it room to climb.
      feet.face(q.me, o.me);
      const below = ground.feet(o.me) < ground.feet(q.me) - 6 * q.s;
      feet.jumps(q, { blocks: below ? 0.15 : 0.45, vx: edge.dir * (below ? 55 : -24) });
    }
  }
  kit.over = q => chase?.by === q && !chase.out && distance(q.foe, chase.dir) < 38 && away(q.foe) === chase.dir && room(chase.dir, q.foe.s);
  // A blast or a hard cut can get there on its own. Leave the impulse
  // alone if a step would stop it before it cleared the last block.
  kit.spills = q => {
    const { vx, vy } = q.b, dir = Math.sign(vx);
    if (!due || requested || kit.live || kit.rider || !dir || !F.stands(q) || !sword.up(q) || !sword.up(q.foe) || !can(q, dir)) return;
    if (distance(q, dir) + 6 > Math.abs(vx) * 2 * vy / FALLS * env.S / q.s) return;
    if (ground.feet(q.me) + q.s < ground.top(bedAt(side(dir))).high || dir !== away(q)) return;
    const edge = starts(q, dir);
    edge.out = true;
    edge.save = save;
  };
  kit.launch = (q, at) => {
    const o = q.foe, edge = chase, { dir } = edge;
    edge.out = true;
    edge.save = F.stands(o) && save;
    edge.start = clockNow();
    // The fall itself costs all the remaining hits unless a block catches it.
    const vx = dir * Math.max(34, (distance(o, dir) + 10) * o.s / env.S / 0.47);
    kit.hurts(o, Math.min(1, o.f.hp - 1), at, 'shove', [vx, 103], { last: false });
    o.b.up = true;
    tell('shoved', o);
  };
  function block(edge, q, col, up) {
    const { dir } = edge, { s } = q, born = clockNow(), x = edge.x() + dir * (col + 0.5) * 9 * s;
    const lift = (up - 4) * 9, y = base.geom().y - lift * s;
    const off = ground.adds({ columns: [1], room: 0, solid: () => true }, { at: x - 4.5 * s - base.geom().x1, s, lift });
    const it = kit.shows('foothold', x - 4.5 * s, y, (now, p) => {
      const t = clamp((now - born) / 110, 0, 1);
      drawBaseBlock(q.me, p.x, p.y - Math.sin(Math.PI * t) * s, s, { cloth: q.cloth });
    });
    (edge.blocks ??= []).push(() => { off(); kit.drops(it); });
    tell('foothold', q);
  }
  async function falls(g, q) {
    const edge = chase, { dir } = edge, { b, me, s } = q;
    const high = () => ground.feet(me) / s;
    try {
      feet.face(me, { x: me.x - 100 * dir });
      me.pose.eyes = 'wide';
      me.pose.armL = 'up';
      feet.grabs(q, null);
      // A shove can still end on the steps. Count a fall only once the
      // feet clear the lip. Until then keep the request for the next opening.
      while (chase === edge && b.air && high() > -40 && clockNow() - edge.start < 1550) {
        if (!edge.crossed && distance(q, dir) < 0) {
          edge.crossed = true;
          due = false;
          tell('over edge', q, { tries: edge.save, bed: F.stands(q) });
        }
        if (high() < 3 && b.vy < 0 && edge.crossed && edge.save) {
          feet.grabs(q, { block: 'wool' });
          feet.aims(q, 1.45 - 0.8 * (1 - high() / 30), 2.2);
          me.pose.eyes = 'down';
          if (high() < -6 && !edge.blocks) block(edge, q, 0, 0);
          if (high() < -14 && edge.blocks?.length === 1) block(edge, q, 1, 0);
        }
        await tick(g);
      }
      if (chase !== edge || F.decided()) return;
      if (high() < -35) {
        tell('fell', q);
        kit.done('fall');
        const lost = !F.stands(q);
        kit.hurts(q, q.f.hp, { x: me.x, y: me.y - 7 * s }, 'edge', [0, 0]);
        if (q.state === 'out') { b.on = false; b.off = false; }
        if (lost && q.state === 'down') {
          F.pops(q);
          me.alpha = 0;
          q.f.back = { from: q.foe.me, home: ground.spotOn(base, bedAt(q) + q.dir * (F.half + 9) * s) };
          b.on = false;
        }
        return;
      }
      if (!edge.blocks || b.air || high() >= 0) { if (requested) due = true; return; }
      tell('caught edge', q);
      pound(me.x, me.y, s, 0.7);
      await animate(230, g, t => { press(me, Math.round(3 * (1 - t))); feet.aims(q, 0.4 + t * 1.7, 1); });
      edge.climbs = true;
      b.stun = 0;
      feet.jumps(q, { blocks: 1.45, vx: 0 });
      while (b.air && high() < -17 && b.vy > 0) await tick(g);
      if (high() >= -17) block(edge, q, 1, 1);
      await feet.lands(g, q);
      feet.grabs(q, 'sword');
      const x = edge.x() - dir * 7 * s;
      if (kit.flings(q, x, 12)) await kit.rides(g, q, undefined, [q.cloth, '#FFF3D1']);
      if (!b.air && high() >= -1) { tell('saved', q); kit.done('save'); }
    } finally {
      if (edge === chase) {
        if (requested) due = kit.due(save ? 'save' : 'fall');
        clear();
      }
      me.pose.armL = 'side';
      me.pose.eyes = 'center';
      feet.grabs(q, q.state === 'out' ? null : 'sword');
    }
  }
  function clear() {
    if (!chase) return;
    const edge = chase;
    chase = null;
    if (kit.live === edge) kit.live = null;
    for (const q of pair) {
      q.b.edge = null;
      if (F.D.live() && q.b.off && q.state === 'up' && base.geom() && q.b.on && !q.me.held) {
        ground.puts(q.me, bedAt(side(edge.dir)));
        Object.assign(q.b, { air: false, off: false, vx: 0, vy: 0 });
      }
    }
    for (const drop of edge.blocks ?? []) drop();
  }
  kit.urgent = [
    ['over the edge', q => chase?.on === q && chase.out ? Infinity : 0, falls],
    ['after it', q => chase?.by === q && !feet.falls(q) ? Infinity : 0, follows],
  ];
  kit.edge = q => can(q, away(q));
  return {
    rows: [['backs away', wants, backs]],
    frame() { if (chase && !room(chase.dir, chase.on.s)) { F.D.settled = { off: true }; F.D.over = true; } },
    calm: clear,
  };
}
