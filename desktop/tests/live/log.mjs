// What the live test (run.mjs) reads in the app's debug log, and how it judges it. No windows, no
// processes: only log lines in, answers out, so all of this has unit tests (tests/live-log.test.mjs).
//
// The lines it uses (JSON, one a line, `t` in ms since the app started):
//   started, error, quit      the app's own (`overlay` says which page)
//   overlay                   an overlay window: `bounds` in desktop units
//   page                      an overlay's page: `config.unit` desktop units per page pixel
//   world                     what that overlay's page was told is on its screen
//   where                     where each companion is (app/whereabouts.js), in page pixels; the name and the
//                             looks of one somebody made
//   panel                     the settings window: which one it is (`window`), its page (`cast`), `closed`
//   made                      a made companion's file was `saved` or `deleted`, or how many were `loaded`
//   host                      an overlay's page was told something (`event`)
//   regions                   where the companions on that overlay take clicks: each one's parts, in desktop units
//   accept                    that overlay's window begins to take clicks, or lets them through again (`accepting`)
//   pointer, capture, click   a press came to that overlay's page (`type: "down"`, `hit`: on somebody), who was taken
//                             hold of (`companion`, `active`), and who was clicked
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
// Every stretch of time a companion was drawn partly off its screen for longer than a moment: at
// rest more than `rest` ms, on its way (a flight near the top) more than `moving` ms. A paused
// overlay shows nothing, so it ends one.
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
      const resting = settled(c);
      // Coming to rest off the screen counts from when it rested.
      if (s && s.resting === resting) Object.assign(s, { to: e.t, outside: Math.max(s.outside, c.outside), on: c.on ?? s.on });
      else { close(key); open.set(key, { id: c.id, from: e.t, to: e.t, resting, outside: c.outside, on: c.on }); }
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
// Who got a press, by the lines since: `ids` the companions that were taken hold of or clicked, `clicked` those of them
// that were clicked, `lost` when it came to an overlay's page and was on nobody there.
export function pressedIn(entries) {
  const ids = kinds => [...new Set(entries.filter(kinds).map(e => e.companion ?? e.id))], clicked = e => e.kind === 'click';
  const downs = entries.filter(e => e.kind === 'pointer' && e.type === 'down');
  return { ids: ids(e => clicked(e) || (e.kind === 'capture' && e.active && e.companion)), clicked: ids(clicked), lost: downs.some(e => !e.hit) };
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
// Whether it has this name and these looks: a line's companion, or what its file says. Null when it has, else
// what is wrong.
export function notAsMade(c, { name, looks }) {
  if (!c) return 'it is not there';
  if (c.problem) return `its file can't be read (${c.problem})`;
  if (c.name !== name) return `its name is ${c.name}, not ${name}`;
  return c.looks === looks ? null : `it looks different (${c.looks}, not ${looks})`;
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
