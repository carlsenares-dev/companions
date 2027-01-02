// A person's own companions in the app: its settings window and two overlays, the real pages, against an app that
// answers as src-tauri does (fake-app.mjs). A headless Chrome with a disposable profile; nothing of this computer
// is touched.   node --test desktop/tests/made.test.mjs
import assert from 'node:assert/strict';
import { test as nodeTest } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { readMade, withId, writeMade } from '../../engine/made-file.js';
import { writeAnimation, writeSkin } from '../../engine/own-file.js';
import { applyPlan } from '../../engine/plans.js';
import { encodePng } from '../../maker/skin/index.js';
import { ANIMATION, SKIN } from '../../tools/lib/own-files.mjs';
import { TEST_SKINS } from '../../tools/skin/test-skins.mjs';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp } from './fake-app.mjs';

const server = await servePages(), browser = await launchBrowser();
nodeTest.after(async () => { await browser.close(); server.close(); });

// Include the last exchanges even when the test itself runs out of time while awaiting a page.
let current;
function test(name, options, run) {
  return nodeTest(name, options, async t => {
    current = null;
    const report = () => {
      if (!current) return;
      const { windows, cast, rev, gates, asked, errors, tickets, closing, timeWasUp } = current;
      t.diagnostic(JSON.stringify({ pages: Object.keys(windows), cast, rev, tickets, closing, timeWasUp, gates: Object.keys(gates),
        commands: asked.filter(a => a.command !== 'set_hit_regions').slice(-10).map(({ from, command, args }) =>
          [from, command, args.id, args.ticket, args.stay, args.gone]), errors: errors.slice(-3) }));
    };
    t.signal.addEventListener('abort', report);
    try { await run(); } catch (error) { report(); throw error; } finally { t.signal.removeEventListener('abort', report); }
  });
}

// ---------- what a person does ----------
const node = key => `document.querySelector('[data-focus="${key}"]')`;
// (What only one that somebody made has is on its card, a kind of its own in the list on its page, and its eyes are beside its colors: that is
// opened first.)
const openCard = `${node('kind:made')}?.click();`, openSkins = `${node('kind:skin')}?.click();`;
const click = (win, key) => win.evaluate(`${/^made:(arms|save|delete)/.test(key) ? openCard : key === 'made:eyes' ? openSkins : ''} ${node(key)}.click()`);
// The file of a skin, in the page: `files` is what is dragged or chosen.
const withFile = async (skin, name) => `const files = new DataTransfer();
  files.items.add(new File([Uint8Array.from(atob('${Buffer.from(await encodePng(TEST_SKINS[skin].draw())).toString('base64')}'), ch => ch.charCodeAt(0))], '${name}', { type: 'image/png' }));`;
