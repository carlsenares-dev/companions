// What somebody does to their skins and animations in the settings window is what their companion has on every monitor, at once and after either
// was started again: the real pages in a headless Chrome, against an app that answers as src-tauri does (fake-app.mjs).
//   node --test desktop/tests/own-pages-outside.test.mjs
//   PAGES_RUNS=20 PAGES_FROM=0 node --test desktop/tests/own-pages-outside.test.mjs      so many by chance, from that number on (or behind the file's name: node … 20 0)
import { BIT, CLAWD, call, chosenIn, cleanly, colored, drawn, fileOf, filesIn, idFor, inHex, made, said, seen, skinFile, sleep, start } from './own-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { onPages } from '../../tools/lib/files-from-others.mjs';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { launchBrowser } from '../../web/test/harness.mjs';
import { playName } from '../../engine/play-pictures.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { servePages } from './fake-app.mjs';

let server, browser;
before(async () => { server = await servePages({ instead: onPages }); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

const [SUNSET, RAIN, MOSS, NIGHT] = [101, 102, 103, 104].map(idFor), [STROLL, MARCH, NAP, BOW, WINK, SCUTTLE] = [201, 202, 203, 204, 205, 206].map(idFor);
const world = () => made({ cast: [BIT, CLAWD], skins: [{ id: SUNSET, n: 101, name: 'Sunset' }, { id: RAIN, n: 102, name: 'Rain' }, { id: MOSS, n: 103, name: 'Moss' }, { id: NIGHT, n: 104, name: 'Night', companion: CLAWD }],
  animations: [{ id: STROLL, n: 201, name: 'Stroll', as: 'walk' }, { id: MARCH, n: 202, name: 'March', as: 'walk' }, { id: NAP, n: 203, name: 'Nap', as: 'sleep' }, { id: BOW, n: 204, name: 'Bow' }, { id: WINK, n: 205, name: 'Wink' }, { id: SCUTTLE, n: 206, name: 'Scuttle', as: 'walk', companion: CLAWD }],
  chosen: { [BIT]: { skin: SUNSET, plays: { walk: STROLL }, off: [WINK] } } });

async function open(kept = world()) {
  const app = await start({ browser, server, kept });
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  await app.openSettings();
  return app;
}
const scene = (name, run, timeout = 90000) => test(name, { timeout }, cleanly(async t => {
  const app = await open();
  try { await run(app, t); assert.deepEqual(app.errors.filter(line => !/write-failed/.test(line)), []); } finally { await app.close(); }
}));

// What each page has of these two, and what the disk says they have to have.
async function pages(app) { return Promise.all(Object.entries(app.windows).map(async ([label, page]) => [label, [await seen(page, BIT), await seen(page, CLAWD)]])); }
const onDisk = (app, its) => [BIT, CLAWD].map((companion, i) => {
  const chosen = chosenIn(app.kept.store, companion), made = [...filesIn(app.kept).values()].filter(one => one.kind === 'animation' && one.for === companion);
  return { ...chosen, animations: made.filter(({ id, as }) => (as === 'idle' || chosen.plays[as] === id) && !its[i].rests.includes(id)).map(({ id, as }) => `${id} ${as}`).sort() };
});
const words = its => its.map(({ all, rests, names, ...rest }) => rest);
// What it's painted from, a short number for each skin and animation: so what differs can be read.
const short = its => createHash('sha256').update(JSON.stringify(its)).digest('hex').slice(0, 8);
const painted = its => its.map(({ all, rests, names }) => { const [skins, animations] = JSON.parse(all); return { skins: skins.map(([id, skin]) => [id, short(skin)]), animations: animations.map(one => [one.id, short(one)]), rests, names }; });
const NAMED = { skins: 'skin', animations: 'animation' };
async function listsAgree(app, when) {
  for (const [what, kind] of Object.entries(NAMED)) for (const companion of [BIT, CLAWD]) assert.deepEqual((await call(app.windows.settings, what, 'list', companion))[what].map(({ id, name }) => `${id} ${name}`),
    [...filesIn(app.kept).values()].filter(one => one.kind === kind && one.for === companion).map(({ id, name }) => `${id} ${name}`).sort(), `${when}: the list of the ${what} of ${companion}`);
}
async function allAgree(app, when, ms = 4000) {
  let error = null;
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
    const all = await pages(app);
    try {
      for (const [label, its] of all) assert.deepEqual(words(its), onDisk(app, its), `${when}: ${label} against what is kept`);
      for (const [label, its] of all.slice(1)) assert.deepEqual(painted(its), painted(all[0][1]), `${when}: ${label} against ${all[0][0]}`);
      await listsAgree(app, when);
      return all[0][1];
    } catch (e) { error = e; }
  }
  throw error;
}
const does = async (app, what, name, ...args) => { const answer = await call(app.windows.settings, what, name, ...args); assert.equal(answer?.refused, undefined, `${what}.${name}: ${JSON.stringify(answer?.refused)}`); return answer; };
async function uses(app, what, companion, id, n, name, as) {
  const opened = await does(app, what, 'open', companion, id ? { [what === 'skins' ? 'skin' : 'animation']: id } : { as }), out = what === 'skins' ? { skin: colored(n, opened.id, { companion }) } : drawn(n, { companion, as, id: opened.id });
  return does(app, what, 'use', companion, opened.id, { ...out, name });
}
// Both are closed and opened again, one after the other.
async function startsAgain(app) {
  for (const i of [0, 1]) { await app.windows[`overlay-${i}`].close(); await app.openOverlay(i); }
  // (After a choice that was refused it can stay once: own-closing-outside.test.mjs.)
  if (!await app.closeSettings()) assert.equal(await app.closeSettings(), true, app.windows.settings && await said(app.windows.settings));
  await app.openSettings();
}

scene('A skin that is used, put on, taken off, renamed, replaced, deleted and brought back is on both monitors what it is in the settings window, at once and after another start.', async app => {
  const has = async (when, n, is = true) => { const [bit] = await allAgree(app, when); assert.equal(bit.all.toLowerCase().includes(inHex(n)), is, `${when}: the color of ${n} ${is ? 'is' : 'isn’t'} there`); return bit; };
  await has('at the start', 101);
  const { id } = await uses(app, 'skins', BIT, null, 901, 'Dawn');
  assert.equal((await has('used', 901)).skin, id);
  await uses(app, 'skins', BIT, id, 902, 'Dusk');
  await has('changed and used', 902);
  await has('changed and used', 901, false);
  await does(app, 'skins', 'wear', BIT, RAIN);
  assert.equal((await allAgree(app, 'another one put on'))[0].skin, RAIN);
  await does(app, 'skins', 'wear', BIT, null);
  assert.equal((await allAgree(app, 'taken off'))[0].skin, 'original');
  await does(app, 'skins', 'wear', CLAWD, NIGHT);
  assert.equal((await allAgree(app, 'Clawd has his on'))[1].skin, NIGHT);
  await does(app, 'skins', 'wear', BIT, RAIN);
  await does(app, 'skins', 'rename', BIT, RAIN, 'Drizzle');
  await allAgree(app, 'renamed');
  const { rev } = await does(app, 'skins', 'remove', BIT, RAIN);
  await has('deleted', 102, false);
  await startsAgain(app);
  await has('deleted, after another start', 102, false);
  const { rows } = await call(app.windows.settings, 'drafts', 'deleted'), row = rows.find(one => one.id === RAIN);
  assert.ok(rev && row);
  await does(app, 'drafts', 'restoreDeleted', row);
  assert.equal((await has('brought back', 102)).skin, RAIN, 'it wears it again');
  const taken = await does(app, 'made', 'takeIn', skinFile(903, RAIN, 'Storm'), { how: 'both', like: RAIN });
  await does(app, 'skins', 'replace', BIT, RAIN, taken.id);
  assert.equal((await has('replaced', 903)).skin, taken.id);
  await has('replaced', 102, false);
  await startsAgain(app);
  assert.equal((await has('after another start', 903)).skin, taken.id);
});

scene('An animation that is used, picked, switched, renamed, replaced, deleted and brought back is on both monitors what it is in the settings window, at once and after another start.', async app => {
  const has = async (when, n, is = true) => { const [bit] = await allAgree(app, when); assert.equal(bit.all.toLowerCase().includes(inHex(n)), is, `${when}: the color of ${n} ${is ? 'is' : 'isn’t'} there`); return bit; };
  await has('at the start', 201);
  const { id } = await uses(app, 'animations', BIT, null, 901, 'Tiptoe', 'walk');
  assert.equal((await has('used', 901)).plays.walk, id);
  await uses(app, 'animations', BIT, id, 902, 'Tiptoe', 'walk');
  await has('changed and used', 902);
  await has('changed and used', 901, false);
  await does(app, 'animations', 'pick', BIT, 'walk', MARCH);
  await does(app, 'animations', 'pick', BIT, 'sleep', NAP);
  assert.deepEqual((await allAgree(app, 'two are picked'))[0].plays, { walk: MARCH, sleep: NAP });
  await does(app, 'animations', 'pick', CLAWD, 'walk', SCUTTLE);
  assert.deepEqual((await allAgree(app, 'Clawd walks with his'))[1].plays, { walk: SCUTTLE });
  await does(app, 'animations', 'turn', BIT, WINK, true);
  await does(app, 'animations', 'turn', BIT, BOW, false);
  assert.deepEqual((await allAgree(app, 'switched'))[0].off, [BOW]);
  await does(app, 'animations', 'rename', BIT, MARCH, 'Parade');
  await allAgree(app, 'renamed');
  assert.equal((await call(app.windows.settings, 'animations', 'list', BIT)).animations.find(row => row.id === MARCH).name, 'Parade');
  await does(app, 'animations', 'remove', BIT, MARCH);
  await does(app, 'animations', 'remove', BIT, BOW);
  await has('deleted', 202, false);
  await startsAgain(app);
  await has('deleted, after another start', 204, false);
  const { rows } = await call(app.windows.settings, 'drafts', 'deleted');
  for (const one of [MARCH, BOW]) await does(app, 'drafts', 'restoreDeleted', rows.find(row => row.id === one));
  const back = await has('brought back', 202);
  assert.deepEqual([back.plays, back.off], [{ walk: MARCH, sleep: NAP }, [BOW]], 'picked, and switched off, as they were');
  const taken = await does(app, 'made', 'takeIn', fileOf(903, { id: MARCH, name: 'Gallop', as: 'walk' }), { how: 'both', like: MARCH });
  await does(app, 'animations', 'replace', BIT, MARCH, taken.id);
  assert.equal((await has('replaced', 903)).plays.walk, taken.id);
  await does(app, 'animations', 'pick', BIT, 'walk', null);
  assert.equal((await allAgree(app, 'none is picked'))[0].plays.walk, undefined);
  await startsAgain(app);
  assert.deepEqual((await allAgree(app, 'after another start'))[0].plays, { sleep: NAP });
});

for (const [kind, what, id, name] of [['skin', 'skins', SUNSET, 'Afterglow'], ['animation for now and then', 'animations', BOW, 'Salute']]) {
  scene(`A renamed ${kind} has its new name in the settings window and on both monitors, at once and after another start.`, async app => {
    await does(app, what, 'rename', BIT, id, name);
    for (const when of ['at once', 'after another start']) {
      const [bit] = await allAgree(app, when);
      assert.equal(bit.names[id], name, when);
      await startsAgain(app);
    }
  });
}

scene('What is unfinished is on no monitor until it’s used, and discarding it changes nothing there.', async app => {
  const before = await allAgree(app, 'at the start');
  for (const [what, id, out] of [['skins', SUNSET, colored(901, SUNSET)], ['animations', STROLL, drawn(902, { as: 'walk', id: STROLL })]]) {
    await does(app, what, 'open', BIT, { [what === 'skins' ? 'skin' : 'animation']: id });
    await does(app, what, 'keep', BIT, id, out, 'Other');
    await does(app, what, 'flush');
    assert.deepEqual(await allAgree(app, 'kept'), before);
    await does(app, what, 'discard', BIT, id);
    assert.deepEqual(await allAgree(app, 'discarded'), before);
  }
});

scene('A choice the app doesn’t take counts nowhere: neither window nor monitor has it, also after another start.', async app => {
  const before = await allAgree(app, 'at the start');
  for (const [what, name, ...args] of [['skins', 'wear', BIT, RAIN], ['animations', 'pick', BIT, 'walk', MARCH], ['animations', 'pick', BIT, 'walk', null], ['animations', 'turn', BIT, BOW, false], ['skins', 'wear', CLAWD, NIGHT], ['animations', 'pick', CLAWD, 'walk', SCUTTLE]]) {
    app.fail.store_set = true;
    const answer = await call(app.windows.settings, what, name, ...args);
    app.fail.store_set = 0;
    assert.equal(typeof answer.refused?.text, 'string', `${what}.${name}: ${JSON.stringify(answer)}`);
    assert.deepEqual(await allAgree(app, `${what}.${name}`), before);
  }
  await startsAgain(app);
  assert.deepEqual(await allAgree(app, 'after another start'), before);
});

scene('A choice that reaches a monitor before its file does shows nothing wrong, and shows the right one as soon as the file is there.', async app => {
  const id = idFor(301), other = idFor(302), store = { ...JSON.parse(app.kept.store[`companion.${BIT}`]), skin: other, plays: { walk: id } }, before = await seen(app.windows['overlay-0']);
  app.kept.store[`companion.${BIT}`] = JSON.stringify(store);
  for (const page of Object.values(app.windows)) page.send({ type: 'stored', key: `companion.${BIT}`, value: JSON.stringify(store) });
  await allAgree(app, 'chosen, and not there yet');
  await app.windows['overlay-0'].close();
  await app.openOverlay(0);
  await allAgree(app, 'after another start');
  for (const [one, text] of [[id, fileOf(911, { id, name: 'Late', as: 'walk' })], [other, skinFile(912, other, 'Later')]]) for (const event of app.elsewhere(one, text)) app.windows.settings.send(event);
  const [now] = await allAgree(app, 'the files are there');
  assert.ok(now.all.includes(inHex(911)) && now.all.includes(inHex(912)) && !before.all.includes(inHex(911)));
  assert.deepEqual([now.skin, now.plays.walk], [other, id]);
});

scene('A companion this version doesn’t know: its files stay, no page stumbles over them, and nobody is said to have them.', async app => {
  const id = idFor(303), text = JSON.stringify({ ...JSON.parse(fileOf(913, { id })), for: 'zeppelin' });
  for (const event of app.elsewhere(id, text)) app.windows.settings.send(event);
  await sleep(100);
  assert.deepEqual((await call(app.windows.settings, 'animations', 'list', 'zeppelin')).animations, []);
  assert.ok(!(await call(app.windows.settings, 'animations', 'whose')).includes('zeppelin'));
  await startsAgain(app);
  assert.ok(!(await call(app.windows.settings, 'animations', 'whose')).includes('zeppelin'));
  assert.equal(app.kept.files.get(id), text);
  await allAgree(app, 'after another start');
});

// ---------- by chance ----------
const [, , MANY, FIRST] = process.argv, RUNS = Number(process.env.PAGES_RUNS ?? MANY ?? 3), FROM = Number(process.env.PAGES_FROM ?? FIRST ?? 0), COMMANDS = ['draft_save', 'draft_delete', 'made_save', 'made_delete', 'made_restore', 'store_set'];
for (let seed = FROM; seed < FROM + RUNS; seed++) scene(`After whatever somebody did, with an app that is slow, tells late and says no here and there, every page has the same, and just what is kept (number ${seed}).`, async (app, t) => {
  const random = randomFrom(seedOf(`pages ${seed}`)), chance = p => random() < p, one = list => list[Math.floor(random() * list.length)], trail = [], away = [];
  let n = 1000;
  const NO = { skins: 'wear', animations: 'pick' };
  for (let step = 0; step < 16; step++) {
    const page = app.windows.settings, calls = [];
    app.quick();
    app.eventsLate = chance(0.4);
    for (const command of COMMANDS) { app.takes(command, () => Math.floor(random() * 60)); app.fail[command] = chance(0.08) ? 1 : 0; }
    for (let many = 1 + Math.floor(random() * 3); many; many--) {
      const what = one(['skins', 'animations']), companion = chance(0.75) ? BIT : CLAWD, rows = (await call(page, what, 'list', companion))[what], row = one(rows);
      const how = one(['use', 'use', 'choose', 'choose', 'choose', 'none', 'rename', 'remove', 'restore', 'replace']);
      trail.push(`${how} ${what} ${companion} ${row?.name ?? ''}`);
      if (how === 'use' || !row) {
        const as = row?.as ?? 'walk', opened = await call(page, what, 'open', companion, row && chance(0.6) ? { [what === 'skins' ? 'skin' : 'animation']: row.id } : { as });
        if (!opened.refused) calls.push(call(page, what, 'use', companion, opened.id, { ...(what === 'skins' ? { skin: colored(++n, opened.id, { companion }) } : drawn(++n, { companion, as, id: opened.id })), name: `Nr ${n}` }));
      } else if (how === 'choose') calls.push(what === 'skins' ? call(page, what, 'wear', companion, row.id) : row.as === 'idle' ? call(page, what, 'turn', companion, row.id, !row.on) : call(page, what, 'pick', companion, row.as, row.id));
      else if (how === 'none') calls.push(what === 'skins' ? call(page, what, NO[what], companion, null) : call(page, what, NO[what], companion, 'walk', null));
      else if (how === 'rename') calls.push(call(page, what, 'rename', companion, row.id, `Name ${++n}`));
      else if (how === 'remove') calls.push(call(page, what, 'remove', companion, row.id).then(({ rev, refused }) => { if (!refused) away.push([what, companion, row.id, rev]); }));
      else if (how === 'restore' && away.length) { const [its, whose, id, rev] = away.splice(Math.floor(random() * away.length), 1)[0]; calls.push(call(page, its, 'restore', whose, id, rev)); } else if (how === 'replace') {
        const text = app.kept.files.get(row.id)?.replace(/"name":"[^"]*"/, `"name":"New ${++n}"`), taken = text ? await call(page, 'made', 'takeIn', text, { how: 'both', like: row.id }) : {};
        if (taken.id && !taken.ask && !taken.refused) calls.push(call(page, what, 'replace', companion, row.id, taken.id));
      }
      if (chance(0.5)) await calls.at(-1);
    }
    await Promise.all(calls);
    for (const command of COMMANDS) app.fail[command] = 0;
    if (chance(0.15)) { const i = Math.floor(random() * 2); await app.windows[`overlay-${i}`].close(); await app.openOverlay(i); trail.push(`overlay ${i} starts again`); }
    try { await allAgree(app, `after step ${step}`); } catch (error) { error.message = `number ${seed} (PAGES_FROM=${seed} PAGES_RUNS=1), ${trail.slice(-6).join('; ')}\n${error.message}`; throw error; }
  }
  app.quick();
  await startsAgain(app);
  await allAgree(app, 'after another start');
}, 180000);
