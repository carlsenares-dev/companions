// The app with the settings menu there was before, then with the one there is now, and back again (app/which-menu.js), all with what
// one person has saved: at every start the same counts, whatever was changed in the other one counts too, and nothing is lost.
// The pages are the real ones in a headless Chrome, with a stand-in for the app (fake-app.mjs).
//   node --test desktop/tests/both-menus.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { withId, writeDraft, writeMade } from '../../engine/made-file.js';
import { writeAnimation, writeSkin } from '../../engine/own-file.js';
import { designOf, small } from '../../tools/lib/drawn-skins.mjs';
import { ANIMATION, SKIN } from '../../tools/lib/own-files.mjs';
import { WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_SEEN, CLICK_OPENS, CLICK_RULE, KEYS, PLACES } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';
import { handsOn } from './window-hands.mjs';

const MINE = 'my-000000000001', DRAFT = 'my-000000000002', DAMAGED = 'my-000000000003', { id: SUNSET } = SKIN.skin, { id: WINGS } = ANIMATION.play;
const json = JSON.stringify, own = is => json(is);
// What somebody has who has used the app for a while: a choice of each kind, and each of a kind in the place where it was kept.
const saved = () => ({
  language: 'en', [KEYS.size]: '5', [KEYS.alive]: 'false', activity: 'calm', together: 'rarely', events: json({ parties: false }),
  [CLICK_RULE]: 'all', [CLICK_OPENS + 'clawd']: 'false', [CLICK_OPENS + MINE]: 'false',
  [PLACES.windows]: 'false', [WINDOWS_OFF]: json(['com.example.chat']),
  [PLACES.taskbar]: 'false', [APPS_SEEN]: json([{ app: 'com.example.notes', name: 'Notes' }, { app: 'com.example.chat', name: 'Chat', web: 'page', engine: 'webkit' }]),
  [APPS_OFF]: json(['com.example.notes']), [APPS_PAGES]: json(['com.example.chat']), [KEYS.overFullScreen]: 'false', [KEYS.extraSharp]: 'true',
  weather: 'snow', 'weather.often': 'often', 'weather.piles': 'false',
  // How the menu there was before looked.
  'panel.theme': 'dark', 'panel.colors': 'neutral', 'panel.density': 'compact', 'panel.list': 'grid', 'panel.filter': 'on', 'panel.columns': '1', 'panel.tab': 'moves',
  // How the one there is now does, for somebody who had it already.
  'panel.color': 'peach', 'panel.moves': 'groups', 'panel.dots': 'pictures',
  'companion.clawd': own({ skin: 'gold', size: 1, activity: 'calm', does: { 'fight.duel': false, 'party.host': false }, parachute: { color: 'match', pattern: 'stripes' } }),
  'companion.ghost': own({ skin: SUNSET }),
  'companion.nessie': own({ does: { [`nessie.${WINGS}`]: false } }),
  [`companion.${MINE}`]: own({ size: -1 }),
  'chrome.color': 'gold',                                      // (as a version long ago kept it)
});
// Everything of it that counts, as a page has it. (An overlay has only those loaded who are on it.)
const WHO = ['clawd', 'ghost', 'nessie', 'chrome', 'bit', 'clippy', MINE];
const counts = who => `(({ runtime, store }) => {
  const { alive, ...options } = runtime.getOptions(), about = Object.fromEntries(${json(who)}.map(id => { const { worn, ...its } = runtime.getCompanion(id); return [id, { ...its, opens: store.opensSettings(id) }]; }));
  return { alive, options, about, places: Object.fromEntries(['icons', 'taskbar', 'windows', 'apps', 'byHand'].map(one => [one, store.placeOn(one)])), apps: store.apps().map(({ app, window, on, page }) => [app, window, on, page]),
    sharp: store.extraSharp(), overFullScreen: store.overFullScreen(), theme: document.documentElement.dataset.theme };
})(__companions)`;
const MADE = `(({ made, drafts, skins, animations }) => ({ drafts: drafts.all().map(({ id, name }) => [id, name]), damaged: made.problems().map(({ id }) => id),
  skins: skins.list('ghost').skins.map(({ id, name }) => [id, name]), animations: animations.list('nessie').animations.map(({ id, name, on }) => [id, name, on]) }))(__companions)`;

const away = `getComputedStyle(document.getElementById('stage')).visibility === 'hidden'`;