const drop = async (win, skin, name) => win.evaluate(`(() => {
  ${await withFile(skin, name)}
  return ['dragenter', 'dragover', 'drop'].map(type => !document.documentElement.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: files }))).every(Boolean);
})()`);
const otherFile = async (win, skin) => win.evaluate(`(() => {
  ${await withFile(skin, 'other.png')}
  const input = document.querySelector('input[data-files="other"]');
  ${openCard}
  ${node('made:other')}.click();
  input.files = files.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
const type = (win, text, keep = true) => win.evaluate(`(() => {
  ${openCard}
  const field = ${node('made:name')};
  field.focus(); field.value = ${JSON.stringify(text)};
  field.dispatchEvent(new Event('input', { bubbles: true }));
  if (${keep}) field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
})()`);
const title = `document.querySelector('.page h1').textContent`;
// To a companion's page: from the list, or for one that isn't on the screen from Add companions.
async function visit(win, id) {
  if (await win.evaluate(`!${node(`roster:${id}`)}`)) { await click(win, 'add'); await click(win, `add:${id}`); } else await click(win, `roster:${id}`);
}
const words = (win, selector) => win.evaluate(`[...document.querySelectorAll('${selector}')].map(n => n.textContent).join(' | ')`);

// ---------- what is there ----------
const mine = `Object.keys(__companions.runtime.inspect.all).filter(id => id.startsWith('my-'))`;
const designs = win => win.evaluate(`Object.fromEntries(${mine}.map(id => [id, __companions.runtime.inspect.all[id].design]))`);
const plain = design => { const { format, version, design: d } = JSON.parse(writeMade({ design })); return JSON.stringify({ format, version, d }); };
const switchedOn = (win, id) => win.evaluate(`__companions.runtime.getOptions().companions.includes('${id}')`);

// Every page shows what the app keeps, and who is on screen is there exactly once.
async function same(app, what) {
  const wanted = Object.fromEntries([...app.kept.files].map(([id, text]) => [id, readMade(text, { id })]).filter(([, r]) => r.design).map(([id, r]) => [id, plain(applyPlan(r.design))]).sort());
  let saw;
  for (const end = Date.now() + 5000; Date.now() < end; await sleep(50)) {
    saw = {};
    for (const [label, win] of Object.entries(app.windows)) saw[label] = Object.fromEntries(Object.entries(await designs(win)).map(([id, d]) => [id, plain(d)]).sort());
    saw.where = (await app.where()).flat().sort();
    if (Object.keys(app.windows).every(label => JSON.stringify(saw[label]) === JSON.stringify(wanted))
      && JSON.stringify(saw.where) === JSON.stringify(app.cast.map(m => m.id).filter(id => !app.failures.has(id)).sort())) break;
  }
  for (const label of Object.keys(app.windows)) assert.deepEqual(saw[label], wanted, `${what}: ${label}`);
  assert.deepEqual(saw.where, app.cast.map(m => m.id).filter(id => !app.failures.has(id)).sort(), `${what}: on the overlays`);
}

// An app with both overlays and the settings window.
async function start(kept = {}, options = {}) {
  const app = current = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'], ...kept }, ...options });
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  app.settings = await app.openSettings();
  return app;
}
// One dropped on the settings window: its id, once its page is open.
async function dropped(app, skin = 'gardener', name = 'Nova.png') {
  const before = [...app.kept.files.keys()];
  assert.equal(await drop(app.settings, skin, name), true, 'the browser never opens the file');
  await app.settings.until(`${title} === '${name.replace('.png', '')}'`, `the page of ${name}`);
  return [...app.kept.files.keys()].find(id => !before.includes(id));
}
const clean = app => { assert.deepEqual(app.errors, []); return app.close(); };
// Files as the app would have them, made here once.
let given;
async function twoFiles() {
  if (given) return new Map(given);
  const app = await start();
  await dropped(app, 'gardener', 'Nova.png');
  await dropped(app, 'courier', 'Remy.png');
  given = [...app.kept.files];
  await clean(app);
  return new Map(given);
}

test('a skin dropped on the settings window walks on the desktop, and stays through every change and a restart', { timeout: 300000 }, async () => {
  const app = await start(), { settings } = app;
  const id = await dropped(app);
  assert.deepEqual(app.cast.map(m => m.id), ['bit', id]);
  await same(app, 'dropped');
  // (Asked again when it was busy, with its hello for example. The answer comes once the walk is over.)
  const overlay = app.windows['overlay-0'], x = `__companions.runtime.inspect.all['${id}'].x`, from = await overlay.evaluate(x);
  let walk;
  for (let tries = 0; tries < 5 && !walk?.played; tries++) {
    if (tries) await sleep(1000);
    walk = await overlay.evaluate(`__companions.runtime.showMe.play('${id}', 'near')`);
  }
  assert.ok(walk.played, `it doesn't walk: ${walk.reason}`);
  assert.ok(Math.abs(await overlay.evaluate(x) - from) > 10, 'it is somewhere else');

  const steps = [
    ['its name', () => type(settings, 'Ada'), file => file.design.name === 'Ada'],
    ['no eyes', async () => { await click(settings, 'made:eyes'); await settings.until(`!!${node('made:eyes:none')}`); await click(settings, 'made:eyes:none'); }, file => file.source.eyes === 'none'],
    ['its arms', () => click(settings, 'made:arms:slim'), file => file.source.arms === 'slim'],
  ];
  let skin;
  for (const [what, act, there] of steps) {
    await act();
    for (const end = Date.now() + 5000; !there(JSON.parse(app.kept.files.get(id))); await sleep(20)) if (Date.now() > end) assert.fail(`${what} never came`);
    skin = JSON.parse(app.kept.files.get(id)).source.skin;
    await same(app, what);
  }
  await otherFile(settings, 'courier');
  for (const end = Date.now() + 5000; JSON.parse(app.kept.files.get(id)).source.skin === skin; await sleep(20)) if (Date.now() > end) assert.fail('the other file never came');
  await same(app, 'another file');

  await click(settings, 'made:delete');
  await settings.until(`!!${node(`undo:${id}`)}`, 'the Undo');
  assert.equal(app.kept.files.size, 0);
  await same(app, 'deleted');
  await click(settings, `undo:${id}`);
  await settings.until(`${title} === 'Ada'`, 'its page');
  assert.deepEqual(app.cast.map(m => m.id), ['bit', id]);
  await same(app, 'brought back');
  await clean(app);

  const again = await start(app.kept);
  assert.deepEqual(again.cast.map(m => m.id), ['bit', id]);
  await same(again, 'started again');
  assert.equal(await switchedOn(again.settings, id), true);
  for (const win of Object.values(again.windows)) {
    const asked = await win.evaluate(`performance.getEntriesByType('resource').map(e => e.name).filter(name => name.includes('companions/my-'))`);
    assert.deepEqual(asked, [], 'nobody looks for it among the companions of the app');
  }
  await click(again.settings, `roster:${id}`);
  await again.settings.until(`${title} === 'Ada'`, 'its page');
  await clean(again);
});

test('a skin dropped before the menu is there waits for it', { timeout: 60000 }, async () => {
  const app = current = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  await Promise.all([app.openOverlay(0), app.openOverlay(1)]);
  let open;
  app.gates.settings_attach = new Promise(done => { open = done; });
  app.settings = await app.openSettings({ wait: false });
  for (const end = Date.now() + 5000; !app.asked.some(a => a.command === 'settings_attach'); await sleep(20)) if (Date.now() > end) assert.fail('the page never asked');
  assert.equal(await drop(app.settings, 'gardener', 'Nova.png'), true, 'the browser never opens it');
  open();
  await app.settings.until(`document.querySelector('.page h1')?.textContent === 'Nova'`, 'its page');
  await same(app, 'dropped early');
  await clean(app);
});

