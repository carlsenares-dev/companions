// The overlays in a Space of their own (src-tauri/src/overlay/space.rs), looked at from outside on a real Mac (own-space.mjs starts it):
// another program's window goes to full screen and back, and the overlay has to stay where it is while everything else slides along, and
// the companions on it where they stand; Mission Control and the like open, and it has to be gone soon and there again afterwards. Where
// it isn't in that Space it has to do what it does without one: that is looked at first. The windows are read in the window list, every
// few ms (own-space.swift), and what the companions are told in the app's log. The app, the windows, the helpers and the clock are handed
// in, so tests/live-own-space.test.mjs plays all of it on a made-up desktop.
import { driving, NotTested } from './driving.mjs';
import { companionIn, notOn, notResting } from './log.mjs';

export const LIMITS = {
  gone: 550,     // the longest an overlay may still be there after Mission Control was asked for (ms). On macOS 27 its sign comes up to
                 // 280 ms late, and the app looks every 250 ms while nothing happens
  back: 1500,    // and may take to be there again, from when the end of it was asked for
  unlocked: 4000,   // the same after the screen saver and the lock, which the system says in its own time
  still: 1800,   // the longest the companions' world may stand still for one slide (src-tauri/src/overlay/space.rs, and a look)
};
const LEVEL = 21;            // the overlays' layer (src-tauri/src/overlay/macos.rs)
const SLID = 50;             // a window that got so many points to the side went with its Space
const SAVER = 1000;          // kCGScreenSaverWindowLevel: the windows of the screen saver and the lock screen are above it
const HEARD = 1200;          // a page says where its companions are whenever that changes, and once a second in any case (app/whereabouts.js)
const WORDS = { 'Mission Control': 'com.apple.expose.awake', "one app's windows": 'com.apple.expose.front.awake', 'show desktop': 'com.apple.showdesktop.awake' };

// ---------- what was seen ----------
// own-space.swift's looks, each with when it was: `at`, in ms since `from`. One in which the system listed no window at all says nothing.
export const seenIn = ({ states, looks }, from) => looks.map(([at, n]) => ({ at: (at - from) / 1e6, ...states[n] })).filter(look => look.any);
const rowOf = (look, kind, number) => look[kind].find(([its]) => its === number);
const placeOf = ([, , x, y, width, height]) => `${Math.round(x)},${Math.round(y)} ${Math.round(width)} x ${Math.round(height)}`;
// The overlays on the screen in a look: the numbers of their windows.
export const overlaysIn = look => (look?.app ?? []).filter(([, layer]) => layer === LEVEL).map(([number]) => number);

// Where a window was all through the looks: how far to the left and to the right, at how many different places, and in how many looks
// it wasn't on the screen (`first`: when that was for the first time).
export function pathOf(looks, kind, number) {
  const rows = looks.map(look => rowOf(look, kind, number)), there = rows.filter(Boolean), missing = looks.filter((_, i) => !rows[i]);
  return { left: Math.min(...there.map(row => row[2])), right: Math.max(...there.map(row => row[2])), places: [...new Set(there.map(placeOf))],
    there: there.length, missing: missing.length, first: missing[0]?.at ?? null };
}
export const slid = path => path.there > 0 && path.right - path.left > SLID;
export function inWords(path) {
  if (!path.there) return 'was never on the screen';
  const where = path.places.length === 1 ? `stayed at ${path.places[0]}` : `went from x ${Math.round(path.left)} to ${Math.round(path.right)}`;
  return path.missing ? `${where}, and was missing in ${path.missing} of ${path.there + path.missing} looks, from ${Math.round(path.first)} ms on` : where;
}
export const isStill = path => path.places.length === 1 && !path.missing;
// How closely it was looked at.
export const closely = looks => `${looks.length} looks, at most ${Math.round(Math.max(0, ...looks.slice(1).map((look, i) => look.at - looks[i].at)))} ms apart`;

