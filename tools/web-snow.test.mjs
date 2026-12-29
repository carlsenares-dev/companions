// The app's own snow on a page (Companions.snow: web/snow.js), with the real runtime, the real weather and what the website's script has in the
// place of the runtime's files for it until then (web/snow-later.js). Here the page is only what web/snow.js asks of it: how that is wired in the
// script is checked in the browser (web/check.mjs), and what the build puts where in web-build.test.mjs.
//   node --test tools/web-snow.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { registerHooks } from 'node:module';

const ROOT = new URL('..', import.meta.url).href, LATER = ['weather', 'things', 'strike', 'work'].map(name => `${ROOT}runtime/${name}.js`);
// (As in the script: only the runtime itself gets what is in their place.)
registerHooks({ resolve(specifier, context, next) {
  const found = next(specifier, context);
  return context.parentURL === ROOT + 'runtime/index.js' && LATER.includes(found.url) ? { ...found, url: ROOT + 'web/snow-later.js' } : found;
} });
let isCalm = false;
globalThis.matchMedia = query => ({ get matches() { return query.includes('reduced-motion') && isCalm; }, addEventListener() {}, removeEventListener() {} });

const { snowballDesk } = await import('./lib/snowball-desk.mjs'), { hooks } = await import('../engine/hooks.js'), { forget, stands } = await import('../web/snow-later.js');
const { createBuilds } = await import('../web/builds.js');
const { request } = await import('../web/snow-wish.js');
const askSnow = (page, load, options) => request(page, load, 'snow', options);
const { helpingsOf, snow } = await import('../web/snow.js'), { cast } = await import('../engine/companion.js');
const { fightsBegun } = await import('../engine/abilities/snowballfight.js');

const SECOND = 1000, MINUTE = 60 * SECOND, TOP = 520;
let desk = null, start = 5e9;
const closes = async () => { isCalm = false; const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// A page with these on it. `controls`: [{ l, t, r, b }] of what takes a press of its own there.
async function page(who = ['bit', 'clawd'], { controls = [], ...more } = {}) {
  await closes();
  const saved = new Map(), told = [], heard = new Set();
  desk = await snowballDesk(who, { snow: false, lies: null, start: start += 1e8, storage: { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, value); } }, ...more });
  const { runtime } = desk, its = { runtime, stands, motion: 'moving', builds: createBuilds(), notes: [], on: (_, tell) => { heard.add(tell); return () => heard.delete(tell); }, world: { controlAt: (x, y) => controls.some(c => x >= c.l && x <= c.r && y >= c.t && y <= c.b) } };
  runtime.on('hitRegions', list => { told.push(list.filter(r => r.exact)); });
  Object.defineProperties(its, {
    turns: { get: () => Number(!!its.builds.current) },
    snowy: { get: () => its.builds.current?.drawn && its.builds.current || false },
  });
  return Object.assign(its, { saved, told, moves(motion) { its.motion = motion; for (const tell of heard) tell(); },
    showMe: (id, key, options) => runtime.showMe.run(id, key, options),
    stop: () => its.builds.stop('snow'),
    asks(options) {
      const asked = { answer: null };
      const answer = askSnow(its, () => ({ snow }), { tell: type => its.notes.push(type), ...options });
      answer.then(value => { asked.answer = value; });
      return asked;
    },
    async snows(options) { const asked = its.asks(options); await desk.until(() => asked.answer !== null, 5 * SECOND); return asked.answer; } });
}
const deepest = (i = 0, [l, r] = [200, 1400]) => { let most = 0; for (let x = l + 2; x < r; x += 4) most = Math.max(most, desk.depth(x, i)); return most; };
const things = its => its.told.at(-1).map(r => r.id);

test('it lies there in the first picture in which it is said to, and nothing of it is saved', async () => {
  const its = await page(), before = [JSON.stringify([...its.saved]), JSON.stringify(its.runtime.getOptions())];
  assert.equal(hooks.weather, undefined);
  assert.equal(await its.snows(), true);
  const at = deepest();
  assert.ok(at > 3, `${at} units`);
  await desk.play(3 * SECOND);
  assert.ok(Math.abs(deepest() - at) < 1, 'and nobody sees it settle');
  assert.deepEqual([JSON.stringify([...its.saved]), JSON.stringify(its.runtime.getOptions())], before);
  assert.ok(its.snowy && its.turns === 1);
});

