// The same person goes on: dressing, one bigger, a move off and back, snow, one of their own.
const looks = tools => tools;
export const jobs = [
{ name: 'wear', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key, run, drag }) => {
  await click('Clawd', 1000); await point('Gold', 900); await shot('point-gold'); await click('Gold', 900); await shot('gold');
  await key('z', { meta: true, wait: 700 }); await shot('undone');
  await wheel(700, 600, 500); await point('Crown', 900); await shot('point-hat'); await click('Crown', 900); await shot('hat'); await text('.said, .toast, [role=status]');
  await wheel(700, 600, 700); const d = await drag('#size', 60); await shot('size-pulling'); await d?.up(); await shot('size'); await keys();
  await click('Everyone', 1200); await shot('everyone-after');
}},
{ name: 'switch', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key }) => {
  await click('Clawd', 900); await click('Moves', 1200); await keys();
  await click('#show:walk:near', 1500); await shot('walk-plays');
  await click('#does:jetpack', 500); await shot('jetpack-off'); await key('z', { meta: true, wait: 600 }); await shot('jetpack-back');
  await wheel(700, 600, 300); await shot('scrolled');
}},
{ name: 'snow', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key }) => {
  await click('#weather', 500); await shot('snow-menu'); await click('Sometimes', 2500); await shot('snowing'); await text();
  await click('More', 700); await shot('snow-more'); await text(); await keys();
  await wheel(700, 600, 600); await shot('snow-more-2'); await click('#weather.now', 2500); await shot('snow-now'); await text();
}},
{ name: 'evil', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key }) => {
  await click('#show:fights', 2500); await shot('fight'); await pause(2500); await shot('fight-2'); await click('#event:evil', 700); await shot('evil-on');
  await click('Hide everyone', 900); await shot('hidden'); await text('.companions-menu'); await click('Show everyone', 900); await shot('shown');
}},
{ name: 'make', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key, where }) => {
  await click('Make your own', 800); await click('Companion', 900); await shot('new'); await text(); await keys();
  await click('From scratch', 2500); await shot('editor'); await where(); await text('.companions-menu');
}},
];

// Somebody who has had it for months: twenty on screen, five new ones since the update, some of their own.
import { readFileSync } from 'node:fs';
const index = JSON.parse(readFileSync(`${process.cwd()}/companions/index.json`, 'utf8')), ids = (Array.isArray(index) ? index : index.companions).map(one => one.id ?? one);
const twenty = ['clawd', 'chrome', 'terminal', 'explorer', 'bit', 'spark', 'robot', 'byte', 'cursor', 'usb', 'dog', 'cat', 'otter', 'capybara', 'tux', 'baby-dragon', 'ghost', 'santa', 'zeus', 'unicorn'].filter(id => ids.includes(id));
const fresh = ids.slice(-5);
const months = `if (!localStorage.getItem('onScreen')) { localStorage.setItem('onScreen', ${JSON.stringify(JSON.stringify(twenty))}); localStorage.setItem('panel.known', ${JSON.stringify(JSON.stringify(ids.filter(id => !fresh.includes(id))))}); }`;
const ownOnes = `const { createPlayWork } = await import('/maker/editor/play-work.js'), { emptySource, paint } = await import('/maker/source.js'), { newMadeId } = await import('/engine/made-file.js');
  const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');`;
