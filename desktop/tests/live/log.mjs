// What the live test (run.mjs) reads in the app's debug log, and how it judges it. No windows, no
// processes: only log lines in, answers out, so all of this has unit tests (tests/live-log.test.mjs).
//
// The lines it uses (JSON, one a line, `t` in ms since the app started):
//   started, error, quit      the app's own (`overlay` says which page)
//   overlay                   an overlay window: `bounds` in desktop units
//   page                      an overlay's page: `config.unit` desktop units per page pixel
//   world                     what that overlay's page was told is on its screen
//   where                     where each companion is (app/whereabouts.js), in page pixels, and the drawing fingerprint
//   panel                     the settings window: which one it is (`window`), its page (`cast`), `closed`, or that it stays open
//                             to say what isn't saved (`says_first`), and what that `held`: "closing" or "quit"
//   made                      a made companion's file was `saved` or `deleted`, or how many were `loaded`
//   save_as                   "Save as a file": whether the system's window was asked for and the result (`done` or `code`)
//   failed                    a companion stopped with an error and went off the screen
//   frames                    how many frames an overlay drew at each rate, every 10 s
//   host                      an overlay's page was told something (`event`)
//   attach, mode              an overlay's page got its setup, with the `mode` the screen is in; that is another one now, or Wild's
//                             end is (`until`, and `back`: what comes then), and who wanted it (`by`)
//   regions                   where the companions on that overlay take clicks: each one's parts, in desktop units
//   accept                    that overlay's window begins to take clicks, or lets them through again (`accepting`)
//   pointer, capture, click   a press came to that overlay's page (`type: "down"`, `hit`: on somebody), who was taken
//                             hold of (`companion`, `active`; no `companion`: the snowball), and who was clicked
//   ball, met                 what becomes of the snowball, and how one that it hit took that (app/ball-log.js)
//   stall                     the app keeps what somebody makes again (`over`), after a command that stopped it
//   command                   a test's command was done (src-tauri/src/test_commands.rs), and what came of it:
//   go, show_me, shown, settings_did. What came of a Show me is there twice: from the app, with its number (`ticket`),
//   and from the page that played it, with the companion and the `key`
import fs from 'node:fs';

// The whole lines of `text` as entries; what isn't JSON (another program's output) is left out.
export function parse(text) {
  return text.split('\n').flatMap(line => {
    try { const entry = JSON.parse(line); return entry && typeof entry === 'object' ? [entry] : []; } catch { return []; }
  });
}

// A log file that is still being written.
export class Log {
  constructor(file) { this.file = file; this.entries = []; this.at = 0; this.rest = Buffer.alloc(0); }
  // Reads what was added; returns how many entries there are now (a position for `since`).
  read() {
    let size = 0;
    try { size = fs.statSync(this.file).size; } catch { return this.entries.length; }
    if (size > this.at) {
      const fd = fs.openSync(this.file, 'r'), added = Buffer.alloc(size - this.at);
      const n = fs.readSync(fd, added, 0, added.length, this.at);
      fs.closeSync(fd);
      this.at += n;
      const all = Buffer.concat([this.rest, added.subarray(0, n)]), end = all.lastIndexOf(10) + 1;
      this.entries.push(...parse(all.toString('utf8', 0, end)));
      this.rest = all.subarray(end);
    }
    return this.entries.length;
  }
  since(position = 0) { return this.entries.slice(position); }
  // The last one of a kind, and the first one that is `ok` ({ at, entry }), from a position on.
  last(kind, ok = () => true, from = 0) { const at = this.entries.findLastIndex(e => e.kind === kind && ok(e)); return at >= from ? this.entries[at] ?? null : null; }
  find(ok, from = 0) { const at = this.entries.findIndex((e, i) => i >= from && ok(e)); return at < 0 ? null : { at, entry: this.entries[at] }; }
}

// ---------- one companion ----------
export const companionIn = (where, id) => where?.companions.find(c => c.id === id) ?? null;
// It is somewhere, not on its way, carried or fading.
export const settled = c => Boolean(c && c.shown && !c.moving && !c.held && c.on);
// Rounding, and the pixel Windows' overlay leaves free at the bottom.
const SLACK = 1.5;