test('more helpings are more snow, and with none it is what fell in the last minutes', async () => {
  const deep = [];
  for (const helpings of [0, 3, 8]) { const its = await page(); assert.equal(await its.snows({ helpings }), true); deep.push(desk.snow()); }
  assert.ok(deep[0] > 0 && deep[1] > 1.3 * deep[0] && deep[2] > deep[1], deep.join());
});

test('helpings are a whole number from 0 to 8, and whatever else a page says is the usual 3', () => {
  assert.deepEqual([0, 1, 3, 8].map(helpings => helpingsOf({ helpings })), [0, 1, 3, 8]);
  for (const helpings of [-1, 9, 2.5, NaN, Infinity, '5', '', null, undefined, true, [4], {}]) assert.equal(helpingsOf({ helpings }), 3, String(helpings));
  for (const options of [undefined, null, 'lots', 7, true, [], {}]) assert.equal(helpingsOf(options), 3, String(options));
});

test('options that make no sense bring the usual snow, and its turn is given back when that goes', async () => {
  for (const options of [null, 'lots', 7, { helpings: 'lots' }]) {
    const its = await page();
    assert.equal(await its.snows(options), true, String(options));
    assert.equal(its.turns, 1);
    its.stop();
    assert.equal(its.turns, 0);
  }
});

test('asked for again it is there already, and nothing changes; and it goes at once, with all that is its own', async () => {
  const its = await page();
  await its.snows();
  const lay = desk.snow();
  assert.equal(await its.snows({ helpings: 8 }), true);
  await desk.play(100);
  assert.ok(Math.abs(desk.snow() - lay) < 0.05 * lay);
  its.stop();
  assert.deepEqual([hooks.weather, its.snowy, its.turns], [undefined, false, 0]);
  await desk.play(50);
  assert.deepEqual(things(its), []);
  assert.equal(await its.snows(), true, 'and it can come again');
});

test('snow(false) before there is any changes nothing', async () => {
  const its = await page();
  its.stop();
  await desk.play(100);
  assert.deepEqual([hooks.weather, stands.weather.real ?? null], [undefined, null]);
});

test('two starts wait for the same first drawing', async () => {
  const its = await page();
  its.runtime.pause();
  const first = its.asks(), second = its.asks({ helpings: 1 });
  await desk.play(500);
  assert.deepEqual([first.answer, second.answer, its.turns], [null, null, 1], 'paused, it waits');
  its.runtime.resume();
  await desk.play(500);
  assert.deepEqual([first.answer, second.answer], [true, true]);
  its.stop();
  its.runtime.pause();
  const third = its.asks();
  its.stop();
  await desk.play(50);
  assert.deepEqual([third.answer, its.turns, stands.weather.real], [false, 0, null]);
});

test('a failed file or a thrown option releases the request and its listeners', async () => {
  const fails = () => { throw new Error('no snow'); };
  for (const load of [fails, async () => fails(), () => ({ snow: fails }), () => ({ snow: async () => fails() })]) {
    const heard = new Set(), its = { builds: createBuilds(), runtime: { inspect: { cast: [{}] } }, motion: 'moving',
      on(_, hear) { heard.add(hear); return () => heard.delete(hear); } };
    await assert.rejects(askSnow(its, load), /no snow/);
    assert.deepEqual([!!its.builds.current, heard.size], [false, 0]);
  }
});

test('when opening the snow throws, the next snow keeps its own turn until it goes', async t => {
  const its = await page();
  t.mock.method(its.runtime, 'getOptions', () => { throw new Error('no options'); }, { times: 1 });
  await assert.rejects(askSnow(its, () => ({ snow })), /no options/);
  assert.equal(its.turns, 0);
  assert.equal(await its.snows(), true);
  assert.equal(its.turns, 1);
  its.stop();
  assert.equal(its.turns, 0);
});