test('a late disk failure stays visible after successful requests and holds closing and Quit until a save works', { timeout: 60000 }, async () => {
  const app = await start(), { settings } = app;
  const change = value => settings.evaluate(`__companions.store.set('panel.tab', '${value}'); __companions.store.allSent()`);
  const warning = STRINGS['closing.setting'];
  const notice = words => settings.until(`document.querySelector('.notices')?.textContent.includes(${JSON.stringify(words)})`, words);
  const write = failed => {
    app.settingsWrite = { rev: app.settingsWrite.rev + 1, failed };
    settings.send({ type: 'settingsWrite', ...app.settingsWrite });
  };
  assert.deepEqual(await change('first'), []);
  write(true);
  await notice(warning);
  assert.deepEqual(await change('next'), []);
  assert.equal(await words(settings, '.notice p'), warning);
  assert.equal(await settings.evaluate("!!document.querySelector('.notice button')"), false);
  assert.equal(await app.closeSettings(), false);
  await notice(`${warning} ${STRINGS['closing.again']}`);
  write(false);
  await settings.until("!document.querySelector('.notice')", 'the retry takes the warning away');
  for (const end = Date.now() + 5000; app.stayed; await sleep(20)) if (Date.now() > end) assert.fail('still held after recovery');

  // Quit reaches the disk before the delayed writer has told the page anything.
  assert.deepEqual(await change('last'), []);
  app.settingsWrite = { rev: 3, failed: true };
  assert.equal(await app.closeSettings({ quits: true }), false);
  await notice(`${warning} ${STRINGS['closing.quitAgain']}`);
  write(false);
  await notice(STRINGS['closing.saved']);
  settings.send({ type: 'settingsWrite', rev: 3, failed: true });
  assert.equal(await app.closeSettings({ quits: true }), true);
  await clean(app);
});

test('opening Settings shows a write failure that happened while it was closed', { timeout: 60000 }, async () => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit'] } });
  app.settingsWrite = { rev: 1, failed: true };
  const settings = await app.openSettings();
  assert.equal(await words(settings, '.notice p'), STRINGS['closing.setting']);
  app.settingsWrite = { rev: 2, failed: false };
  assert.equal(await app.closeSettings(), true, 'the final write worked');
  await clean(app);
});

test('settings from a newer app ask for an update', { timeout: 60000 }, async () => {
  const app = await start({}, { saves: false, newerSettings: true });
  assert.equal(await words(app.settings, '.notice p'), STRINGS.newerSettings);
  await clean(app);
});

test('Settings names the damaged file kept at startup', { timeout: 60000 }, async () => {
  const name = 'settings.corrupt-2.json', app = await start({}, { settingsKeptAside: name });
  assert.equal(await words(app.settings, '.notice p'), STRINGS.settingsKeptAside.replace('{name}', name));
  await click(app.settings, 'notice:0');
  await app.settings.until(`!document.querySelector('.notice')`, 'the recovery notice to go');
  await clean(app);
});

test('a run that saves no settings says so once, and everyone can be switched all the same', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id] = files.keys(), app = await start({ files, cast: ['bit'] }, { saves: false }), { settings } = app;
  const notices = () => words(settings, '.notice p');
  assert.equal(await notices(), STRINGS.notSaving);
  for (const [who, name] of [[id, 'Nova'], ['clawd', 'Clawd']]) for (const on of [true, false]) {
    await visit(settings, who);
    await settings.until(`${title} === '${name}'`, 'its page');
    await click(settings, `onscreen:${who}`);
    await settings.until(`__companions.runtime.getOptions().companions.includes('${who}') === ${on} && ${node(`onscreen:${who}`)}.getAttribute('aria-checked') === '${on}'`, `${who} ${on}`);
    await sleep(60);
    assert.deepEqual([await notices(), await words(settings, '.page .notes .note')], [STRINGS.notSaving, '']);
    await same(app, `${who} ${on}`);
  }
  // Read and put away, it doesn't come again.
  await click(settings, 'notice:0');
  await settings.until(`!document.querySelector('.notice')`, 'it to go');
  await click(settings, 'everyone');
  assert.equal(await notices(), '');
  await clean(app);
});

