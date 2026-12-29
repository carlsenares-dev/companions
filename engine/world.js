// Host geometry in logical pixels. Discovery belongs to the host; visibility and routing
// stay here. Ledge handles keep their identity and look up the latest geometry by id.
import { env } from './core.js';
import { later } from './clock.js';
import { newWorld } from './edges.js';
import { clearFloor, covers, lookAt } from './occupied.js';

let provider = null, current = { surfaces: [], occluders: [] };
let geometry = new Map(), windows;
// A surface has one handle for as long as anybody holds it (who sits where is compared by it), also when it was gone and
// comes back. But nothing here holds one: over weeks a screen has any number of windows, and every scroll of a text can
// give its lines new ids. What is left of those nobody holds any more is swept out now and then.
const SWEEP = 500;
const createHandles = () => ({ refs: new Map(), sweepAt: SWEEP });
let handles = createHandles(), unders = createHandles();
function handleOf(kept, id, make) {
  const { refs } = kept, held = refs.get(id)?.deref();
  if (held) return held;
  const made = make();
  refs.set(id, new WeakRef(made));
  if (refs.size > kept.sweepAt) {
    for (const [old, ref] of refs) if (!ref.deref()) refs.delete(old);
    kept.sweepAt = 2 * refs.size + SWEEP;
  }
  return made;
}
export function initWorld(world) {
  provider = world; handles = createHandles(); unders = createHandles(); stands = [];
  current = { surfaces: [], occluders: [] }; geometry.clear(); windows = null;
  refreshWorld();
}
export function refreshWorld() {
  if (!provider) return;
  current = provider.snapshot();
  windows = null;
  // (A handle takes over all of this: the drop restrictions go away again, too.)
  geometry = new Map((current.surfaces || []).map(s => [s.id, { weight: 1, byHand: false, near: undefined, ...s, s: s.s ?? s.scale }]));
  newWorld(geometry);
  lookAt(current);
}
export const home = () => current.home || null;
export const writing = () => provider?.writing || null;
export const floorY = () => current.floor?.y ?? env.H - 6;
export const castleScale = () => home()?.scale ?? Math.min(env.S, 6);
export const castleLeft = () => home()?.x ?? env.W;
export const castleDoorX = () => home()?.doorX ?? env.W / 2;
export const viewport = () => current.viewport || { width: env.W, height: env.H };
// Where the screen begins for companions, when the host says so (`ceiling`): what lies above that row
// doesn't show (a Mac's menu bar and its camera notch), so nobody rests where its body would reach
// above it (clearsTop in companion.js). Null: the host doesn't say, and only the screen's edge counts.
export const ceiling = () => current.ceiling ?? null;

// The color behind a point of the screen, '#RRGGBB', when the host can tell: its optional
// colorAt(x, y), which may answer later (a promise: another process may have to look). Null when
// it can't (no colorAt, an image or a gradient there, no answer within a moment). Asked now and
// then (the octopus's camouflage), never every frame.
const COLOR_WAIT = 1500;   // ms
export async function colorAt(x, y) {
  try {
    const answer = Promise.resolve(provider?.colorAt?.(x, y) ?? null);
    const c = await Promise.race([answer, new Promise(done => later(() => done(null), COLOR_WAIT))]);
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null;
  } catch { return null; }
}

// How much companions like the floor next to the other surfaces' weights. A world can supply its
// own (floor.weight): on a web page the floor lies over the text, so they'd rather be elsewhere.
export const FLOOR_WEIGHT = 1.2;
export const FLOOR = { id: 'floor', ownerId: null, kind: 'floor',
  get weight() { return current.floor?.weight ?? FLOOR_WEIGHT; },
  geom: () => ({ x1: current.floor?.x1 ?? 0, x2: current.floor?.x2 ?? castleLeft(), y: floorY() }) };
