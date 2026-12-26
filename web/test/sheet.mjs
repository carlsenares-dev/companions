// The settings sheet (web/sheet.js) with the menu in it, in headless Chrome: the built files on a page whose policy lets nothing in but
// what is its own. What the menu itself does is looked at elsewhere (tools/check-menu.mjs); here it's what only the website has around it.
//
//   node web/test/sheet.mjs [--no-build] [--only looks,rows,keeps,had,plays,narrow,again,sizes] [--shots <folder>] [--menu old]
//
//   looks     the head and the menu are one: the same ground, nothing between them, light, dark, and in the color somebody has it in
//   rows      what isn't on a website isn't there: making one's own, files, hiding everyone, what a click opens, the computer, getting together
//   keeps     who only looks around leaves nothing behind; the first change is kept, and which names it's kept under
//   had       what somebody saved with the menu there was before counts, and nothing of it is written anew or lost
//   plays     a move plays on the page itself, in Moving, Still and Hidden; a second press ends it; why it can't is said
//   narrow    under 700 the side bar is the first page, and nothing sticks out, in any language
//   again     what can't be loaded is said, and the next opening tries again; without the still pictures the moves have their names
//   sizes     what comes with the first opening, and what with the tab Moves: every file once, each packed as a server would (gzip, 9)
//
// --shots: pictures of its pages, light and dark, in a large and a small window and on a phone. --menu old: the sizes of the one before.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { ROOT, launchBrowser, openTarget, serve, sleep } from './harness.mjs';
import { decodePng } from './png.mjs';

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const isOld = arg('--menu') === 'old', SHOTS = arg('--shots'), ONLY = arg('--only')?.split(',') ?? null;
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'companions/index.json'), 'utf8')).length;
const POLICY = "default-src 'self'";

if (!process.argv.includes('--no-build')) {
  const build = spawnSync(process.execPath, [path.join(ROOT, 'web/build.mjs'), ...(isOld ? ['--menu', 'old'] : [])], { stdio: 'inherit' });
  if (build.status !== 0) { console.error('The build failed.'); process.exit(1); }
}