test('whatever fails once, and in whatever order answers and events come, the pages show what is kept', { timeout: 300000 }, async () => {
  for (const eventsLate of [false, true]) {
    const app = await start(), { settings } = app, notes = () => words(settings, '.page .notes .note');
    const refused = async (command, act, what) => {
      app.fail[command] = 1;
      await act();
      for (const end = Date.now() + 5000; app.fail[command]; await sleep(20)) if (Date.now() > end) assert.fail(`${what}: ${command} was never asked`);
      await sleep(150);
      await same(app, `${what}, late ${eventsLate}`);
    };
    app.eventsLate = eventsLate;
    await refused('made_save', () => drop(settings, 'gardener', 'Nova.png'), 'not saved');
    assert.equal(app.kept.files.size, 0);
    await refused('set_on_screen', () => drop(settings, 'gardener', 'Nova.png'), 'not put on screen');
    const [id] = app.kept.files.keys();
    assert.deepEqual([await switchedOn(settings, id), await notes()], [false, STRINGS['made.no.not-on-screen']]);
    await click(settings, 'hero:onScreen');
    await settings.until(`__companions.runtime.getOptions().companions.includes('${id}')`, 'on screen');
    await same(app, 'put on screen');
    await refused('made_save', () => type(settings, 'Ada'), 'a change not saved');
    assert.equal(await settings.evaluate(title), 'Nova');
    await refused('made_delete', () => click(settings, 'made:delete'), 'not deleted');
    await click(settings, 'made:delete');
    await settings.until(`!!${node(`undo:${id}`)}`, 'the Undo');
    await refused('made_restore', () => click(settings, `undo:${id}`), 'not brought back');
    await click(settings, `undo:${id}`);
    // (The name that couldn't be kept goes to the app again when another page opens: once it's back, it has that one.)
    await settings.until(`${title} === 'Ada'`, 'its page');
    await same(app, 'brought back');
    assert.equal(readMade(app.kept.files.get(id), { id }).design.name, 'Ada');

    // Two saves right after each other, and a delete while a save waits.
    let open;
    app.gates.made_save = new Promise(done => { open = done; });
    await settings.evaluate(`for (const name of ['One', 'Two']) __companions.made.change('${id}', { name }); void 0`);
    await sleep(50);
    open();
    await settings.until(`${title} === 'Two'`, 'the last name');
    await same(app, 'two saves');
    app.gates.made_save = new Promise(done => { open = done; });
    const both = settings.evaluate(`Promise.all([__companions.made.change('${id}', { name: 'Three' }), __companions.made.remove('${id}')])`);
    await sleep(50);
    open();
    assert.deepEqual((await both).map(a => a.id), [id, id]);
    assert.equal(app.kept.files.size, 0);
    await same(app, 'deleted while a save waited');

    // One of the app's own: refused, then on screen though the list couldn't be saved.
    await visit(settings, 'clawd');
    await settings.until(`${title} === 'Clawd'`, 'its page');
    await refused('set_on_screen', () => click(settings, 'hero:onScreen'), 'a shipped one');
    assert.equal(await switchedOn(settings, 'clawd'), false);
    app.listFails = true;
    await click(settings, 'hero:onScreen');
    await settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(STRINGS.listNotSaved)})`, 'the notice');
    assert.equal(await switchedOn(settings, 'clawd'), true);
    await same(app, 'on screen, not saved');
    assert.deepEqual(app.errors, ['settings: write-failed', 'settings: list-not-saved']);
    await app.close();
  }
});

test('what every skin has, its moves and its armor, is on the overlay too, and stays with another picture', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id] = files.keys(), app = await start({ files, cast: ['bit', id] }), { settings } = app, overlay = app.windows['overlay-0'];
  const me = `__companions.runtime.inspect.all['${id}']`;
  const has = async (win, what) => {
    await win.until(`${me}.outfit.body === 'moonarmor' && ${me}.does.playergiant === false`, `${what}: its armor and its switch`);
    assert.deepEqual(await win.evaluate(`(async () => {
      const { broughtClothes } = await import('/engine/outfits.js'), { ability } = await import('/engine/abilities.js'), { moves, clothes } = ${me}.design;
      return { armor: Object.keys(clothes).filter(key => !broughtClothes(key)), moves: [moves.walk, moves.attack, moves.sleep, ...moves.travel, ...moves.idle].filter(name => name !== 'profile' && !ability(name)) };
    })()`), { armor: [], moves: [] }, `${what}: nothing of it is missing`);
  };
  await click(settings, `roster:${id}`);
  await settings.until(`!!${node('kind:clothes')}`, 'its clothes in the menu');
  await click(settings, 'kind:clothes');
  await settings.until(`!!${node('clothes:moonarmor')}`, 'its armor in the menu');
  await click(settings, 'clothes:moonarmor');
  await click(settings, 'tab:moves');
  await settings.until(`!!${node('does:playergiant')}`, 'and its moves');
  await click(settings, 'does:playergiant');
  await click(settings, 'tab:looks');
  for (const label of ['overlay-0', 'overlay-1', 'settings']) await has(app.windows[label], label);
  const before = await overlay.evaluate(`JSON.stringify(${me}.design.body.palette)`);
  await otherFile(settings, 'soot');
  await overlay.until(`JSON.stringify(${me}.design.body.palette) !== ${JSON.stringify(before)}`, 'the other picture');
  for (const label of ['overlay-0', 'overlay-1', 'settings']) await has(app.windows[label], `${label}, another picture`);
  assert.equal(await overlay.evaluate(`__companions.runtime.showMe.run('${id}', 'playerarmor').then(() => true)`), true, 'and it can put some on by itself');
  await clean(app);
});

test('changed elsewhere before the window hears of it: a new name goes on the newer picture', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id, other] = files.keys(), app = await start({ files, cast: ['bit', id] }), { settings } = app;
  await click(settings, `roster:${id}`);
  await settings.until(`${title} === 'Nova'`, 'its page');
  const { design, source } = readMade(files.get(other), { id: other, source: true });
  const first = app.revs.get(id), late = app.elsewhere(id, writeMade({ design: { ...design, id, name: 'Nova' }, source }));
  await type(settings, 'Ada');
  await settings.until(`${title} === 'Ada'`, 'the new name');
  const file = JSON.parse(app.kept.files.get(id));
  assert.deepEqual([file.design.name, file.source.skin], ['Ada', JSON.parse(files.get(other)).source.skin]);
  assert.deepEqual(app.asked.filter(a => a.command === 'made_save').map(a => a.args.on), [first, late[0].rev], 'refused once, then on what is kept');
  for (const event of late) settings.send(event);
  await sleep(100);
  await same(app, 'heard late');
  await clean(app);
});

test('who is on screen is told before the companion itself: it is on screen once it comes', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [first, late] = files.keys(), text = files.get(late);
  files.delete(late);
  const app = await start({ files, cast: ['bit', first] }), { settings } = app;
  app.kept.files.set(late, text);
  app.cast.push({ id: late, monitor: 0 });
  settings.send({ type: 'cast', rev: ++app.rev, companions: ['bit', first, late] });
  await settings.until(`__companions.runtime.getOptions().companions.join() === 'bit,${first}'`, 'the ones that are there');
  app.revs.set(late, ++app.rev);
  settings.send({ type: 'madeSaved', id: late, rev: app.rev, text });
  await settings.until(`__companions.runtime.getOptions().companions.join() === 'bit,${first},${late}'`, 'the late one');
  // On an overlay as well: it is told to appear, and its design comes later.
  const [here, there] = [0, 1].map(i => app.windows[`overlay-${i}`]);
  here.send({ type: 'appear', id: late });
  for (const end = Date.now() + 5000; !app.errors.length; await sleep(20)) if (Date.now() > end) assert.fail('the missing design was not reported');
  assert.equal(await here.evaluate(`__companions.runtime.isReady('${late}')`), false);
  for (const overlay of [here, there]) overlay.send({ type: 'madeSaved', id: late, rev: app.rev, text });
  await same(app, 'told late');
  assert.equal(app.errors.length, 1, 'it said once that it had nobody to show');
  assert.equal(app.errors.pop(), 'overlay-0: load-failed');
  assert.deepEqual(app.logged.filter(e => e.kind === 'error'), [
    { overlay: 'overlay-0', kind: 'error', source: 'overlay', message: 'load-failed' },
  ]);
  assert.deepEqual(app.asked.filter(a => a.command === 'set_on_screen'), [], 'what the app says is never sent back as a choice');
  await clean(app);
});

test('files that can not be used cost the others nothing, and the menu names them', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [one] = files.keys(), ids = ['my-damaged00001', 'my-newer0000001', 'my-other00000001'].map(id => id.slice(0, 15));
  const kept = { files: new Map(files), store: { language: 'en' }, cast: ['bit', ...files.keys(), ...ids] };
  // The app leaves out what it can't read itself; the page finds a file that isn't one of ours.
  const problems = [{ id: ids[0], file: `${ids[0]}.json`, problem: 'damaged' }, { id: ids[1], file: `${ids[1]}.json`, problem: 'newer' }];
  kept.files.set(ids[2], '{"hello":"another program"}');
  const app = await start(kept, { problems });
  assert.deepEqual((await app.where()).flat().sort(), ['bit', ...files.keys()].sort());
  await click(app.settings, 'makeentry');
  await app.settings.until(`document.querySelector('.page').textContent.includes(${JSON.stringify(STRINGS['made.problems'])})`, 'the list of them');
  const said = await words(app.settings, '.page');
  for (const id of ids) assert.ok(said.includes(id), `${id} is named: ${said}`);
  assert.ok(!/Error|undefined|at .*js:/.test(said), said);
  assert.equal(app.kept.files.has(ids[2]), true, 'and it stays');
  await click(app.settings, `roster:${one}`);
  await app.settings.until(`${title} === 'Nova'`, 'a good one');
  assert.deepEqual(app.logged.filter(e => e.kind === 'error').sort((a, b) => a.overlay.localeCompare(b.overlay)),
    ['overlay-0', 'overlay-1'].map(overlay => ({ overlay, kind: 'error', source: 'overlay', message: 'invalid-design' })));
  assert.equal(app.logged.find(e => e.overlay === 'settings' && e.kind === 'started').companions, app.cast.length);
  await app.close();
});

test('a skin and an animation are kept beside the companions, and no page shows them or says a word about them', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [one] = files.keys();
  const others = [writeSkin(SKIN), writeAnimation(ANIMATION)].map((text, i) => [`my-other000000${i}`, withId(text, `my-other000000${i}`)]);
  const app = await start({ files: new Map([...files, ...others]), cast: ['bit', ...files.keys(), ...others.map(([id]) => id)] });
  await same(app, 'at the start');
  assert.deepEqual((await app.where()).flat().sort(), ['bit', ...files.keys()].sort());
  // A change of a companion beside them is a change like any other.
  await click(app.settings, `roster:${one}`);
  await app.settings.until(`${title} === 'Nova'`, 'its page');
  await type(app.settings, 'Ada');
  for (const end = Date.now() + 5000; JSON.parse(app.kept.files.get(one)).design.name !== 'Ada'; await sleep(20)) if (Date.now() > end) assert.fail('the name never came');
  await same(app, 'changed');
  assert.deepEqual(others.map(([id]) => app.kept.files.get(id)), others.map(([, text]) => text), 'their texts are what they were');
  for (const [label, win] of Object.entries(app.windows)) if (label !== 'overlay-0' && label !== 'overlay-1') assert.deepEqual(await win.evaluate('__companions.made.problems().map(p => p.id)'), [], label);
  await clean(app);
});

test('one that stops goes from its overlay alone; the settings window says so and tries it again', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id, other] = files.keys();
  const app = await start({ files, cast: ['bit', id, other] }), overlay = app.windows['overlay-0'];
  const breakIt = async () => {
    assert.deepEqual(app.errors, []);
    const was = app.asked.filter(a => a.command === 'failed').length;
    // (Until it was reported: what decides how soon it is drawn again asks the same function, app/pacing.js, and may come first. Then no more: the
    // pose is still the same when it is tried again.)
    await overlay.evaluate(`window.breaks = 0; __companions.runtime.inspect.all['${id}'].pose.swap = () => { window.breaks++; throw new Error('a broken drawing'); }`);
    for (const end = Date.now() + 30000; app.asked.filter(a => a.command === 'failed').length === was; await sleep(20)) if (Date.now() > end) assert.fail('nothing was reported');
    const calls = await overlay.evaluate(`__companions.runtime.inspect.all['${id}'].pose.swap = null; window.breaks`);
    // Drawing it failed once. Each earlier call came from the frame scheduler.
    assert.deepEqual(app.errors, Array(calls - 1).fill('overlay-0: pacing-failed'));
    app.errors.splice(0, calls - 1);
  };
  await click(app.settings, `roster:${id}`);
  await app.settings.until(`${title} === 'Nova'`, 'its page');
  await breakIt();
  await app.settings.until(`!!${node('tryAgain')}`, 'the way to try again');
  assert.deepEqual((await app.where())[0].sort(), ['bit', other].sort());
  assert.equal(await words(app.settings, '.page .notes .note p'), `${STRINGS.stopped} ${STRINGS.stoppedHelp}`);
  assert.ok(app.kept.cast.includes(id), 'it stays in the saved list');
  // A window opened later knows it too.
  await app.windows.settings.close();
  app.settings = await app.openSettings();
  await click(app.settings, `roster:${id}`);
  const retry = async () => {
    await app.settings.until(`!!${node('tryAgain')}`, 'the way to try again');
    await click(app.settings, 'tryAgain');
  };
  await retry();
  await overlay.until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is back');
  await app.settings.until(`!${node('tryAgain')}`, 'nothing more to say');
  // The overlay can have reported the second failure before Settings hears of it.
  let deliver;
  app.gates.failed = new Promise(done => { deliver = done; });
  await breakIt();
  assert.equal(await app.settings.evaluate(`!!${node('tryAgain')}`), false);
  const retried = retry();
  delete app.gates.failed;
  deliver();
  await retried;
  await overlay.until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is back');
  // After the third time it stays off until the next start, or until it gets another design.
  await breakIt();
  await app.settings.until(`document.querySelector('.page .notes .note')?.textContent === ${JSON.stringify(`${STRINGS.stopped} ${STRINGS.stoppedLastHelp}`)}`, 'that it stays off');
  await otherFile(app.settings, 'soot');
  await overlay.until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it is back');
  await app.settings.until(`!document.querySelector('.page .notes .note')`, 'nothing more to say');
  const failures = app.asked.filter(a => a.command === 'failed').map(a => a.args);
  assert.deepEqual(failures.map(f => f.id), [id, id, id]);
  for (const failure of failures) assert.match(failure.text, /a broken drawing/);
  assert.deepEqual(app.errors, []);
  await app.close();
});

test('closing the window loses nothing without saying so', { timeout: 300000 }, async () => {
  const files = await twoFiles(), [id] = files.keys(), nameKept = () => JSON.parse(app.kept.files.get(id)).design.name;
  const app = await start({ files, cast: ['bit', id] });
  const page = async () => {
    app.settings = app.windows.settings ?? await app.openSettings();
    await click(app.settings, `roster:${id}`);
    await app.settings.until(`!!${node('kind:made')}`, 'its page');
    return app.settings;
  };
  // A name that is typed, not kept yet.
  await type(await page(), 'Ada', false);
  assert.equal(await app.closeSettings(), true);
  assert.equal(nameKept(), 'Ada');
  // A save that takes its time.
  let settings = await page();
  app.gates.made_save = sleep(300);
  await type(settings, 'Bea');
  assert.equal(await app.closeSettings(), true);
  assert.equal(nameKept(), 'Bea');
  delete app.gates.made_save;
  // One that fails: the window stays once and says so. Then changes are possible again.
  settings = await page();
  app.fail.made_save = 1;
  await type(settings, 'Cleo', false);
  assert.equal(await app.closeSettings(), false);
  await settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(STRINGS['closing.again'])})`, 'what is not saved');
  assert.ok((await words(settings, '.notices')).includes('Bea'), 'with its name');
  assert.equal(await settings.evaluate(`document.querySelector('.companions-menu').inert`), false);
  assert.equal(nameKept(), 'Bea');
  // Another one that can't be saved, and the same window closes all the same.
  app.fail.made_save = true;
  await type(settings, 'Dora', false);
  assert.equal(await app.closeSettings(), true);
  app.fail.made_save = 0;
  // One that fails, then everything is saved: the next one that fails is said again. Twice in a row, it closes.
  settings = await page();
  app.fail.made_save = 1;
  await type(settings, 'Fay', false);
  assert.equal(await app.closeSettings(), false);
  await sleep(600);
  assert.equal(app.stayed, true, 'the refused name is still in its field');
  assert.equal(await settings.evaluate(`${node('made:name')}.value`), 'Fay');
  await type(settings, 'Gus');
  for (const end = Date.now() + 5000; app.stayed; await sleep(20)) if (Date.now() > end) assert.fail('the app never heard that all is saved');
  assert.equal(nameKept(), 'Gus');
  app.fail.made_save = true;
  await type(settings, 'Hal', false);
  assert.equal(await app.closeSettings(), false);
  assert.equal(await app.closeSettings(), true);
  app.fail.made_save = 0;
  // A file that is still being read, and can't be.
  settings = await page();
  await settings.evaluate(`File.prototype.slice = () => ({ arrayBuffer: () => new Promise((done, no) => setTimeout(no, 200, new Error('It is gone.'))) })`);
  await drop(settings, 'keeper', 'late.png');
  assert.equal(await app.closeSettings(), false);
  await settings.until(`document.querySelector('.notices').textContent.includes('late.png')`, 'which file');
  assert.equal(await app.closeSettings(), true);
  // One that is never answered: the page says that in time, and the app closes the window the second time.
  settings = await page();
  app.gates.made_save = new Promise(() => {});
  await type(settings, 'Elsa');
  assert.equal(await app.closeSettings(), false);
  await settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(STRINGS['closing.notYet'])})`, 'what is not saved yet');
  assert.equal(app.timeWasUp, undefined, 'the page answered in time, each time');
  assert.equal(await app.closeSettings(), true);
  delete app.gates.made_save;
  // Quit: one that is only slow is waited for. One that isn't through by then holds it, and the page says how to quit all the same.
  settings = await page();
  app.gates.made_save = sleep(1100);
  await type(settings, 'Finn');
  assert.equal(await app.closeSettings({ quits: true }), true);
  assert.equal(nameKept(), 'Finn');
  let saves;
  settings = await page();
  app.gates.made_save = new Promise(done => { saves = done; });
  await type(settings, 'Gwen');
  assert.equal(await app.closeSettings({ quits: true }), false);
  const quitting = what => settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(what)})`, what);
  await quitting(`${STRINGS['closing.notYet']} ${STRINGS['closing.quitAgain']}`);
  saves();
  await quitting(STRINGS['closing.saved']);
  assert.deepEqual([nameKept(), app.stayed], ['Gwen', false]);
  assert.equal(await app.closeSettings({ quits: true }), true);
  delete app.gates.made_save;
  assert.equal(app.timeWasUp, undefined, 'the page answered in time, each time');
  // A page that never answers.
  await page();
  app.gates.settings_sent = new Promise(() => {});
  assert.equal(await app.closeSettings(), true);
  assert.equal(app.timeWasUp, true);
  await app.close();
});