// Where on the floor companions may stay (stand around, sit, nap, pull out a bed or throw a party).
// A world whose floor lies over content (a web page) gives `floor.rest`: the stretches [x1, x2] with
// nothing under them. Elsewhere they only pass by. Without it, the whole floor.
export const floorRest = () => current.floor?.rest ?? null;
// The same where nobody stays over text and controls (`keepFree`: occupied.js), too: with nothing over the floor up to so many of
// a companion's pixels (`tall`: as high as the lowest of them, else).
export const floorFree = tall => floorRest() ?? clearFloor(FLOOR, zOfLedge, tall);
export function restsOnFloor(x1, x2 = x1) {
  const rest = floorFree();
  return !rest || rest.some(([a, b]) => x1 >= a && x2 <= b);
}
// The parts of [lo, hi] where they may stay that are at least `w` wide: all of it where they may anywhere.
export function floorStretches(lo, hi, w = 0, tall) {
  const rest = floorFree(tall), pieces = rest ? rest.map(([a, b]) => [Math.max(lo, a), Math.min(hi, b)]) : [[lo, hi]];
  return pieces.filter(([a, b]) => b - a >= w);
}

// Where a world found something of its own that nobody may stay over (`busy`: points { x, y }; a web page's buttons and links):
// they pass there, but don't stand, sit or hover where one is within their body's box. (A point stands for its pixel, which
// has to be all in the box: one that a box only begins or ends in belongs to what is beside it, too.) Or, where the world keeps text and
// controls free, over whatever else it tells of: occupied.js. For that, what the companion is on there (`ledge`; none: in the air).
export const busyIn = (box, ledge) => !!current.busy?.some(q => q.x >= box.l && q.x + 1 <= box.r && q.y >= box.t && q.y + 1 <= box.b) || covers(box, ledge, FLOOR, zOfLedge);

// Whether something lies over that part of the screen ({ x, y, width, height }) that is nobody's window, yet meant by a press
// there (`over`: { l, t, r, b } each): a palette or a small player that an app keeps in front of all windows. We are drawn over it and
// get its presses, so a thing that takes some leaves them to it there. Only a Mac has such: on Windows they lie over us, and a web page
// has nothing above its own things.
export const overIn = ({ x, y, width, height }) => !!current.over?.some(w => overlaps(w, { l: x, t: y, r: x + width, b: y + height }));