test('stopped downloads can finish in either order without touching a new request', async () => {
  for (const late of [false, true]) {
    const its = await page(), files = [], starts = [];
    const ask = name => askSnow(its, () => new Promise(resolve => files.push(() => resolve({
      snow(...args) { starts.push(name); return snow(...args); },
    }))), { tell: type => its.notes.push([name, type]) });
    const first = ask('old'), joined = ask('joined');
    assert.equal(files.length, 1);
    its.stop();
    const latest = ask('new'), owner = its.builds.current;
    assert.deepEqual(await Promise.all([first, joined]), [false, false]);
    if (!late) files[0]();
    await desk.play(100);
    assert.deepEqual(starts, []);
    files[1]();
    await desk.until(() => its.snowy, 5000);
    if (late) files[0]();
    await desk.play(100);
    assert.equal(await latest, true);
    assert.equal(its.builds.current, owner);
    assert.deepEqual(starts, ['new']);
    assert.deepEqual(its.notes, [['old', 'stopped'], ['new', 'lies']]);
  }
});

test('Still during a download, even briefly, cancels that request for good', async () => {
  const its = await page();
  let deliver;
  const first = askSnow(its, () => new Promise(resolve => { deliver = resolve; }));
  its.moves('still'); its.moves('moving');
  assert.equal(await first, false);
  deliver({ snow });
  await desk.play(500);
  assert.equal(hooks.weather, undefined);
});

test('a stop during the first drawing wait is heard once without another frame', async () => {
  const its = await page();
  its.runtime.pause();
  const first = its.asks();
  await desk.play(100);
  assert.ok(stands.weather.real);
  its.stop();
  await desk.play(100);
  assert.deepEqual([first.answer, its.notes, its.turns], [false, ['stopped'], 0]);
});

test('snow stays with less motion, and goes when the last companion leaves', async () => {
  const its = await page();
  assert.equal(await its.snows(), true);
  isCalm = true;
  assert.deepEqual([await its.snows(), its.turns, its.snowy !== false], [false, 1, true]);
  isCalm = false;
  assert.equal(await its.snows(), true);
  for (const id of ['bit', 'clawd']) its.runtime.setOnScreen(id, false);
  await desk.until(() => !cast.length, 5000);
  assert.deepEqual([await its.snows(), its.turns, its.notes], [false, 0, ['lies', 'gone']]);
});

test('a page that has everyone come anew keeps the snow until they are back, and no longer', async () => {
  const its = await page();
  let returning = true;
  assert.equal(await its.snows({ keeps: () => returning }), true);
  const lay = desk.snow(), all = is => { for (const id of ['bit', 'clawd']) its.runtime.setOnScreen(id, is); };
  all(false);
  await desk.until(() => !cast.length, 5000);
  await desk.play(500);
  assert.deepEqual([its.turns, its.notes], [1, ['lies']]);
  all(true);
  await desk.until(() => cast.length === 2, 5000);
  await desk.play(500);
  assert.ok(desk.snow() > 0.8 * lay, `${desk.snow()} of ${lay}`);
  returning = false;
  assert.deepEqual([its.turns, its.notes], [1, ['lies']]);
  all(false);
  await desk.until(() => !cast.length, 5000);
  assert.deepEqual([its.turns, its.notes], [0, ['lies', 'gone']]);
});

test('when nobody comes back after all, the next picture ends it', async () => {
  const its = await page();
  let returning = true;
  await its.snows({ keeps: () => returning });
  for (const id of ['bit', 'clawd']) its.runtime.setOnScreen(id, false);
  await desk.until(() => !cast.length, 5000);
  returning = false;
  await desk.play(100);
  assert.deepEqual([its.turns, its.notes], [0, ['lies', 'gone']]);
});

test('there is none in Still or Hidden, with less motion, with nobody there, and none that waits once it comes to that', async () => {
  const its = await page();
  its.motion = 'still';
  assert.equal(await its.snows(), false);
  its.motion = 'moving'; isCalm = true;
  assert.equal(await its.snows(), false);
  isCalm = false;
  its.runtime.pause();
  const waits = its.asks();
  its.moves('hidden');
  await desk.play(50);
  assert.deepEqual([waits.answer, its.turns], [false, 0]);
  its.motion = 'moving'; its.runtime.resume();
  for (const id of ['bit', 'clawd']) its.runtime.setOnScreen(id, false);
  assert.equal(await its.snows(), false);
  assert.deepEqual([its.turns, hooks.weather], [0, undefined]);
});

