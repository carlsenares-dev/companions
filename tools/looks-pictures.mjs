// Pictures of the tab Looks, written to the output as text.
import { resolve } from 'node:path';
const { serve, launchBrowser, openTarget } = await import(resolve('web/test/harness.mjs'));
const lists = { a: [
  {"name": "clawd-skin", "id": "clawd", "kind": "skin", "size": [1040, 752]},
  {"name": "clawd-hat", "id": "clawd", "kind": "hat", "size": [1040, 752]},
  {"name": "clawd-clothes", "id": "clawd", "kind": "clothes", "size": [1040, 752]},
  {"name": "clawd-size", "id": "clawd", "kind": "size", "size": [1040, 752]},
  {"name": "clawd-parachute", "id": "clawd", "kind": "parachute", "size": [1040, 752], "parachute": true},
  {"name": "foldi-skin", "id": "explorer", "kind": "skin", "size": [1040, 752]},
  {"name": "foldi-pictures", "id": "explorer", "kind": "skin", "size": [1040, 752], "dots": "pictures"},
  {"name": "foldi-recolor", "id": "explorer", "kind": "skin", "size": [1040, 752], "set": {"skin": "gold"}, "click": ["recolor"], "scroll": 400},
  {"name": "foldi-own-3", "id": "explorer", "kind": "skin", "size": [1040, 752], "own": 3, "set": {"skin": "original"}},
  {"name": "foldi-own-14", "id": "explorer", "kind": "skin", "size": [1040, 752], "own": 14, "scroll": 330},
  {"name": "made-skin", "id": "made", "kind": "skin", "size": [1040, 752]},
  {"name": "made-made", "id": "made", "kind": "made", "size": [1040, 752]},
  {"name": "player-skin", "id": "player", "kind": "skin", "size": [1040, 752]},
  {"name": "player-clothes", "id": "player", "kind": "clothes", "size": [1040, 752]},
  {"name": "player-blocks", "id": "player", "kind": "blocks", "size": [1040, 752]},
  {"name": "player-made", "id": "player", "kind": "made", "size": [1040, 752]},
  {"name": "tall-hat", "id": "pinocchio", "kind": "hat", "size": [1040, 752]},
  {"name": "wide-hat", "id": "loose-shadow", "kind": "hat", "size": [1040, 752]},
], b: [
  {"name": "dark-clawd-skin", "id": "clawd", "kind": "skin", "size": [1040, 752], "theme": "dark"},
  {"name": "dark-clawd-hat", "id": "clawd", "kind": "hat", "size": [1040, 752], "theme": "dark", "over": "hat:none"},
  {"name": "dark-parachute", "id": "explorer", "kind": "parachute", "size": [1040, 752], "parachute": true, "theme": "dark"},
  {"name": "dark-made", "id": "made", "kind": "made", "size": [1040, 752], "theme": "dark"},
  {"name": "small-clawd-skin", "id": "clawd", "kind": "skin", "size": [760, 532]},
  {"name": "small-clawd-hat", "id": "clawd", "kind": "hat", "size": [760, 532]},
  {"name": "small-player-made", "id": "player", "kind": "made", "size": [760, 532]},
  {"name": "small-dark-clothes", "id": "clawd", "kind": "clothes", "size": [760, 532], "theme": "dark"},
  {"name": "phone-foldi-skin", "id": "explorer", "kind": "skin", "size": [360, 640]},
  {"name": "phone-clawd-hat", "id": "clawd", "kind": "hat", "size": [360, 640]},
  {"name": "phone-made", "id": "made", "kind": "made", "size": [360, 640]},
  {"name": "phone-parachute", "id": "clawd", "kind": "parachute", "size": [360, 640], "parachute": true},
  {"name": "big-hat", "id": "clawd", "kind": "hat", "size": [1040, 752], "big": true},
  {"name": "big-small-skin", "id": "explorer", "kind": "skin", "size": [760, 532], "big": true},
  {"name": "big-phone-hat", "id": "clawd", "kind": "hat", "size": [360, 640], "big": true},
  {"name": "de-skin", "id": "explorer", "kind": "skin", "size": [1040, 752], "lang": "de"},
  {"name": "de-small-hat", "id": "clawd", "kind": "hat", "size": [760, 532], "lang": "de"},
  {"name": "ru-parachute", "id": "clawd", "kind": "parachute", "size": [1040, 752], "lang": "ru", "parachute": true},
  {"name": "ru-phone-player", "id": "player", "kind": "clothes", "size": [360, 640], "lang": "ru"},
  {"name": "ar-hat", "id": "clawd", "kind": "hat", "size": [1040, 752], "dir": "rtl"},
] }, list = lists[process.argv[2] ?? 'a'];
const server = await serve({ csp: '', rewrite: (path, _, body) => path === '/preview/index.html' ? body + '<script type="module" src="/tools/webkit/preview.js"></script>' : null });
let browser;
const until = Date.now() + 9 * 60000;
try {
  browser = await launchBrowser();
  const page = await openTarget(browser.cdp);
  const evaluate = async code => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: '(async()=>{' + code + '})()', awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 900, deviceScaleFactor: 2, mobile: false });
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: server.base + '/preview/index.html?lang=en' });
  await loaded;
  await evaluate(`
    const M = await import('/tools/webkit/menu-window.js'), { newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
    const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs'), { openColoring } = await import('/maker/coloring.js'), { chooseLanguage } = await import('/engine/i18n.js').catch(() => ({}));
    let me = null, size = '';
    const ids = {};
    const skinFor = async (whose, name, hex) => {
      const { editor, id } = await me.skins.open(whose), { skins, ...bare } = editor.design, coloring = openColoring(bare, { id, name });
      coloring.choose([Object.keys(bare.body.palette)[0]], hex);
      await me.skins.use(whose, id, { skin: coloring.result(), name });
      await M.until(() => me.skins.list(whose).skins.some(one => one.id === id), name);
    };
    const NAMES = ['Sunset', 'Moss', 'A very long name that goes on', 'Night over the harbour', 'Peppermint', 'Rust', 'Ink', 'Dandelion', 'Lagoon', 'Brick', 'Fog', 'Plum', 'Copper wire', 'Snow'], HEX = ['#e5484d', '#3f8f4f', '#3db4f5', '#223366', '#77ddbb', '#aa5522', '#222233', '#ddbb22', '#118899', '#994433', '#aab4bb', '#884477', '#bb7744', '#eef4f8'];
    window.shoot = async one => {
      if (String(one.size) !== size || one.lang) { me?.close(); localStorage.clear(); me = window.me = await M.openFresh(one.size); size = one.lang ? '' : String(one.size); for (const key of Object.keys(ids)) delete ids[key]; }
      const { runtime, panel, w, d } = me, menu = M.menu(me);
      if (one.lang) { runtime.setOptions({ language: one.lang }); await M.pause(900); }
      if (one.id === 'made') {
        const source = paint(paint(emptySource('noLegs', 16, 16), 'front', Array.from({ length: 64 }, (_, i) => [4 + i % 8, 4 + Math.floor(i / 8)]), '#3db4f5'), 'front', [[6, 6], [6, 7], [9, 6], [9, 7]], '#1b2a40');
        if (!ids.made) { ids.made = newMadeId(); await me.drafts.keep(ids.made, source, 'Luma'); await me.drafts.use(ids.made, { design: build(source, { name: 'Luma' }).design, source, name: 'Luma' }); }
      }
      if (one.id === 'player' && !ids.player) ids.player = (await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png')).id;
      const id = ids[one.id] ?? one.id;
      for (let i = me.skins.list(id)?.skins.length ?? 0; i < (one.own ?? 0); i++) await skinFor(id, NAMES[i], HEX[i]);
      runtime.setPreference('panel.theme', one.theme ?? 'light'); runtime.setPreference('panel.color', one.color ?? 'sky'); runtime.setPreference('panel.dots', one.dots ?? 'dots');
      if (one.parachute) runtime.setCompanion(id, { does: { parachute: true } });
      if (one.set) runtime.setCompanion(id, one.set);
      d.querySelector('#big')?.remove();
      if (one.big) d.head.append(Object.assign(d.createElement('style'), { id: 'big', textContent: '.companions-menu.companions-look { --text: 28px; --text-mid: 26px; --text-small: 24px; --text-head: 30px; }' }));
      menu.dir = one.dir ?? '';
      runtime.setOptions({ companions: [...new Set(['clawd', 'chrome', 'terminal', 'explorer', id])] });
      panel.choose(id); await M.pause(80); panel.refresh(); await M.pause(80);
      if (one.kind) { const tab = me.on('kind:' + one.kind); if (!tab) throw Error('no kind ' + one.kind + ': ' + me.all('[data-focus^="kind:"]').map(el => el.dataset.focus)); tab.click(); await M.pause(80); }
      if (one.click) for (const key of one.click) { const el = me.on(key); if (!el) throw Error('no ' + key); el.click(); await M.pause(120); }
      if (one.over) { me.on(one.over).dispatchEvent(new w.PointerEvent('pointerenter', { pointerType: 'mouse' })); }
      me.one('.body').scrollTop = one.scroll ?? 0;
      await M.pause(one.wait ?? 500);
      const body = me.one('.body'), wide = [], cut = [];
      const pane = body.getBoundingClientRect();
      for (const el of body.querySelectorAll('*')) { const b = el.getBoundingClientRect(); if (b.width && el.checkVisibility() && (b.right > pane.right + 1 || b.left < pane.left - 1)) wide.push((el.dataset.focus ?? el.className) + ' ' + Math.round(b.left) + '-' + Math.round(b.right)); }
      for (const el of body.querySelectorAll('.of-looks small > span, .choice small, .of-looks b')) if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth) cut.push(el.textContent);
      const row = [...body.querySelectorAll('.of-looks [role=tab]')].map(el => { const b = el.getBoundingClientRect(); return [Math.round(b.left - pane.left), Math.round(b.top - pane.top), Math.round(b.width), Math.round(b.height)].join(','); });
      d.activeElement?.blur(); await M.pause(60);
      return { at: Math.round(scrollY), height: body.clientHeight, full: body.scrollHeight, sideways: body.scrollWidth - body.clientWidth, wide: wide.slice(0, 5), cut, row: row.join(' | '), list: me.all('.of-looks [role=tab]').map(el => el.getAttribute('aria-label')) };
    };`);
  for (const one of list) {
    if (Date.now() > until) { console.log('out of time at', one.name); break; }
    try {
      const said = await evaluate(`return await shoot(${JSON.stringify(one)})`);
      const [width, height] = one.size;
      const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: said.at, width, height, scale: 1 } });
      console.log(`PICTURE ${one.name}.png`); for (const line of data.match(/.{1,2000}/g)) console.log(`P:${line}`);
      console.log(one.name, JSON.stringify(said));
    } catch (error) { console.log(one.name, 'FAILED', error.message.slice(0, 600)); }
  }
  for (const { level, text } of page.logs) if (level === 'error') console.log('console:', text.slice(0, 400));
} finally { await browser?.close(); server.close(); }
process.exit(0);