// The handle of a surface.
export function ledgeOf(g) {
  const { id } = g;
  return Object.assign(handleOf(handles, id, () => makeLedge(id)), g);
}
function makeLedge(id) {
  const ledge = {
    geom() {
      const g = geometry.get(id), on = ledge.goesOnAs;
      if (g && on) Object.assign(ledge, { goesOnAs: null, id });   // (its old name is back)
      if (g || !on) return g || null;
      const now = on.ledge.geom();
      return now && { ...now, x1: now.x1 + on.by };
    },
    // Its line is told by another name now (sameLine): whoever is in the middle of a move that has this handle keeps it, and it says where the
    // new one is, until the move is over (newName). `x1`: where the line began by its old name. It goes on from there, so that what is so
    // far from its x1 stays where it is, whoever worked that out.
    goOnAs(now, x1) {
      now.goesOnAs = null;
      return Object.assign(ledge, now, { geom, goOnAs, goesOnAs: { ledge: now, by: x1 - now.x1 }, x1 });
    },
  };
  const { geom, goOnAs } = ledge;
  return ledge;
}
// The same spot on the handle that its line has now.
export function newName(spot) {
  const on = spot.ledge.geom() && spot.ledge.goesOnAs;
  return on ? newName({ ...spot, ledge: on.ledge, dx: spot.dx + on.by }) : spot;
}
// `again: false`: as the last refreshWorld() found them (in the frame loop, which has just had the world look).
// A host can offer surfaces where a companion covers something (`byHand`: a line of an app with text right above it). Nobody goes
// there on its own, and nothing lands there; only a person puts somebody there (fallDown in travel.js), which asks for them, and who
// is there already or on the way isn't sent off (ledgesFor in companion.js).
export function discoverLedges({ again = true, byHand = false } = {}) {
  if (again) refreshWorld();
  const list = [];
  for (const surface of current.surfaces || []) {
    if (surface.id === 'floor' || surface.riding || (surface.byHand && !byHand)) continue;  // occupied off-screen spots aren't destinations
    list.push(ledgeOf(geometry.get(surface.id)));
  }
  list.push(FLOOR);
  return list;
}
// Whether a person may put one anywhere there is a line for it (the world's `byHand`), also where it covers what is above that.
export const anywhereByHand = () => !!current.byHand;
export const windowList = () => current.occluders || [];
// Whether this window lies over the whole page, from below the menu bar to the floor, give or take a unit: a film, a talk, one that is zoomed.
export const coversAll = ({ l, r, t, b }) => l <= env.S && r >= env.W - env.S && t <= (ceiling() ?? 0) + env.S && b >= floorY() - env.S;
// An app's window is read anew whenever something in it changes, and a line in it can be told under another name then, or in other pieces (a text
// covers another part of it now). The edge of the same window as this one that is where its feet are, or null; of two that meet there, the one with
// more of it around them.
export function sameLine(ledge, x, y) {
  const around = l => Math.min(x - l.x1, l.x2 - x);
  return (ledge.ownerId ? discoverLedges({ again: false, byHand: true }) : []).filter(l => l.ownerId === ledge.ownerId && l.kind === 'edge' && !l.at && Math.abs(l.y - y) <= 2 && around(l) >= 0)
    .sort((a, b) => around(b) - around(a))[0] ?? null;
}
// The surfaces and the floor as the last refreshWorld() found them: { surfaces: [{ id, ownerId, kind, x1, x2, y, ... }], floor: { x1, x2, y } }.
// For whoever looks through all of them whenever something changed and keeps none (the snow, engine/weather/): no handles are
// made, so a surface that is gone is forgotten, and the host isn't asked for another snapshot.
export const surfacesNow = () => ({ surfaces: (current.surfaces || []).filter(s => s.id !== 'floor' && !s.riding && !s.byHand), floor: FLOOR.geom() });
// Whether the host's windows really lie over each other (`layered`), so that they cover who is behind them: cover.js.
export const layered = () => !!current.layered;
// ... and whether a big attack in a duel is in front of all of them: yes, unless the host says no.
export const attacksInFront = () => current.attacksInFront !== false;
// Who is on what just now, { me, ledge } each, as cover.js finds it every frame: that is under its feet also while a window covers it.
let stands = [];
export const standing = list => { stands = list; };
const isUnder = (l, g, x) => stands.some(({ me, ledge }) => ledge === l && Math.abs(me.x - x) <= 1 && Math.abs(me.y - g.y) <= 3);
export function windowOf(id) {
  if (!windows) {
    windows = new Map();
    for (const w of windowList()) windows.set(w.id, w);
  }
  return windows.get(id);
}
const zOf = ownerId => windowOf(ownerId)?.z ?? -Infinity;
// The floor is behind every window unless the host says what it lies on (a desktop taskbar).
export const zOfLedge = l => l === FLOOR ? (current.floor?.z ?? -Infinity) : zOf(l.ownerId);
function coveredAt(x, y, z, wins) {
  if (x < 0 || x > env.W || y < (ceiling() ?? 0) || y > env.H) return true;
  return wins.some(w => w.z > z && x >= w.l && x < w.r && y >= w.t && y < w.b);
}
// The wall that whoever has this ledge for an anchor or a spot stands at, { side: 'L' or 'R', x }, or null: whether they lean on it or have stood up there.
export function wallOf(ledge) { const x = ledge?.wallSide && ledge.geom()?.wallX; return typeof x === 'number' ? { side: ledge.wallSide, x } : null; }
// The floor may be the very edge of the screen: what is just under it is looked at in the last row then.
const onPage = (ledge, y) => (ledge === FLOOR && y <= floorY() + 2 ? Math.min(y, env.H - 1) : y);
// Whether somebody there would show. `wall`: what they stand at there (wallOf): on that side it is looked at as far as the wall and not into it, or a
// small one, who stands close to it, never would.
export function visibleOn(ledge, x, y, s, wins = windowList(), wall = null) {
  const z = zOfLedge(ledge), half = 8 * s, h = 7 * s;
  const pts = [[x, onPage(ledge, y + 1)], [x - half, y - 2], [x + half, y - 2], [x, y - h], [x - half * 0.6, y - h * 0.7], [x + half * 0.6, y - h * 0.7]];
  const within = px => (!wall ? px : wall.side === 'R' ? Math.min(px, wall.x - 1) : Math.max(px, wall.x));
  return pts.every(([px, py]) => !coveredAt(within(px), py, z, wins));
}
// Whether the point (x, y) of a surface, or of the window it belongs to, shows: on screen, with no
// window in front of it (a climber's wall: abilities/climb.js).
export const showsAt = (ledge, x, y, wins = windowList()) => !coveredAt(x, onPage(ledge, y), zOfLedge(ledge), wins);