// When an overlay went after `opened` and came back after `closed`, in ms since each (null: it didn't), and what is wrong with that.
export function awayAndBack(looks, number, { opened, closed, limits = LIMITS }) {
  const isThere = look => Boolean(rowOf(look, 'app', number)), before = looks.filter(look => look.at < opened), during = looks.filter(look => look.at >= opened && look.at < closed), after = looks.filter(look => look.at >= closed);
  const went = during.findIndex(look => !isThere(look)), came = after.findIndex(isThere);
  const gone = went < 0 ? null : during[went].at - opened, back = came < 0 ? null : after[came].at - closed;
  const problems = [];
  if (!before.length || !before.every(isThere)) problems.push('it was not there before');
  if (gone === null) problems.push('it stayed');
  else {
    if (gone > limits.gone) problems.push(`it was still there for ${Math.round(gone)} ms`);
    const again = during.slice(went).find(isThere);
    if (again) problems.push(`it was there again ${Math.round(again.at - opened)} ms after the start, while the windows were still put aside`);
  }
  if (back === null) problems.push('it did not come back');
  else {
    if (back > limits.back) problems.push(`it took ${Math.round(back)} ms to come back`);
    const lost = after.slice(came).find(look => !isThere(look));
    if (lost) problems.push(`it went once more, ${Math.round(lost.at - closed)} ms after the end`);
  }
  return { gone, back, problems };
}

// The system's own windows that weren't there before `opened`: [{ what, from, to }], in ms since then.
export function signsIn(looks, opened) {
  const words = ([program, layer, ...place]) => `${program} at layer ${layer}, ${placeOf([0, 0, ...place])}`;
  const known = new Set(looks.filter(look => look.at < opened).flatMap(look => look.system.map(words))), signs = new Map();
  for (const look of looks.filter(one => one.at >= opened)) for (const what of new Set(look.system.map(words))) {
    if (known.has(what)) continue;
    if (!signs.has(what)) signs.set(what, { what, from: look.at - opened });
    signs.get(what).to = look.at - opened;
  }
  return [...signs.values()];
}
const signsInWords = signs => signs.map(({ what, from, to }) => `${what}: ${Math.round(from)} to ${Math.round(to)} ms`).join('; ') || 'none';
// When an ordinary window was first elsewhere than before, in ms since `opened`. Null when it never was.
export function stirred(looks, number, opened) {
  const place = look => { const row = rowOf(look, 'test', number); return row ? placeOf(row) : 'away'; }, before = looks.findLast(look => look.at < opened);
  const first = before && looks.find(look => look.at >= opened && place(look) !== place(before));
  return first ? first.at - opened : null;
}

// What became of a companion, from an overlay's `where` lines: one piece for each time it was on something else, on its way, or more than
// 3 px further. `from` on the clock of `qpc`.
export function wayOf(lines, id, from) {
  const told = [];
  let last = null;
  for (const line of lines) {
    const c = companionIn(line, id), is = !c ? 'not there' : !c.shown ? 'not drawn' : `${c.on ? `on ${c.on}` : 'in the air'}${c.moving ? ', on its way' : ''}${c.thrown ? ', thrown off' : ''}`;
    const isNew = !last || is !== last.is || (c && Math.hypot(c.x - last.x, c.y - last.y) > 3);
    if (!isNew) continue;
    last = { is, x: c?.x ?? 0, y: c?.y ?? 0 };
    told.push(`${Math.round((line.qpc - from) / 1e6)} ms: ${is}${c ? ` at ${Math.round(c.x)},${Math.round(c.y)}` : ''}${line.paused ? ' (paused)' : ''}`);
  }
  return told;
}

