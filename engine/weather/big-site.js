// Teams stand side by side, on one snowy edge. A place remembers its edge and where that began.
import { clamp, env, hash } from '../core.js';
import { hooks } from '../hooks.js';
import { baseOf, landsOn, spanOf, spotScale } from '../companion.js';
import { hopStop, waysFor } from '../travel.js';
import { can } from '../catalog.js';
import * as world from '../world.js';
import { handless } from '../abilities/snowballfight.js';
import { BACK, FRONT, TALL } from './catapult.js';
import { placesFor, shareOf } from './cover.js';
import { inFrontOf, reachInto } from './hidden.js';
import { showsAt } from './moves.js';

export const half = (me, s = me.s) => Math.max(...spanOf(me).map(Math.abs), me.shapes.normal.bw / 2) * s;
export const sizeOn = (me, ledge) => half(me, spotScale(me, { ledge }));
export const rowOf = n => (n > 3 ? 3 : Math.min(n, 2));
const ballsOf = (n, teams, i) => Math.ceil((n - i) / teams);

export function sites(kind, cover, cast, inFront) {
  const own = kind.big, { most } = kind.cover;
  function reaches(me, ledge, q) {
    if (!landsOn(me, ledge)) return false;
    const start = me.anchor && baseOf(me.anchor), dy = q.y - me.y;
    if (start?.id === ledge.id) return true;
    const spot = { ledge, rest: 'stand', dx: clamp(me.x, q.x1, q.x2) - q.x1 };
    return waysFor(me, dy, spot, start).some(([way]) => can(me, way))
      || (dy > -12 * me.s && Math.hypot(q.x1 + spot.dx - me.x, dy) < 26 * me.s)
      || (start && world.planRoute(start, ledge, env.S, 4, hopStop(me)));
  }

  // Free stretches, and how deep the snow is on each. Look once per edge.
  function edgeOf(ledge, who) {
    const { S } = env, q = ledge.geom(), step = own.step * S;
    if (!q || q.at === 'x1' || q.at === 'x2' || q.y > env.H || q.y - own.high * S < (world.ceiling() ?? 0)) return null;
    const l = Math.max(0, q.x1), r = Math.min(env.W, q.x2), blocked = cast().filter(o =>
      !who.includes(o) && o.alpha > 0 && o.bbox && Math.abs(o.y - q.y) < own.high * S);
    const ranges = [];
    let start = null;
    for (let x = l; x < r; x += step) {
      const end = Math.min(r, x + step);
      if (blocked.some(o => o.bbox.r > x && o.bbox.l < end) || inFront(ledge, x, end) || !visible(ledge, q, x, end)) start = null;
      else {
        if (!start) ranges.push(start = { l: x });
        start.r = end;
      }
    }
    const room = ranges.filter(a => a.r - a.l >= (BACK + FRONT + own.across) * S);
    if (!room.length) return null;
    const sizes = new Map(who.filter(me => reaches(me, ledge, q)).map(me => [me, sizeOn(me, ledge)]));
    if (sizes.size < 2) return null;
    const snow = new Map(), drawn = new Map();
    function shows(x) {
      if (!drawn.has(x)) drawn.set(x, showsAt(ledge, x));
      return drawn.get(x);
    }
    function deep(x) {
      if (!snow.has(x)) snow.set(x, hooks.weather.depthAt(ledge, x) >= kind.playing.deep && shows(x));
      return snow.get(x);
    }
    return { ledge, q, ranges: room, sizes, deep, shows };
  }

  function visible(ledge, q, l, r) {
    const { S } = env, t = q.y - own.high * S, wins = world.windowList();
    if (l < 0 || r > Math.min(env.W, q.x2) || q.y > env.H || t < (world.ceiling() ?? 0)
      || reachInto(inFrontOf(ledge), { l, t, r, b: q.y })) return false;
    const z = world.zOfLedge(ledge);
    return !wins.some(w => w.z > z && w.l < r && w.r > l && w.t < q.y && w.b > t);
  }
  function inSight({ ledge, x1, x2, off }) {
    const q = ledge.geom();
    return !!q && visible(ledge, q, x1 + q.x1 - off, x2 + q.x1 - off);
  }

  // From the pile to the other side.
  function layout(edge, members, balls, dir) {
    const { S } = env, { sizes } = edge, gap = own.gap * S, across = own.across * S;
    const names = ['loads', 'builds'];
    if (members.length > 2) {
      if (balls > 1) names.unshift('makes');
      else names.push('holds');
    }
    if (members.length > 3 && !names.includes('holds')) names.push('holds');
    const group = dir > 0 ? members : [...members].reverse();
    const does = Object.fromEntries(names.map((name, i) => [name, group[i]]));
    for (const name of ['loads', 'makes']) if (does[name] && handless(does[name])) {
      const other = ['builds', 'holds'].find(o => does[o] && !handless(does[o]));
      if (other) [does[name], does[other]] = [does[other], does[name]];
    }
    const places = {};
    let long = gap;
    for (const name of names) {
      const size = sizes.get(does[name]);
      places[name] = long + size; long += 2 * size;
      if (name === 'makes') long += own.apart * across;
      if (name === 'loads') {
        places.pile = long + gap + rowOf(balls) * across / 2; long += 2 * gap + rowOf(balls) * across;
        places.middle = long + BACK * S; long += (BACK + FRONT) * S + gap;
      }
      if (name === 'builds' || name === 'holds') long += gap;
    }
    if (dir < 0) for (const name in places) places[name] = long - places[name];
    const travel = names.map(name => ({ dx: does[name].x - places[name], dy: does[name].y - edge.q.y }));
    function cost(x) {
      if (!edge.deep(x + places.loads) || does.makes && !edge.deep(x + places.makes)) return Infinity;
      if (!edge.shows(x + places.builds) || does.holds && !edge.shows(x + places.holds)) return Infinity;
      let sum = 0;
      for (const { dx, dy } of travel) sum += Math.hypot(dx - x, dy);
      return sum;
    }
    function at(x1) {
      const x = Object.fromEntries(Object.entries(places).map(([name, by]) => [name, x1 + by]));
      return { ledge: edge.ledge, off: edge.q.x1, x1, x2: x1 + long, dir, members, names, ...does, x };
    }
    return { long, cost, at };
  }

  // For each possible end of a team keep the shortest ways so far. The next one
  // can use any of those that end before it begins.
  function* fit(edge, group, many) {
    const step = own.step * env.S;
    const bodies = group.reduce((sum, me) => sum + edge.sizes.get(me) * 2, 0);
    const least = bodies + (many.length * (BACK + FRONT + 5 * own.gap) + (many.length === 1 ? rowOf(most) : most) * own.across) * env.S;
    if (least > edge.ranges.reduce((sum, r) => sum + r.r - r.l, 0)) return null;
    let previous = [{ end: 0, cost: 0 }], from = 0;
    for (const [i, n] of many.entries()) {
      const members = group.slice(from, from + n), balls = ballsOf(most, many.length, i);
      const a = layout(edge, members, balls, 1), b = layout(edge, members, balls, -1);
      const list = [];
      let k = 0;
      for (const range of edge.ranges) {
        const last = range.r - a.long;
        for (let x = Math.max(range.l, previous[0].end); x <= last; x = x === last ? Infinity : Math.min(last, x + step)) {
          while (k < previous.length && previous[k].end <= x) k++;
          if (!k) continue;
          const before = previous[k - 1], left = a.cost(x), right = b.cost(x), cost = before.cost + Math.min(left, right);
          if (cost < (list.at(-1)?.cost ?? Infinity)) list.push({ end: x + a.long, cost, before, way: left <= right ? a : b, x });
        }
      }
      if (!list.length) return null;
      previous = list;
      from += n;
      yield;
    }
    return previous.at(-1);
  }

  // At most one maker and one helper besides the loader and the builder.
  function* sizesFor(n, count, many = []) {
    const left = count - many.length;
    if (n < 2 * left || n > 4 * left) return;
    if (!left) { yield many; return; }
    const max = ballsOf(most, count, many.length) > 1 ? 4 : 3;
    for (let k = 2; k <= max; k++) yield* sizesFor(n - k, count, [...many, k]);
  }

  // Try those nearby, then those that need the least room, always with two free to begin.
  function groupsFor({ q, sizes }, n, ready) {
    const near = me => Math.hypot(me.x - clamp(me.x, q.x1, q.x2), me.y - q.y);
    const order = [...sizes.keys()].sort((a, b) => near(a) - near(b));
    const groups = [];
    function add() {
      const pair = order.filter(me => ready.includes(me)).slice(0, 2);
      if (pair.length < 2) return;
      const group = [...pair, ...order.filter(me => !pair.includes(me))].slice(0, n).sort((a, b) => a.x - b.x);
      if (!groups.some(g => g.every((me, i) => me === group[i]))) groups.push(group);
    }
    add();
    if (order.length > n) { order.sort((a, b) => sizes.get(a) - sizes.get(b)); add(); }
    return groups;
  }

  function* search(who, ready) {
    const edges = [];
    for (const ledge of world.discoverLedges({ again: false })) {
      const edge = edgeOf(ledge, who);
      if (edge) edges.push(edge);
      yield;
    }
    for (let n = Math.min(who.length, 3 * most); n >= 2; n--) {
      for (let count = Math.min(n >> 1, most); count; count--) {
        const splits = [...sizesFor(n, count)];
        if (!splits.length) continue;
        let best = null, ledge;
        for (const edge of edges) {
          if (edge.sizes.size < n) continue;
          for (const group of groupsFor(edge, n, ready)) for (const many of splits) {
            const plan = yield* fit(edge, group, many);
            if (plan && (!best || plan.cost < best.cost)) { best = plan; ledge = edge.ledge; }
            yield;
          }
        }
        if (!best) continue;
        const teams = [];
        for (let p = best; p.way; p = p.before) teams.unshift(p.way.at(p.x));
        const site = { ledge, teams, members: teams.flatMap(team => team.members) };
        if (!ledge.geom()) continue;
        site.aims = aims(site);
        if (site.aims.length < count) continue;
        site.turns = turnsOf(site);
        return site;
      }
    }
    return null;
  }
  // Where they burst: spread over the page, and none over those who threw them, who are to be seen cheering; where that leaves too little of it, as near to them as it takes, and the nearest at last.
  function aims({ ledge, teams }) {
    const { S, W, H } = env, R = cover.reach(), y2 = ledge.geom().y / S, boxes = teams.map(({ x1, x2 }) => ({ l: x1 / S, r: x2 / S, t: y2 - TALL, b: y2 }));
    const body = R * 0.76, away = ({ x, y }) => Math.min(...boxes.map(({ l, r, t, b }) => Math.hypot(x - clamp(x, l, r), y - clamp(y, t, b))));
    let places = [], draw = 0;
    const random = () => hash(W, H, draw++);
    for (const spares of own.spares) {
      places = placesFor(W / S, H / S, body, kind.cover, random, (x, y) => away({ x, y }) >= R * spares);
      if (places.length >= teams.length && shareOf(W / S, H / S, body, places) >= own.covers) break;
    }
    return places.sort((a, b) => away(b) - away(a)).map(({ x, y }) => ({ x: x * S, y: y * S }));
  }

  // One after the other, and whoever the snow is going to cover throws before it does.
  function turnsOf({ ledge, teams, aims }) {
    const { S } = env, body = cover.reach() * 0.76 * S, { y } = ledge.geom(), n = aims.length;
    const until = teams.map(({ x1, x2 }) => { const k = aims.findIndex(aim => Math.hypot(aim.x - clamp(aim.x, x1, x2), aim.y - clamp(aim.y, y - TALL * S, y)) < body); return k < 0 ? n : k; });
    return teams.flatMap((_, i) => Array.from({ length: ballsOf(n, teams.length, i) }, (_, k) => ({ i, k }))).sort((a, b) => until[a.i] - until[b.i] || a.k - b.k || a.i - b.i).map(({ i }) => i);
  }

  return { search, inSight };
}