// ---------- open air ----------
// Empty space to fly around in: a box of the screen ({ l, t, r, b }) that is between the floor's
// ends (a host can narrow the floor: the website keeps its settings button's corner free), below
// the top (the ceiling, if there is one), above the floor (floor: false leaves that out) and off
// every occluder (windows; a web page's boxes, images, controls and lines of text) except those in
// `skip` (their ids). A world can say there is none at all (air: false: a web page while a modal
// dialog is open).
export function openAir(box, { skip = null, floor = true } = {}) {
  if (current.air === false) return false;
  const f = FLOOR.geom();
  if (box.l < Math.max(0, f.x1) || box.r > Math.min(env.W, f.x2) || box.t < (ceiling() ?? 0) || (floor && box.b > f.y)) return false;
  return !windowList().some(w => overlaps(w, box) && !skip?.has(w.id)) && !busyIn(box);
}
const overlaps = (w, box) => w.r > box.l && w.l < box.r && w.b > box.t && w.t < box.b;
// The occluders a box of the screen overlaps.
export const occludersIn = box => windowList().filter(w => overlaps(w, box));

// ---------- walls ----------
// A wall is where a surface meets something taller: the screen edge or the sandcastle on the
// floor, a higher window rising above a lower window's edge, or the rounded inner ends of the
// search bar. The crab leans its shoulder on it.
export function discoverWalls(ledges = discoverLedges(), wins = windowList()) {
  const walls = [];
  // The floor's own ends (a host can narrow the floor: a page keeps a corner free for its button).
  walls.push({ id: 'floor:edgeL', base: FLOOR, wallSide: 'L', geom: () => { const g = FLOOR.geom(); return { ...g, wallX: g.x1 }; } });
  walls.push({ id: 'floor:castle', base: FLOOR, wallSide: 'R', geom: () => { const g = FLOOR.geom(); return { ...g, wallX: g.x2 }; } });
  for (const l of ledges) {
    if (l.kind === 'pill') {
      // It gets there over the bar's top, then hops down inside.
      const top = ledges.find(x => x.id === l.id.replace(/:in[LR]$/, ''));
      walls.push({ id: l.id, base: top || l, wallSide: l.id.endsWith('R') ? 'R' : 'L', pill: true, inside: l, geom: () => l.geom() });
      continue;
    }
    if (l.kind !== 'edge' && l.kind !== 'floor') continue;
    const z = zOfLedge(l), g = l.geom();
    if (!g) continue;
    for (const w of wins) {
      if (!rises(w, g, z)) continue;
      for (const side of ['R', 'L']) {
        if (!wall(g, w, side)) continue;
        const key = w.id;
        walls.push({ id: `${l.id}|${key}:${side}`, base: l, wallSide: side, geom() {
          const now = l.geom(), b = windowOf(key);
          return now && b && rises(b, now, zOfLedge(l)) ? wall(now, b, side) : null;
        } });
      }
    }
  }
  return walls;
}
const rises = (w, g, z) => w.walkable !== false && w.z > z && w.t < g.y - 9 * env.S && w.b > g.y;
// A wall on the crab's right is the higher window's left side, and the other way round.
function wall(g, b, side) {
  const room = 12 * env.S;
  if (side === 'R') return b.l > g.x1 + room && b.l <= g.x2 ? { x1: g.x1, x2: b.l, y: g.y, wallX: b.l } : null;
  return b.r < g.x2 - room && b.r >= g.x1 ? { x1: b.r, x2: g.x2, y: g.y, wallX: b.r } : null;
}