test('the menu before, the one there is now, the one before: what somebody saved counts in each, and nothing of it is lost', { timeout: 240000 }, async t => {
  const browser = await launchBrowser(), served = {};
  t.after(async () => { await browser.close(); for (const one of Object.values(served)) one.close(); });
  for (const menu of ['old', 'new']) served[menu] = await servePages({ menu });
  const source = small(), kept = { store: saved(), cast: ['clawd', 'ghost', MINE],
    files: new Map([[MINE, writeMade({ design: { ...designOf(source, 'Pebble'), id: MINE }, source })], [SUNSET, withId(writeSkin(SKIN), SUNSET)], [WINGS, withId(writeAnimation(ANIMATION), WINGS)]]),
    drafts: new Map([[DRAFT, writeDraft({ name: 'Moss', was: null, source })]]) };
  const files = () => [[...kept.files].sort(), [...kept.drafts].sort(), kept.cast], before = json(files());
  const changes = {};                                           // what was changed since, on purpose

  // The app with this menu, started on what is there. `does` is what somebody does in it.
  async function run(menu, does) {
    const app = await startApp({ browser, server: served[menu], kept, problems: [{ id: DAMAGED, file: `${DAMAGED}.json`, problem: 'damaged' }] });
    app.config = { places: true, fineScreen: true, overFullScreenDefault: true, accessibility: true, pagesOn: ['chromium', 'webkit'] };
    try {
      const overlay = await app.openOverlay(0), win = await app.openSettings(), seen = { ...await win.evaluate(counts(WHO)), ...await win.evaluate(MADE) };
      const there = await overlay.evaluate(counts(kept.cast)), its = ({ alive, places, sharp, about }) => [alive, places, sharp, ...kept.cast.map(id => about[id])];
      assert.deepEqual(its(there), its(seen), `${menu}: the overlay has it as the settings have it`);
      assert.equal(await win.evaluate(`document.querySelector('.companions-menu') !== null`), menu === 'new', 'which menu it is');
      await does?.({ app, win, overlay, hand: await handsOn(win) });
      assert.equal(await app.closeSettings(), true, `${menu}: everything is saved, and the window goes`);
      assert.deepEqual(app.errors, []);
      return seen;
    } finally { await app.close(); }
  }
  // Only what somebody changed, and what the menu there is now remembers for itself, is another in the store. Files and the list stay.
  function same(what) {
    const { 'panel.known': known, 'panel.used': used, ...rest } = kept.store;
    assert.deepEqual(rest, { ...saved(), ...changes }, `${what}: the store`);
    assert.equal(json(files()), before, `${what}: the files, the drafts and who is on the screen`);
  }
  async function stored(key, is, what) {
    for (const end = Date.now() + 5000; !is(kept.store[key]); await sleep(20)) if (Date.now() > end) assert.fail(`${what}: ${kept.store[key]}`);
    changes[key] = kept.store[key];
  }

  const first = await run('old');
  same('the menu before, opened and closed');
  assert.equal(first.alive, false, 'everyone was paused');
  assert.deepEqual([first.about.clawd.skin, first.about.ghost.skin, first.about.chrome.skin, first.about[MINE].size], ['gold', SUNSET, 'gold', -1], 'what was saved is used');
  assert.deepEqual([first.skins, first.animations, first.drafts, first.damaged], [[[SUNSET, 'Sunset']], [[WINGS, 'Wing dance', false]], [[DRAFT, 'Moss']], [DAMAGED]]);
  assert.deepEqual(WHO.filter(id => !first.about[id].opens), ['clawd', MINE], 'whose click does nothing');

  // The one there is now. Everybody walks again, and hiding everyone is something else than the pause there was.
  const second = await run('new', async ({ app, win, overlay, hand }) => {
    assert.deepEqual(await win.evaluate(`[document.documentElement, document.querySelector('.companions-menu')].map(({ dataset }) => [dataset.theme, dataset.color, dataset.density])`),
      [['dark', 'peach', 'compact'], ['dark', 'peach', 'compact']], 'its look');
    await hand.press('hide');
    await overlay.until(away, 'nobody is to be seen');
    await hand.press('hide');
    await overlay.until(`!(${away})`, 'they are back');
    await hand.press('roster:clawd', 'skin:rainbow');
    await stored('companion.clawd', text => JSON.parse(text).skin === 'rainbow', 'the skin');
    assert.equal(app.hidden, false);
  });
  assert.deepEqual(second, { ...first, alive: true });
  same('the one there is now');
  assert.ok(kept.store['panel.known'] && kept.store['panel.used'], 'it remembers who is new, and who was ever here');

  const { skin, ...rest } = JSON.parse(changes['companion.clawd']), was = JSON.parse(saved()['companion.clawd']);
  assert.deepEqual([skin, rest.size, rest.activity, rest.does, rest.parachute.pattern], ['rainbow', was.size, was.activity, was.does, 'stripes'], 'the skin alone is another');

  // Back: the pause counts again, and has its button.
  const now = { ...first, about: { ...first.about, clawd: { ...first.about.clawd, skin: 'rainbow' } } };
  assert.deepEqual(await run('old', async ({ overlay, hand }) => {
    await hand.press('pause');
    await overlay.until('__companions.runtime.getOptions().alive', 'they walk');
    await stored(KEYS.alive, is => is === 'true', 'the pause');
  }), now);
  same('back');
  for (const menu of ['new', 'old']) assert.deepEqual(await run(menu), { ...now, alive: true });
  same('once more, both');
});