const pages = async ({ click, shot, wheel, text }, more = true) => {
  await shot('everyone'); await click('Clawd', 1200); await shot('looks'); await click('Moves', 1200); await shot('moves'); if (more) { await wheel(600, 480, 2000); await shot('moves-end'); }
  await click('#add', 900); await shot('add'); await click('Settings', 700); await shot('settings'); await click('Make your own', 900); await shot('make'); await click('#make:companion', 900); await shot('make-companion');
};
jobs.push(
{ name: 'year', before: months, steps: async ({ click, point, shot, text, keys, pause, say, wheel, key, where, run }) => {
  say(twenty.length, 'on screen, new:', fresh); await shot('opens'); await text('.companions-menu'); await wheel(100, 400, 500); await shot('list-end');
  await click('#add', 900); await shot('add'); await text(); await wheel(700, 500, 700); await shot('add-2'); await click('Everyone', 900); await shot('seen'); await click('#add', 900); await shot('add-again');
  await click('#hide', 700); await shot('hidden'); await click('#hide', 700); await click('Unicorn', 1200); await shot('unicorn'); await click('#hero:about', 700); await shot('about'); await text('.companions-menu');
}},
{ name: 'year760', size: [760, 532], before: months, emulate: [{ name: 'prefers-color-scheme', value: 'dark' }], steps: async tools => { await pages(tools); } },
{ name: 'dark', emulate: [{ name: 'prefers-color-scheme', value: 'dark' }], steps: async tools => { await pages(tools); } },
{ name: 'small', size: [760, 532], steps: async tools => { await pages(tools); } },
{ name: 'clicks', steps: async ({ click, point, shot, text, keys, pause, say, wheel, key }) => {
  await click('Settings', 700); await click('Click a companion to open this menu', 900); await shot('page'); await text(); await click('All off', 700); await shot('all-off'); await key('z', { meta: true, wait: 600 }); await shot('undone');
  await click('Back', 600); await shot('back');
}},
{ name: 'none', before: `if (!localStorage.getItem('onScreen')) localStorage.setItem('onScreen', '[]');`, steps: async ({ click, point, shot, text, keys, pause, say }) => {
  await shot('nobody'); await text('.companions-menu'); await click('#hide', 700); await shot('nobody-hidden'); await click('Settings', 700); await click('#clicks', 900); await shot('nobody-clicks');
}},
{ name: 'yours', steps: async ({ click, point, shot, text, keys, pause, say, run, key, where, wheel }) => {
  say('made', await run(ownOnes + `const me = window.__companion;
    await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
    const pebble = newMadeId();
    await me.drafts.keep(pebble, paint(emptySource('noLegs', 16, 16), 'front', Array.from({ length: 64 }, (_, i) => [4 + i % 8, 4 + Math.floor(i / 8)]), '#3db4f5'), 'Pebble');
    await me.drafts.flush();
    const base = me.runtime.inspect.all.bit.design, { id: skin } = await me.skins.open('bit');
    await me.skins.use('bit', skin, { skin: { id: skin, name: 'Sunset', palette: { ...base.body.palette }, colors: {}, inks: { a: '#e5484d' }, drawings: { front: { on: base.body.art, ink: base.body.art.map((row, r) => [...row].map(ch => (ch === '.' || ch === ' ' || r % 2 ? '.' : 'a')).join('')) } } } });
    const { id: wave, editor } = await me.animations.open('bit', { as: 'idle' }), work = createPlayWork({ ...editor, as: 'idle', id: wave, name: '' });
    work.begin(work.ways()[0].id); await me.animations.use('bit', wave, { ...work.result().out, name: 'Wave twice' });
    return Object.keys(me).join(' ');`));
  await pause(800); await shot('everyone-now'); await click('#makeentry', 1200); await shot('make'); await text(); await keys();
  await click('#make:yours', 1000); await shot('yours'); await text(); await keys();
  await click('More for Nova', 500); await shot('more'); await text('.pop'); await click('Delete', 900); await shot('deleted'); await text('.companions-menu');
  await pause(500); await wheel(600, 400, 1200); await click('Recently deleted (1)', 700); await shot('bin'); await text(); await keys(); await click('Bring back', 1200); await shot('back-again'); await text();
}},
);
const dirAtStart = `addEventListener('DOMContentLoaded', () => { document.documentElement.dir = 'rtl'; });`;
const MENU = `const menu = document.querySelector('.companions-menu') ?? root.querySelector('.companions-menu');`;
jobs.push(
{ name: 'rtl760', size: [760, 532], before: dirAtStart, steps: async tools => { await pages(tools); } },
{ name: 'rtl-later', size: [760, 532], steps: async ({ run, shot, pause, click }) => {
  await click('Clawd', 1000); await run('document.querySelector(".companions-menu").dir = "rtl"; return 1'); await pause(500); await shot('turned'); await run('window.__companion.panel.refresh(); return 1'); await pause(500); await shot('drawn-again');
}},
{ name: 'german', size: [760, 532], steps: async ({ click, shot, wheel, text, run, pause }) => {
  await run("rt.setOptions({ language: 'de' }); return 1"); await pause(1500); await shot('everyone'); await click('Clawd', 1200); await shot('looks'); await click('#tab:moves', 1200); await shot('moves'); await click('#add', 900); await shot('add'); await click('#appentry', 700); await shot('settings-a'); await click('#makeentry', 900); await shot('make');
}},
{ name: 'contrast', emulate: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-contrast', value: 'more' }], steps: async tools => { await pages(tools); } },
{ name: 'big', size: [1040, 752], steps: async ({ run, shot, pause, click }) => {
  const twice = () => run(`const m = document.querySelector('.companions-menu'); const now = getComputedStyle(m); for (const one of ['--text', '--text-small', '--text-mid', '--text-head', '--text-title', '--text-name', '--text-big']) { const v = now.getPropertyValue(one).trim(); if (/px$/.test(v)) m.style.setProperty(one, parseFloat(v) * 2 + 'px'); } return 1;`);
  await twice(); await pause(400); await shot('everyone'); await click('Clawd', 1200); await shot('looks'); await click('#tab:moves', 1200); await shot('moves'); await click('#add', 900); await shot('add'); await click('Settings', 700); await shot('settings'); await click('#makeentry', 900); await shot('make');
}},
{ name: 'keys', steps: async ({ key, where, shot, say, pause, tree }) => {
  for (let i = 0; i < 16; i++) { await key('Tab'); await where(); }
  await shot('after-16'); for (let i = 0; i < 14; i++) { await key('Tab'); await where(); } await shot('after-30');
  const nodes = await tree(); say('TREE', nodes.filter(n => !n.ignored && !['none', 'generic', 'StaticText', 'InlineTextBox'].includes(n.role?.value)).map(n => `${n.role?.value}:${n.name?.value ?? ''}${n.description?.value ? ' (' + n.description.value + ')' : ''}`).join(' | ').slice(0, 5000));
}},
);
jobs.push(
{ name: 'wrath', before: `if (!localStorage.getItem('onScreen')) localStorage.setItem('onScreen', '["ares","zeus"]');`, steps: async ({ click, shot, pause, wheel, keys }) => {
  await click('Ares', 1500); await click('#tab:moves', 1500); await wheel(600, 500, 600); await click('#show:ultra:fight.ultra', 1500); for (let i = 0; i < 6; i++) { await shot('t' + i); await pause(900); }
}},
{ name: 'evilpage', steps: async ({ click, shot, pause, wheel, keys, text }) => {
  await click('Parties', 600); await click('Fights', 600); await click('Bugs', 600); await click('Turns evil', 600); await shot('open'); await text(); await keys();
}},
{ name: 'phone', size: [390, 700], steps: async tools => { const { shot, click } = tools; await shot('list'); await click('Clawd', 1200); await shot('looks'); await click('#tab:moves', 1200); await shot('moves'); await click('#back', 700); await click('#add', 900); await shot('add'); await click('#back', 700); await click('#appentry', 800); await shot('settings'); await click('#back', 700); await click('#makeentry', 800); await shot('make'); await click('#back', 700); await click('#everyone', 800); await shot('everyone'); } },
);

// The kinds, when everything is there: new ones, some that were there before.
const kindsAt = async ({ run, click, shot, say, size }) => {
  await click('#add', 700); say(await run(`return [...document.querySelectorAll('.kinds button')].map(n => { const b = n.getBoundingClientRect(); return [n.textContent, Math.round(b.left), Math.round(b.top), Math.round(b.right)].join(' '); })`)); await shot('kinds');
};
jobs.push(
{ name: 'kinds', before: months + `localStorage.setItem('panel.used', JSON.stringify(['clawd', 'dog', 'zeus', 'tux']));`, steps: async tools => { await kindsAt(tools); await tools.run('rt.setOptions({ companions: rt.getOptions().companions.slice(1) }); return 1'); await tools.click('Everyone', 500); await kindsAt(tools); } },
{ name: 'kinds760', size: [760, 532], before: months, steps: async tools => { await tools.run('rt.setOptions({ companions: rt.getOptions().companions.slice(1) }); return 1'); await kindsAt(tools); } },
);

// Every text a third longer, in letters and words as long as German ones.
const longer = `const real = window.fetch.bind(window); window.fetch = async (...given) => {
  if (!/i18n\\/de\\.json/.test(String(given[0]?.url ?? given[0]))) return real(...given);
  const all = await (await real('/i18n/source/en.json')).json(), stretched = text => text.split(/(\\{\\w+\\}|<[^>]+>)/).map(part => (/^[{<]/.test(part) ? part : part.replace(/[A-Za-z’]{4,}/g, word => word + word.slice(-Math.max(1, Math.round(word.length / 2.4)))))).join('');
  return new Response(JSON.stringify(Object.fromEntries(Object.entries(all).map(([key, text]) => [key, /^(menu|action|group|style|level|hat|clothes)\\./.test(key) && typeof text === 'string' ? stretched(text) : text]))));
};`;
const long = async tools => { const { click, shot, wheel, run, pause } = tools; await run("rt.setOptions({ language: 'de' }); return 1"); await pause(1500); await shot('everyone'); await wheel(500, 420, 1500); await shot('everyone-end'); await click('#add', 900); await shot('add'); await click('Clawd', 1300); await shot('looks'); await wheel(500, 420, 4000); await shot('looks-end'); await click('#tab:moves', 1400); await shot('moves'); await wheel(500, 420, 4000); await shot('moves-end'); await click('#makeentry', 900); await shot('make'); await click('#appentry', 800); await shot('settings'); await wheel(500, 420, 4000); await shot('settings-end'); await click('#clicks', 900); await shot('clicks'); };
jobs.push({ name: 'longer', size: [760, 532], before: longer, steps: long }, { name: 'longer1040', before: longer, steps: long });

const SILENT = ['none', 'generic', 'StaticText', 'InlineTextBox', 'LineBreak'];
jobs.push({ name: 'trees', steps: async ({ click, say, pause, tree, run }) => {
  await run(ownOnes); await pause(800);
  const read = async page => {
    const nodes = await tree(), by = new Map(nodes.map(node => [node.nodeId, node])), found = [];
    const walk = (node, depth) => { if (!node) return; const said = !node.ignored && !SILENT.includes(node.role?.value); if (said) found.push(`${'  '.repeat(depth)}${node.role?.value} "${node.name?.value ?? ''}"${node.description?.value ? ` (${node.description.value})` : ''}${(node.properties ?? []).filter(({ name, value }) => ['checked', 'pressed', 'selected', 'expanded', 'disabled', 'level', 'hasPopup'].includes(name) && value.value !== false).map(({ name, value }) => ` ${name}=${value.value}`).join('')}`); for (const id of node.childIds ?? []) walk(by.get(id), depth + (said ? 1 : 0)); };
    const main = nodes.filter(node => node.role?.value === 'main').at(-1), nav = nodes.find(node => node.role?.value === 'navigation');
    if (page === 'everyone') walk(nav, 0);
    walk(main, 0); say(`---- ${page}`); for (const line of found.slice(0, 160)) say(line);
  };
  await read('everyone'); await click('Clawd', 1200); await read('looks'); await click('#tab:moves', 1200); await read('moves'); await click('#add', 900); await click('Myths', 500); await read('add'); await click('#makeentry', 900); await read('make'); await click('#make:yours', 900); await read('yours'); await click('#makeentry', 900); await click('Companion', 1200); await read('new companion'); await click('#appentry', 700); await read('settings'); await click('#clicks', 900); await read('clicks');
} });
// Every page with the Tab key alone: where it stops, and whether that can be seen there.
jobs.push({ name: 'tabs', steps: async ({ click, key, say, run, pause }) => {
  await run(ownOnes); await pause(800);
  const here = () => run(`const host = document.querySelector('#settings'), root = host.shadowRoot ?? host; let n = document.activeElement; while (n?.shadowRoot?.activeElement) n = n.shadowRoot.activeElement; if (!n || !host.contains(n) && !root.contains(n)) return null;
    const b = n.getBoundingClientRect(), x = b.left + Math.min(b.width / 2, 40), y = b.top + b.height / 2, top = root.elementFromPoint ? root.elementFromPoint(x, y) : document.elementFromPoint(x, y);
    return { key: n.dataset.focus ?? n.className, seen: b.width > 0 && b.top >= -1 && b.bottom <= innerHeight + 1 && !!top && (n.contains(top) || top.contains(n)), ring: getComputedStyle(n).outlineStyle !== 'none' || n.matches(':focus-visible') };`);
  const along = async page => {
    const stops = [], hidden = []; let first = null;
    for (let i = 0; i < 90; i++) { await key('Tab', { wait: 40 }); const at = await here(); if (!at) { if (stops.length) break; continue; } if (stops.length && at.key === first) break; first ??= at.key; stops.push(at.key); if (!at.seen || !at.ring) hidden.push(`${at.key}${at.seen ? '' : ' unseen'}${at.ring ? '' : ' no ring'}`); }
    say(`---- ${page}: ${stops.length} stops: ${stops.join('  ')}`); if (hidden.length) say(`     HIDDEN: ${hidden.join(', ')}`);
  };
  await click('Everyone', 700); await along('everyone'); await click('Clawd', 1200); await along('looks'); await click('#tab:moves', 1200); await along('moves'); await click('#add', 900); await along('add'); await click('#makeentry', 900); await along('make'); await click('#make:yours', 900); await along('yours');
  await click('#makeentry', 900); await click('Companion', 1200); await along('new companion'); await click('#appentry', 700); await along('settings'); await click('#clicks', 900); await along('clicks');
} });