// Where the rounded end of a bar is at height y.
export function pillWallX(pill, side, y) {
  const R = (pill.b - pill.t) / 2, cy = pill.t + R;
  const dx = Math.sqrt(Math.max(0, R * R - (y - cy) * (y - cy)));
  return side === 'R' ? pill.r - R + dx : pill.l + R - dx;
}

// ---------- undersides: where a companion can hang by its feet (rest 'hang': a bat roosting) ----------
// What the host offers (`undersides` in its snapshot: a window's bottom edge, a title bar's
// bottom, the underside of a line of text), each { id, ownerId, x1, x2, y, room, scale }: room is
// the free height below it (see fits() in companion.js), scale as on a surface. Like ledges, the
// handles keep their identity and look up the latest geometry (null once it's gone). (The website's page
// offers none, so nobody hangs there and its script goes without what that takes.)
export function discoverUndersides() {
  if (import.meta.companionsEmbed) return [];
  refreshWorld();
  return (current.undersides || []).map(({ id, ownerId }) => handleOf(unders, id, () => ({ id, ownerId, kind: 'under', weight: 1, geom: () => {
    const u = (current.undersides || []).find(q => q.id === id);
    return u ? { ...u, s: u.s ?? u.scale } : null;
  } })));
}
// What hangs at (x, y) under it shows: the point it hangs from, and its body below, aren't behind
// a window in front of what it hangs from (visibleOn, upside down).
export function visibleUnder(under, x, y, s, wins = windowList()) {
  if (import.meta.companionsEmbed) return false;
  const z = zOf(under.ownerId), half = 8 * s, h = 7 * s;
  const pts = [[x, y - 1], [x - half, y + 2], [x + half, y + 2], [x, y + h], [x - half * 0.6, y + h * 0.7], [x + half * 0.6, y + h * 0.7]];
  return pts.every(([px, py]) => !coveredAt(px, py, z, wins));
}

// ---------- falling: the highest visible surface below a point ----------
// `ok(ledge)` leaves out surfaces (those it can't land on: landsOn in companion.js); the floor always counts.
export function surfaceBelow(x, y, ledges = discoverLedges(), wins = windowList(), ok = null) {
  return nearestSurface(x, y - 2, Infinity, ledges, wins, ok) || { ledge: FLOOR, g: FLOOR.geom() };
}
// The lowest visible surface between two heights at x (a body's head and feet: what it is let go
// across), or null.
export const surfaceAcross = (x, top, bottom, ledges = discoverLedges(), wins = windowList(), ok = null) => nearestSurface(x, bottom, top, ledges, wins, ok);

// The visible surface at x (or what somebody is on there: standing) closest to the height `from`, from there to the height `to`; null when
// there is none. Every companion that falls asks this, so what a glance at its place rules out goes
// first, and whether a window covers it (a look through all of them) comes last.
function nearestSurface(x, from, to, ledges, wins, ok) {
  const top = Math.min(from, to), bottom = Math.max(from, to), away = g => Math.abs(g.y - from);
  let best = null;
  for (const l of ledges) {
    if (l.kind === 'pill' || l.kind === 'text') continue;   // falls land on solid things
    const g = l.geom();
    if (!g || x < g.x1 || x > g.x2 || g.y < top || g.y > bottom || (best && away(g) >= away(best.g))) continue;
    if (l !== FLOOR && ((ok && !ok(l)) || (coveredAt(x, g.y + 1, zOf(l.ownerId), wins) && !isUnder(l, g, x)))) continue;
    best = { ledge: l, g };
  }
  return best;
}

// ---------- routes made of small steps ----------
// A route is a list of hops between ledges, each short enough for one small jump. Long
// trips with no such route use the fancier ways to travel instead.
export function hopLimits(s) { return { gap: 14 * s, up: 13 * s, down: 34 * s }; }

