// The overlays in a Space of their own (src-tauri/src/overlay/space.rs), looked at from outside on a real Mac (own-space.mjs starts it):
// another program's window goes to full screen and back, and the overlay has to stay where it is while everything else slides along;
// Mission Control and the like open, and it has to be gone soon and there again afterwards. All of it is read in the window list, every
// few ms (own-space.swift). The app, the windows, that helper and the clock are handed in, so tests/live-own-space.test.mjs plays all of
// it on a made-up desktop.
import { driving, NotTested } from './driving.mjs';
import { companionIn, notOn, notResting } from './log.mjs';

export const LIMITS = {
  gone: 450,     // the longest an overlay may still be there after Mission Control was asked for (ms)
  back: 1500,    // and may take to be there again, from when the end of it was asked for
};
const LEVEL = 21;            // the overlays' layer (src-tauri/src/overlay/macos.rs)
const SLID = 50;             // a window that got so many points to the side went with its Space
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

// ---------- what is tried ----------
// app: app.mjs startApp(); ids: three companions that stand on things; windows: windows.mjs openHelper(); helper: own-space.swift as
// own-space.mjs has it; films: { start(name), end(name, asked) }, which answers what there is to say about it or null; work: the work
// area; clock: { now(), sleep(ms) }. What came of it goes into `told` as it goes on: `results`, [{ name, status: 'pass' | 'FAIL' |
// 'not tested', detail }], and `ways`, what became of the companions meanwhile, [{ what, id, way }].
export async function ownSpace({ app, ids, windows, helper, films, work, clock, told: { results, ways }, tell = () => {} }) {
  const { sleep } = clock, { log } = app;
  const { until, ask, openSettings, closeSettings, byHand, quit } = driving({ clock, running: () => app });
  const primary = () => log.last('overlay', e => e.primary)?.overlay;
  const where = (from = 0) => log.last('where', e => e.overlay === primary(), from);
  let fills = null, other = null, isFull = false;    // the window that goes to full screen, and the one that doesn't

  async function check(name, doing) {
    let status = 'pass', detail;
    const from = log.read();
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

  // The window goes to full screen, or comes back. `film`: the name of the film that is taken of it.
  async function change(into, film = null) {
    let answer, asked;
    if (film) await films.start(film);
    const seen = await during(async () => {
      await sleep(300);
      asked = await helper.clock();
      answer = await windows.fullScreen(fills);
      await sleep(1500);
    });
    const filmed = film ? await films.end(film, asked) : null;
    isFull = answer.full;
    if (answer.full !== into) throw new NotTested(`the window did not ${into ? 'go to full screen' : 'come back from full screen'}: ${answer.why ?? 'the system refused'}`);
    return { ...seen, asked, filmed };
  }
  // To full screen and back, while the overlays have to stay.
  async function staysThrough(what, { film = null } = {}) {
    const problems = [], said = [], unproven = [];
    for (const into of [true, false]) {
      const way = into ? 'to full screen' : 'back', { looks, entries, asked, filmed } = await change(into, film && `${film}-${into ? 'into' : 'back'}`);
      const there = overlaysIn(looks[0]), beside = pathOf(looks, 'test', other.id);
      if (!there.length) problems.push(`${way}: no overlay was on the screen`);
      for (const number of there) { const path = pathOf(looks, 'app', number); if (!isStill(path)) problems.push(`${way}: the overlay ${inWords(path)}`); }
      if (!slid(beside)) unproven.push(`${way}: the other window ${inWords(beside)} and did not slide, so this says nothing`);
      const lines = entries.filter(e => e.kind === 'where' && e.overlay === primary());
      if (lines.at(-1)?.paused) problems.push(`${way}: the overlay is paused`);
      for (const id of ids) ways.push({ what: `${what}, ${way}`, id, way: wayOf(lines, id, asked) });
      said.push(`${way}: the other window ${inWords(beside)} (${closely(looks)}${filmed ? `; ${filmed}` : ''})`);
      await sleep(1000);
    }
    fails(problems);
    if (unproven.length) throw new NotTested(unproven.join('; '));
    return said.join('; ');
  }

  // Opens and closes one of WORDS. Returns the looks and when each was asked for.
  async function putAside(what, film = null) {
    await sleep(5000);       // (the app looks around less often while nothing happens)
    let opened, closed, clock;
    if (film) await films.start(film);
    const seen = await during(async ms => {
      await sleep(300);
      clock = await helper.dock(WORDS[what]);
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
      const { looks, opened, closed, moved, signs, filmed } = await putAside(what, film), there = overlaysIn(looks[0]), each = there.map(number => awayAndBack(looks, number, { opened, closed }));
      if (!there.length) problems.push('no overlay was on the screen');
      problems.push(...each.flatMap(one => one.problems));
      const went = key => each.map(one => (one[key] === null ? 'never' : Math.round(one[key]))).join(' and ');
      said.push(`gone after ${went('gone')} ms (the windows moved after ${moved === null ? 'no time that was seen' : `${Math.round(moved)} ms`}), back ${went('back')} ms after its end; windows of the system: ${signsInWords(signs)}${filmed ? `; ${filmed}` : ''}`);
    }
    if (problems.length) throw new Error(`${problems.join('; ')}. ${said.join('. ')}`);
    return said.join('. ');
  }

  async function go(id, to) {
    const { entry, at } = await ask(`${id} was sent to ${to}`, { do: 'go', id, to }, from => log.find(e => e.kind === 'go' && e.id === id && e.to === to, from), 5000);
    if (!entry.found) throw new Error(`${id} finds no place on ${to}`);
    const here = () => companionIn(where(at), id);
    await until(`${id} was sent to ${to}`, () => notResting(here(), where(at)) ?? (to === 'floor' ? (here().on === 'floor' ? null : `it is on ${here().on}`) : notOn(here(), to)), 60000);
  }
  // One on the floor, one on the window that goes to full screen, one on the other.
  async function takePlaces() {
    for (const [i, to] of ['floor', fills.key, other.key].entries()) await go(ids[i], to).catch(e => tell(`(${e.message})`));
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

  await until('the app starts', () => (log.last('started') ? null : 'no overlay page reported that it started'), 90000);
  await until('everybody comes', () => (ids.every(id => companionIn(where(), id)?.shown) ? null : 'not everybody is there'), 90000);
  const said = log.last('own_space');
  await check('the app says that it uses a Space of its own', () => { if (!said?.on) throw new Error(said ? `it does not: ${said.why}` : 'it says nothing about it'); return 'it does'; });
  const unit = { width: work.width / 100, height: work.height / 100 };
  other = await windows.open({ x: Math.round(work.x + 54 * unit.width), y: Math.round(work.y + 45 * unit.height), width: Math.round(40 * unit.width), height: Math.round(35 * unit.height) });
  fills = await windows.open({ x: Math.round(work.x + 6 * unit.width), y: Math.round(work.y + 40 * unit.height), width: Math.round(40 * unit.width), height: Math.round(35 * unit.height) });
  await sleep(2000);

  await check('a window goes to full screen and back, and the overlay stays', async () => { await takePlaces(); return staysThrough('first'); });
  await check('the same once more, with a film', async () => { await takePlaces(); return staysThrough('second', { film: 'full-screen' }); });
  await check('Mission Control: the overlay is gone soon, and there again afterwards', () => hidesIn('Mission Control', { times: 4 }));
  await check("one app's windows: the same", () => hidesIn("one app's windows", { times: 2 }));
  await check('show desktop: the same', () => hidesIn('show desktop', { times: 2 }));
  await check('Mission Control once more, with a film', () => hidesIn('Mission Control', { film: 'mission-control' }));

  await check('without "Also in full screen" it is as without that Space', async () => {
    await overFullScreen(false);
    const problems = [], mark = log.read(), into = await change(true), [number] = overlaysIn(into.looks[0]);
    if (number === undefined) throw new Error('no overlay was on the screen');
    if (overlaysIn(into.looks.at(-1)).length) problems.push('the overlay is there in full screen');
    const back = await change(false), last = overlaysIn(back.looks.at(-1));
    if (last.length !== 1) problems.push('the overlay is not there again afterwards');
    const { looks, opened, closed, signs } = await putAside('Mission Control'), aside = awayAndBack(looks, number, { opened, closed, limits: { gone: Infinity, back: Infinity } });
    problems.push(...aside.problems.map(one => `Mission Control: ${one}`));
    log.read();
    if (log.find(e => e.kind === 'overview' && e.on, mark)) problems.push('the app hid it for Mission Control, which macOS does by itself there');
    const text = `to full screen it ${inWords(pathOf(into.looks, 'app', number))}; in Mission Control gone after ${Math.round(aside.gone ?? NaN)} ms, back after ${Math.round(aside.back ?? NaN)} ms; windows of the system: ${signsInWords(signs)}`;
    if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
    return text;
  });
  await check('with it on again the overlay stays as before', async () => { await overFullScreen(true); return staysThrough('on again'); });

  await check('with Stage Manager the overlay is there, and gone in Mission Control', async () => {
    const why = await windows.stageManager(true);
    if (why) throw new NotTested(why);
    try {
      await sleep(4000);
      const { looks, entries } = await during(() => sleep(3000)), there = overlaysIn(looks[0]), system = [...new Set(looks.flatMap(look => look.system.map(([program, layer, ...place]) => `${program} at layer ${layer}, ${placeOf([0, 0, ...place])}`)))];
      const problems = there.length && there.every(number => isStill(pathOf(looks, 'app', number))) ? [] : ['the overlay was not there all the time'];
      if (entries.some(e => e.kind === 'overview')) problems.push('the app took something for Mission Control');
      const text = `windows of the system meanwhile: ${system.join('; ') || 'none'}`;
      if (problems.length) throw new Error(`${problems.join('; ')}. ${text}`);
      return `${text}. ${await hidesIn('Mission Control')}`;
    } finally { await windows.stageManager(false); await sleep(4000); }
  });

  await check('a second display comes and goes meanwhile', async () => {
    try { await helper.display(true); } catch (e) { throw new NotTested(e.message); }
    let text;
    try {
      await untilThere(2);
      await sleep(4000);
      text = `Mission Control: ${await hidesIn('Mission Control')}; ${await staysThrough('two displays')}`;
    } finally { await helper.display(false); }
    await untilThere(1);
    await sleep(4000);
    return `${text}; with one again: ${await staysThrough('one display again')}`;
  });

  await check('after Quit nothing of it is left', async () => {
    const mark = log.read(), held = await quit(), { looks } = await during(() => sleep(1000)).catch(() => ({ looks: [] }));
    const left = looks.at(-1)?.app.length ?? 0;
    if (left) throw new Error(`${left} windows of the app are still on the screen`);
    const errors = log.since(mark).filter(e => e.kind === 'error').map(e => e.message ?? e.source);
    return [held, errors.length && `errors: ${errors.join(', ')}`].filter(Boolean).join('; ') || 'nothing';
  });
}