test('where nothing can lie the answer is no, and it does not snow either', async () => {
  const its = await page(['bit'], { windows: [], host: {} });
  desk.screen.floor = { rest: [] };
  await desk.play(100);
  assert.equal(await its.snows(), false);
  assert.deepEqual([hooks.weather, its.turns], [undefined, 0]);
});

test('without the script\'s own files for it, as a module, the answer is no', async () => {
  const its = await page();
  its.stands = { gone() {} };
  assert.deepEqual([await its.snows(), its.turns, hooks.weather], [false, 0, undefined]);
});

test('one message for the first picture and one for the end, even without another drawing', async () => {
  for (const end of ['hidden', 'destroy', 'failure', 'stop']) {
    const its = await page();
    let fail;
    const [given] = stands.weather.given, group = given.things;
    given.things = oops => { fail = oops; return group(oops); };
    await its.snows();
    its.moves('still');
    await desk.play(100);
    assert.deepEqual(its.notes, ['lies']);
    assert.equal(await its.snows(), false);
    its.runtime.pause();
    if (end === 'hidden') its.moves('hidden');
    if (end === 'destroy') await closes();
    if (end === 'failure') {
      fail(new Error('weather failed'));
      assert.equal(desk.errors.shift()?.message, 'weather failed');
    }
    if (end === 'stop') its.stop();
    its.stop();
    assert.deepEqual(its.notes, ['lies', 'gone'], end);
    assert.equal(its.turns, 0);
  }
});

test('coverage can go and return without stopping the snowfall', async () => {
  const its = await page();
  await its.snows();
  // What counts() in the weather slot sees in a successful drawing.
  const real = stands.weather.real;
  assert.ok(real.counts().heaps);
  desk.screen.floor = { rest: [] };
  desk.let([]);
  await desk.until(() => !real.counts().heaps, 5000);
  assert.deepEqual(its.notes, ['lies', 'gone']);
  assert.equal(await its.snows(), false);
  assert.equal(its.turns, 1);
  desk.let([[200, 1400, 520]]);
  await desk.until(() => its.notes.length === 3, 60000);
  assert.deepEqual(its.notes, ['lies', 'gone', 'lies']);
});

test('the requested man stands only after his own claim finishes and reaches a drawing', async () => {
  for (const end of ['interrupted', 'size']) {
    const its = await page(), said = [];
    await its.snows({ helpings: 5 });
    await desk.until(() => cast.every(me => me.idle));
    desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
    await desk.lie(6);
    let answer;
    its.builds.current.play('clawd', { with: 'bit', what: 'snowman', tell: type => said.push(type) }).then(is => { answer = is; });
    await desk.until(() => said.includes('building'), MINUTE);
    const [man] = hooks.weather.snowmen().men;
    assert.ok(man.site && answer === undefined);
    if (end === 'interrupted') its.runtime.commands.run(desk.me('clawd'));
    await desk.until(() => answer !== undefined, MINUTE);
    assert.equal(answer, end === 'size');
    if (answer) {
      assert.ok(!man.site && !man.headless && hooks.weather.snowmen().men.includes(man));
      assert.deepEqual(said, ['waiting', 'building', 'stands']);
      its.runtime.setOptions({ size: 6 });
      await desk.play(200);
      assert.deepEqual(said, ['waiting', 'building', 'stands', 'lost']);
    } else assert.deepEqual(said, ['waiting', 'building', 'interrupted']);
  }
});

test('a refusal costs a try, and stopping a wait cannot interrupt the next pair', async t => {
  const its = await page(), said = [];
  await its.snows();
  const me = desk.me('bit');
  let stop, release;
  const ask = () => its.builds.current.play('bit', { with: 'clawd', what: 'snowman',
    tell(type, end) { said.push(type); if (end) stop = end; } });
  its.showMe = async () => false;
  assert.equal(await ask(), false);
  assert.deepEqual(said, []);
  t.mock.method(hooks.weather, 'plays', (_, what, friend, { falls }) => {
    falls(me);
    return new Promise(done => { release = done; });
  });
  its.showMe = async (id, _, { step }) => { await step({ me }); return false; };
  const first = ask(), oldStop = stop, finish = release;
  oldStop();
  assert.equal(await first, false);
  const next = ask(), gen = me.gen;
  finish();
  oldStop();
  await Promise.resolve();
  assert.deepEqual([me.gen, said], [gen, ['waiting', 'waiting']]);
  its.stop();
  assert.equal(await next, false);
  assert.deepEqual(said, ['waiting', 'waiting', 'stopped']);
  release();
});