const results = [];
function check(ok, label, detail = '') {
  results.push({ ok: !!ok, label });
  const more = typeof detail === 'string' ? detail : JSON.stringify(detail);
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${more ? `  (${more.slice(0, 600)})` : ''}`);
}

// ---------- a page with the companions ----------
const SHADOW = "document.querySelector('companions-overlay').shadowRoot", at = key => `[data-focus="${key}"]`, LEVELS = ['error', 'assert'];
const server = await serve({ csp: POLICY }), strict = await serve({ csp: "default-src 'none'; script-src 'self'; style-src 'self'" });
const { cdp, close: closeBrowser } = await launchBrowser();
setTimeout(async () => { console.error('The check timed out.'); await closeBrowser(); process.exit(1); }, 15 * 60000).unref();

// store: what this browser has kept for the page from before. (All pages here share one, so each begins by emptying it.)
async function open({ width = 1280, height = 800, dpr = 1, isPhone = false, isDark = false, store = {}, blocked = [], from = server } = {}) {
  const target = await openTarget(cdp), { send, logs } = target, requests = [];
  target.on((method, { request }) => { if (method === 'Network.requestWillBeSent') requests.push(request.url); });
  await send('Network.enable');
  if (blocked.length) await send('Network.setBlockedURLs', { urls: blocked });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: isPhone });
  if (isPhone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: isDark ? 'dark' : 'light' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__refused = [];
    addEventListener('securitypolicyviolation', e => window.__refused.push(e.violatedDirective + ' ' + e.blockedURI), true);
    if (window.name !== 'begun') { window.name = 'begun'; localStorage.clear(); sessionStorage.clear(); for (const [key, value] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(key, value); }` });
  await send('Page.navigate', { url: from.base + '/web/test/bundle.html' });
  const page = {
    send, logs, requests, isPhone, close: () => target.close(),
    async eval(code) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    },
    async until(code, ms = 8000) {
      for (const end = Date.now() + ms; Date.now() < end;) {
        const value = await page.eval(code).catch(() => null);
        if (value) return value;
        await sleep(60);
      }
      return null;
    },
    // In the sheet: a look at it, and a press where it's seen (with a finger on a phone).
    see: code => page.eval(`const s = ${SHADOW}, $ = q => s.querySelector(q), $$ = q => [...s.querySelectorAll(q)], box = q => { const { left, top, right, bottom, width, height } = (typeof q === 'string' ? $(q) : q).getBoundingClientRect(); return { left, top, right, bottom, width, height }; }; ${code}`),
    seen: (code, ms) => page.until(`const s = ${SHADOW}, $ = q => s.querySelector(q), $$ = q => [...s.querySelectorAll(q)]; return ${code};`, ms),
    async press(what, n = 0) {
      if (!await page.seen(`$$(${JSON.stringify(what)}).length > ${n}`)) throw new Error(`There is no ${what} to press.`);
      const { x, y, hit } = await page.see(`const node = $$(${JSON.stringify(what)})[${n}]; node.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await new Promise(requestAnimationFrame);
        const { left, top, width, height } = node.getBoundingClientRect(), x = left + width / 2, y = top + height / 2, found = s.elementFromPoint(x, y); return { x, y, hit: node.contains(found) };`);
      if (!hit) throw new Error(`${what} can't be pressed: something else is there.`);
      if (isPhone) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
        await sleep(30);
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.point(x, y);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      }
      await sleep(80);
    },
    point: (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }),
    async over(what) { const { left, top, width, height } = await page.see(`$(${JSON.stringify(what)}).scrollIntoView({ block: 'center' }); await new Promise(requestAnimationFrame); return box(${JSON.stringify(what)});`); await page.point(left + width / 2, top + height / 2); },
    async key(key, { code = key, number = { Escape: 27 }[key] ?? 0, modifiers = 0 } = {}) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: number, modifiers }); await sleep(80); },
    // A choice in the small menu that a value opens.
    async choose(key, n) { await page.press(at(key)); await page.press('.pop button', n); },
    async openSheet() { await page.press('.opener'); if (!await page.seen(isOld ? "$('.companion-settings .search input')" : "$('.companions-menu .list')", 15000)) throw new Error("The menu didn't come."); },
    isOpen: () => page.see("return $('dialog').open;"),
    kept: () => page.eval('return { ...localStorage };'),
    async picture(clip) { return Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { ...clip, scale: 1 } }) })).data, 'base64'); },
    // Nothing went wrong meanwhile, and the page's policy had nothing to refuse.
    async fine(label) {
      const errors = logs.filter(({ level }) => LEVELS.includes(level)).map(({ text }) => text), refused = await page.eval('return window.__refused;');
      check(!errors.length && !refused.length, `${label}: no error, and nothing the page's policy refuses`, [...errors, ...refused].join(' | '));
      await page.close();
    },
  };
  if (!await page.until('return Companions.regions().length > 0 && !!Companions.getOptions();', 20000)) throw new Error("The companions didn't come.");
  return page;
}
// Around in the menu. (In a narrow window the side bar is a page of its own, and Back leads there.)
const go = async (page, key) => { if (await page.see(`return $('.companions-menu').dataset.pane === 'page' && !$('.list').getClientRects().length;`)) await page.press(at('back')); await page.press(at(key)); };
async function movesOf(page) {
  await page.press(at('tab:moves'));
  if (await page.seen("$('.moves-tiles .play-tile')", 15000)) return;
  const there = await page.see("return { page: $('.companions-menu').dataset.pane, lit: $$('.lit').map(node => node.dataset.item ?? node.dataset.focus), tab: $('[role=tab].on')?.dataset.focus, says: $('.page')?.innerText.slice(0, 300) };");
  throw new Error(`The moves didn't come: ${JSON.stringify({ ...there, errors: page.logs.filter(({ level }) => LEVELS.includes(level)).map(({ text }) => text) })}`);
}
const PAGES = {
  everyone: page => go(page, 'everyone'), add: page => go(page, 'add'), settings: page => go(page, 'appentry'), looks: page => go(page, 'roster:clawd'),
  moves: async page => { await go(page, 'roster:clawd'); await movesOf(page); },
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the checks ----------
const CHECKS = {
  async looks() {
    // Everything that touches along the edge between the head and the menu, and what the head is drawn with.
    const EDGE = `const sheet = $('.sheet'), ground = q => getComputedStyle($(q)).backgroundColor, line = q => { const { borderTopWidth, borderBottomWidth, boxShadow, outlineStyle } = getComputedStyle($(q)); return [borderTopWidth, borderBottomWidth, boxShadow].join(' '); };
      const head = box('.sheet-head'), menu = box('.companions-menu'), all = box(sheet);
      return { grounds: [...new Set([getComputedStyle(sheet).backgroundColor, ground('.list')])], theme: [sheet.dataset.theme, $('.companions-menu').dataset.theme].join(), lines: [...new Set(['.sheet-head', '.companions-menu', '.list', '.page > .stage'].map(line))],
        gaps: [menu.top - head.bottom, menu.left - all.left, all.right - menu.right, all.bottom - menu.bottom], fonts: [...new Set(['.sheet-head h2', '.motion span', '.item'].map(q => getComputedStyle($(q)).fontFamily))], corner: getComputedStyle(sheet).borderTopLeftRadius,
        title: box('.sheet-head h2').left - box('.item .ic').left, high: head.height };`;
    // The strip where the side bar goes up into the head is of one color, as it's really on the screen.
    async function isOne(page) {
      const { left, top } = await page.see("return box('.sheet');"), { height } = await page.see("return box('.sheet-head');"), { width, data } = decodePng(await page.picture({ x: Math.ceil(left) + 1, y: Math.ceil(top) + 2, width: 5, height: Math.ceil(height) + 6 }));
      const colors = new Set(); for (let i = 0; i < data.length; i += 4) colors.add([...data.subarray(i, i + 3)].join());
      return width === 5 && colors.size === 1 ? [...colors][0] : null;
    }
    // And the rows of dots where the big picture begins, right of it, each with the colors that are in it: the head's down to the picture, and
    // from there the picture's own.
    async function rowsAt(page) {
      const { left, width, top } = await page.see("return box('.page > .stage');"), high = 6, { width: across, data } = decodePng(await page.picture({ x: Math.ceil(left) + 1, y: Math.round(top) - high / 2, width: Math.floor(width) - 3, height: high })), size = data.length / across / high;
      return Array.from({ length: high }, (_, y) => { const colors = new Set(); for (let x = 0; x < across; x++) colors.add([...data.subarray((y * across + x) * size, (y * across + x) * size + 3)].join()); return [...colors].slice(0, 4).join(' '); });
    }
    const seen = {};
    for (const isDark of [false, true]) {
      const page = await open({ isDark }), label = `looks, ${isDark ? 'dark' : 'light'}`;
      await page.openSheet();
      const edge = await page.see(EDGE), color = await isOne(page), rows = await rowsAt(page), [, , above, below] = rows;
      seen[isDark] = color;
      check(edge.grounds.length === 1 && color && edge.lines.length === 1 && edge.lines[0].startsWith('0px 0px none') && edge.gaps.every(gap => Math.abs(gap) < 0.6), `${label}: the head and the side bar are one, with no line and no gap between them`, { color, ...edge });
      check(above === color && !below.includes(' ') && below !== color && rows.every((row, i) => row === (i < 3 ? above : below)), `${label}: and the picture begins right under the head, with nothing between them`, rows);
      check(edge.fonts.length === 1 && edge.corner === '0px' && Math.abs(edge.title) < 1, `${label}: the head has the menu's letters, no round corners, and its name begins where the side bar does`, edge);
      await PAGES.add(page);
      check((await page.see("return box('.page').top - box('.sheet-head').bottom;")) < 0.6 && await isOne(page) === color, `${label}: on a page without the picture, too`);
      await page.fine(label);
    }
    check(seen.true && seen.false && seen.true !== seen.false, 'looks: light and dark as the system has it', seen);
    // As somebody chooses it in the menu, the head goes along at once; and the next time it has that before the menu is there.
    const page = await open();
    await page.openSheet();
    await PAGES.settings(page);
    await page.choose('look:theme', 2);
    const dark = await isOne(page);
    await page.choose('look:color', 3);
    const rose = await isOne(page);
    check(dark === seen.true && rose && rose !== dark && await page.see("const { theme, color } = $('.sheet').dataset; return theme === 'dark' && color === 'rose';"), 'looks: what is chosen in the menu is the head\'s, too', { dark, rose });
    await page.send('Page.reload');
    await page.until('return Companions.regions().length > 0;');
    await page.send('Network.setBlockedURLs', { urls: ['*/designs-*'] });
    await page.press('.opener');
    check(await page.seen("$('.sheet-loading') && !$('.companions-menu')") && await isOne(page) === rose, 'looks: and before the menu is there', await isOne(page));
    await page.close();
  },

  async trace() {
    const HEAR = "const s = SHADOW; window.__seen = []; const t0 = performance.now(), note = what => __seen.push((performance.now() - t0).toFixed(1) + ' ' + what);" +
      "const name = node => !node ? 'null' : node.nodeType !== 1 ? (node.nodeName ?? 'window') : node.localName + '.' + String(node.className?.baseVal ?? node.className).slice(0, 30) + '[' + (node.dataset?.focus ?? node.dataset?.item ?? '') + ']';" +
      "const tab = () => { const all = s.querySelectorAll('[data-focus=\"tab:moves\"]'), b = all[0]?.getBoundingClientRect(); return b ? all.length + 'x ' + [b.left, b.top, b.width, b.height].map(n => n.toFixed(1)).join() + ' \"' + all[0].className + '\"' : 'none'; };" +
      "for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'pointercancel', 'contextmenu', 'dragstart', 'selectstart', 'focusin', 'focusout', 'blur', 'focus', 'visibilitychange', 'gotpointercapture', 'lostpointercapture', 'scroll', 'resize']) window.addEventListener(type, e => note(type + ' ' + (e.clientX ?? '') + ',' + (e.clientY ?? '') + ' on ' + name(e.composedPath()[0]) + ' tab ' + tab()), true);" +
      "window.addEventListener('click', e => note('click came through, prevented ' + e.defaultPrevented), false);" +
      "new MutationObserver(list => note('drawn: ' + list.length + ' changes, ' + [...new Set(list.map(one => one.type + ' ' + name(one.target)))].slice(0, 5).join(' | ') + ' tab ' + tab())).observe(s.querySelector('.companions-menu'), { childList: true, subtree: true, attributes: true });" +
      "note('begins, focus ' + document.hasFocus() + ', ' + document.visibilityState + ', on ' + name(s.activeElement)); return true;";
    let shown = { true: 0, false: 0 };
    for (let i = 0; i < 8; i++) {
      const page = await open(), waits = i % 4 === 3 ? 1500 : i % 4 === 2 ? 300 : 0, first = i % 2 ? 'roster:clawd' : 'roster:chrome';
      await page.openSheet();
      await page.eval(HEAR.replace('SHADOW', SHADOW));
      await page.press(at(first));
      await sleep(waits);
      await page.eval("__seen.push('--- the press on the tab');");
      const from = Date.now();
      await page.press(at('tab:moves'));
      await sleep(700);
      const ok = await page.see("return $('[role=tab].on')?.dataset.focus === 'tab:moves';");
      let again = null;
      if (!ok) { await page.eval("__seen.push('--- and again');"); await page.press(at('tab:moves')); await sleep(500); again = await page.see("return $('[role=tab].on')?.dataset.focus === 'tab:moves';"); }
      console.log('trace  ' + i + ' ' + first + ' after ' + waits + ' ms: ' + (ok ? 'came' : 'LOST') + (again === null ? '' : again ? ', the second one came' : ', the second one is lost, too') + ', took ' + (Date.now() - from) + ', errors ' + page.logs.filter(({ level }) => LEVELS.includes(level)).length);
      if (shown[ok]++ < (ok ? 1 : 2)) for (const line of await page.eval('return __seen;')) console.log('       ' + line.slice(0, 400));
      await page.close();
    }
  },

  async rows() {
    const page = await open();
    await page.openSheet();
    const found = {};
    for (const name of ['everyone', 'add', 'looks', 'moves', 'settings']) {
      await PAGES[name](page);
      found[name] = await page.see("return { keys: $$('.companions-menu [data-focus]').map(node => node.dataset.focus), parts: $$('.page .part').map(node => node.dataset.section ?? node.dataset.part), files: $$('input[type=file]').length };");
    }
    const { everyone, add, looks, moves, settings } = found, all = Object.values(found).flatMap(({ keys }) => keys);
    const side = keys => keys.filter(key => /^(everyone|add|makeentry|appentry|hide|roster:.*)$/.test(key)).join();
    check(side(everyone.keys) === 'everyone,add,roster:clawd,roster:chrome,appentry', 'rows: in the side bar are Everyone, Add companions, those on the page and Settings', side(everyone.keys));
    const never = all.filter(key => /^(hide|show|makeentry|made:.*|make:.*|yours:.*|draw:.*|clicks.*|together|weather.*|edit:.*)$/.test(key));
    check(!never.length && Object.values(found).every(({ files }) => !files), 'rows: nothing leads to making one, to files, to hiding everyone, to what a click opens, to how often they get together or to snow', never.join());
    check(everyone.keys.includes('size') && everyone.keys.includes('level') && everyone.keys.includes('event:parties'), 'rows: Everyone has their size, their activity and what happens now and then', everyone.keys.join());
    check(add.keys.filter(key => key.startsWith('add:')).length === ALL && add.keys.filter(key => key.startsWith('put:')).length === ALL, `rows: Add companions has all ${ALL}, each with its switch`);
    check(looks.keys.includes('skin:gold') && moves.keys.includes('show:sleep:nap') && moves.keys.some(key => key.startsWith('does:')), 'rows: one of them has its looks, and its moves with their check marks');
    check(settings.parts.join() === 'app,about' && ['language', 'look:theme', 'look:color', 'look:density', 'look:moves', 'look:dots', 'source'].every(key => settings.keys.includes(key)), 'rows: Settings has the language, how the menu looks and where the code is, and nothing about a computer', settings);
    check(await page.see("return !$('.companions-menu iframe') && $('.little canvas.little-still').width > 0;"), 'rows: the picture is a still one');
    await page.fine('rows');
  },

  async keeps() {
    const page = await open(), empty = { local: [], session: [], cookie: '', bases: 0 };
    const all = () => page.eval("return { local: Object.keys(localStorage), session: Object.keys(sessionStorage), cookie: document.cookie, bases: (await indexedDB.databases()).length };");
    check(same(await all(), empty), 'keeps: nothing before', await all());
    await page.openSheet();
    await page.key('Escape');
    check(!await page.isOpen() && same(await all(), empty), 'keeps: the sheet opened and closed leaves nothing in either store', await all());
    // All that can be looked at. (An Escape that closes something in the sheet leaves the sheet open.)
    // (The server here lets nothing be kept, so a browser may ask for the same picture again.)
    const stills = () => [...new Set(page.requests.filter(url => /\/stills\.(json|png)$/.test(url)).map(url => url.split('/').slice(-2).join('/')))];
    await page.openSheet();
    await page.press(at('level'));
    const small = await page.see("return !!$('.pop');");
    await page.key('Escape');
    check(small && await page.isOpen() && await page.see("return !$('.pop');"), 'keeps: Escape closes a small menu, and the sheet stays');
    await PAGES.add(page);
    await page.press(at('kind:never'));
    await page.press(at('find'));
    await page.send('Input.insertText', { text: 'duck' });
    const found = await page.seen("$$('.tile-pick').length > 0 && $$('.tile-pick').length < 20 && $$('.tile-pick').length", 3000);
    await page.key('Escape');
    check(found && await page.isOpen() && await page.see("return $('[data-focus=\"find\"]').value === '';"), 'keeps: Escape empties the search, and the sheet stays', { found });
    await page.press(at('add:duck'));
    await page.press(at('hero:about'));
    check(await page.see("return $('.note p')?.textContent.length > 10;"), 'keeps: the page of one who isn\'t on the page says who it is');
    // (It bobs on its water, so whether it's in its own yellow is what tells.)
    const YELLOW = "(() => { const { width, height } = $('.little-still'), { data } = $('.little-still').getContext('2d').getImageData(0, 0, width, height); for (let i = 0; i < data.length; i += 4) if (data[i] === 255 && data[i + 1] === 212 && data[i + 2] === 59) return true; return false; })()";
    const before = await page.seen(YELLOW, 3000);
    await page.over(at('skin:blue'));
    const tried = await page.seen(`!${YELLOW}`, 3000);
    await page.over('.sheet-head h2');
    const after = await page.seen(YELLOW, 3000);
    check(before && tried && after, 'keeps: a skin is tried on in the picture while the pointer is on it', { before, tried, after });
    check(!stills().length, 'keeps: no still picture of a move is asked for until then', stills());
    await page.press(at('tab:moves'));
    await page.seen("$('.film')", 15000);
    await sleep(500);
    check(same(stills().sort(), ['duck/stills.json', 'duck/stills.png']), 'keeps: the tab Moves brings those of this one, and nobody else\'s', stills());
    await PAGES.settings(page);
    await page.press('.sheet-head .icon-btn');
    const languages = await page.see("return $$('.languages .lang').length;");
    await page.key('Escape');
    check(languages > 10 && await page.isOpen() && await page.see("return $('.languages').hidden && s.activeElement === $('.sheet-head .icon-btn');"), 'keeps: Escape closes the languages, the sheet stays, and the globe has the keyboard', { languages });
    await page.press('.sheet-close');
    check(!await page.isOpen() && same(await all(), empty), 'keeps: looking around everywhere leaves nothing in either store', await all());

    // The first change is kept, and with it who isn't new any more and who was used. Undo takes it back.
    await page.openSheet();
    await go(page, 'add');
    await page.press(at('add:duck'));
    await page.press(at('skin:gold'));
    const kept = await page.kept(), names = Object.keys(kept).sort();
    check(names.join() === 'companions.companion.duck,companions.panel.known,companions.panel.used' && JSON.parse(kept['companions.panel.known']).length === ALL && ['clawd', 'chrome'].every(id => JSON.parse(kept['companions.panel.used']).includes(id)),
      'keeps: the first change is kept, with who isn\'t new and who was used', names.join());
    await page.key('z', { code: 'KeyZ', number: 90, modifiers: 2 });
    check(await page.eval("return Companions.getCompanion('duck').skin !== 'gold';"), 'keeps: and Undo takes it back', await page.eval("return Companions.getCompanion('duck').skin;"));
    await PAGES.settings(page);
    await page.choose('look:theme', 1);
    await page.choose('look:color', 1);
    await page.press(at('look:density'));
    await page.choose('look:moves', 1);
    await page.choose('look:dots', 1);
    const looks = Object.fromEntries(Object.entries(await page.kept()).filter(([key]) => /panel\.(theme|color|density|moves|dots|colors|list|filter|columns|tab)$/.test(key)).map(([key, value]) => [key.replace('companions.panel.', ''), value]));
    check(same(Object.entries(looks).sort(), [['color', 'lilac'], ['density', 'compact'], ['dots', 'pictures'], ['moves', 'groups'], ['theme', 'light']]), 'keeps: how the menu looks, each under its name', looks);
    await page.press('.motion label', 1);
    check(same(await page.eval('return { ...sessionStorage };'), { 'companions.motion': 'still' }) && await page.eval("return Companions.getOptions().motion === 'still';"), 'keeps: Still in the head, for this visit only');
    await page.eval('await Companions.reset();');
    await page.until('return Companions.regions().length > 0;');
    check(same(await all(), empty), 'keeps: reset() takes all of it away', await all());
    await page.fine('keeps');
  },

  async had() {
    const store = { 'companions.panel.theme': 'dark', 'companions.panel.colors': 'neutral', 'companions.panel.list': 'grid', 'companions.panel.density': 'compact', 'companions.panel.columns': '1', 'companions.panel.filter': 'on', 'companions.panel.tab': 'does',
      'companions.onScreen': '["chrome","clippy"]', 'companions.size': '5', 'companions.activity': 'lively', 'companions.companion.clippy': '{"skin":"gold","does":{"jetpack":true}}', 'companions.companion.duck': '{"skin":"rainbow"}' };
    const page = await open({ store }), before = await page.kept();
    await page.openSheet();
    const now = await page.see("return { theme: $('.sheet').dataset.theme, color: $('.sheet').dataset.color, density: $('.companions-menu').dataset.density, them: $$('.them [data-item]').map(node => node.dataset.item), size: $('[data-focus=\"size\"]').getAttribute('aria-valuetext') };");
    check(now.theme === 'dark' && now.color === 'sky' && now.density === 'compact' && now.them.join() === 'chrome,clippy' && now.size === '5', 'had: how it looked, who was on the page and their size', now);
    await page.press(at('roster:clippy'));
    const skin = await page.see("return $('[data-focus=\"skin:gold\"]').getAttribute('aria-pressed');");
    await movesOf(page);
    if (!await page.see(`return !!$('${at('does:jetpack')}');`)) await page.press(at('moves:basics'));
    check(skin === 'true' && await page.see(`return $('${at('does:jetpack')}').getAttribute('aria-checked') === 'true';`), 'had: its skin, and what it does');
    await go(page, 'add');
    check(await page.see("return !$('[data-focus=\"kind:new\"]') && !!$('[data-focus=\"kind:before\"]');"), 'had: nobody is new to them, and the duck they had set a skin for was used before');
    await page.key('Escape');
    check(same(await page.kept(), before) && same(before, { ...before, ...store }), 'had: all of it is as it was, the names that only the menu before reads as well', await page.kept());
    // One change writes that and the two lists, and nothing else.
    await page.openSheet();
    await PAGES.settings(page);
    await page.press(at('look:density'));
    const after = await page.kept(), changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => before[key] !== after[key]).sort();
    check(changed.join() === 'companions.panel.density,companions.panel.known,companions.panel.used', 'had: a change writes what was changed and the two lists', changed.join());
    await page.fine('had');
  },

  async plays() {
    const page = await open(), NAP = at('show:sleep:nap'), WALK = at('show:walk:near');
    const asleep = is => page.until(`return Companions.regions().some(r => r.id === 'clawd' && r.asleep) === ${is};`, is ? 9000 : 2500), isLit = () => page.see(`return $('${NAP}').getAttribute('aria-pressed') === 'true';`), isAway = () => page.see("return $('canvas').hidden;");
    await page.openSheet();
    await PAGES.moves(page);
    // (A nap goes on for twelve seconds by itself: one that is over before that was ended.)
    async function napped() {
      const begun = Date.now();
      await page.press(NAP);
      const slept = await asleep(true), lit = await isLit(), hidden = await isAway();
      await page.press(NAP);
      const woke = await asleep(false);
      return { slept: !!slept, lit, hidden, woke: !!woke, out: !await isLit(), inTime: Date.now() - begun < 10500 };
    }
    const wants = { slept: true, lit: true, hidden: false, woke: true, out: true, inTime: true };
    let did = await napped();
    check(same(did, wants), 'plays: a move plays on the page itself, and a second press ends it', did);
    await page.press(WALK);
    check(await page.seen(`$('${WALK}').getAttribute('aria-pressed') === 'false'`, 20000) && await page.see("return !$('.told').textContent;"), 'plays: one that is over by itself is no longer lit, and nothing is said');
    await page.press('.motion label', 1);
    did = await napped();
    check(same(did, wants) && await page.eval("const { motion, alive } = Companions.getOptions(); return motion === 'still' && !alive;"), 'plays: in Still, too, and they hold still again', did);
    await page.press('.motion label', 2);
    const away = await page.until(`return ${SHADOW}.querySelector('canvas').hidden;`, 3000);
    did = await napped();
    check(away && same(did, wants) && await page.until(`return ${SHADOW}.querySelector('canvas').hidden;`, 3000), 'plays: in Hidden they show for it, and are away again', did);
    await page.press('.motion label', 0);
    await page.press(NAP);
    await asleep(true);
    await page.key('Escape');
    await sleep(500);
    check(!await page.isOpen() && await page.eval("return Companions.regions().some(r => r.id === 'clawd' && r.asleep);"), 'plays: the sheet can be closed to watch it');
    await page.openSheet();
    if (await isLit()) await page.press(NAP);
    await page.eval('Companions.pause();');
    await page.press(WALK);
    check(await page.seen("$('.told').textContent === 'The companions are paused right now'", 3000), 'plays: why it can\'t is said', await page.see("return $('.told').textContent;"));
    const no = await page.eval("return Companions.showMe('clawd', 'near');");
    await page.eval('Companions.resume();');
    // (Where it happens to stand there can be nowhere near to walk to for a moment.)
    const answers = [];
    while (answers.at(-1) !== true && answers.length < 4) answers.push(await page.eval("return Companions.showMe('clawd', 'near');"));
    check(no === false && answers.at(-1) === true && answers.every(answer => typeof answer === 'boolean'), 'plays: a page\'s script hears yes or no, as ever', { no, answers });
    await page.fine('plays');
  },

  async narrow() {
    // What is wider than its place. (What scrolls sideways or sticks out would be cut off.)
    const OUT = "return ['.sheet-head', '.list', '.page', '.page > .stage', '.page > .head', '.stage .head', '.tabs', '.body', '.kinds'].flatMap(q => $$(q)).filter(node => node.getClientRects().length && node.scrollWidth > node.clientWidth + 1).map(node => `${node.className} ${node.scrollWidth} in ${node.clientWidth}`);";
    const page = await open({ width: 360, height: 740, dpr: 2, isPhone: true });
    await page.openSheet();
    const first = await page.see("return { sheet: box('.sheet'), pane: $('.companions-menu').dataset.pane, list: !!$('.list').getClientRects().length, page: !!$('.page').getClientRects().length, lit: $$('.lit').length };");
    check(Math.abs(first.sheet.left) < 1 && Math.abs(first.sheet.width - 360) < 1 && Math.abs(first.sheet.bottom - 740) < 2 && first.pane === 'list' && first.list && !first.page && !first.lit, 'narrow, 360: the sheet is as wide as the phone, and the side bar is the first page', first);
    const out = { list: await page.see(OUT) }, ways = [];
    for (const [name, key] of Object.entries({ everyone: 'everyone', add: 'add', looks: 'roster:clawd', settings: 'appentry' })) {
      await page.press(at(key));
      ways.push(await page.see("return !$('.list').getClientRects().length && !!$('[data-focus=\"back\"]')?.getClientRects().length;"));
      out[name] = await page.see(OUT);
      if (name === 'looks') { await movesOf(page); out.moves = await page.see(OUT); }
      await page.press(at('back'));
      ways.push(await page.see(`return !!$('.list').getClientRects().length && s.activeElement === $('[data-focus="${key}"]');`));
    }
    check(ways.every(Boolean), 'narrow, 360: every page lies over it, and Back leads to where one was', ways);
    check(!Object.values(out).flat().length, 'narrow, 360: nothing is wider than the phone', out);
    // One added from Add companions: from its page Back leads there again, and then to the side bar.
    await page.press(at('add'));
    await page.press(at('add:duck'));
    await page.press(at('back'));
    const again = await page.see("return $$('.tile-pick').length;");
    await page.press(at('back'));
    check(again === ALL && await page.see("return $('.companions-menu').dataset.pane === 'list';"), 'narrow, 360: Back goes the way one came');
    // The head in every language: the three words, the globe and the close button beside each other, and the languages in the sheet.
    const HEAD = "const parts = [...$$('.motion label'), ...$$('.sheet-head > button')].map(box), all = box('.sheet'); return { cut: $$('.motion span').filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent), apart: parts.every((part, i) => part.left >= all.left && part.right <= all.right && (!i || part.left >= parts[i - 1].right)) };";
    await page.press('.sheet-head .icon-btn');
    const pop = await page.see("return { languages: box('.languages'), sheet: box('.sheet'), codes: $$('.lang').map(node => node.dataset.focus.slice(5)), cut: $$('.lang').filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent) };"), wrong = [];
    check(pop.languages.left >= pop.sheet.left && pop.languages.right <= pop.sheet.right && !pop.cut.length, 'narrow, 360: the languages lie in the sheet, each in one line', pop);
    for (const code of pop.codes) {
      await page.eval(`Companions.setOptions({ language: '${code}' }); await new Promise(resolve => setTimeout(resolve, 400));`);
      const head = await page.see(HEAD);
      if (head.cut.length || !head.apart) wrong.push({ code, ...head });
    }
    check(pop.codes.length > 10 && !wrong.length, 'narrow, 360: the head has room for its words in every language', wrong);
    await page.fine('narrow, 360');
    // The sheet keeps 16 on both sides of a window that has room: at 731 the menu is 699 wide, at 732 it's 700.
    for (const [width, isNarrow] of [[731, true], [732, false]]) {
      const wide = await open({ width, height: 700 });
      await wide.openSheet();
      const is = await wide.see("return { menu: box('.companions-menu').width, list: !!$('.list').getClientRects().length, page: !!$('.page').getClientRects().length };");
      if (isNarrow) await wide.press(at('everyone'));
      check(Math.abs(is.menu - (width - 32)) < 1 && is.list && is.page === !isNarrow && await wide.see("return !!$('.page').getClientRects().length;") && !(await wide.see(OUT)).length, `narrow, ${width - 32}: ${isNarrow ? 'the side bar first' : 'the side bar and the page beside each other'}`, is);
      await wide.fine(`narrow, ${width - 32}`);
    }
  },

  async again() {
    const page = await open({ blocked: ['*/designs-*'] });
    await page.press('.opener');
    check(await page.seen("$('.sheet-loading')?.textContent === 'The companions could not be loaded.'", 8000) && await page.see("return !$('.companions-menu') && !!box('.sheet-close').width;"), 'again: without the designs the sheet says so, and can be closed');
    await page.press('.sheet-close');
    await page.send('Network.setBlockedURLs', { urls: [] });
    await page.openSheet();
    check(await page.see("return !$('.sheet-loading') && $$('.sheet-close').length === 1 && $$('.companions-menu').length === 1;"), 'again: the next opening tries again, and the menu is there once');
    await page.close();
    // Where the page's policy lets neither a request nor a picture through, the moves stand with their names, and all else is as ever.
    const none = await open({ from: strict });
    await none.openSheet();
    await PAGES.moves(none);
    await sleep(600);
    const plain = await none.see("return { plain: !!$('.moves-tiles.plain'), names: $$('.play-tile .name').filter(node => node.textContent.trim()).length, tiles: $$('.play-tile').length };"), refused = await none.eval('return window.__refused;');
    check(plain.plain && plain.tiles > 10 && plain.names === plain.tiles && refused.every(one => /^connect-src .*stills\.json$/.test(one)), 'again: where the page lets no request through, each move has its name, and that is all it refuses', { ...plain, refused });
    await none.close();
  },

  async sizes() {
    const page = await open(), files = new Map(), had = new Set(), ours = url => url.startsWith(server.base + '/web/dist/');
    const packed = url => { const file = path.join(ROOT, decodeURIComponent(new URL(url).pathname)), contents = fs.readFileSync(file); return file.endsWith('.png') ? contents.length : gzipSync(contents, { level: 9 }).length; };
    // What came since the last time, each file once, and whether one was asked for twice.
    async function came(label) {
      await sleep(1500);
      const all = page.requests.filter(ours), fresh = [...new Set(all)].filter(url => !had.has(url));
      for (const url of fresh) { had.add(url); files.set(url, packed(url)); }
      const sum = fresh.reduce((n, url) => n + files.get(url), 0), named = fresh.map(url => [url.split('/').slice(url.includes('stills') ? -2 : -1).join('/'), files.get(url)]).sort((a, b) => b[1] - a[1]);
      console.log(`size  ${label}: ${(sum / 1000).toFixed(1)} kB in ${fresh.length} files\n        ${named.map(([name, size]) => `${name} ${(size / 1000).toFixed(1)}`).join('\n        ')}`);
      const scripts = all.filter(url => url.endsWith('.js'));
      return { names: named.map(([name]) => name), twice: scripts.length - new Set(scripts).size };
    }
    await came('the page, with two on it');
    const { left, top } = await page.see("return box('.opener');");
    await page.point(left + 10, top + 10);
    const reached = await came('the pointer on the settings button');
    await page.openSheet();
    const opened = await came('the first opening');
    if (isOld) {
      await page.press(at('roster:terminal'));
      await page.seen("$('.acts .act')", 15000);
      await came('the page of one who isn\'t on the page');
      await page.press(at('roster:clawd'));
      await came('the page of one who is');
    } else {
      await go(page, 'add');
      await page.press(at('add:terminal'));
      const looked = await came('Add companions, and the page of one who isn\'t on the page');
      await page.press(at('tab:moves'));
      await page.seen("$('.film')", 15000);
      const moves = await came('its tab Moves');
      await PAGES.moves(page);
      await page.seen("$('.film')", 15000);
      const theirs = await came('the tab Moves of one who is');
      check(![reached, opened, looked].some(({ names }) => names.some(name => /stills/.test(name))) && moves.names.filter(name => /stills/.test(name)).length === 2 && theirs.names.join().split('stills').length === 3, 'sizes: the still pictures come with the tab Moves, one companion\'s at a time');
      check(!theirs.twice, 'sizes: no script is asked for twice', theirs);
    }
    await page.fine('sizes');
  },
};