// Whether it rests on what belongs to `owner` (`win:1f`), its feet on that edge. Null when it does,
// else what is wrong.
export function notOn(c, owner) {
  if (!c) return 'it is not on this screen';
  if (!c.shown) return 'it is not drawn';
  if (c.moving) return `it is still on its way (to ${c.to})`;
  if (c.owner !== owner) return `it is on ${c.on ?? 'nothing'}, not on ${owner}`;
  if (!c.edge) return `${c.on} is gone from the world`;
  if (Math.abs(c.y - c.edge.y) > SLACK) return `its feet are at y ${c.y}, the edge at ${c.edge.y}`;
  if (c.x < c.edge.x1 - SLACK || c.x > c.edge.x2 + SLACK) return `it is at x ${c.x}, the edge runs from ${c.edge.x1} to ${c.edge.x2}`;
  return null;
}

// Whether its whole body is on the screen. Null when it is, else what is wrong.
export function notOnScreen(c, where) {
  if (!c) return 'it is not on this screen';
  if (!c.shown) return 'it is not drawn';
  if (c.outside <= SLACK) return null;
  const { l, t, r, b } = c.body;
  return `${c.outside} px of its body are off the screen: it is on ${c.on ?? 'its way'} at y ${c.y}, its body from ${l},${t} to ${r},${b}, the screen ${where.width} x ${where.height}`;
}

// Whether it rests on something that is there, with its feet on it and its whole body on the screen.
// Null when it does, else what is wrong.
export function notResting(c, where) {
  if (!c || !c.shown) return notOnScreen(c, where);
  if (c.held) return 'it is held';
  if (!settled(c)) return `it is still on its way (to ${c.to ?? 'wherever it lands'})`;
  if (!c.edge) return `it stands on ${c.on}, which is gone`;
  if (Math.abs(c.y - c.edge.y) > SLACK) return `its feet are at y ${c.y}, the edge it stands on (${c.on}) at ${c.edge.y}`;
  return notOnScreen(c, where);
}

// ---------- the whole run ----------
// How much of a body's width or height is off the screen, 0 to 1.
const partOff = ({ l, t, r, b }, { width, height }) => Math.max(Math.max(-l, r - width) / (r - l), Math.max(-t, b - height) / (b - t));
// Every stretch of time a companion was drawn partly off its screen for longer than a moment: at
// rest more than `rest` ms, on its way (a flight near the top) more than `moving` ms. A paused
// overlay shows nothing, so it ends one. `share`: how much of its body, at most.
export function offScreenSpells(entries, { rest = 1500, moving = 2500 } = {}) {
  const open = new Map(), spells = [];
  const close = key => {
    const s = open.get(key);
    open.delete(key);
    if (s && s.to - s.from > (s.resting ? rest : moving)) spells.push(s);
  };
  for (const e of entries) {
    if (e.kind !== 'where') continue;
    const here = new Set();
    for (const c of e.companions) {
      const key = `${e.overlay} ${c.id}`;
      if (e.paused || !c.shown || c.outside <= SLACK) continue;
      here.add(key);
      const s = open.get(key);
      const resting = settled(c), share = partOff(c.body, e);
      // Coming to rest off the screen counts from when it rested.
      if (s && s.resting === resting) Object.assign(s, { to: e.t, outside: Math.max(s.outside, c.outside), share: Math.max(s.share, share), on: c.on ?? s.on });
      else { close(key); open.set(key, { id: c.id, from: e.t, to: e.t, resting, outside: c.outside, share, on: c.on }); }
    }
    for (const key of [...open.keys()]) if (key.startsWith(`${e.overlay} `) && !here.has(key)) { open.get(key).to = e.t; close(key); }
  }
  for (const key of [...open.keys()]) close(key);
  return spells;
}

// Who of `ids` the last lines don't show anywhere (every overlay's own last line; a paused one shows
// nobody, but still says who is there).
export function absent(entries, ids) {
  const last = new Map(entries.filter(e => e.kind === 'where').map(e => [e.overlay, e]));
  return ids.filter(id => ![...last.values()].some(line => companionIn(line, id)));
}

// How many ms a companion has been resting in the same place by the last of these lines (one overlay's `where`).
export function restedFor(lines, id) {
  const end = lines.at(-1), last = companionIn(end, id);
  const same = c => settled(c) && c.idle && c.x === last.x && c.y === last.y;
  const since = lines[lines.findLastIndex(line => line.paused || !same(companionIn(line, id))) + 1];
  return since ? end.t - since.t : 0;
}