test('another snowman cannot finish the request or conceal loss of its head', async t => {
  const its = await page(), said = [];
  await its.snows();
  const man = { site: { gs: cast.map(me => ({ me, n: me.gen })) }, who: [...cast] };
  const other = { who: [...cast].reverse() }, men = [other];
  t.mock.method(hooks.weather, 'snowmen', () => ({ men }));
  t.mock.method(hooks.weather, 'plays', (_, what, friend, { tells }) => { men.push(man); tells(null); });
  its.showMe = async (id, _, { step }) => { await step({ me: desk.me(id) }); return true; };
  const pending = its.builds.current.play('bit', { with: 'clawd', what: 'snowman', tell: type => said.push(type) });
  await desk.play(100);
  assert.deepEqual(said, ['building']);
  assert.deepEqual(its.notes, ['lies', 'occupied']);
  man.site = null;
  await desk.play(100);
  assert.equal(await pending, true);
  man.shown = false;
  await desk.play(100);
  assert.deepEqual(said, ['building', 'stands']);
  man.headless = true;
  await desk.play(100);
  assert.deepEqual(said, ['building', 'stands', 'lost']);
  men.shift();
  await desk.play(100);
  assert.deepEqual(its.notes, ['lies', 'occupied', 'clear']);
});

test('it goes on for as long as it is wanted, also after a long sleep and in a window of another size', async () => {
  const its = await page(['bit', 'clawd'], { every: 200 });
  await its.snows();
  for (let i = 0; i < 12; i++) { await desk.play(MINUTE); assert.ok(hooks.weather.snows() && deepest() > 3, `after ${i + 1} minutes`); }
  for (const slept of [10 * MINUTE, 3 * 60 * MINUTE]) { desk.world.pass(slept); await desk.play(SECOND); assert.ok(hooks.weather.snows() && deepest() > 3, `after ${slept / MINUTE} minutes of sleep`); }
  desk.screen.width = 1500;
  await desk.play(SECOND);
  assert.ok(hooks.weather.snows() && deepest() > 3);
});

test('they play in it by themselves from the start', async () => {
  const its = await page(['bit', 'clawd', 'fox', 'robot'], { alive: true, every: 32, options: { activity: 'lively', gatherings: 'often' } }), begun = fightsBegun();
  await its.snows();
  let builds = false;
  await desk.until(() => { builds ||= hooks.weather.snowmen().men.length > 0; return builds || fightsBegun() > begun || hooks.weather.throws()?.length; }, 2 * MINUTE);
});

test('a ball of the visitor\'s own, rubbed together, taken and thrown, hits somebody', async () => {
  const its = await page(['bit'], { alive: false });
  await its.snows();
  desk.world.place('bit', 'w0:top', 900);
  await desk.together(500);
  assert.equal(desk.ball().state, 'lying');
  await desk.grab();
  assert.equal(desk.ball().state, 'inHand');
  assert.ok(await desk.throwsAt('bit') !== false);
});

test('taken away in the middle of anything, nobody is left with any of it', async () => {
  for (const what of ['fight', 'snowman']) for (const after of [600, 3000, 6000]) {
    const its = await page(['bit', 'clawd']);
    await its.snows();
    let answer = null;
    its.runtime.showMe.play('bit', 'weather', { with: 'clawd', what }).then(is => { answer = is; });
    await desk.play(after);
    its.stop();
    await desk.play(3 * SECOND);
    assert.ok(answer && cast.every(me => me.idle && me.anchor && me.rot === 0), `${what} after ${after}: ${JSON.stringify(answer)}`);
    assert.deepEqual(desk.left(), []);
  }
});

