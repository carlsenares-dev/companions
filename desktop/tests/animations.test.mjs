// Animations somebody makes for a companion of ours, in the app: what the settings window keeps and chooses reaches the overlays at once and
// after another start, and is kept whichever way the window goes. (What the tab Moves does with them on every host: tools/menu-own-moves.test.mjs.)
// The pages are the real ones, against an app that answers as src-tauri does (fake-app.mjs).
//   node --test desktop/tests/animations.test.mjs
import { colored } from '../../tools/lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { onPages } from '../../tools/lib/files-from-others.mjs';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { inPlay, inPlayDraft, madeId, moved } from '../../tools/lib/play-windows.mjs';
import { writeAnimation, writeSkin } from '../../engine/own-file.js';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';
import { handsOn } from './window-hands.mjs';

const TURN = 'my-000000000050', WALK = madeId(1), SKIN = madeId(2);
const file = (n, id, as, name) => writeAnimation({ for: 'bit', ...moved(n, id, as, name) });

async function start(t, kept) {
  const server = await servePages({ instead: onPages }), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const its = { server, browser, kept, app: await startApp({ browser, server, kept }),
    // The same disk, and the app started again.
    async again() { await its.app.close(); its.app = await startApp({ browser, server, kept }); },
    // Something a menu would ask of the animations (or of the skins), and its answer.
    ask: (call, ...given) => its.app.windows.settings.evaluate(`__companions.${call.includes('.') ? call : `animations.${call}`}(...${JSON.stringify(given)})`),
    list: () => its.ask('list', 'bit'),
    async until(done, what) { for (const end = Date.now() + 10000; !done(); await sleep(20)) if (Date.now() > end) assert.fail(`never: ${what}`); },
    // What Bit has on this overlay of what somebody made, "walk my-…". One for now and then that is switched off is there, too, for a
    // Show me, and says so: "idle my-… off".
    async plays(i, ...expected) {
      const seen = `(__companions.runtime.inspect.cast.find(c => c.design.id === 'bit')?.design.plays ?? []).map(play => play.as + ' ' + play.id + (__companions.runtime.getCompanion('bit').does['bit.' + play.id] === false ? ' off' : '')).sort()`, overlay = its.app.windows[`overlay-${i}`];
      await overlay.until(`JSON.stringify(${seen}) === ${JSON.stringify(JSON.stringify(expected.sort()))}`, `${expected.join(', ') || 'none'}, not ${JSON.stringify(await overlay.evaluate(seen))}`);
    } };
  return its;
}

test('on the tab Moves a new one is begun, used and switched off, and the overlay follows each time', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map(), store: { language: 'en' }, cast: ['bit'] }), { kept, plays } = its;
  await its.app.openOverlay(0);
  const hand = await handsOn(await its.app.openSettings());
  await hand.press('roster:bit', 'tab:moves', 'moves:new:free', '[data-opener="moves:new:free"] button:first-child');
  await hand.sees('.ed-begin', 40000);                       // (a picture of each: slow where nothing helps with drawing)
  await hand.press('[data-focus="begin:hop"]');
  await its.app.windows.settings.until(`document.querySelector('[data-focus="use"]') && !document.querySelector('[data-focus="use"]').hasAttribute('aria-disabled')`, '“Use it” can be pressed', 30000);
  await hand.press('use');
  await its.until(() => [...kept.files.keys()].length === 1, 'its file');
  const [id] = kept.files.keys();
  await hand.sees(`does:${id}`);
  await hand.turned(`does:${id}`, true);
  await plays(0, `idle ${id}`);
  await hand.press(`does:${id}`);
  await hand.turned(`does:${id}`, false);
  await plays(0, `idle ${id} off`);
  assert.equal(await its.app.closeSettings(), true, 'nothing is unsaved');
  assert.deepEqual(its.app.errors, []);
});