// Where the edges of a window begin in a world that the app told an overlay's page. Null when the window isn't in it.
export function edgeIn(world, key) {
  const its = world.surfaces.filter(surface => surface.ownerId === key);
  return its.length ? Math.min(...its.map(surface => surface.x1)) : null;
}
// What the companions on an overlay were told while everything on its display slid, from the app's log: they have to stand still as long as
// that goes on, so none of their worlds may have `window` ({ key, at }: where its edge begins) beside its place. `standing`: where each was
// before. `meanwhile`: { overlay, key }, a window on another display that somebody moves then. Nothing stands still there. `heard`: whether
// the page said where they are, then or within a moment.
export function stoodStill(entries, { overlay, asked, window, standing, meanwhile = null }) {
  const ms = entry => Math.round((entry.qpc - asked) / 1e6), problems = [], slides = (e, on) => e.kind === 'slide' && e.overlay === overlay && e.on === on;
  const begun = entries.findIndex(e => slides(e, true)), ended = entries.findLastIndex(e => slides(e, false));
  if (begun < 0) problems.push('the app did not notice that the Spaces slid');
  else if (ended < begun) problems.push("the companions' world did not go on again");
  else {
    const still = ms(entries[ended]) - ms(entries[begun]);
    if (still > LIMITS.still) problems.push(`the companions' world stood still for ${still} ms`);
  }
  const swept = entries.filter(e => e.kind === 'world' && e.overlay === overlay).map(e => ({ at: ms(e), far: (edgeIn(e.world, window.key) ?? window.at) - window.at })).filter(({ far }) => Math.abs(far) > SLID);
  if (swept.length) problems.push(`the companions were told ${swept.length} times that the other window slid, from ${swept[0].at} ms on, as far as ${Math.round(Math.max(...swept.map(({ far }) => Math.abs(far))))} px`);
  const until = entries.slice(0, Math.max(ended, 0)), others = entries.filter(e => e.kind === 'slide' && e.overlay !== overlay);
  if (others.length) problems.push('the companions on another display stood still as well');
  for (const before of standing) {
    const gone = until.filter(e => e.kind === 'where' && e.overlay === overlay).map(line => ({ line, now: companionIn(line, before.id) })).find(({ now }) => !now?.shown || Math.hypot(now.x - before.x, now.y - before.y) > 3);
    if (gone) problems.push(`${before.id} did not stay at ${Math.round(before.x)},${Math.round(before.y)}: after ${ms(gone.line)} ms it was ${gone.now?.shown ? `at ${Math.round(gone.now.x)},${Math.round(gone.now.y)}` : 'not there'}`);
  }
  if (begun < 0 || ended < begun) return { problems, said: '', heard: false };
  const heard = entries.slice(begun).some(e => e.kind === 'where' && e.overlay === overlay && ms(e) <= ms(entries[ended]) + HEARD);
  let said = `the companions stood still from ${ms(entries[begun])} to ${ms(entries[ended])} ms`;
  if (meanwhile) {
    const places = new Set(until.slice(begun).filter(e => e.kind === 'world' && e.overlay === meanwhile.overlay).map(e => edgeIn(e.world, meanwhile.key)).filter(at => at !== null));
    if (places.size < 2) problems.push('meanwhile those on the other display were not told of the window that moved there');
    said += `, and those on the other display were told ${places.size} places of a window that moved there`;
  }
  return { problems, said, heard };
}