// ---------- clicks ----------
// What takes clicks at a point (desktop units) by a `regions` line, in words, and whose parts it is in (`ids`).
export function drawnAt(regions, { x, y }) {
  const away = p => Math.hypot(Math.max(p.left - x, 0, x - p.right + 1), Math.max(p.top - y, 0, y - p.bottom + 1));
  const all = Object.entries(regions?.by_id ?? {}).map(([id, parts]) => ({ id, parts: parts.length, far: Math.round(Math.min(...parts.map(away))), there: parts.some(p => away(p) === 0) }));
  const ids = all.filter(c => c.there).map(c => c.id);
  return { ids, text: ids.length ? `by the log a part of ${ids.join(' and one of ')} is there`
    : `by the log nothing of anyone is there (${all.map(c => `${c.id} has ${c.parts} ${c.parts === 1 ? 'part' : 'parts'}, ${c.far} away`).join(', ') || 'nobody takes clicks anywhere'})` };
}
// The one thing there is that is no companion and takes clicks: its id in the app's lines.
export const SNOWBALL = 'snowball';
// Who got a press, by the lines since: `ids` the companions (or the snowball) that were taken hold of or clicked, `clicked` those of them
// that were clicked, `lost` when it came to an overlay's page and was on nobody there.
export function pressedIn(entries) {
  const ids = kinds => [...new Set(entries.filter(kinds).map(e => e.companion ?? e.id ?? SNOWBALL))], clicked = e => e.kind === 'click';
  const downs = entries.filter(e => e.kind === 'pointer' && e.type === 'down');
  return { ids: ids(e => clicked(e) || (e.kind === 'capture' && e.active)), clicked: ids(clicked), lost: downs.some(e => !e.hit) };
}

// ---------- hours ----------
// How long (ms) before the long run finds something wrong with a companion:
export const PATIENCE = {
  gone: 20000,        // it is in no overlay's lines, though it has to be there (loading its design takes a moment)
  hidden: 60000,      // it is there but not drawn (a way through a wormhole hides it for a few seconds)
  // On the same spot. Between two things it does it rests 9 s, or 18 after something big, a little longer while it does
  // something of its own there, and of what it does then six in seven are going somewhere: ten minutes are about 30 turns.
  still: 10 * 60000,
  moving: 3 * 60000,  // on its way to the same place (on a busy computer the longest ways take half a minute)
};
// Every stretch of time in which that was so for longer: [{ id, what, from, to, where }], `what` as in PATIENCE.
// `expected`: who has to be there, [{ t, ids }], each from its time on. While an overlay is paused nobody does anything.
export function stuckSpells(entries, expected, patience = PATIENCE) {
  const open = new Map(), spells = [], last = new Map();
  const close = key => {
    const s = open.get(key);
    open.delete(key);
    if (s.to - s.from > patience[s.what]) spells.push(s);
  };
  // The states that hold in one line, or for `whose` other list: those that held before and don't now are over.
  function now(whose, t, states) {
    for (const [key, s] of open) if (s.whose === whose && states.get(key)?.where !== s.where) close(key);
    for (const [key, state] of states) { if (open.has(key)) open.get(key).to = t; else open.set(key, { ...state, whose, from: t, to: t }); }
  }
  let nth = -1;
  for (const e of entries) {
    if (e.kind !== 'where') continue;
    last.set(e.overlay, e);
    while (expected[nth + 1]?.t <= e.t) nth++;
    const missing = (expected[nth]?.ids ?? []).filter(id => ![...last.values()].some(line => companionIn(line, id)));
    now('expected', e.t, new Map(missing.map(id => [`${id} gone`, { id, what: 'gone', where: null }])));
    const states = new Map(), add = (c, what, where) => states.set(`${e.overlay} ${c.id} ${what}`, { id: c.id, what, where });
    if (!e.paused) for (const c of e.companions) {
      if (!c.shown) add(c, 'hidden', c.on);
      else if (c.moving) add(c, 'moving', c.to);
      // (Along what it stands on: a window takes it along when it moves.)
      else add(c, 'still', `${c.on} ${Math.round(c.x - (c.edge?.x1 ?? 0))},${Math.round(c.y - (c.edge?.y ?? 0))}`);
    }
    now(e.overlay, e.t, states);
  }
  for (const key of [...open.keys()]) close(key);
  return spells.map(({ whose, ...s }) => s).sort((a, b) => a.from - b.from);
}