test('an animation from its first step to its delete: kept, played on the overlay, and all of it there after another start', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map(), store: { language: 'en' }, cast: ['bit'] }), { kept, ask, plays } = its;
  await its.app.openOverlay(0);
  await its.app.openSettings();
  const { id, from } = await ask('open', 'bit', { as: 'walk' });
  assert.equal(from, 'new');

  // Changed a moment ago: the window sends it before it closes, and has it again when it's opened.
  const settings = () => its.app.windows.settings, step = n => settings().evaluate(`void __companions.animations.keep('bit', '${id}', ${JSON.stringify(moved(n, id, 'walk'))}, 'Big wave')`), drafts = () => [...kept.drafts.values()].map(inPlayDraft);
  await step(1);
  assert.equal(await its.app.closeSettings(), true);
  assert.deepEqual([drafts(), kept.files.size], [[1], 0]);
  await its.app.openSettings();
  assert.deepEqual([(await its.list()).drafts.map(({ id: one, name }) => [one, name]), await ask('whose')], [[[id, 'Big wave']], ['bit']]);
  const opened = await ask('open', 'bit', { animation: id });
  assert.deepEqual([opened.from, opened.editor.name, opened.editor.play.id], ['draft', 'Big wave', id]);
  await plays(0);

  // "Use it": Bit walks like that, on the overlay too.
  const used = await ask('use', 'bit', id, { ...moved(2, id, 'walk'), name: 'Big wave' });
  assert.deepEqual([used.id, used.became, used.on, used.why, used.refused], [id, 'kept', true, null, undefined]);
  await its.until(() => !kept.drafts.size, 'the draft to go');
  assert.deepEqual([inPlay(kept.files.get(id)), JSON.parse(kept.store['companion.bit']).plays], [2, { walk: id }]);
  await plays(0, `walk ${id}`);

  // One the app refuses keeps the window open, and it says which and why, once. Then it's tried again, and nothing is unsaved.
  await ask('open', 'bit', { animation: id });
  its.app.fail.draft_save = true;
  await step(3);
  assert.equal(await its.app.closeSettings(), false);
  await settings().until(`document.querySelector('.notices').textContent.includes('Big wave: ')`, 'why');
  const words = await settings().evaluate(`document.querySelector('.notices').textContent`), why = `Big wave: ${STRINGS['made.draft.no.write-failed']}`;
  assert.equal(words.split(why).length, 2, words);
  its.app.fail.draft_save = 0;
  await its.until(() => !its.app.stayed, 'the app hears that all is saved');
  assert.deepEqual(drafts(), [3]);

  // A change that the app doesn't answer keeps it open too, under the name of what it's about.
  // (It answers only once the window has said so: that takes longer on a busy computer.)
  let answers;
  its.app.gates.made_save = new Promise(done => { answers = done; });
  await settings().evaluate(`void __companions.animations.rename('bit', '${id}', 'Small wave')`);
  assert.equal(await its.app.closeSettings(), false);
  await settings().until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(`Big wave: ${STRINGS['closing.notYet']}`)})`, 'what it waits for');
  delete its.app.gates.made_save;
  answers();
  await its.until(() => !its.app.stayed, 'the app hears that all is saved');
  assert.ok(kept.files.get(id).includes('Small wave'));

  // Another start of the app, and of either window.
  const all = [{ id, name: 'Small wave', as: 'walk', on: true, rests: null, draft: true, locked: false }], shown = async () => (await its.list()).animations.map(({ id: one, name, as, on, rests, draft, locked }) => ({ id: one, name, as, on, rests, draft, locked }));
  await its.again();
  await its.app.openOverlay(0);
  await plays(0, `walk ${id}`);
  await its.app.openSettings();
  assert.deepEqual(await shown(), all);
  await its.app.windows['overlay-0'].close();
  await its.app.openOverlay(0);
  await plays(0, `walk ${id}`);

  // Not picked any more, picked, deleted, and back: each at once, with its unfinished changes.
  assert.equal((await ask('pick', 'bit', 'walk', null)).on, true);
  await plays(0);
  assert.equal((await ask('pick', 'bit', 'walk', id)).on, true);
  await plays(0, `walk ${id}`);
  const { rev } = await ask('remove', 'bit', id);
  await plays(0);
  assert.deepEqual([kept.files.size, kept.drafts.size, (await its.list()).missing.map(one => [one.id, one.moment, one.name])], [0, 0, [[id, 'walk', 'Small wave']]]);
  assert.equal((await ask('restore', 'bit', id, rev)).on, true);
  await plays(0, `walk ${id}`);
  await its.until(() => kept.drafts.size === 1, 'the unfinished changes');
  assert.deepEqual([await shown(), drafts()], [all, [3]]);
  const wrong = [...its.app.errors, ...its.app.windows['overlay-0'].page.logs.filter(({ level }) => level === 'error').map(({ text }) => text)].filter(line => !line.includes('write-failed'));
  assert.deepEqual(wrong, []);
  await its.app.close();
});

test('one for now and then: on as soon as it\'s there, switched off and on at once on every overlay, and as it was after another start', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map([[TURN, file(5, TURN, 'idle', 'Hop')]]), store: { language: 'en' }, cast: ['bit'] }), { kept, ask, plays } = its;
  await its.app.openOverlay(0);
  await its.app.openSettings();
  await plays(0, `idle ${TURN}`);
  assert.equal((await ask('turn', 'bit', TURN, false)).on, false);
  await plays(0, `idle ${TURN} off`);
  await its.again();
  await its.app.openOverlay(0);
  await its.app.openSettings();
  await plays(0, `idle ${TURN} off`);
  assert.deepEqual((await its.list()).animations.map(({ id, on }) => [id, on]), [[TURN, false]]);
  assert.equal((await ask('turn', 'bit', TURN, true)).on, true);
  await plays(0, `idle ${TURN}`);
  // Another one from a file is on by itself.
  const hop = file(6, WALK, 'idle', 'Jump');
  assert.equal((await its.ask('made.takeIn', hop)).id, WALK);
  await plays(0, `idle ${TURN}`, `idle ${WALK}`);
  assert.equal(kept.files.get(WALK), hop);
  await its.app.close();
});

test('a choice that reaches an overlay before its file counts as soon as the file is there', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map(), store: { language: 'en' }, cast: ['bit'] }), { ask, plays } = its;
  const overlay = await its.app.openOverlay(0);
  await its.app.openSettings();
  const { send } = overlay, held = [];                         // (what this overlay would hear of files)
  overlay.send = event => { if (event.type === 'madeSaved') held.push(event); else send(event); };
  const { id } = await ask('open', 'bit', { as: 'sleep' });
  assert.equal((await ask('use', 'bit', id, { ...moved(1, id, 'sleep'), name: 'Nap' })).on, true);
  await overlay.until(`__companions.runtime.getCompanion('bit').plays.sleep === '${id}'`, 'the choice');
  await its.until(() => held.length, 'the file');
  await plays(0);
  for (const event of held) send(event);
  await plays(0, `sleep ${id}`);
  assert.deepEqual(its.app.errors, []);
  await its.app.close();
});

test('a choice the app refuses doesn\'t count as chosen, of a skin and of an animation: it\'s said, and nobody has it on', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map([[WALK, file(1, WALK, 'walk', 'Strut')], [TURN, file(5, TURN, 'idle', 'Hop')], [SKIN, writeSkin({ for: 'bit', skin: colored(2, SKIN, 'Sunset') })]]), store: { language: 'en' }, cast: ['bit'] });
  const { kept, ask, plays } = its, overlay = await its.app.openOverlay(0), chosen = () => { const { skin = 'original', plays: picked = {}, does = {} } = JSON.parse(kept.store['companion.bit'] ?? '{}'); return [skin === SKIN, picked.walk === WALK, does[`bit.${TURN}`] ?? null]; };
  await its.app.openSettings();
  const isOn = async () => [(await ask('skins.list', 'bit')).skins[0].worn, ...(await its.list()).animations.map(one => one.on)];
  assert.deepEqual(await isOn(), [false, false, true]);
  const before = chosen(), refused = { code: 'not-saved', text: STRINGS['made.no.not-saved'] };
  its.app.fail.store_set = true;
  const answers = [await ask('skins.wear', 'bit', SKIN), await ask('pick', 'bit', 'walk', WALK), await ask('turn', 'bit', TURN, false)];
  assert.deepEqual(answers, [refused, refused, refused].map(one => ({ refused: one })));
  assert.deepEqual([await isOn(), chosen()], [[false, false, true], before]);
  its.app.fail.store_set = 0;
  // What the app took since is what this window shows, also when both start again.
  assert.equal((await ask('pick', 'bit', 'walk', WALK)).on, true);
  await plays(0, `idle ${TURN}`, `walk ${WALK}`);
  assert.deepEqual([await isOn(), chosen().slice(0, 2)], [[false, true, true], [false, true]]);
  assert.equal(await overlay.evaluate(`__companions.runtime.getCompanion('bit').skin`), 'original');
  assert.equal(await its.app.closeSettings(), true, 'nothing is unsaved');
  await its.app.openSettings();
  assert.deepEqual(await isOn(), [false, true, true]);
  await its.app.close();
});

test('deleted ones come back from the app\'s list, begun or used; one without a name is an animation to a window that closes meanwhile', { timeout: 120000 }, async t => {
  const its = await start(t, { files: new Map([[WALK, file(1, WALK, 'walk', 'Strut')]]), store: { language: 'en' }, cast: ['bit'] }), { kept, ask, plays } = its, settings = () => its.app.windows.settings;
  await its.app.openOverlay(0);
  await its.app.openSettings();
  const { id } = await ask('open', 'bit', { as: 'sleep' }), text = kept.files.get(WALK);
  await settings().evaluate(`__companions.animations.keep('bit', '${id}', ${JSON.stringify(moved(2, id, 'sleep'))}, '').then(() => null)`);
  assert.equal((await ask('discard', 'bit', id)).id, id);
  await ask('pick', 'bit', 'walk', WALK);
  await ask('remove', 'bit', WALK);
  await plays(0);
  const rows = (await ask('made.deleted')).rows, [begun, used] = [id, WALK].map(one => rows.find(row => row.id === one));
  assert.deepEqual([begun, used].map(({ kind, for: whose, name, source }) => [kind, whose, name, source.play.as]), [['companion-animation', 'bit', null, 'sleep'], ['companion-animation', 'bit', 'Strut', 'walk']]);
  let comesBack;
  its.app.gates.draft_restore = new Promise(done => { comesBack = done; });
  await settings().evaluate(`void __companions.made.restoreDeleted(${JSON.stringify(begun)})`);
  assert.equal(await its.app.closeSettings(), false);
  await settings().until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(`${STRINGS['made.myAnimation']}: ${STRINGS['closing.notYet']}`)})`, 'what it waits for, by what it is');
  comesBack();
  await its.until(() => kept.drafts.size === 1 && !its.app.stayed, 'it to come back, and the app hears that all is saved');
  assert.equal((await ask('made.restoreDeleted', used)).id, WALK);
  await plays(0, `walk ${WALK}`);
  assert.equal(kept.files.get(WALK), text);
  const { animations, drafts } = await its.list();
  assert.deepEqual([animations.map(one => [one.id, one.on]), drafts.map(one => [one.id, one.name])], [[[WALK, true]], [[id, null]]]);
  await its.app.close();
});