// ---------- what is tried ----------
// start(which): app.mjs startApp(), for 'ordinary', whose overlays stay in the Spaces that everybody has, or 'own'; ids: three companions
// that stand on things; windows: windows.mjs openHelper(); more: another one, a program of its own; helper: own-space.swift as
// own-space.mjs has it; films: { start(name), end(name, asked) }, which answers what there is to say about it or null; display(): adds a
// second one and answers { frame, takeAway() }; restartDock(): ends it, and it is there again; work: the work area; clock: { now(),
// sleep(ms) }. What came of it goes into
// `told` as it goes on: `results`, [{ name, status: 'pass' | 'FAIL' | 'not tested', detail }], and `ways`, what became of the companions
// meanwhile, [{ what, id, way }].
export async function ownSpace({ start, ids, windows, more, helper, films, display, restartDock, work, clock, told: { results, ways }, tell = () => {} }) {
  const { sleep } = clock;
  let app = null, log = null;
  const { until, ask, openSettings, closeSettings, byHand, quit } = driving({ clock, running: () => app });
  const primary = () => log.last('overlay', e => e.primary)?.overlay;
  const where = (from = 0, overlay = primary()) => log.last('where', e => e.overlay === overlay, from);
  let fills = null, other = null, isFull = false;    // the window that goes to full screen, and the one that doesn't
  let edge = null;                                   // where that one's upper edge begins for the companions, as long as nothing slides
  let unplaced = [];                                 // who found no place in the check that runs, and why
  // (Looked at before each slide: when a display comes or goes, the system puts the windows elsewhere.)
  function findEdge(overlay = primary()) {
    log.read();
    const last = log.last('world', e => e.overlay === overlay && edgeIn(e.world, other.key) !== null);
    if (!last) throw new Error('the app has not told its page of the other window');
    edge = edgeIn(last.world, other.key);
  }

  async function check(name, doing) {
    let status = 'pass', detail;
    const from = log.read();
    unplaced = [];
    try { detail = await doing(); } catch (e) { status = e instanceof NotTested ? 'not tested' : 'FAIL'; detail = e.message; }
    log.read();
    const ended = log.find(e => e.kind === 'own_space' && !e.on, from)?.entry;
    if (ended) { status = 'FAIL'; detail = `the overlays left their own Space (${ended.why}); ${detail}`; }
    results.push({ name, status, detail });
    tell(`${status}: ${name}: ${detail}`);
    if (isFull) await change(false).catch(e => tell(`the window did not come back from full screen: ${e.message}`));
  }
  const fails = problems => { if (problems.length) throw new Error(problems.join('; ')); };

  // Looks at the window list while `doing(ms)` does something; `ms()` is how long that has been going on, on the helper's clock.
  async function during(doing) {
    const from = await helper.clock(), mark = log.read(), ms = at => (at - from) / 1e6;
    await helper.watch(app.pid, windows.pid);
    await doing(ms);
    const looks = seenIn(await helper.watched(), from);
    log.read();
    if (!looks.length) throw new NotTested('the system listed no windows');
    return { looks, entries: log.since(mark), from };
  }
  const overlaysNow = async () => overlaysIn((await during(() => sleep(300))).looks.at(-1));
  async function untilThere(count) {
    for (let times = 0; times < 60; times++) { if ((await overlaysNow()).length === count) return; await sleep(200); }
    throw new Error(`there are ${(await overlaysNow()).length} overlays on the screen, not ${count}`);
  }

  // The window goes to full screen, or comes back. `film`: the name of the film that is taken of it. `moving`: one that somebody moves then.
  async function change(into, { film = null, moving = null } = {}) {
    let answer, asked;
    if (film) await films.start(film);
    const seen = await during(async () => {
      await sleep(300);
      asked = await helper.clock();
      [answer] = await Promise.all([windows.fullScreen(fills), moving && toAndFro(moving)]);
      await sleep(1500);
    });
    const filmed = film ? await films.end(film, asked) : null;
    isFull = answer.full;
    if (answer.full !== into) throw new NotTested(`the window did not ${into ? 'go to full screen' : 'come back from full screen'}: ${answer.why ?? 'the system refused'}`);
    return { ...seen, asked, filmed };
  }
  async function toAndFro(window) {
    const { x, y } = window.frame;
    for (let i = 1; i <= 40; i++) { await more.drag(window, { x: x + 4 * (20 - Math.abs(20 - i)), y }); await sleep(30); }
  }
  // To another Space, by the keys for that: the one to the left or to the right.
  async function turn(to) {
    let asked;
    const seen = await during(async () => {
      await sleep(300);
      asked = await helper.turn(to).catch(e => { throw new NotTested(e.message); });
      await sleep(2000);
    });
    return { ...seen, asked };
  }
  // The Spaces slide, each time in another way: [in words, what has them do it]. The overlays have to stay, and who is on them as well. `on`:
  // the overlay of the display where that is. `moving`: a window on the first one that is moved meanwhile, when that is another one.
  async function staysWhile(what, times, { on = primary(), moving = null } = {}) {
    const problems = [], said = [], unproven = [];
    for (const [way, doing] of times) {
      // (Who stands on the window that goes to full screen itself isn't asked about, nor who is somewhere on the way. On the second display
      // nobody has to be.)
      log.read();
      const before = where(0, on), standing = (before ? ids : []).map(id => companionIn(before, id)).filter(c => c && c.owner !== fills.key && !notResting(c, before));
      const { looks, entries, asked, filmed } = await doing(), there = overlaysIn(looks[0]), beside = pathOf(looks, 'test', other.id), lines = entries.filter(e => e.kind === 'where' && e.overlay === on);
      if (!there.length) problems.push(`${way}: no overlay was on the screen`);
      for (const number of there) { const path = pathOf(looks, 'app', number); if (!isStill(path)) problems.push(`${way}: the overlay ${inWords(path)}`); }
      const still = stoodStill(entries, { overlay: on, asked, window: { key: other.key, at: edge }, standing, meanwhile: moving && { overlay: primary(), key: moving.key } });
      if (slid(beside)) problems.push(...still.problems.map(one => `${way}: ${one}`));
      else unproven.push(`${way}: the other window ${inWords(beside)} and did not slide, so this says nothing`);
      if (on === primary() && !standing.length) unproven.push(`${way}: no companion stood anywhere before, so nothing is known of them`);
      if (standing.length && still.said && !still.heard) unproven.push(`${way}: nothing was heard of the companions meanwhile`);
      if (lines.at(-1)?.paused) problems.push(`${way}: the overlay is paused`);
      if (on === primary()) for (const id of ids) ways.push({ what: `${what}, ${way}`, id, way: wayOf(lines, id, asked) });
      said.push(`${way}: the other window ${inWords(beside)}, ${still.said || 'the app did not say so'} (${closely(looks)}${filmed ? `; ${filmed}` : ''})`);
      await sleep(1000);
    }
    fails(problems);
    unproven.push(...unplaced);
    if (unproven.length) throw new NotTested(unproven.join('; '));
    return said.join('; ');
  }
  // To full screen and back.
  function staysThrough(what, { film = null, on = primary(), moving = null } = {}) {
    findEdge(on);
    return staysWhile(what, [['to full screen', () => change(true, { film: film && `${film}-into`, moving })], ['back', () => change(false, { film: film && `${film}-back`, moving })]], { on, moving });
  }

  // Opens and closes one of WORDS. Returns the looks and when each was asked for.
  async function putAside(what, film = null) {
    await sleep(5000);       // (the app looks around less often while nothing happens)
    let opened, closed, clock;
    if (film) await films.start(film);
    const seen = await during(async ms => {
      await sleep(300);
      clock = await helper.dock(WORDS[what]).catch(e => { throw new NotTested(e.message); });
      opened = ms(clock);
      await sleep(2500);
      closed = ms(await helper.dock(WORDS[what]));
      await sleep(2500);
    });
    const filmed = film ? await films.end(film, clock) : null, moved = stirred(seen.looks, other.id, opened), signs = signsIn(seen.looks, opened);
    if (moved === null && !signs.length) throw new NotTested(`${what} did not open`);
    return { ...seen, opened, closed, moved, signs, filmed };
  }
  async function hidesIn(what, { times = 1, film = null } = {}) {
    const problems = [], said = [];
    for (let nth = 1; nth <= times; nth++) {
      const { looks, entries, opened, closed, moved, signs, filmed } = await putAside(what, film), there = overlaysIn(looks[0]), each = there.map(number => awayAndBack(looks, number, { opened, closed }));
      if (!there.length) problems.push('no overlay was on the screen');
      problems.push(...each.flatMap(one => one.problems));
      if (entries.some(e => e.kind === 'slide')) problems.push('the app took it for Spaces that slide');
      const went = key => each.map(one => (one[key] === null ? 'never' : Math.round(one[key]))).join(' and ');
      said.push(`gone after ${went('gone')} ms (the windows moved after ${moved === null ? 'no time that was seen' : `${Math.round(moved)} ms`}), back ${went('back')} ms after its end; windows of the system: ${signsInWords(signs)}${filmed ? `; ${filmed}` : ''}`);
    }
    if (problems.length) throw new Error(`${problems.join('; ')}. ${said.join('. ')}`);
    return said.join('. ');
  }

  // What an overlay does where it isn't in a Space of its own: in full screen, and in Mission Control.
  async function behaves() {
    const into = await change(true), [number] = overlaysIn(into.looks[0]);
    if (number === undefined) throw new Error('no overlay was on the screen');
    const back = await change(false), { looks, opened, closed, signs } = await putAside('Mission Control'), aside = awayAndBack(looks, number, { opened, closed });
    const isThere = look => (overlaysIn(look).includes(number) ? 'there' : 'gone'), after = ms => `after ${Math.round(ms)} ms`;
    return { does: { 'in full screen': isThere(into.looks.at(-1)), 'back from it': isThere(back.looks.at(-1)), 'in Mission Control': aside.gone === null ? 'there' : 'gone', 'after Mission Control': isThere(looks.at(-1)) },
      // ("Also in full screen" is off: it has to be gone there, and only there.)
      problems: [isThere(into.looks.at(-1)) === 'there' && 'it stayed in full screen', isThere(back.looks.at(-1)) === 'gone' && 'it did not come back from full screen'].filter(Boolean),
      text: `to full screen it ${inWords(pathOf(into.looks, 'app', number))}; back it ${inWords(pathOf(back.looks, 'app', number))}; in Mission Control it ${aside.gone === null ? 'stayed' : `was gone ${after(aside.gone)} and back ${aside.back === null ? 'never' : after(aside.back)}`}; windows of the system: ${signsInWords(signs)}` };
  }

  async function go(id, to) {
    const { entry, at } = await ask(`${id} was sent to ${to}`, { do: 'go', id, to }, from => log.find(e => e.kind === 'go' && e.id === id && e.to === to, from), 5000);
    if (!entry.found) throw new Error(`${id} finds no place on ${to}`);
    const here = () => companionIn(where(at), id);
    await until(`${id} was sent to ${to}`, () => notResting(here(), where(at)) ?? (to === 'floor' ? (here().on === 'floor' ? null : `it is on ${here().on}`) : notOn(here(), to)), 60000);
  }
  // One on the floor, one on the window that goes to full screen, one on the other. Without one of them a check goes on, and says in the end
  // that it isn't the whole test.
  async function takePlaces() {
    for (const [i, to] of ['floor', fills.key, other.key].entries()) await go(ids[i], to).catch(e => unplaced.push(e.message));
    await sleep(1000);
  }
  // By hand, in the settings window.
  async function overFullScreen(on) {
    const from = log.read();
    await openSettings();
    for (const one of ['appentry', 'fullscreen']) await byHand({ do: 'press', on: one });
    await until(`"Also in full screen" goes ${on ? 'on' : 'off'}`, () => (log.find(e => e.kind === 'over_full_screen' && e.on === on, from) ? null : 'the app has not heard of it'), 5000);
    await closeSettings();
    await sleep(2000);
  }

  async function begin(which) {
    app = start(which);
    log = app.log;
    await until('the app starts', () => (log.last('started') ? null : 'no overlay page reported that it started'), 90000);
    await until('everybody comes', () => (ids.every(id => companionIn(where(), id)?.shown) ? null : 'not everybody is there'), 90000);
    return log.last('own_space');
  }

  // First without that Space: what of it is macOS' own doing.
  const plain = await begin('ordinary');
  let usual = null;      // what it does there with "Also in full screen" off
  // A place in an area, all in hundredths of that.
  const part = (area, x, y, width, height) => ({ x: Math.round(area.x + x * area.width / 100), y: Math.round(area.y + y * area.height / 100), width: Math.round(width * area.width / 100), height: Math.round(height * area.height / 100) });
  const PLACES = { other: [54, 45, 40, 35], fills: [6, 40, 40, 35] };
  async function placed(area) { for (const [window, place] of [[fills, PLACES.fills], [other, PLACES.other]]) await windows.place(window, part(area, ...place)); await sleep(2000); }
  other = await windows.open(part(work, ...PLACES.other));
  fills = await windows.open(part(work, ...PLACES.fills));
  await sleep(2000);
  await check('without a Space of its own, in full screen and in Mission Control', async () => {
    if (plain?.on) throw new Error('the app uses one');
    return (await behaves()).text;
  });
  await check('the same with "Also in full screen" off', async () => {
    await overFullScreen(false);
    const { does, problems, text } = await behaves();
    usual = does;
    if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
    return text;
  });
  await quit();

  // (Which Spaces there are, or null when nobody can say.)
  const spaces = () => helper.spaces().catch(() => null), before = await spaces();
  let its = [];          // the numbers of those that came with the app: one
  const said = await begin('own');
  await check('the app says that it uses a Space of its own', async () => {
    if (!said?.on) throw new Error(said ? `it does not: ${said.why}` : 'it says nothing about it');
    its = before ? (await spaces() ?? []).filter(id => !before.includes(id)) : [];
    return `it does${its.length ? `: its Space is number ${its.join(', ')}` : ''}`;
  });
  await until('the app tells its page of the windows', () => { try { findEdge(); return null; } catch (e) { return e.message; } }, 10000);

  await check('a window goes to full screen and back, and the overlay stays', async () => { await takePlaces(); return staysThrough('first'); });
  await check('the same once more, with a film', async () => { await takePlaces(); return staysThrough('second', { film: 'full-screen' }); });
  await check('Mission Control: the overlay is gone soon, and there again afterwards', () => hidesIn('Mission Control', { times: 4 }));
  await check("one app's windows: the same", () => hidesIn("one app's windows", { times: 2 }));
  await check('show desktop: the same', () => hidesIn('show desktop', { times: 2 }));
  await check('Mission Control once more, with a film', () => hidesIn('Mission Control', { film: 'mission-control' }));

  await check('a window that somebody moves is no Space that slides', async () => {
    const { x, y } = other.frame;
    await takePlaces();
    findEdge();
    const { looks, entries } = await during(async () => {
      for (const far of [1, 2, 3, 4, 5, 4, 3, 2, 1, 0]) { await windows.drag(other, { x: x - 40 * far, y }); await sleep(60); }
      await sleep(600);
    });
    if (unplaced.length) throw new NotTested(unplaced.join('; '));
    if (!slid(pathOf(looks, 'test', other.id))) throw new NotTested('the window did not move');
    if (entries.some(e => e.kind === 'slide')) throw new Error('the app took it for one');
    const told = entries.filter(e => e.kind === 'world' && e.overlay === primary()).map(e => edgeIn(e.world, other.key)).filter(at => at !== null && at < edge - SLID);
    if (!told.length) throw new Error('the companions were not told that it moved');
    return `the companions were told ${told.length} times that it was elsewhere`;
  });

  await check('without "Also in full screen" it is as without that Space', async () => {
    await overFullScreen(false);
    const mark = log.read(), { does, problems, text } = await behaves();
    problems.push(...Object.keys(does).filter(key => usual && does[key] !== usual[key]).map(key => `${key} it is ${does[key]}, and without that Space it is ${usual[key]}`));
    log.read();
    for (const kind of ['overview', 'slide']) if (log.find(e => e.kind === kind && e.on, mark)) problems.push(`the app said "${kind}", which is only for its own Space`);
    if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
    if (!usual) throw new NotTested(`nobody saw what it is like without that Space; here ${text}`);
    return text;
  });
  await check('with it on again the overlay stays as before', async () => { await overFullScreen(true); await takePlaces(); return staysThrough('on again'); });
  await check('from the full-screen Space to the desktop and back by the keyboard: it stays as well', async () => {
    await takePlaces();
    findEdge();
    await change(true);
    return staysWhile('by the keyboard', [['to the desktop', () => turn('left')], ['to full screen again', () => turn('right')]]);
  });

  await check('with Stage Manager the overlay is there, and gone in Mission Control', async () => {
    const why = await windows.stageManager(true);
    if (why) throw new NotTested(why);
    try {
      await sleep(4000);
      const { looks, entries } = await during(() => sleep(3000)), there = overlaysIn(looks[0]), system = [...new Set(looks.flatMap(look => look.system.map(([program, layer, ...place]) => `${program} at layer ${layer}, ${placeOf([0, 0, ...place])}`)))];
      const problems = there.length && there.every(number => isStill(pathOf(looks, 'app', number))) ? [] : ['the overlay was not there all the time'];
      if (entries.some(e => e.kind === 'overview')) problems.push('the app took something for Mission Control');
      if (entries.some(e => e.kind === 'slide')) problems.push('the app took something for Spaces that slide');
      const text = `windows of the system meanwhile: ${system.join('; ') || 'none'}`;
      if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
      return `${text}. ${await hidesIn('Mission Control')}`;
    } finally { await windows.stageManager(false); await sleep(4000); }
  });

  await check('a second display comes and goes meanwhile', async () => {
    const { frame, takeAway } = await display();
    let text;
    try {
      await untilThere(2);
      await sleep(4000);
      text = `Mission Control: ${await hidesIn('Mission Control')}; on the first one: ${await staysThrough('two displays')}`;
      // Each display has Spaces of its own: now those of the second one, and on the first one everything goes on.
      const moving = await more.open(part(work, 20, 10, 30, 20));
      await placed(frame);
      try { text += `; on the second one: ${await staysThrough('on the second display', { on: log.last('overlay', e => !e.primary).overlay, moving })}`; } finally { await more.close(moving); }
    } finally {
      if (isFull) await change(false).catch(() => {});
      await takeAway();
      await sleep(4000);
      await placed(work);
    }
    await untilThere(1);
    return `${text}; with one again: ${await staysThrough('one display again')}`;
  });

  await check('the Dock ends and is there again: everything as before', async () => {
    await restartDock();
    await sleep(6000);
    await untilThere(1);
    await takePlaces();
    return `${await staysThrough('after the Dock')}; Mission Control: ${await hidesIn('Mission Control')}`;
  });

  // (The session is locked soon after it came: the helper's pointer ends both. So it is the last one.)
  await check('the screen saver and the lock: the overlay is off the screen, and there again afterwards', async () => {
    let opened;
    const { looks, entries } = await during(async ms => {
      await sleep(300);
      opened = ms(await helper.clock());
      await helper.saver(true);
      await sleep(8000);
      await helper.saver(false);
      await sleep(6000);
    });
    const saves = look => look.system.some(([program, layer]) => program === 'loginwindow' && layer >= SAVER), first = looks.find(saves), last = looks.findLast(saves), closed = last && looks.find(look => look.at > last.at)?.at;
    if (!first) throw new NotTested('the saver did not come');
    if (!closed) throw new NotTested('the saver did not go');
    const [number] = overlaysIn(looks[0]), came = first.at - opened;
    const { gone, back, problems } = awayAndBack(looks, number, { opened, closed, limits: { gone: came + LIMITS.gone, back: LIMITS.unlocked } });
    const heard = entries.filter(e => e.kind === 'overview' || (e.kind === 'session' && typeof e.event === 'string')).map(e => e.event ?? `overview ${e.on ? 'on' : 'off'}`);
    const text = `the saver was there after ${Math.round(came)} ms, the overlay gone after ${gone === null ? 'no time' : `${Math.round(gone)} ms`}, and back ${back === null ? 'never' : `${Math.round(back)} ms after that`}; the app heard: ${heard.join(', ') || 'nothing'}`;
    if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
    return text;
  });

  await check('after Quit nothing of it is left', async () => {
    const mark = log.read(), held = await quit(), { looks } = await during(() => sleep(1000));
    const left = looks.at(-1).app.length;
    if (left) throw new Error(`${left} windows of the app are still on the screen`);
    const now = await spaces();
    if (its.length !== 1 || !now) throw new NotTested('which Space was its own could not be told, so nobody knows whether that is gone');
    if (now.includes(its[0])) throw new Error(`its Space (number ${its[0]}) is still there`);
    const errors = log.since(mark).filter(e => e.kind === 'error').map(e => e.message ?? e.source);
    return [held, errors.length && `errors: ${errors.join(', ')}`].filter(Boolean).join('; ') || 'nothing';
  });
}