test('what was to be shown in it and still loads doesn\'t begin any more once it has gone, also when there is snow again', async () => {
  for (const again of [false, true]) {
    const its = await page(['bit', 'clawd']);
    await its.snows();
    // (After a first play what plays it has the snow's code, and doesn't notice by itself that there is no snow any more.)
    its.runtime.showMe.play('bit', 'weather', { with: 'clawd', what: 'snowman' });
    await desk.play(SECOND);
    its.stop();
    await desk.play(3 * SECOND);
    await its.snows();
    const begun = [], lies = its.snowy;
    its.runtime.on('showMe', ({ playing }) => { if (playing) begun.push(playing); });
    let answer = null;
    // (As web/embed.js asks for it.)
    its.builds.current.play('bit', { with: 'clawd', what: 'snowman' }).then(is => { answer = is; });
    its.stop();
    if (again) { assert.equal(await its.snows(), true); assert.ok(its.snowy && its.snowy !== lies, 'other snow than before'); }
    await desk.until(() => answer !== null, 5 * SECOND);
    assert.deepEqual([answer, begun], [false, []], again ? 'with other snow there by then' : 'without any');
  }
});

test('the ball in the visitor\'s hand goes with it', async () => {
  const its = await page(['bit']);
  await its.snows();
  await desk.together(500); await desk.grab();
  its.stop();
  desk.mouse.to({ x: 700, y: 300 }); desk.mouse.up();
  await desk.play(SECOND);
  assert.deepEqual([desk.left(), hooks.weather], [[], undefined]);
});

test('over a control of the page the snow gives way, and for a finger there is nothing to grab', async () => {
  const controls = [], its = await page(['bit'], { controls });
  await its.snows({ helpings: 8 });
  await desk.play(2 * SECOND);
  assert.deepEqual(things(its), [], 'no pointer yet');
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(500);
  // A link that lies behind the left half of a hill.
  const { x, y, width, height } = its.told.at(-1).flatMap(r => r.parts).find(box => box.y < TOP), link = { l: x, t: y, r: x + width / 2, b: y + height };
  controls.push(link);
  desk.mouse.to({ x: link.r + 5, y: y + height / 2 });
  await desk.play(500);
  assert.ok(things(its).length > 0, 'beside it one can press into the snow');
  desk.mouse.to({ x: link.r - 5, y: y + height / 2 });
  assert.deepEqual(things(its), [], 'over it that is gone at once, before a press');
  desk.mouse.to({ x: link.l - 100, y: 40 });
  assert.ok(things(its).length > 0, 'and beside it they are back');
});

test('after a pause snow has no targets until the pointer moves again', async () => {
  const controls = [], its = await page(['bit'], { controls });
  await its.snows({ helpings: 8 });
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(500);
  const { x, y, width, height } = its.told.at(-1).flatMap(r => r.parts).find(box => box.y < TOP);
  controls.push({ l: x, t: y, r: x + width, b: y + height });
  its.runtime.pause();
  desk.mouse.to({ x: x + width / 2, y: y + height / 2 });
  its.runtime.resume();
  await desk.play(200);
  assert.deepEqual(things(its), []);
  desk.mouse.to({ x: x + width / 2 + 1, y: y + height / 2 });
  assert.deepEqual(things(its), [], 'the link still gets the press');
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(200);
  assert.ok(things(its).length);
});

test('a press already on its way cannot grab snow after the pointer is forgotten', async () => {
  const its = await page(['bit']);
  await its.snows({ helpings: 8 });
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(500);
  const { x, y, width, height } = its.told.at(-1).flatMap(r => r.parts).find(box => box.y < TOP);
  desk.hears({ type: 'out', pointerId: 2 });
  assert.equal(desk.hears({ type: 'down', pointerId: 2, x: x + width / 2, y: y + height / 2 }), false);
});

// (That the script does it once its companions are stopped is in web-snow-page.test.mjs.)
test('once the companions are gone, what stood in for the snow holds nothing of them, and the next ones can have snow', async () => {
  for (const snows of [true, false]) {
    const its = await page();
    if (snows) await its.snows();
    assert.ok(stands.things.given.length > 0);
    await closes();
    forget();
    assert.deepEqual(Object.keys(stands), ['gone'], snows ? 'with snow' : 'without any');
  }
  assert.equal(await (await page()).snows(), true);
});
