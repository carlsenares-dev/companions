// The check of the overlays while the displays change (live/screens.mjs) without an app: whole runs on a made-up desktop, and what each
// thing that can be wrong then is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Log } from './live/log.mjs';
import { displaysChange, notAsAnOverlay, SCENES, thrownIn, wrongWith } from './live/screens.mjs';
import { NotTested } from './live/driving.mjs';

const IDS = ['one', 'two'], SMALL = { x: 0, y: 0, width: 1000, height: 800 }, LARGE = { x: 0, y: 0, width: 1200, height: 900 }, BESIDE = { x: -1000, y: 0, width: 1000, height: 700 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NATIVE = { level: 21, visible: true, ignores_mouse: true, prevents_activation: true, can_become_key: false, can_hide: false, style_mask: '0x8080' };

// A desktop with everything the check uses. `wrong` names what goes wrong there, from the first change of the displays on.
function desktop(wrong, painted) {
  let time = 0, later = [], displays = [SMALL], app = null, behind = null, pointer = null, closed = 0, changed = false, hand = null;
  const is = what => wrong === what && changed;
  const clock = { now: () => time, async sleep(ms) {
    const end = time + ms;
    for (let next; (next = later.filter(one => one.at <= end).sort((a, b) => a.at - b.at)[0]);) { later = later.filter(one => one !== next); time = Math.max(time, next.at); next.does(); }
    time = end;
  } };
  const after = (ms, does) => later.push({ at: time + ms, does });
  const rect = d => ({ left: d.x, top: d.y, right: d.x + d.width, bottom: d.y + d.height });
  const feet = d => d.y + d.height - 50, xOf = (d, i) => d.x + 100 + 200 * i;
  const partOf = (d, i) => ({ left: xOf(d, i) - 15, right: xOf(d, i) + 15, top: feet(d) - 30, bottom: feet(d) });

  // Who is on an overlay, and where it takes presses there.
  const onIt = (of, o) => IDS.filter(id => of.home[id] === o.display.x);
  const regions = (of, o) => of.log.entries.push({ kind: 'regions', overlay: o.label, by_id: Object.fromEntries(onIt(of, o).map(id => [id, [partOf(o.display, IDS.indexOf(id))]])) });

  function build(of) {
    for (const id of IDS) if (!displays.some(d => d.x === of.home[id])) of.home[id] = 0;
    const mine = of, log = mine.log.entries, before = of.overlays;
    of.overlays = displays.map((d, i) => before.find(o => same(o.display, d)) ?? { label: `overlay-${of.made++}`, display: d, window: is('small') ? SMALL : d, fresh: true, nth: i });
    const gone = before.filter(o => !of.overlays.includes(o));
    log.push({ kind: 'monitors', overlays: of.overlays.map(({ label, display }) => ({ overlay: label, monitor: { bounds: rect(display), work: { ...rect(display), bottom: feet(display) - (is('a smaller Dock later') ? 20 : 0) }, primary: display.x === 0 } })) });
    if (is('two')) of.stays = gone;
    of.overlays.filter(o => !o.fresh).forEach(o => regions(of, o));
    if (gone.length && wrong === 'dies') after(2000, () => { if (!of.exit) of.exit = { code: null, why: 'signal SIGABRT' }; });
    for (const o of of.overlays.filter(one => one.fresh)) {
      o.fresh = false;
      const live = doing => { if (!mine.exit && mine.overlays.includes(o)) doing(); };
      after(300, () => live(() => {
        log.push({ kind: 'overlay', overlay: o.label, native: { ...NATIVE, prevents_activation: !is('activates') } }, { kind: 'page', overlay: o.label, width: o.display.width, height: o.display.height - (is('lower') ? 30 : 0) }, { kind: 'started', overlay: o.label });
        regions(mine, o);
        if (wrong === 'keeps the card') log.push({ kind: 'no_card', window: o.label, problem: 'made up' });
        if (is('complains')) log.push({ kind: 'error', message: 'it is broken' });
      }));
      const tell = () => live(() => {
        log.push({ kind: 'where', overlay: o.label, width: o.display.width, height: o.display.height, companions: onIt(mine, o).filter(id => !(is('loses') && id === IDS[0])).map(id => [id, IDS.indexOf(id)]).map(([id, i]) => ({ id, shown: true, moving: is('falls'), held: false, on: 'floor', edge: { x1: 0, x2: o.display.width, y: feet(o.display) - o.display.y },
          x: xOf(o.display, i) - o.display.x, y: feet(o.display) - o.display.y, outside: 0, body: { l: 0, r: 30, t: feet(o.display) - o.display.y - 30, b: feet(o.display) - o.display.y } })) });
        after(1000, tell);
      });
      const draw = () => live(() => { log.push({ kind: 'frames', overlay: o.label, ms: 10000, still: 50, fast: is('stands still') ? 0 : 20 }); after(10000, draw); });
      after(1000, tell);
      after(10000, draw);
    }
  }
  function startApp() {
    const log = new Log('made up');
    log.read = () => log.entries.length;
    const made = { pid: 7, log, exit: null, overlays: [], made: 0, stays: [], home: Object.fromEntries(IDS.map(id => [id, 0])),
      command: ({ do: does }) => { assert.equal(does, 'quit'); log.entries.push({ kind: 'quit' }); made.exit = { code: 0, why: 'exit code 0' }; },
      async end() { made.exit ??= { code: null, why: 'signal SIGKILL' }; closed++; } };
    changed = false;
    build(made);
    return app = made;
  }
  const inside = (p, r) => p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom;
  const press = () => {
    const overlay = app.overlays.find(o => inside(pointer, rect(o.display))), i = IDS.findIndex((id, n) => app.home[id] === overlay?.display.x && inside(pointer, partOf(overlay.display, n)));
    if (i >= 0 && !is('deaf')) { hand = IDS[i]; app.log.entries.push({ kind: 'pointer', overlay: overlay.label, type: 'down', hit: true }, { kind: 'click', overlay: overlay.label, id: IDS[i] }); }
    else if (i < 0 && is('blocks')) app.log.entries.push({ kind: 'pointer', overlay: overlay.label, type: 'down', hit: false });
    else if (behind) behind.down++;
  };
  const letGo = () => {
    const over = app.overlays.find(o => inside(pointer, rect(o.display)));
    if (hand && wrong !== 'stays') { app.home[hand] = over.display.x; app.overlays.forEach(o => regions(app, o)); }
    hand = null;
  };
  return { clock, startApp, there: () => ({ displays, closed, behind }),
    displays: {
      look: () => ({ displays, windows: app.exit ? [] : [...app.overlays, ...app.stays].map(o => ({ layer: 21, ...o.window })).concat({ layer: 0, x: 5, y: 5, width: 50, height: 50 }) }),
      async change(...how) {
        if (wrong === 'one size' && how[0] === 'size') throw new NotTested('the display has no size but its own');
        const were = displays;
        displays = how[0] === 'second' ? [SMALL, BESIDE] : [LARGE];
        changed = true;
        after(200, () => { if (!app.exit) build(app); });
        return async () => { displays = were; after(200, () => { if (!app.exit) build(app); }); };
      },
    },
    windows: {
      async open(frame) { assert.equal(behind, null, 'the one before is closed'); return behind = { frame, down: 0 }; },
      async close(w) { assert.equal(w, behind); behind = null; },
      async closeAll() { behind = null; },
      async point(at) { pointer = at; },
      pointer: async () => ({ ...pointer, ...(wrong === 'no pointer' && { why: 'nobody may move it' }) }),
      over: async (w, at) => (inside(at, rect(w.frame)) ? null : 'nothing of it is there'),
      async button(down) { if (down) press(); else letGo(); },
      clicks: async () => ({ down: behind.down }),
    },
    picture: async ({ body, frame, screen }) => {
      assert.ok(body.b > body.t && frame.width > 0 && [SMALL.width, LARGE.width].includes(screen.width));
      return wrong === 'no picture' ? { why: 'no picture: not allowed' } : { window: is('opaque') ? 0 : 0.9, companion: is('undrawn') || painted || wrong === 'keeps the card' ? 0.1 : 0.6 };
    } };
}
// (`painted`: what an ordinary web view showed there, when a picture has no companion.)
async function run(wrong = null, painted = null) {
  const made = desktop(wrong, painted), results = [];
  await displaysChange({ start: made.startApp, ids: IDS, displays: made.displays, windows: made.windows, picture: made.picture, ...(painted && { painted }), clock: made.clock, results });
  return { results, made, took: made.clock.now(), bad: results.filter(r => r.status !== 'pass') };
}

test('with a good app everything passes, both displays are looked at, and nothing stays changed', async () => {
  const { results, made, bad } = await run();
  assert.deepEqual(bad, []);
  assert.deepEqual(results.map(r => r.name), ['before nothing changes', 'Quit after nothing', 'before a second display comes', 'a second display comes, time 1', 'a companion is carried over, time 1', 'a second display goes, time 1',
    'a second display comes, time 2', 'a companion is carried over, time 2', 'a second display goes, time 2', 'Quit after a second display', 'before the size of the only display changes', 'the size of the only display changes', 'the size of the only display changes back', 'Quit after the size of the only display']);
  const said = name => results.find(r => r.name === name).detail;
  assert.match(said('a second display comes, time 1'), /overlay-0 at 0,0 1000 x 800 with one, two: .*a press beside goes through, one takes one, its page draws \(20 pictures in 10 s\); overlay-1 at -1000,0 1000 x 700, with nobody: a press beside goes through$/);
  assert.equal(said('a companion is carried over, time 1'), 'one was carried from overlay-0 to overlay-1 and stands there');
  assert.match(said('the size of the only display changes'), /^overlay-1 at 0,0 1200 x 900 with one, two/);
  assert.deepEqual(made.there(), { displays: [SMALL], closed: SCENES.length, behind: null });
});

test('an app that dies when an overlay is closed: each part says so, the rest of it is not tested, and the displays are put back', async () => {
  const { results, made } = await run('dies'), of = scene => results.filter(r => r.scene === scene);
  // (When a display comes here, the overlay of the other one stays.)
  assert.deepEqual(of('second-display').map(r => r.status), ['pass', 'pass', 'pass', 'FAIL', 'not tested', 'not tested', 'not tested', 'not tested']);
  assert.deepEqual(of('size').map(r => r.status), ['pass', 'FAIL', 'not tested', 'not tested']);
  assert.deepEqual(of('nothing').map(r => r.status), ['pass', 'pass']);
  for (const r of results.filter(one => one.status === 'FAIL')) assert.equal(r.detail, 'the app is gone (signal SIGABRT)');
  assert.deepEqual(made.there(), { displays: [SMALL], closed: SCENES.length, behind: null });
});

const WRONG = {
  small: /^every display has its overlay: after 30 s the overlays are at .*, the displays at /,
  two: /^every display has its overlay: after 30 s the overlays are at /,
  lower: /^every display has its overlay: after 30 s the page of overlay-\d is 1200 x 870 large$/,
  activates: /^overlay-\d is not as it was made: prevents_activation is false$/,
  loses: /^everybody stands somewhere: after 60 s one: it is on no overlay$/,
  falls: /^everybody stands somewhere: after 60 s one: it is still on its way/,
  opaque: /^what is behind overlay-\d doesn't show through it \(60 % and 0 % of their places\); all the same .*/,
  undrawn: /^one is not in the picture \(10 % and 90 % of their places\); all the same .*/,
  blocks: /^a press beside everybody on overlay-\d came to the window behind 0 times, and to the overlay; all the same .*/,
  deaf: /^a press on one on overlay-\d went to the window behind; all the same .*/,
  'stands still': /^the page of overlay-\d draws: after 25 s it drew nothing; all the same .*/,
  complains: /^error: it is broken$/,
};
for (const [wrong, says] of Object.entries(WRONG)) test(`what can be wrong after a change: ${wrong}`, async () => {
  const { results, bad } = await run(wrong), [, changes] = results.filter(r => r.scene === 'size');
  assert.equal(changes.status, 'FAIL', JSON.stringify(results, null, 1));
  assert.match(changes.detail, says);
  assert.ok(!bad.some(r => r.name.startsWith('before') || r.status === 'not tested'), JSON.stringify(bad));
});

test('a companion that stays where it was when it is carried over', async () => {
  const { bad } = await run('stays');
  assert.deepEqual(bad.map(r => [r.name, r.status]), [1, 2].map(time => [`a companion is carried over, time ${time}`, 'FAIL']));
  assert.equal(bad[0].detail, 'one lands on overlay-1: after 30 s it is not there');
});

test('what this computer does not allow is no failure of the app', async () => {
  const size = (await run('one size')).bad;
  assert.deepEqual(size.map(r => [r.name, r.status, r.detail]), [['the size of the only display changes', 'not tested', 'the display has no size but its own'], ['the size of the only display changes back', 'not tested', 'nothing had changed']]);
  assert.ok((await run('no pointer')).results.filter(r => !r.name.startsWith('Quit')).every(r => r.status === 'not tested' && r.detail === 'nobody may move it'));
  const blind = await run('no picture');
  assert.deepEqual(blind.bad, []);
  assert.match(blind.results[0].detail, /\(no picture: not allowed\)/);
});

test('the Dock gets smaller after the displays changed: the window behind reaches down to where everybody stands then', async () => {
  const { bad } = await run('a smaller Dock later');
  assert.deepEqual(bad, []);
});

test('a machine that shows nothing painted: that is not judged, all the rest is, and a window that hides what is behind it fails there too', async () => {
  const NOTHING = { shown: false, why: 'nothing painted is shown here' }, { bad, results } = await run(null, NOTHING);
  assert.deepEqual([...new Set(bad.map(r => r.status))], ['not judged']);
  assert.equal(bad.length, results.filter(r => !/^Quit|carried/.test(r.name)).length);
  assert.match(results.find(r => r.name === 'a second display comes, time 1').detail, /^one is not in the picture: nothing painted is shown here; all the same a press beside goes through, one takes one, its page draws .*; overlay-1 at .*, with nobody: a press beside goes through$/);
  const [, hides] = (await run('opaque', NOTHING)).results.filter(r => r.scene === 'size');
  assert.deepEqual([hides.status, /^what is behind overlay-\d doesn't show through it/.test(hides.detail)], ['FAIL', true]);
  const [deaf] = (await run('deaf', NOTHING)).results.filter(r => r.scene === 'size' && r.status === 'FAIL');
  assert.match(deaf.detail, /^a press on one on overlay-\d went to the window behind; one is not in the picture: nothing painted/);
});

test('a companion that is missing where nobody can tell what the machine shows, or where the app still draws with the graphics card: that is said', async () => {
  const [first] = (await run(null, { shown: null, why: 'made up' })).bad, [second] = (await run('keeps the card')).bad;
  assert.deepEqual([first.status, second.status], ['FAIL', 'FAIL']);
  assert.match(first.detail, /^one is not in the picture \(10 % and 90 % of their places; whether anything painted is shown here can't be told: made up\)/);
  assert.match(second.detail, /^one is not in the picture \(10 % and 90 % of their places; the app still draws with the graphics card: made up\)/);
});

test('the lists of the system against each other', () => {
  const overlay = d => ({ layer: 21, ...d });
  assert.equal(wrongWith({ displays: [SMALL, BESIDE], windows: [overlay(BESIDE), { layer: 0, ...LARGE }, overlay(SMALL)] }), null);
  assert.equal(wrongWith({ displays: [SMALL], windows: [] }), 'the overlays are at nowhere, the displays at 0,0 1000 x 800');
  assert.ok(wrongWith({ displays: [SMALL], windows: [overlay(SMALL), overlay(SMALL)] }), 'two on one display');
  assert.deepEqual(notAsAnOverlay(NATIVE), []);
  assert.deepEqual(notAsAnOverlay({ ...NATIVE, level: 3, can_hide: true }), ['level is 3', 'can_hide is true']);
  assert.equal(notAsAnOverlay(null).length, Object.keys(NATIVE).length);
});

test('what the runtime says of exceptions: each with its class and who threw it', () => {
  const text = ['hello', 'objc[11]: EXCEPTIONS: throwing 0x1000 (object 0x1000, a NSRangeException)', '0   libobjc.A.dylib      0x0001 objc_exception_throw + 10', '1   Foundation    0x0002 -[NSObject removeObserver:forKeyPath:] + 20', 'between',
    'objc[11]: EXCEPTIONS: throwing 0x2000 (object 0x2000, an OtherException)', 'fatal runtime error'].join('\n');
  assert.deepEqual(thrownIn(text), [{ kind: 'NSRangeException', by: ['0 libobjc.A.dylib 0x0001 objc_exception_throw + 10', '1 Foundation 0x0002 -[NSObject removeObserver:forKeyPath:] + 20'] }, { kind: 'OtherException', by: [] }]);
  assert.deepEqual(thrownIn('1  a line\nnothing'), []);
});