// ---------- pictures of its pages ----------
async function pictures(folder) {
  await fsp.mkdir(folder, { recursive: true });
  const SIZES = { '1040x744': { width: 1080, height: 784 }, '760x532': { width: 792, height: 564 }, phone: { width: 360, height: 740, dpr: 2, isPhone: true } };
  for (const [size, window] of Object.entries(SIZES)) for (const isDark of [false, true]) {
    const page = await open({ ...window, isDark }), save = async name => { await sleep(500); await fsp.writeFile(path.join(folder, `${size}-${isDark ? 'dark' : 'light'}-${name}.png`), await page.picture()); };
    await page.openSheet();
    if (window.isPhone) await save('list');
    for (const name of Object.keys(PAGES)) { await PAGES[name](page); if (name === 'moves') await page.seen("$('.film')", 10000); await save(name); }
    await page.press('.sheet-head .icon-btn');
    await save('languages');
    await page.close();
  }
}

const which = ONLY ?? (isOld ? ['sizes'] : Object.keys(CHECKS).filter(name => name !== 'trace'));
try {
  for (const name of which) {
    try { await CHECKS[name](); } catch (error) { check(false, `${name}: the check itself ran to the end`, error.stack.split('\n').slice(0, 4).join(' ')); }
  }
  if (SHOTS) await pictures(path.resolve(SHOTS));
} catch (error) {
  check(false, 'the check itself ran to the end', error.stack.split('\n').slice(0, 4).join(' '));
} finally {
  await closeBrowser(); server.close(); strict.close();
}
const failed = results.filter(({ ok }) => !ok).length;
console.log(failed ? `${failed} of ${results.length} checks failed` : `all ${results.length} checks passed`);
process.exitCode = failed ? 1 : 0;