test('closing the window loses nothing of a file that is still being read or asked about', { timeout: 300000 }, async () => {
  const files = await twoFiles(), [id] = files.keys(), had = files.size, app = await start({ files, cast: ['bit', id] }), count = () => app.kept.files.size;
  const soon = async (is, what) => { for (const end = Date.now() + 10000; !is(); await sleep(20)) if (Date.now() > end) assert.fail(what); };
  // Each reading of a real file takes this long.
  const slow = async ms => {
    const win = app.settings = app.windows.settings ?? await app.openSettings();
    await win.evaluate(`File.prototype.slice = function (...range) {
      const part = Blob.prototype.slice.apply(this, range);
      return { arrayBuffer: () => new Promise(done => setTimeout(done, ${ms})).then(() => part.arrayBuffer()) };
    }`);
    return win;
  };
  const text = withId(files.get(id), 'my-000000000060');
  const give = win => win.evaluate(`(() => {
    const files = new DataTransfer();
    files.items.add(new File([${JSON.stringify(text)}], 'friend.json', { type: 'application/json' }));
    for (const type of ['dragenter', 'dragover', 'drop']) document.documentElement.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: files }));
  })()`);
  const says = what => app.settings.until(`document.querySelector('.notices').textContent.includes(${JSON.stringify(what)})`, what);
  const press = at => app.settings.evaluate(`document.querySelector('.ask [data-focus$=":${at}"]').click()`);
  // A picture: longer than the window waits. It stays, and once the picture is a companion of theirs there is nothing to say any more.
  let settings = await slow(500);
  await drop(settings, 'keeper', 'slow.png');
  assert.equal(await app.closeSettings(), false, 'a picture that is still being read');
  await soon(() => count() === had + 1 && !app.stayed, 'the picture never came, or the app never heard that all is saved');
  assert.equal(await app.closeSettings(), true);
  // One that this app made: it is read in time, but nobody has said yet whether it may be opened. Cancel: nothing is left to lose.
  settings = await slow(200);
  await give(settings);
  assert.equal(await app.closeSettings(), false, 'a file that waits for an answer');
  await says('friend.json');
  assert.equal(count(), had + 1, 'nothing of it is kept yet');
  await press('no');
  await soon(() => !app.stayed, 'the app never heard that nothing waits any more');
  assert.equal(await app.closeSettings(), true);
  // Open: it's kept, and the window closes.
  settings = await slow(0);
  await give(settings);
  await settings.until(`!!document.querySelector('.ask [data-focus$=":first"]')`, 'the question');
  assert.equal(await app.closeSettings(), false);
  await press('first');
  await soon(() => count() === had + 2 && !app.stayed, 'the file never came, or the app never heard that all is saved');
  assert.equal(await app.closeSettings(), true);
  // Said once: the next time it closes, whether there is an answer or not.
  settings = await slow(0);
  await give(settings);
  assert.equal(await app.closeSettings(), false);
  assert.equal(await app.closeSettings(), true);
  assert.deepEqual([app.timeWasUp, app.errors], [undefined, []]);
  await app.close();
});

