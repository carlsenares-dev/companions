// The app's settings window closes right after somebody did something to a skin or an animation they made: then all of it is there
// afterwards, or the window stays open and says what isn't, under its name, once. The page is the real one, in a headless Chrome,
// against an app that answers as src-tauri does (fake-app.mjs), at once, slowly, in another order, never, or with a no.
//   node --test desktop/tests/own-closing-outside.test.mjs
//   CLOSINGS=60 CLOSINGS_FROM=0 node --test desktop/tests/own-closing-outside.test.mjs      so many by chance, from that number on (or behind the file's name: node … 60 0)
//   CLOSING_OF=rename,pick                                                                  only the steps with one of these words in them
import { BIT, CLAWD, PEBBLE, atOnce, call, chosenIn, cleanly, colored, draftOf, draftsIn, drawn, fileOf, filesIn, idFor, inHex, made, said, skinFile, sleep, small, start, times, tinted } from './own-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launchBrowser } from '../../web/test/harness.mjs';
import { newMadeId } from '../../engine/made-file.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages } from './fake-app.mjs';

let server, browser;
before(async () => { server = await servePages(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

// ---------- what a person has at the start ----------
const skin = Object.fromEntries(['Sunset', 'Raindrop', 'Mossy', 'Ember', 'Plum', 'Copper', 'Velvet', 'Quartz', 'Tulip', 'Walnut', 'Indigo'].map((name, i) => [name, { id: idFor(101 + i), n: 101 + i, name }]));
const play = Object.fromEntries([['Stroll', 'walk'], ['March', 'walk'], ['Nap', 'sleep'], ['Snooze', 'sleep'], ['Pounce', 'attack'], ['Bow', 'idle'], ['Wink', 'idle'], ['Twirl', 'idle'], ['Yawn', 'idle'],
  ['Shrug', 'idle'], ['Hiccup', 'idle'], ['Curtsy', 'idle'], ['Jig', 'idle'], ['Moonwalk', 'walk'], ['Snore', 'sleep']].map(([name, as], i) => [name, { id: idFor(201 + i), n: 201 + i, name, as }]));
// (Clawd's, and those in the drawing of a companion somebody made. The last two have ids that Bit's have, too.)
const NIGHT = { id: idFor(301), n: 301, name: 'Midnight', companion: CLAWD }, SCUTTLE = { id: idFor(302), n: 302, name: 'Scuttle', as: 'walk', companion: CLAWD };
const PARTY = { id: skin.Sunset.id, n: 401, name: 'Party' }, FROST = { id: skin.Raindrop.id, n: 402, name: 'Frosty' }, LEMON = { id: idFor(403), n: 403, name: 'Lemony' };
const world = () => made({ skins: [...Object.values(skin), NIGHT], animations: [...Object.values(play), SCUTTLE], pebble: [PARTY, FROST, LEMON],
  chosen: { [BIT]: { skin: skin.Sunset.id, plays: { walk: play.Stroll.id, sleep: play.Nap.id }, off: [play.Wink.id] }, [PEBBLE]: { skin: PARTY.id } } });

// ---------- what somebody does ----------
// One step each. thing: what it is about. takes: which commands of the app it needs, so what can go wrong with it; needs those of `else`, too, where
// a no is nothing a person has to hear of. before(page, its): what was done before that, and is through. calls(its): the calls. is(kept, its): whether
// it's done, by what is on the disk. uses: what no other step at the same moment may have. again: it is tried again by itself. isNamed false: what the
// window calls it has a test of its own, below.
const changed = (what, n) => (what.as ? drawn(n, { companion: what.companion ?? BIT, as: what.as, id: what.id }) : colored(n, what.id, { companion: what.companion ?? BIT, name: what.name }));
const kindOf = what => (what.as ? 'animations' : 'skins'), whose = what => what.companion ?? BIT;
const use = (what, n) => [kindOf(what), 'use', whose(what), what.id, what.as ? { ...changed(what, n), name: what.name } : { skin: changed(what, n), name: what.name }];
const keep = (what, n) => [kindOf(what), 'keep', whose(what), what.id, changed(what, n), what.name];
const open = async (page, what) => { const { id, refused } = await call(page, kindOf(what), 'open', whose(what), { [what.as ? 'animation' : 'skin']: what.id }); assert.deepEqual([id, refused], [what.id, undefined]); };
const begin = async (page, its, what) => { const { id, refused } = await call(page, kindOf(what), 'open', whose(what), what.as ? { as: what.as } : {}); assert.equal(refused, undefined); Object.assign(its, { ...what, id }); };
const done = (page, what, name, ...rest) => call(page, kindOf(what), name, whose(what), what.id, ...rest).then(answer => { assert.equal(answer?.refused, undefined, JSON.stringify(answer?.refused)); return answer; });
const file = (kept, { id }) => filesIn(kept).get(id) ?? null, isKept = (kept, what, n = what.n) => file(kept, what)?.n === n;
const chosen = (kept, what) => { const { skin: worn, plays, off } = chosenIn(kept.store, whose(what)); return !what.as ? worn === what.id : what.as === 'idle' ? !off.includes(what.id) : plays[what.as] === what.id; };
const rowIn = async (page, what) => { const row = (await call(page, 'drafts', 'deleted')).rows.find(one => one.id === what.id && one.for === whose(what)); assert.ok(row, `${what.name} is in the list`); return row; };
const lies = async (page, what) => (await call(page, 'drafts', 'deleted')).rows.filter(row => row.id === what.id && row.for === whose(what)).length;

const STEPS = {
  'a skin is colored for the first time': { new: { name: 'Dawn' }, needs: ['draft_save'], again: true, before: (page, its) => begin(page, its, { name: 'Dawn' }), calls: its => [keep(its, 501)], is: (kept, its) => draftOf(kept, its.id)?.n === 501 },
  'a skin that is kept is colored on': { thing: skin.Raindrop, needs: ['draft_save'], again: true, before: page => open(page, skin.Raindrop), calls: () => [keep(skin.Raindrop, 502)], is: kept => draftOf(kept, skin.Raindrop.id)?.n === 502 && isKept(kept, skin.Raindrop) },
  'a new skin is colored and used at once': { new: { name: 'Dusk' }, needs: ['draft_save', 'made_save', 'store_set'], uses: ['worn'], before: (page, its) => begin(page, its, { name: 'Dusk' }), calls: its => [keep(its, 503), use(its, 503)], is: (kept, its) => isKept(kept, its, 503) && chosen(kept, its) && !draftOf(kept, its.id) },
  'a skin is colored on and used at once': { thing: skin.Mossy, needs: ['draft_save', 'made_save', 'store_set'], uses: ['worn'], before: page => open(page, skin.Mossy), calls: () => [keep(skin.Mossy, 504), use(skin.Mossy, 505)], is: kept => isKept(kept, skin.Mossy, 505) && chosen(kept, skin.Mossy) && !draftOf(kept, skin.Mossy.id) },
  'another skin is put on': { thing: skin.Ember, needs: ['store_set'], uses: ['worn'], calls: () => [['skins', 'wear', BIT, skin.Ember.id]], is: kept => chosen(kept, skin.Ember) },
  'a skin is renamed': { thing: skin.Plum, needs: ['made_save'], to: 'Damson', calls: () => [['skins', 'rename', BIT, skin.Plum.id, 'Damson']], is: kept => file(kept, skin.Plum).name === 'Damson' && isKept(kept, skin.Plum) },
  'a skin is deleted': { thing: skin.Copper, needs: ['made_delete'], calls: () => [['skins', 'remove', BIT, skin.Copper.id]], is: kept => !file(kept, skin.Copper), lies: skin.Copper },
  'a skin is brought back': { thing: skin.Velvet, needs: ['made_restore'], before: async (page, its) => { its.rev = (await done(page, skin.Velvet, 'remove')).rev; }, calls: its => [['skins', 'restore', BIT, skin.Velvet.id, its.rev]], is: kept => isKept(kept, skin.Velvet) },
  'a skin takes the place of the one that is worn': { thing: skin.Sunset, also: 'Sunrise', needs: ['store_set', 'made_delete'], uses: ['worn'], before: async (page, its) => { const answer = await call(page, 'made', 'takeIn', skinFile(506, skin.Sunset.id, 'Sunrise'), { how: 'both', like: skin.Sunset.id }); assert.ok(answer.id && answer.id !== skin.Sunset.id, JSON.stringify(answer)); its.taken = answer.id; },
    calls: its => [['skins', 'replace', BIT, skin.Sunset.id, its.taken]], is: (kept, its) => !file(kept, skin.Sunset) && isKept(kept, { id: its.taken }, 506) && chosenIn(kept.store).skin === its.taken, lies: skin.Sunset },
  'a skin is deleted for good': { thing: skin.Walnut, needs: ['made_delete'], calls: () => [['skins', 'removeForGood', BIT, skin.Walnut.id]], is: kept => !file(kept, skin.Walnut) },
  'a skin is brought back from the list': { thing: skin.Indigo, needs: ['made_restore'], before: async (page, its) => { await done(page, skin.Indigo, 'remove'); its.row = await rowIn(page, skin.Indigo); }, calls: its => [['made', 'restoreDeleted', its.row]], is: kept => isKept(kept, skin.Indigo) },
  'the file of a skin is taken in': { new: { name: 'Marigold' }, isNamed: false, needs: ['made_save'], calls: () => [['made', 'takeIn', skinFile(509, idFor(190), 'Marigold')]], is: kept => isKept(kept, { id: idFor(190) }, 509) },
  'the unfinished colors of a skin are discarded': { thing: skin.Quartz, needs: ['draft_delete'], before: async page => { await open(page, skin.Quartz); await call(page, ...keep(skin.Quartz, 507)); await call(page, 'skins', 'flush'); }, calls: () => [['skins', 'discard', BIT, skin.Quartz.id]], is: kept => !draftOf(kept, skin.Quartz.id) && isKept(kept, skin.Quartz) },
  'discarded colors of a skin are brought back': { thing: skin.Tulip, needs: ['draft_restore'], before: async page => { await open(page, skin.Tulip); await call(page, ...keep(skin.Tulip, 508)); await call(page, 'skins', 'flush'); await done(page, skin.Tulip, 'discard'); }, calls: () => [['skins', 'undoDiscard', BIT, skin.Tulip.id]], is: kept => draftOf(kept, skin.Tulip.id)?.n === 508 },
  'a skin of a companion somebody made is renamed': { thing: FROST, needs: ['made_save'], to: 'Icicle', uses: ['Pebble'], calls: () => [['skins', 'rename', PEBBLE, FROST.id, 'Icicle']], is: kept => file(kept, { id: PEBBLE }).skins.includes(`${FROST.id} Icicle ${FROST.n}`) },
  'a skin of a companion somebody made is deleted': { thing: LEMON, needs: ['made_save'], uses: ['Pebble'], calls: () => [['skins', 'remove', PEBBLE, LEMON.id]], is: kept => file(kept, { id: PEBBLE }).skins.length === 2 },
  'a skin of a companion somebody made is put on': { thing: FROST, needs: ['store_set'], uses: ['Pebble'], calls: () => [['skins', 'wear', PEBBLE, FROST.id]], is: kept => chosenIn(kept.store, PEBBLE).skin === FROST.id },
  'a skin of a companion somebody made is colored and used at once': { thing: LEMON, needs: ['made_save', 'store_set'], uses: ['Pebble'], before: async (page, its) => { const { editor, refused } = await call(page, 'skins', 'open', PEBBLE, { skin: LEMON.id }); assert.equal(refused, undefined); its.skin = tinted(small(), 510, LEMON.id, { name: LEMON.name }); assert.equal(editor.skin.id, LEMON.id); },
    calls: its => [['skins', 'keep', PEBBLE, LEMON.id, its.skin, LEMON.name], ['skins', 'use', PEBBLE, LEMON.id, { skin: its.skin, name: LEMON.name }]], is: kept => file(kept, { id: PEBBLE }).skins.includes(`${LEMON.id} ${LEMON.name} 510`) && chosenIn(kept.store, PEBBLE).skin === LEMON.id },
  'Clawd gets another skin on': { thing: NIGHT, needs: ['store_set'], uses: ['Clawd'], calls: () => [['skins', 'wear', CLAWD, NIGHT.id]], is: kept => chosen(kept, NIGHT) },

  'an animation is colored for the first time': { new: { name: 'Cartwheel', as: 'idle' }, needs: ['draft_save'], again: true, before: (page, its) => begin(page, its, { name: 'Cartwheel', as: 'idle' }), calls: its => [keep(its, 601)], is: (kept, its) => draftOf(kept, its.id)?.n === 601 },
  'an animation that is kept is colored on': { thing: play.Bow, needs: ['draft_save'], again: true, before: page => open(page, play.Bow), calls: () => [keep(play.Bow, 602)], is: kept => draftOf(kept, play.Bow.id)?.n === 602 && isKept(kept, play.Bow) },
  'a new animation is colored and used at once': { new: { name: 'Tiptoe', as: 'walk' }, needs: ['draft_save', 'made_save', 'store_set'], uses: ['walk'], before: (page, its) => begin(page, its, { name: 'Tiptoe', as: 'walk' }), calls: its => [keep(its, 603), use(its, 603)], is: (kept, its) => isKept(kept, its, 603) && chosen(kept, its) && !draftOf(kept, its.id) },
  'an animation is colored on and used at once': { thing: play.Snooze, needs: ['draft_save', 'made_save', 'store_set'], uses: ['sleep'], before: page => open(page, play.Snooze), calls: () => [keep(play.Snooze, 604), use(play.Snooze, 605)], is: kept => isKept(kept, play.Snooze, 605) && chosen(kept, play.Snooze) && !draftOf(kept, play.Snooze.id) },
  'another animation is picked': { thing: play.March, needs: ['store_set'], uses: ['walk'], calls: () => [['animations', 'pick', BIT, 'walk', play.March.id]], is: kept => chosen(kept, play.March) },
  'none is picked any more': { thing: play.Nap, needs: ['store_set'], uses: ['sleep'], calls: () => [['animations', 'pick', BIT, 'sleep', null]], is: kept => !chosenIn(kept.store).plays.sleep },
  'the first one is picked for a moment': { thing: play.Pounce, needs: ['store_set'], uses: ['attack'], calls: () => [['animations', 'pick', BIT, 'attack', play.Pounce.id]], is: kept => chosen(kept, play.Pounce) },
  'an animation is switched on': { thing: play.Wink, needs: ['store_set'], calls: () => [['animations', 'turn', BIT, play.Wink.id, true]], is: kept => chosen(kept, play.Wink) },
  'an animation is switched off': { thing: play.Twirl, needs: ['store_set'], calls: () => [['animations', 'turn', BIT, play.Twirl.id, false]], is: kept => !chosen(kept, play.Twirl) },
  'an animation is renamed': { thing: play.Yawn, needs: ['made_save'], to: 'Stretch', calls: () => [['animations', 'rename', BIT, play.Yawn.id, 'Stretch']], is: kept => file(kept, play.Yawn).name === 'Stretch' && isKept(kept, play.Yawn) },
  'an animation is deleted': { thing: play.Shrug, needs: ['made_delete'], calls: () => [['animations', 'remove', BIT, play.Shrug.id]], is: kept => !file(kept, play.Shrug), lies: play.Shrug },
  'an animation is brought back': { thing: play.Hiccup, needs: ['made_restore'], before: async (page, its) => { its.rev = (await done(page, play.Hiccup, 'remove')).rev; }, calls: its => [['animations', 'restore', BIT, play.Hiccup.id, its.rev]], is: kept => isKept(kept, play.Hiccup) },
  'an animation takes the place of the one that is picked': { thing: play.Stroll, also: 'Saunter', needs: ['store_set', 'made_delete'], uses: ['walk'], before: async (page, its) => { const answer = await call(page, 'made', 'takeIn', fileOf(606, { id: play.Stroll.id, name: 'Saunter', as: 'walk' }), { how: 'both', like: play.Stroll.id }); assert.ok(answer.id && answer.id !== play.Stroll.id, JSON.stringify(answer)); its.taken = answer.id; },
    calls: its => [['animations', 'replace', BIT, play.Stroll.id, its.taken]], is: (kept, its) => !file(kept, play.Stroll) && isKept(kept, { id: its.taken }, 606) && chosenIn(kept.store).plays.walk === its.taken, lies: play.Stroll },
  'an animation is deleted for good': { thing: play.Moonwalk, needs: ['made_delete'], calls: () => [['animations', 'removeForGood', BIT, play.Moonwalk.id]], is: kept => !file(kept, play.Moonwalk) },
  'an animation is brought back from the list': { thing: play.Snore, needs: ['made_restore'], before: async (page, its) => { await done(page, play.Snore, 'remove'); its.row = await rowIn(page, play.Snore); }, calls: its => [['made', 'restoreDeleted', its.row]], is: kept => isKept(kept, play.Snore) },
  'the file of an animation is taken in': { new: { name: 'Pirouette' }, isNamed: false, needs: ['made_save'], calls: () => [['made', 'takeIn', fileOf(609, { id: idFor(290), name: 'Pirouette', as: 'attack' })]], is: kept => isKept(kept, { id: idFor(290) }, 609) },
  'the unfinished pictures of an animation are discarded': { thing: play.Curtsy, needs: ['draft_delete'], before: async page => { await open(page, play.Curtsy); await call(page, ...keep(play.Curtsy, 607)); await call(page, 'animations', 'flush'); }, calls: () => [['animations', 'discard', BIT, play.Curtsy.id]], is: kept => !draftOf(kept, play.Curtsy.id) && isKept(kept, play.Curtsy) },
  'discarded pictures of an animation are brought back': { thing: play.Jig, needs: ['draft_restore'], before: async page => { await open(page, play.Jig); await call(page, ...keep(play.Jig, 608)); await call(page, 'animations', 'flush'); await done(page, play.Jig, 'discard'); }, calls: () => [['animations', 'undoDiscard', BIT, play.Jig.id]], is: kept => draftOf(kept, play.Jig.id)?.n === 608 },
  'Clawd gets another walk': { thing: SCUTTLE, needs: ['store_set'], uses: ['Clawd'], calls: () => [['animations', 'pick', CLAWD, 'walk', SCUTTLE.id]], is: kept => chosen(kept, SCUTTLE) },

  'a drawing of a companion is colored for the first time': { new: { name: 'Pumpernickel' }, needs: ['draft_save'], again: true, before: (page, its) => Object.assign(its, { id: newMadeId(), name: 'Pumpernickel' }), calls: its => [['drafts', 'keep', its.id, small(), 'Pumpernickel']], is: (kept, its) => draftOf(kept, its.id)?.name === 'Pumpernickel' },
  // (Only together with others, below.)
  'a companion somebody made is renamed': { apart: true, thing: { id: PEBBLE, name: 'Pebble' }, needs: ['made_save'], to: 'Boulder', calls: () => [['made', 'change', PEBBLE, { name: 'Boulder' }]], is: kept => file(kept, { id: PEBBLE }).name === 'Boulder' },
};
const only = process.env.CLOSING_OF?.split(','), NAMES = Object.keys(STEPS).filter(name => !STEPS[name].apart && (!only || only.some(word => name.includes(word))));
const nameOf = step => step.thing?.name ?? step.new.name, namesOf = step => [nameOf(step), step.to, step.also].filter(Boolean);

// ---------- the window ----------
// The app with these steps ready to be made: { app, page, its }, its: what each has noted for itself.
async function ready(names) {
  const app = await start({ browser, server, kept: world() }), page = await app.openSettings(), its = names.map(() => ({}));
  for (const [i, name] of names.entries()) await STEPS[name].before?.(page, its[i]);
  app.asked.length = 0;
  return { app, page, its };
}
const go = ({ page, its }, names) => atOnce(page, names.flatMap((name, i) => STEPS[name].calls(its[i])));
const isDone = ({ app, its }, names) => names.map((name, i) => !!STEPS[name].is(app.kept, its[i]));
// How often the window says something of each of them: “Sunset: …”.
const named = (text, names) => names.map(name => namesOf(STEPS[name]).reduce((sum, one) => sum + times(text, `${one}: `), 0));
async function until(is, what, ms = 8000) { for (const end = Date.now() + ms; !await is(); await sleep(20)) if (Date.now() > end) assert.fail(`never: ${what}`); }
// (When this computer is so busy that a page doesn't get to its answer in time, that says nothing: once more.)
const scene = (name, run, timeout = 60000) => test(name, { timeout }, cleanly(async t => {
  for (let time = 1; ; time++) {
    const apps = [];
    try { return await run(async names => { const it = await ready(names); apps.push(it.app); return it; }, t); } catch (error) {
      if (time === 3 || !apps.some(app => app.timeWasUp)) throw error;
      t.diagnostic('the page had no time to answer: once more');
    } finally { for (const app of apps) await app.close(); }
  }
}));
// The next time the window is opened, both lists say what the disk says, and what was deleted can be brought back.
async function opensAgain({ app }, names) {
  const page = await app.openSettings();
  for (const step of names.map(name => STEPS[name]).filter(one => one.lies)) assert.equal(await lies(page, step.lies), 1, `${step.lies.name} is under “Recently deleted”, once`);
  const { store } = app.kept, files = filesIn(app.kept);
  for (const companion of [BIT, CLAWD]) {
    const { skins } = await call(page, 'skins', 'list', companion), { animations } = await call(page, 'animations', 'list', companion), now = chosenIn(store, companion);
    for (const [rows, kind] of [[skins, 'skin'], [animations, 'animation']]) assert.deepEqual(rows.map(({ id, name }) => `${id} ${name}`), [...files.values()].filter(one => one.kind === kind && one.for === companion).map(({ id, name }) => `${id} ${name}`).sort());
    assert.deepEqual(skins.filter(row => row.worn).map(row => row.id), skins.filter(row => row.id === now.skin).map(row => row.id));
    assert.deepEqual(animations.filter(row => row.on).map(row => row.id), animations.filter(row => (row.as === 'idle' ? !now.off.includes(row.id) : now.plays[row.as] === row.id)).map(row => row.id));
  }
  return page;
}

// The window closes and has to go. Its page may take nearly as long as the app waits for it: on a busy computer the usual 700 ms can be
// over before all is saved, and then the window stays and says so, as it should.
const goes = async app => { app.patience = 2500; try { return await app.closeSettings(); } finally { app.patience = null; } };

// ---------- each step by itself ----------
for (const name of NAMES) {
  const step = STEPS[name];
  scene(`When ${name} and the window closes at once, it is there the next time.`, async make => {
    const it = await make([name]);
    await go(it, [name]);
    assert.equal(await goes(it.app), true, 'the window goes');
    assert.deepEqual(isDone(it, [name]), [true]);
    await opensAgain(it, [name]);
    assert.deepEqual(it.app.errors, []);
  });
  scene(`When ${name} and the window closes at once, a slow app with late news still gets all of it.`, async make => {
    const it = await make([name]);
    for (const command of ['draft_save', 'draft_delete', 'draft_restore', 'made_save', 'made_delete', 'made_restore', 'store_set']) it.app.takes(command, 70);
    it.app.eventsLate = true;
    await go(it, [name]);
    assert.equal(await goes(it.app), true, 'the window goes');
    assert.deepEqual(isDone(it, [name]), [true]);
  });
  scene(`When ${name} and the app can’t save it, the window stays and names it once, and goes the next time.`, async make => {
    for (const command of step.needs) {
      const it = await make([name]), { app, page } = it;
      // (It says no only once the window is closing: what was refused before that was said where it was asked for.)
      app.takes(command, 80);
      app.fail[command] = true;
      await go(it, [name]);
      assert.equal(await app.closeSettings(), false, `${command}: the window stays`);
      const text = await said(page);
      if (step.isNamed !== false) assert.deepEqual(named(text, [name]), [1], `${command}: “${text}”`);
      assert.ok(text.includes(STRINGS['closing.again']), text);
      assert.deepEqual(isDone(it, [name]), [false], `${command} was refused`);
      app.fail[command] = 0;
      if (step.again) {
        // It is tried again, and then nothing is unsaved: the app may hear that, and the window goes without another word.
        await until(() => STEPS[name].is(app.kept, it.its[0]), `${command}: it is saved by itself`, 12000);
        await until(async () => !app.stayed && named(await said(page), [name])[0] === 0, `${command}: nothing is unsaved any more`, 12000);
      }
      assert.equal(await goes(app), true, `${command}: closed again it goes`);
      if (step.again) assert.deepEqual(isDone(it, [name]), [true]);
      const files = filesIn(app.kept), was = filesIn(world());
      for (const id of was.keys()) if (id !== step.thing?.id || command !== 'made_restore') assert.ok(files.has(id), `${was.get(id).name} is still there`);
    }
  }, 120000);
  scene(`When ${name} and the app never answers, the window stays and names it once, and goes when it’s closed again.`, async make => {
    const [command] = step.needs, it = await make([name]), { app, page } = it;
    app.never(command);
    await go(it, [name]);
    assert.equal(await app.closeSettings(), false, 'the window stays');
    const text = await said(page);
    // (What is only unfinished has a test of its own, below.)
    if (step.again) assert.ok(text.includes(STRINGS['closing.settings']) || named(text, [name])[0] === 1, text);
    else if (step.isNamed === false) assert.ok(text.includes(STRINGS['closing.notYet']), text);
    else assert.deepEqual(named(text, [name]), [1], `“${text}”`);
    assert.equal(await goes(app), true, 'closed again it goes');
  });
}
scene('When the app never answers about unfinished colors or pictures, the window that stays says of which skin, which animation and which companion.', async make => {
  const names = Object.keys(STEPS).filter(name => STEPS[name].again), it = await make(names);
  it.app.never('draft_save');
  await go(it, names);
  assert.equal(await it.app.closeSettings(), false);
  const text = await said(it.page);
  assert.deepEqual(named(text, names), names.map(() => 1), text);
});

for (const [what, unfinished, other, command] of [['a skin', 'a skin that is kept is colored on', 'another animation is picked', 'store_set'], ['an animation', 'an animation that is kept is colored on', 'another skin is put on', 'store_set'],
  ['an animation', 'an animation is colored for the first time', 'a skin is renamed', 'made_save'], ['a companion', 'a drawing of a companion is colored for the first time', 'an animation is renamed', 'made_save']]) {
  scene(`When the app is still busy with two things, ${other} and ${unfinished}, the window that stays says that both aren’t saved, not only the first.`, async make => {
    const names = [unfinished, other], it = await make(names);
    it.app.never('draft_save');
    it.app.never(command);
    await go(it, names);
    assert.equal(await it.app.closeSettings(), false);
    assert.deepEqual(isDone(it, names), [false, false]);
    const text = await said(it.page), [own, its] = named(text, names);
    assert.equal(its, 1, text);
    assert.ok(own === 1 || text.includes(STRINGS['closing.settings']), `${what} isn’t kept, and “${text}” says nothing of it`);
  });
}

for (const [kind, renamed, unfinished] of [['skins', 'a skin is renamed', 'a skin that is kept is colored on'], ['animations', 'an animation is renamed', 'an animation that is kept is colored on'],
  ['companions', 'a companion somebody made is renamed', 'a drawing of a companion is colored for the first time']]) {
  const names = [renamed, unfinished];
  // The app with both on their way, and what lets it answer.
  const hangs = async make => {
    const it = await make(names), answers = [];
    for (const command of ['made_save', 'draft_save']) it.app.gates[command] = new Promise(done => answers.push(done));
    await go(it, names);
    assert.equal(await it.app.closeSettings(), false, 'the window stays');
    const text = await said(it.page);
    assert.deepEqual([named(text, names), text.includes(STRINGS['closing.settings'])], [[1, 1], false], text);
    return { ...it, answer: () => { for (const done of answers) done(); } };
  };
  scene(`When the app doesn’t answer about the new name of one and the colors of another, the window that stays names both (${kind}), and closed again it goes.`, async make => {
    const it = await hangs(make);
    assert.equal(await goes(it.app), true);
    assert.deepEqual(isDone(it, names), [false, false]);
  });
  scene(`When the app answers after all, both are saved, and the window says nothing of them any more (${kind}).`, async make => {
    const it = await hangs(make);
    it.answer();
    await until(async () => !it.app.stayed && !(await said(it.page)).includes(STRINGS['closing.again']), 'nothing is unsaved any more, and the words go');
    assert.equal(await goes(it.app), true);
    assert.deepEqual(isDone(it, names), [true, true]);
  });
}
const repainted = small(undefined, { colors: Object.fromEntries(Object.keys(small().colors).map((letter, i) => [letter, inHex(0x204060 + i)])) });
for (const [what, its, calls] of [['A skin', skin.Plum, [keep(skin.Plum, 701), ['skins', 'rename', BIT, skin.Plum.id, 'Damson']]], ['An animation', play.Yawn, [keep(play.Yawn, 702), ['animations', 'rename', BIT, play.Yawn.id, 'Damson']]],
  ['A companion', { id: PEBBLE, name: 'Pebble' }, [['drafts', 'keep', PEBBLE, repainted, 'Pebble'], ['made', 'change', PEBBLE, { name: 'Damson' }]]]]) {
  scene(`${what} that is renamed and has unfinished colors at the same moment is named once when the app doesn’t answer.`, async make => {
    for (const command of ['made_save', 'draft_save']) {
      const { app, page } = await make([]);
      if (its.id === PEBBLE) await call(page, 'drafts', 'open', PEBBLE); else await open(page, its);
      app.never(command);
      await atOnce(page, calls);
      assert.equal(await app.closeSettings(), false);
      const text = await said(page);
      assert.equal(times(text, `${its.name}: `) + times(text, 'Damson: '), 1, `${command}: “${text}”`);
    }
  });
}
scene('A setting on its way is said beside a name, but not when it’s the skin or the animation that is named.', async make => {
  const calm = ['runtime', 'setOptions', { activity: 'calm' }], hat = ['runtime', 'setCompanion', BIT, { outfit: { head: 'crown' } }], ember = ['skins', 'wear', BIT, skin.Ember.id], march = ['animations', 'pick', BIT, 'walk', play.March.id];
  for (const [calls, name, isSaid] of [[[ember], 'Ember', 0], [[march], 'March', 0], [[ember, calm], 'Ember', 1], [[march, hat], 'March', 1], [[['skins', 'rename', BIT, skin.Plum.id, 'Damson'], hat], 'Plum', 1]]) {
    const { app, page } = await make([]);
    app.never('store_set');
    app.never('made_save');
    await atOnce(page, calls);
    assert.equal(await app.closeSettings(), false);
    const text = await said(page);
    assert.deepEqual([times(text, `${name}: `), times(text, STRINGS['closing.settings'])], [1, isSaid], `${JSON.stringify(calls)}: “${text}”`);
  }
}, 120000);

for (const [what, prepare, ...choice] of [['wear', null, 'skins', 'wear', BIT, skin.Ember.id], ['use', skin.Mossy, ...use(skin.Mossy, 703)], ['use', play.Snooze, ...use(play.Snooze, 704)], ['pick', null, 'animations', 'pick', BIT, 'walk', play.March.id],
  ['turn', null, 'animations', 'turn', BIT, play.Twirl.id, false]]) {
  scene(`A choice that was refused, said and taken back before is nothing unsaved: the window goes when it’s closed (${choice[0]}, ${what}).`, async make => {
    const { app, page } = await make([]), before = chosenIn(app.kept.store);
    if (prepare) { await open(page, prepare); await call(page, ...keep(prepare, 700)); }
    app.fail.store_set = true;                                 // (it refuses the old one, too: that is what it has)
    assert.equal(typeof (await call(page, ...choice)).refused?.text, 'string');
    await sleep(300);
    assert.deepEqual(chosenIn(app.kept.store), before);
    const { skins } = await call(page, 'skins', 'list', BIT), { animations } = await call(page, 'animations', 'list', BIT);
    assert.deepEqual([skins.find(row => row.worn).id, animations.find(row => row.on && row.as === 'walk').id, animations.find(row => row.id === play.Twirl.id).on], [before.skin, before.plays.walk, true], 'the window shows what the app has');
    assert.equal(await goes(app), true, app.windows.settings && await said(page));
  });
}

for (const [kind, names] of [['skins', ['a skin is colored for the first time', 'a skin that is kept is colored on']], ['animations', ['an animation is colored for the first time', 'an animation that is kept is colored on']]]) {
  for (const [when, wait] of [['and is found full only now', 0], ['and was full already', 1500]]) scene(`When there is no room on the computer (${when}), the window that stays names both of two ${kind} with unfinished steps, and both are kept once there is room.`, async make => {
    const it = await make(names), { app } = it;
    app.takes('draft_save', 80);
    app.fail.draft_save = true;
    await go(it, names);
    await sleep(wait);
    assert.equal(await app.closeSettings(), false);
    const text = await said(it.page);
    assert.deepEqual(named(text, names), [1, 1], text);
    app.fail.draft_save = 0;
    if (!await app.closeSettings()) assert.equal(await goes(app), true, 'the third time it goes');
    assert.deepEqual(isDone(it, names), [true, true]);
  });
}

scene('While the system’s window asks where the file of a skin or an animation goes, the settings window closes as ever, and the file is what was kept.', async make => {
  const { app, page } = await make([]);
  assert.deepEqual([await call(page, 'skins', 'saveFile', BIT, skin.Sunset.id), await call(page, 'animations', 'saveFile', BIT, play.Stroll.id)].map(({ id, saved }) => [id, saved]), [[skin.Sunset.id, true], [play.Stroll.id, true]]);
  assert.deepEqual(app.savedAs, [skin.Sunset, play.Stroll].map(({ id }) => app.kept.files.get(id)));
  for (const [what, id, code] of [['skins', PARTY.id, 'in-companion'], ['animations', play.Stroll.id, 'gone']]) assert.equal((await call(page, what, 'saveFile', PEBBLE, id)).refused?.code, code);
  assert.deepEqual(app.asked.filter(({ command }) => command === 'save_as_file').map(({ args }) => args), [skin.Sunset, play.Stroll].map(({ id }) => ({ id })), 'the app gets only an id, and never one of a companion somebody made');
  app.never('save_as_file');
  await atOnce(page, [['skins', 'saveFile', BIT, skin.Raindrop.id], ['animations', 'saveFile', BIT, play.March.id], ['skins', 'rename', BIT, skin.Plum.id, 'Damson']]);
  assert.equal(await goes(app), true);
  assert.equal(file(app.kept, skin.Plum).name, 'Damson');
});

// ---------- without a name ----------
scene('One that nobody has named yet is called what it is when it can’t be saved: a skin, an animation, a companion.', async make => {
  const { app, page } = await make([]), ids = [(await call(page, 'skins', 'open', BIT)).id, (await call(page, 'animations', 'open', BIT, { as: 'idle' })).id];
  app.takes('draft_save', 80);
  app.fail.draft_save = true;
  await atOnce(page, [['skins', 'keep', BIT, ids[0], colored(1, ids[0], { name: '' }), ''], ['animations', 'keep', BIT, ids[1], drawn(2, { id: ids[1] }), ''], ['drafts', 'keep', newMadeId(), small(), '']]);
  assert.equal(await app.closeSettings(), false);
  const text = await said(page);
  assert.deepEqual(['made.mySkin', 'made.myAnimation', 'made.myDrawing'].map(name => times(text, STRINGS[name])), [1, 1, 1], text);
});

scene('A file with a skin or an animation that couldn’t be taken in is called by the name in it, or by what it is, and never a companion.', async make => {
  const names = ['the file of a skin is taken in', 'the file of an animation is taken in'], it = await make(names), { app, page } = it;
  app.takes('made_save', 80);
  app.fail.made_save = true;
  await go(it, names);
  assert.equal(await app.closeSettings(), false);
  const text = await said(page);
  assert.deepEqual([[STEPS[names[0]].new.name, STRINGS['made.mySkin']], [STEPS[names[1]].new.name, STRINGS['made.myAnimation']], [STRINGS['made.myDrawing']]].map(all => all.reduce((sum, one) => sum + times(text, `${one}: `), 0)), [1, 1, 0], text);
});
for (const [what, takes] of [['skin', { name: 'Dusk' }], ['animation', { name: 'Tiptoe', as: 'walk' }]]) scene(`A new ${what} that was colored, and is used at once, is called by the name it was given when it can’t be saved.`, async make => {
  const { app, page } = await make([]), its = {};
  await begin(page, its, takes);
  app.takes('made_save', 80);
  app.fail.made_save = true;
  await atOnce(page, [keep(its, 503), use(its, 503)]);
  assert.equal(await app.closeSettings(), false);
  const text = await said(page);
  assert.equal(times(text, `${takes.name}: `), 1, text);
});

// ---------- several at once ----------
const free = names => { const used = new Set(); return names.filter(name => { const uses = STEPS[name].uses ?? []; if (uses.some(one => used.has(one))) return false; for (const one of uses) used.add(one); return true; }); };
const UNFINISHED = ['a skin is colored for the first time', 'an animation is colored for the first time', 'a drawing of a companion is colored for the first time'];
scene('The unfinished steps at a drawing, a skin and an animation are all kept when the window closes at once.', async make => {
  const it = await make(UNFINISHED);
  await go(it, UNFINISHED);
  assert.equal(await goes(it.app), true);
  assert.deepEqual(isDone(it, UNFINISHED), [true, true, true]);
  await opensAgain(it, UNFINISHED);
});
scene('Of the unfinished steps at a drawing, a skin and an animation the window names each once when none can be kept, and all are kept once there is room.', async make => {
  const it = await make(UNFINISHED), { app, page } = it;
  app.takes('draft_save', 80);
  app.fail.draft_save = true;
  app.code = 'too-many';
  await go(it, UNFINISHED);
  assert.equal(await app.closeSettings(), false);
  const text = await said(page);
  assert.deepEqual(named(text, UNFINISHED), [1, 1, 1], text);
  app.fail.draft_save = 0;
  await until(() => !app.stayed, 'nothing is unsaved any more', 12000);
  assert.deepEqual(isDone(it, UNFINISHED), [true, true, true]);
  assert.equal(await goes(app), true);
});
scene('Everything a person can do to skins and animations at the same moment is there when the window closes at once.', async make => {
  const names = free(NAMES), it = await make(names);
  await go(it, names);
  // (So much at once can take longer than the window waits. Then it stays, and goes the next time.)
  if (!await it.app.closeSettings()) {
    const missing = isDone(it, names).map((is, i) => (is ? 0 : i + 1)).filter(Boolean), counts = named(await said(it.page), names);
    for (const i of missing) if (STEPS[names[i - 1]].isNamed !== false) assert.equal(counts[i - 1], 1, `${names[i - 1]}: “${await said(it.page)}”`);
    await until(() => isDone(it, names).every(Boolean), 'all of it is done');
    assert.equal(await goes(it.app), true);
  }
  assert.deepEqual(names.filter((_, i) => !isDone(it, names)[i]), []);
  await opensAgain(it, names);
}, 120000);

// ---------- by chance ----------
// Up to seven steps at the same moment; the app takes its time as it likes, tells late, and says no here and there. The window goes only when all is
// there, and else names what isn't, each once; nothing it says isn't kept is there after all. Closed again it goes, and what is unfinished is there.
const [, , MOST, FIRST] = process.argv, MANY = Number(process.env.CLOSINGS ?? MOST ?? 12), FROM = Number(process.env.CLOSINGS_FROM ?? FIRST ?? 0);
// (When the app can't take away what was unfinished once it's used, that stays behind, the same as what is kept, till the next start: nothing is lost.)
const tidy = kept => { const same = draftsIn(kept).filter(one => one.id && filesIn(kept).get(one.id)?.n === one.n).map(one => one.draft); return { ...kept, drafts: new Map([...kept.drafts].filter(([id]) => !same.includes(id))) }; };
const COMMANDS = ['draft_save', 'draft_delete', 'draft_restore', 'made_save', 'made_delete', 'made_restore', 'store_set'];
for (let n = FROM; n < FROM + MANY; n++) scene(`Whatever somebody does at once, and however the app answers, the window loses nothing without a word (number ${n}).`, async (make, t) => {
  const random = randomFrom(seedOf(`closing ${n}`)), shuffled = list => list.map(it => [random(), it]).sort(([a], [b]) => a - b).map(([, it]) => it);
  const names = free(shuffled(NAMES)).slice(0, 2 + Math.floor(random() * 6)), no = random() < 0.6 ? shuffled(COMMANDS).slice(0, 1 + Math.floor(random() * 2)) : [], it = await make(names), { app, page } = it;
  t.diagnostic(`${n}: ${names.join('; ')}. no: ${no.join(', ') || 'nothing'}`);
  for (const command of COMMANDS) if (!no.includes(command) && random() < 0.7) { const most = random() < 0.2 ? 900 : 120; app.takes(command, () => Math.floor(random() * most)); }
  // (It says no only once the window is closing: what was refused before that was said where it was asked for.)
  for (const command of no) { app.takes(command, () => 60 + Math.floor(random() * 120)); app.fail[command] = true; }
  app.eventsLate = random() < 0.4;
  app.code = ['write-failed', 'too-many', 'too-much'][Math.floor(random() * 3)];
  await go(it, names);
  if (!no.length && random() < 0.4) await sleep(random() * 250);
  const went = await app.closeSettings();
  const now = names.map((name, i) => !!STEPS[name].is(no.includes('draft_delete') ? tidy(app.kept) : app.kept, it.its[i]));
  if (went) {
    assert.deepEqual(names.filter((_, i) => !now[i]), [], 'the window went without a word');
    for (const command of COMMANDS) app.fail[command] = 0;
    app.quick();
    await app.openSettings();
    await until(() => isDone(it, names).every(Boolean), 'all of it is there after another start, and nothing else is left');
    return;
  }
  const text = await said(page), counts = named(text, names);
  for (const [i, name] of names.entries()) {
    assert.ok(counts[i] <= 1, `${name}: named ${counts[i]} times in “${text}”`);
    // (Unfinished steps the app hasn't answered for yet have tests of their own, above, and so have those with isNamed false.)
    if (!now[i] && STEPS[name].isNamed !== false && !STEPS[name].again) assert.equal(counts[i], 1, `${name}: it isn’t there, and isn’t named in “${text}”`);
  }
  for (const command of COMMANDS) app.fail[command] = 0;
  app.quick();
  const again = names.map((name, i) => [STEPS[name], it.its[i]]).filter(([step]) => step.again);
  // It is closed again, at once or after a while: it goes, or stays once more when all was saved meanwhile and something is new.
  await sleep(random() < 0.5 ? 0 : 1500);
  if (!await app.closeSettings()) assert.equal(await goes(app), true, 'the third time it goes');
  for (const [step, its] of again) assert.ok(step.is(app.kept, its), `${nameOf(step)} is kept in the end`);
}, 120000);