function hopBetween(A, ga, B, gb, s) {
  const lim = hopLimits(s);
  const dy = gb.y - ga.y;
  if (dy < -lim.up || dy > lim.down) return null;
  // Keep clear of the ends, except on a single point (the caret, the deck chair's seat).
  const ma = ga.x2 - ga.x1 > 16 * s ? 7 * s : 0, mb = gb.x2 - gb.x1 > 16 * s ? 7 * s : 0;
  const aLo = ga.x1 + ma, aHi = ga.x2 - ma, bLo = gb.x1 + mb, bHi = gb.x2 - mb;
  if (aHi < aLo || bHi < bLo) return null;
  const lo = Math.max(aLo, bLo), hi = Math.min(aHi, bHi);
  if (lo <= hi) {                               // one above the other: hop straight up or down
    if (Math.abs(dy) < 2 * s) return null;      // the same height and overlapping: not a hop
    const x = (lo + hi) / 2;
    return { from: A, to: B, takeoff: x, land: x };
  }
  if (bLo > aHi) {                              // B is to the right
    if (bLo - aHi > lim.gap) return null;
    return { from: A, to: B, takeoff: aHi, land: bLo };
  }
  if (aLo - bHi > lim.gap) return null;         // B is to the left
  return { from: A, to: B, takeoff: aLo, land: bHi };
}

export function planRoute(fromLedge, toLedge, s, maxHops = 5, stop) {
  if (fromLedge.id === toLedge.id) return [];
  const prev = hopsFrom(fromLedge, [toLedge], s, maxHops, toLedge.id, stop);
  if (!prev.has(toLedge.id)) return null;
  const route = [];
  for (let h = prev.get(toLedge.id); h; h = prev.get(h.from.id)) route.unshift(h);
  return route;
}
// Which of these surfaces have such a route from one, by their ids: one search for all of them, where planRoute makes one for each.
export function inHops(fromLedge, ledges, s, maxHops = 5, stop) {
  const prev = hopsFrom(fromLedge, ledges, s, maxHops, null, stop);
  return new Set(ledges.map(l => l.id).filter(id => prev.has(id)));
}
// Surface id -> the last hop on the shortest way there (null where it begins), up to `goal` if there is one. `others`: surfaces
// that may not be among the world's own (the caret, the deck chair, a line somebody was put on by hand): a way leads there,
// never on from there.
function hopsFrom(fromLedge, others, s, maxHops, goal, stop) {
  const byId = new Map(discoverLedges().filter(l => l.kind !== 'pill').map(l => [l.id, l])), own = new Set(byId.keys());
  for (const extra of [fromLedge, ...others]) if (!byId.has(extra.id)) byId.set(extra.id, extra);
  const ledges = [...byId.values()], geoms = new Map(ledges.map(l => [l.id, l.geom()]));
  const start = byId.get(fromLedge.id), prev = new Map();
  if (!geoms.get(start.id)) return prev;
  prev.set(start.id, null);
  let frontier = [start];
  for (let depth = 0; depth < maxHops && frontier.length; depth++) {
    const next = [];
    for (const A of frontier) {
      const ga = geoms.get(A.id);
      // Only a stop on the way needs a standing place. A destination
      // can have its own seat, and a direct hop needs no extra checks.
      if (stop && depth) {
        const hop = prev.get(A.id), x = stop(A, ga, hop.land);
        if (x == null || Math.abs(x - hop.takeoff) > hopLimits(s).gap) continue;
        hop.land = x;
      }
      for (const B of ledges) {
        if (prev.has(B.id)) continue;
        const gb = geoms.get(B.id);
        if (!gb) continue;
        if ((A.kind === 'text' || B.kind === 'text') && A.ownerId !== B.ownerId) continue;   // text is reached from inside its own window
        const hop = hopBetween(A, ga, B, gb, s);
        if (!hop) continue;
        // Never through a window: a hop that takes off or lands where a window in front hides
        // the surface (straight down from a window's top onto the one behind it) isn't a route.
        if (!visibleOn(A, hop.takeoff, ga.y, s) || !visibleOn(B, hop.land, gb.y, s)) continue;
        prev.set(B.id, hop);
        if (B.id === goal) return prev;
        if (own.has(B.id)) next.push(B);
      }
    }
    frontier = next;
  }
  return prev;
}