test('saved as a file: to the letter, and nothing waits while the system asks where', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id] = files.keys(), app = await start({ files, cast: ['bit', id] });
  const { settings } = app;
  await click(settings, `roster:${id}`);
  await settings.until(`!!${node('kind:made')}`, 'its page');
  // (One that nobody changed has no file to save.)
  await click(settings, 'made:arms:slim');
  await settings.until(`!!${node('made:save')}`, 'a file to save');
  assert.equal(JSON.parse(app.kept.files.get(id)).source.arms, 'slim');
  await click(settings, 'made:save');
  await settings.until(`document.body.textContent.includes(${JSON.stringify(STRINGS['made.fileSaved'])})`, 'it says so');
  assert.deepEqual(app.savedAs, [app.kept.files.get(id)]);
  // Its window is open: the name changes all the same, and the settings close.
  let answer;
  app.gates.save_as_file = new Promise(done => { answer = done; });
  await click(settings, 'made:save');
  for (const end = Date.now() + 5000; app.asked.filter(({ command }) => command === 'save_as_file').length < 2; await sleep(20)) if (Date.now() > end) assert.fail('never asked');
  await type(settings, 'Ada');
  await settings.until(`${title} === 'Ada'`, 'the new name');
  await same(app, 'renamed meanwhile');
  assert.equal(await app.closeSettings(), true);
  assert.equal(app.timeWasUp, undefined, 'it closed by itself, not because its time was up');
  answer();
  app.settings = await app.openSettings();
  await same(app, 'opened again');
  await clean(app);
});