// The times an overlay's page said nothing for longer than `most` ms: [{ overlay, from, to }]. It says where everyone is
// once a second. (While it is paused it may be let to only now and then.)
export function silences(entries, most = 60000) {
  const last = new Map(), found = [];
  const heard = (overlay, t) => {
    const before = last.get(overlay);
    if (before && !before.paused && t - before.t > most) found.push({ overlay, from: before.t, to: t });
  };
  for (const e of entries) if (e.kind === 'where') { heard(e.overlay, e.t); last.set(e.overlay, e); }
  const end = entries.findLast(e => e.t)?.t;
  for (const overlay of last.keys()) heard(overlay, end);
  return found.sort((a, b) => a.from - b.from);
}

// The lines of a text in that window which the app named as places for companions, each name once. (With every scroll all
// lines get new names: src-tauri/src/system/spots.rs, line_seats.)
export const linesNamed = (entries, window) => new Set(entries.flatMap(e => (e.kind === 'world' ? e.world.surfaces.filter(s => s.kind === 'text' && s.ownerId === window).map(s => s.id) : [])));

// The times a page started again in the same window: [{ overlay, t }], an overlay's or the settings window's
// ('settings'). A window made anew has a new page: overlays are when a monitor changes, which has a line of its own, and
// the settings window is each time it opens, after a line that it closed.
export function restarts(entries) {
  const started = new Set(), found = [];
  for (const e of entries) {
    if (e.kind === 'overlay') started.delete(e.overlay);
    if (e.kind === 'panel' && e.closed) started.delete('settings');
    if (e.kind !== 'started') continue;
    if (started.has(e.overlay)) found.push({ overlay: e.overlay, t: e.t });
    started.add(e.overlay);
  }
  return found;
}

// The Show mes nobody answered within `wait` ms, and of those at the end only the ones that had as long: [{ id, key, t }].
export function unanswered(entries, wait = 6 * 60000) {
  const end = entries.findLast(e => e.t)?.t, answers = new Map(entries.filter(e => e.kind === 'shown' && e.ticket != null).map(e => [e.ticket, e.t]));
  return entries.filter(e => e.kind === 'show_me' && e.ticket != null && (answers.get(e.ticket) ?? end) - e.t > wait).map(({ id, key, t }) => ({ id, key, t }));
}

// ---------- Show me ----------
// What came of the first Show me of `key` in `entries` (those since it was asked for). The app gives
// each one a number (`ticket`) and says it again with the answer, so an answer to another one never
// counts. `answered`, `played` and `reason` are what it said (`answeredAt`: where in `entries`), and
// from the lines of the overlay it played on: whether it set off, and how far and how high it got
// from `start`, where it was before (else its first line). `ms`: how long after it was asked for the
// answer came. `what`: the key its page says it played, in the line of its own (null without one).
export function showMeResult(entries, id, key, start = null) {
  const asked = entries.findIndex(e => e.kind === 'show_me' && e.id === id && e.key === key), { ticket, overlay } = entries[asked] ?? {};
  const answeredAt = asked < 0 || ticket == null ? -1 : entries.findIndex((e, i) => i > asked && e.kind === 'shown' && e.ticket === ticket);
  const answer = entries[answeredAt];
  const lines = asked < 0 ? [] : entries.slice(asked).filter(e => e.kind === 'where' && e.overlay === overlay).map(e => companionIn(e, id)).filter(c => c?.shown);
  const from = start ?? lines[0], page = asked < 0 ? null : entries.find((e, i) => i > asked && e.kind === 'shown' && e.id === id);
  return { answered: Boolean(answer), answeredAt, played: answer?.played ?? null, reason: answer?.reason || null, what: page?.key ?? null,
    ms: answer ? Math.round(answer.t - entries[asked].t) : null, setOff: lines.some(c => c.moving),
    far: Math.round(Math.max(0, ...lines.map(c => Math.hypot(c.x - from.x, c.y - from.y)))), rise: Math.round(Math.max(0, ...lines.map(c => from.y - c.y))) };
}
// The app said it has no room for it here (`room`: runtime/showme.js), and the companion stayed.
export const declined = r => r.answered && r.played === false && r.reason === 'room' && !r.setOff;
// Null when it played and travelled: at least `least` px, and `rise` px up for a way through the air.
// Else what is wrong. Both have to be so: a trip counts for nothing when the app says it didn't play.
export function notShown(r, { least = 5, rise = 0 } = {}) {
  const did = !r.setOff ? 'never set off' : r.far < least ? `got only ${r.far} px far` : r.rise < rise ? `never left the ground (${r.rise} px up)` : null;
  if (!r.answered) return `the app never answered (the companion ${did ?? 'travelled'})`;
  if (!r.played) return `the app says it did not play${r.reason ? `: ${r.reason}` : ', and gives no reason'} (the companion ${did ?? 'travelled'})`;
  return did && `the app says it played, but the companion ${did}`;
}
// Null when `key`, a move it does on the spot, is what played, and to its end: that is at least `least` ms after it was asked
// for. Else what is wrong.
export function notPlayed(r, key, least) {
  if (!r.answered) return 'the app never answered';
  if (r.what && r.what !== key) return `it was ${r.what} that played, not ${key}`;
  if (!r.played) return `the app says ${key} did not play${r.reason ? `: ${r.reason}` : ', and gives no reason'}`;
  if (!r.what) return `the app says it played, but its page does not say that it was ${key}`;
  return r.ms < least ? `${key} was over after ${r.ms} ms, and it takes ${least} at least` : null;
}

