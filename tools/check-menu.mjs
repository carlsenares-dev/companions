// Checks the settings menu in the engines people see it in: WebKit (the Mac app's windows; macOS
// with Xcode's tools) and Chrome (Windows, most websites; CHROME can name its path). An engine this
// computer doesn't have is skipped, and with none the check fails. Each script in tools/webkit runs
// inside the menu, on a page of its own (menu.html), on the preview or in the app's settings window:
//   scroll   menu-scroll.js: the list, the page and its rows stay where they were scrolled to
//   nav      menu-nav.js: finding, choosing and undoing things in the menu
//   steps    menu-steps.js: what those two do in the menu (steps.js) fails when it had no effect
//   work     menu-work.js: a click makes and draws only what it changed (counted, not timed)
//   colors   menu-colors.js: choosing which parts of a companion take the picked color
//   made     menu-made.js, on the preview: a player skin's file becomes a companion, which is changed, deleted and
//            brought back, and goes out and in again as a file
//   drawing  menu-drawing.js, on the preview: a companion is colored, left, gone on with, used and changed, the list
//            always shows the unfinished ones as they are, Bit and Clawd are made from an empty grid, and one gets an
//            animation of its own
//   skins    menu-skins.js, on the preview: somebody makes a skin of their own on a companion's page, leaves, goes on with it, puts
//            it on, changes, deletes and brings it back
//   apps     menu-apps.js, on the preview: a companion is made of the icon of one of four hundred apps that don't exist
//   texts    menu-texts.js, in the app's settings window with a stand-in for the app: every language fits in it, also
//            where a companion is colored
// That is the menu there was before (ui/menu-old.js), with --menu old. Without it the new one is checked (ui/menu/): it has a check for each
// of its pages, tools/webkit/new-<page>.js, called new-<page> here, and any file of that name is one. Its first line says how many checks it
// makes, and where: "// new-frame: 40 checks, on the preview", or "on the menu alone". And of those above colors, made, drawing, skins and apps
// run on it, too: they check what both have. texts is another file for it, window-texts.js, and looks at every text the window can show.
//   node tools/check-menu.mjs [new-<page>] [colors] [made] [drawing] [skins] [apps] [texts] [--engine webkit|chrome]
//   node tools/check-menu.mjs --menu old [scroll] [nav] [steps] [work] [colors] [lost] [made] [drawing] [skins] [apps] [texts] [--engine webkit|chrome]
//     [--root <another checkout, whose menu is checked instead>]
//   node tools/check-menu.mjs --pictures <folder>
//     only saves "Make your own" of the menu before in every language, at the settings window's smallest width (Chrome).
//     Passing check names with --pictures is an error (exit 1).
// --languages de,ja: texts (of the new menu) in only these, for whoever mends something there. Use known codes once each.
// With only some of the languages, some checks are missing and texts cannot pass.
import { execFile, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { availableParallelism, tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { browserHere } from '../web/test/browser.mjs';

const run = promisify(execFile), LIMIT = 600000;                         // ms: a slow one takes more than three minutes for `drawing`
const here = resolve(fileURLToPath(import.meta.url), '../..');
const { values, positionals } = parseArgs({ options: { root: { type: 'string' }, engine: { type: 'string' }, pictures: { type: 'string' }, menu: { type: 'string' }, languages: { type: 'string' } }, allowPositionals: true });
if (values.pictures !== undefined && positionals.length) { console.error('Use --pictures without check names.'); process.exit(1); }
const root = values.root ? resolve(values.root) : here, menu = values.menu ?? 'new';
if (!['new', 'old'].includes(menu)) { console.error(`There is no menu called ${menu}: new or old.`); process.exit(2); }
if (values.languages !== undefined) {
  const { LANGUAGES } = await import(pathToFileURL(join(root, 'engine/i18n.js')));
  const seen = new Set();
  for (const code of values.languages.split(',')) {
    if (!Object.hasOwn(LANGUAGES, code)) { console.error(`Unknown language ${JSON.stringify(code)}.`); process.exit(2); }
    if (seen.has(code)) { console.error(`Language ${code} was requested twice.`); process.exit(2); }
    seen.add(code);
  }
}
// `old`, `new`: how many checks each one makes on that menu (the new one has no search in its list, no filters over those that aren't
// finished, and pauses nobody); without a number it's nothing for it. Fewer mean that a loop found nothing to look at or a part ended
// early, which wouldn't fail by itself. `page`: where it runs, menu.html unless it says; the preview in
// English, whatever this computer speaks. `long`: it keeps a processor busy for minutes, so it comes after the
// others, which would wait too long for theirs, and may take this many ms. `file` is one for both menus, or one for each.
const PAGE = '/tools/webkit/menu.html', PREVIEW = '/preview/index.html', SETTINGS = '/app/settings.html', IN_ENGLISH = `${PREVIEW}?lang=en`, SCRIPTS = {
  scroll: { file: '/tools/webkit/menu-scroll.js', old: 27 },
  nav: { file: '/tools/webkit/menu-nav.js', old: 84 },
  steps: { file: '/tools/webkit/menu-steps.js', old: 14 },
  work: { file: '/tools/webkit/menu-work.js', old: 18 },
  colors: { file: '/tools/webkit/menu-colors.js', old: 48, new: 48 },
  lost: { file: '/tools/webkit/menu-lost.js', old: 6, page: IN_ENGLISH },
  made: { file: '/tools/webkit/menu-made.js', old: 74, new: 71, page: IN_ENGLISH },
  drawing: { file: '/tools/webkit/menu-drawing.js', old: 81, new: 75, page: IN_ENGLISH },
  skins: { file: '/tools/webkit/menu-skins.js', old: 25, new: 25, page: IN_ENGLISH },
  apps: { file: '/tools/webkit/menu-apps.js', old: 49, new: 50, page: IN_ENGLISH },
  texts: { file: { old: '/tools/webkit/menu-texts.js', new: '/tools/webkit/window-texts.js' }, old: 49, new: 59, page: SETTINGS, long: 1800000 },
};
for (const file of (await readdir(join(here, 'tools/webkit'))).filter(file => /^new-.*\.js$/.test(file)).sort()) {
  const name = file.slice(0, -3), said = (await readFile(join(here, 'tools/webkit', file), 'utf8')).split('\n')[0].match(/^\/\/ ([\w-]+): (\d+) checks?, on (the preview|the menu alone)\b/);
  if (said?.[1] !== name) { console.error(`${file}: its first line has to say "// ${name}: <how many> checks, on the preview" (or "on the menu alone").`); process.exit(2); }
  SCRIPTS[name] = { file: `/tools/webkit/${file}`, new: Number(said[2]), page: said[3] === 'the preview' ? IN_ENGLISH : PAGE };
}
const fileOf = name => SCRIPTS[name].file[menu] ?? SCRIPTS[name].file;
const has = name => SCRIPTS[name][menu] !== undefined, chosen = positionals.length ? positionals : Object.keys(SCRIPTS).filter(has);
const unknown = chosen.filter(name => !Object.hasOwn(SCRIPTS, name));
if (unknown.length) { console.error(`No check called ${unknown.join(', ')}: ${Object.keys(SCRIPTS).join(', ')}.`); process.exit(2); }
const others = chosen.filter(name => !has(name));
if (others.length) { console.error(`${others.join(', ')}: only for the ${menu === 'new' ? 'menu before, with --menu old' : 'new menu, without --menu old'}.`); process.exit(2); }
// (The pages show the new one by themselves.)
const said = [menu === 'old' && 'menu=old', values.languages && `languages=${values.languages}`].filter(Boolean).join('&'), withMenu = page => (said ? `${page}${page.includes('?') ? '&' : '?'}${said}` : page);
const CHROME = browserHere();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

// The repo's files, and what a script found: its page in Chrome posts that to the script's address.
const fromChrome = new Map();   // a script's address -> its waiting check
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replaceAll('\\', '/');
  if (request.method === 'POST') {
    let body = '';
    for await (const part of request.setEncoding('utf8')) body += part;
    response.writeHead(204).end();
    fromChrome.get(path)?.(body);
    return;
  }
  try {
    // (The app has its own pages in app/, beside the rest: desktop/scripts/stage.mjs.)
    // (Which menu is meant is said by the checks, so that is theirs too: an older checkout doesn't have it. The app says it in a file.)
    let body = path === '/app/which-menu.js' ? `export const MENU = '${values.pictures ? 'old' : menu}';\n` : await readFile(join(path.startsWith('/tools/webkit/') || ['/preview/menu-here.js', '/ui/menu-new.js', '/ui/menu-old.js'].includes(path) ? here : root, path.replace(/^\/app\//, '/desktop/app/')));
    // (The preview and the settings window are as they are, only with the script's way in.)
    if (path === PREVIEW) body += '<script type="module" src="/tools/webkit/preview.js"></script>';
    if (path === SETTINGS) body = String(body).replace('<head>', '<head><script type="module" src="/tools/webkit/settings.js"></script>');
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

// All of the page is in the picture, so the window is higher than it would be.
async function pictures(folder) {
  const { launchBrowser, openTarget } = await import('../web/test/harness.mjs'), browser = await launchBrowser();
  try {
    const page = await openTarget(browser.cdp);
    const evaluate = async expression => {
      const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
      if (e) throw new Error(e.exception?.description || e.text);
      return result.value;
    };
    await page.send('Emulation.setDeviceMetricsOverride', { width: 760, height: 900, deviceScaleFactor: 2, mobile: false });
    await page.send('Page.navigate', { url: `${origin}${SETTINGS}?menu=old` });
    const codes = await evaluate(`while (!window.ready) await new Promise(done => setTimeout(done, 50));
      steps.focusOn('makeentry').click();
      await steps.frames();
      steps.one('.where summary').click();
      return Object.keys((await import('/engine/i18n.js')).LANGUAGES);`);
    await mkdir(folder, { recursive: true });
    for (const code of codes) {
      await evaluate(`await steps.speak('${code}');`);
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(folder, `${code}.png`), Buffer.from(data, 'base64'));
    }
    console.log(`${codes.length} pictures in ${folder}`);
  } finally { await browser.close(); }
}
if (values.pictures) {
  await pictures(resolve(values.pictures));
  server.closeAllConnections();
  process.exit(0);
}

const work = await mkdtemp(join(tmpdir(), 'check-menu-'));
let viewer = null;   // the WebKit view, built once for all scripts
const ENGINES = {
  WebKit: process.platform === 'darwin' && (async (script, page, timeout) => {
    viewer ??= run('swiftc', [join(here, 'tools/webkit/page.swift'), '-o', join(work, 'page')], { timeout: LIMIT });
    await viewer;
    const { stdout: result, stderr } = await run(join(work, 'page'), [page, join(here, script)], { timeout })
      .catch(error => { throw error.killed ? new Error(`no result from the page in time\n${error.stderr ?? ''}`.trim()) : error; });
    return { result, told: stderr.split('\n').filter(Boolean) };
  }),
  // In real time: with Chrome's virtual clock (livecheck.mjs) the page ends before its frames do.
  Chrome: CHROME && (async (script, page, timeout) => {
    const result = new Promise(done => fromChrome.set(script, done));
    const child = spawn(CHROME, ['--headless=new', '--mute-audio', '--disable-audio-output', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--lang=en-US',
      ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), `--user-data-dir=${await mkdtemp(join(work, 'profile-'))}`, '--window-size=1040,840',
      `${page}${page.includes('?') ? '&' : '?'}run=${script}`], { stdio: 'ignore' });
    const closed = new Promise(done => child.on('close', done));
    let timer;
    try {
      return { told: [], result: await Promise.race([result,
        new Promise((_, fail) => { child.on('error', fail); timer = setTimeout(() => fail(new Error('no result from the page in time')), timeout); })]) };
    } finally { clearTimeout(timer); child.kill(); await closed; }
  }),
};
const engines = Object.keys(ENGINES).filter(engine => !values.engine || engine.toLowerCase() === values.engine.toLowerCase());
if (!engines.length) { console.error(`No engine called ${values.engine}: ${Object.keys(ENGINES).join(', ')}.`); process.exit(2); }
async function check(engine, name) {
  const title = `${engine}: ${name}`;
  try {
    const { [menu]: checks, page = PAGE, long = LIMIT } = SCRIPTS[name], { result, told } = await ENGINES[engine](fileOf(name), origin + withMenu(page), long), results = JSON.parse(result);
    if (results.length !== checks) results.push({ what: 'all of its checks ran', saw: `${results.length} of ${checks} (check-menu.mjs has the number)`, ok: false });
    return { title, ran: true, ok: results.every(r => r.ok), lines: [...results.map(({ what, saw, ok }) => `${ok ? 'ok  ' : 'FAIL'} ${what}: ${saw}`), ...told.map(line => `     ${line}`)] };
  } catch (error) {
    return { title, ran: true, ok: false, lines: [`FAIL ${error.stderr || error.message}`] };
  }
}
// As many pages at once as there are processor cores, less one, but two at least. More slow each other down: with fourteen on
// three cores (GitHub's Mac) WebKit's process that draws got no turn for 15 s, was given up, and what it had drawn was gone.
const AT_ONCE = Math.max(2, availableParallelism() - 1);
async function together(tasks) {
  const results = [], next = tasks.entries();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (const [i, task] of next) results[i] = await task(); }));
  return results;
}
const checks = [];
for (const names of [chosen.filter(name => !SCRIPTS[name].long), chosen.filter(name => SCRIPTS[name].long)]) {
  checks.push(...await together(engines.filter(engine => ENGINES[engine]).flatMap(engine => names.map(name => () => check(engine, name)))));
}
for (const engine of engines) if (!ENGINES[engine]) checks.push({ title: engine, lines: ['skipped: not on this computer'] });
server.close();
await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
for (const { title, lines } of checks) console.log(`${title}\n  ${lines.join('\n  ')}`);
const ran = checks.filter(c => c.ran);
if (!ran.length) console.error('Neither WebKit nor Chrome was found.');
await new Promise(done => process.stdout.write('', done));   // (a long list can still be on its way, and exit() would drop the rest)
process.exit(ran.length && ran.every(c => c.ok) ? 0 : 1);