test('changed, deleted, brought back or paused on its way to the other monitor: there is one of it', { timeout: 300000 }, async () => {
  const files = await twoFiles(), [id] = files.keys();
  const app = await start({ files, cast: ['bit', id] }, { width: 360 });   // (small: they walk slowly)
  const answers = () => app.asked.filter(a => a.command === 'wandered');
  const monitor = () => app.cast.find(m => m.id === id).monitor;
  const change = eyes => app.settings.evaluate(`__companions.made.change('${id}', { eyes: '${eyes}' })`);
  // Asks it to go until it walks (it can be busy: it says so at once, which takes a slow computer a while). Resolves to its answer,
  // once that is there.
  async function walks() {
    const win = app.windows[`overlay-${monitor()}`];
    for (;;) {
      const was = answers().length;
      app.wander(id);
      let moves = false;
      for (const end = Date.now() + 25000; !moves && answers().length === was; await sleep(20)) {
        if (Date.now() > end) assert.fail('it neither walked nor answered');
        moves = await win.evaluate(`__companions.runtime.inspect.all['${id}'].moving`);
      }
      if (!moves) await sleep(300);
      else if (answers().length === was) {
        return async () => {
          for (const end = Date.now() + 25000; answers().length === was; await sleep(20)) if (Date.now() > end) assert.fail('it never answered');
          return answers().at(-1).args.gone;
        };
      }
    }
  }
  // Another design on the way to the edge: it stays, with that.
  let answer = await walks();
  await change('none');
  assert.equal(await answer(), false);
  await same(app, 'changed while it walked');
  assert.equal(monitor(), 0, 'it stayed');
  // It has left, and the app hasn't heard that yet: it arrives, with the new design.
  let open;
  app.gates.wandered = new Promise(done => { open = done; });
  answer = await walks();
  assert.equal(await answer(), true);
  await change('auto');
  open();
  delete app.gates.wandered;
  await app.windows['overlay-1'].until(`__companions.runtime.inspect.cast.some(c => c.design.id === '${id}')`, 'it arrives');
  await same(app, 'changed when it had left');
  assert.equal(monitor(), 1);
  // Deleted when it has left, and brought back before the app hears that.
  app.gates.wandered = new Promise(done => { open = done; });
  answer = await walks();
  assert.equal(await answer(), true);
  const { rev } = await app.settings.evaluate(`__companions.made.remove('${id}')`);
  await same(app, 'deleted on its way');
  await app.settings.evaluate(`__companions.made.restore('${id}', ${rev})`);
  open();
  delete app.gates.wandered;
  await sleep(200);
  await same(app, 'brought back before the old answer');
  assert.equal(monitor(), 0, 'where it appeared');
  // Paused on its way: it stays, and it is still there when that is over.
  answer = await walks();
  app.windows['overlay-0'].send({ type: 'pause' });
  assert.equal(await answer(), false);
  app.windows['overlay-0'].send({ type: 'resume' });
  await same(app, 'paused on its way');
  assert.equal(monitor(), 0, 'it stayed there');
  await clean(app);
});