// ---------- one somebody made ----------
// A file has a name and a drawing. Only the drawing fingerprint goes into a position report.
const different = (c, looks) => c.looks === looks ? null : `it looks different (${c.looks}, not ${looks})`;
export function notAsMade(c, { name, looks }) {
  if (!c) return 'it is not there';
  if (c.problem) return `its file can't be read (${c.problem})`;
  if (c.name !== name) return `its name is ${c.name}, not ${name}`;
  return different(c, looks);
}
export function notAsDrawn(c, { looks }) {
  if (!c) return 'it is not there';
  if ('name' in c) return 'its name was logged';
  return different(c, looks);
}
// Whether nobody moved while an overlay was paused, from its lines (`ids`: who has to be there). Null when nobody
// did, else what is wrong.
export function notStill(lines, ids) {
  for (const line of lines) for (const id of ids) {
    const c = companionIn(line, id), first = companionIn(lines[0], id);
    if (!line.paused) return 'it was not paused all the time';
    if (!c || !first) return `${id} went missing`;
    if (c.x !== first.x || c.y !== first.y) return `${id} went from ${first.x},${first.y} to ${c.x},${c.y}`;
  }
  return null;
}
// Whether it stayed where it is all through these lines (one overlay's `where`). Null when it did, else what is wrong.
export function notInPlace(lines, id) {
  const first = companionIn(lines[0], id);
  for (const line of lines) {
    const c = companionIn(line, id);
    if (!c) return `${id} went missing`;
    if (!settled(c)) return `${id} left its place on ${first.on ?? 'its way'}${c.to ? ` for ${c.to}` : ''}`;
    if (Math.abs(c.x - first.x) > SLACK || Math.abs(c.y - first.y) > SLACK) return `${id} went from ${first.x},${first.y} to ${c.x},${c.y}`;
  }
  return null;
}
// How many ms after the last command `todo` was done the file of `id` was last saved. Null when it wasn't since.
export function savedAfter(entries, todo, id) {
  const asked = entries.findLast(e => e.kind === 'command' && !e.error && JSON.parse(e.line).do === todo);
  const saved = entries.findLast(e => e.kind === 'made' && e.event === 'saved' && e.id === id);
  return asked && saved && saved.t >= asked.t ? Math.round(saved.t - asked.t) : null;
}

// ---------- windows ----------
// A window as the system tells it (`frame` in desktop units) in an overlay's page pixels.
export function toPage(frame, { bounds, unit }) {
  return { l: (frame.x - bounds.left) / unit, t: (frame.y - bounds.top) / unit,
    r: (frame.x + frame.width - bounds.left) / unit, b: (frame.y + frame.height - bounds.top) / unit };
}
// The top edges of a window in a world (more than one where a camera notch cuts it).
export const topsOf = (world, owner) => (world?.surfaces ?? []).filter(s => s.ownerId === owner && s.kind === 'edge' && s.id.endsWith(':top'));

// ---------- pictures ----------
// The share of the pixels of `box` ({ l, t, r, b } in the picture's pixels) near one of `colors`
// ([r, g, b]). `picture` is { width, height, data } in RGBA.
export function shareOf(picture, box, colors, near = 40) {
  let all = 0, hits = 0;
  const l = Math.max(0, Math.round(box.l)), r = Math.min(picture.width, Math.round(box.r));
  const t = Math.max(0, Math.round(box.t)), b = Math.min(picture.height, Math.round(box.b));
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) {
    const i = (y * picture.width + x) * 4;
    all++;
    if (colors.some(c => c.every((v, k) => Math.abs(v - picture.data[i + k]) <= near))) hits++;
  }
  return all ? hits / all : 0;
}