test('replaced or deleted while it is held: it is let go, and the app hears that', { timeout: 60000 }, async () => {
  const files = await twoFiles(), [id] = files.keys();
  const app = await start({ files, cast: ['bit', id] }), overlay = app.windows['overlay-0'];
  const letGo = () => app.asked.filter(a => a.command === 'set_capture' && !a.args.active && a.args.companion === id).length;
  let grab = 0;
  const hold = () => overlay.send({ type: 'hold', id, x: 400, y: 200, grab: ++grab, turn: 1 }), held = `__companions.runtime.inspect.all['${id}']?.held`;
  hold();
  await overlay.until(held, 'it is held');
  await app.settings.evaluate(`__companions.made.change('${id}', { eyes: 'none' })`);
  await overlay.until(`!${held}`, 'it is dropped');
  assert.equal(letGo(), 1);
  await same(app, 'replaced while it was held');
  hold();
  await overlay.until(held, 'it is held');
  await app.settings.evaluate(`__companions.made.remove('${id}')`);
  await overlay.until(`!__companions.runtime.inspect.all['${id}']`, 'it is gone');
  await sleep(50);
  assert.equal(letGo(), 1, 'the app took it off the screen itself: it knows');
  await same(app, 'deleted while it was held');
  await clean(app);
});
