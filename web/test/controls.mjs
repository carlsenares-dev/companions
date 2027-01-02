// Nobody stays on a control of the page, whatever the page is like. The script itself (its source, no build) runs in a
// headless browser on pages made by chance, with a clock of its own, so that a minute there takes some seconds here:
//
//   node web/test/controls.mjs [--seed 1] [--pages 8] [--seconds 60] [--page 3] [--only kinds,chosen,findings,appears,through,paused,nowhere,stay,chance]
//
//   chance    controls of every kind (in shadow roots, in fixed bars of a header that has scrolled away, after thousands of
//             rows nobody sees, in boxes that scroll or stick out ...), scrolled at random, five lively companions. No one of
//             them rests over a control for longer than 2.5 s (a nap goes on: it moves once it's awake; one that is
//             setting off doesn't count: a wormhole takes 2 s to open), and no control is without its clicks for longer
//             than that, whatever the one that stays over it does. (Mostly it's under 1.5 s. On a busy computer fewer
//             questions of under.js fit into a frame, and now and then it takes 1.6 to 1.9 s, once 2.8 s: a page that
//             fails is asked a second time.)
//   kinds     what counts as a control, one by one
//   chosen    where the page's author wants one it stays
//   findings  pages on which the walk alone (page-scan.js) misses a control or a text: no floor is offered over it
//   appears   a button that appears under one that rests: it walks off
//   through   a button under one that can't leave (asleep, on hold, in a duel) gets the clicks; it has them again afterwards
//   paused    what is under them gets the clicks during a pause and in a hidden tab, and soon after it
//   nowhere   a page that is one link: they go out of sight, and come back when the link is gone
//
// What is under a companion is told here by a hit test of this file's own: it knows the controls because it made them.
// A page is made of its seed and number alone, and both are in every message.
import { serve, launchBrowser, openTarget, sleep } from './harness.mjs';

const arg = (name, otherwise) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : otherwise; };
const SEED = Number(arg('--seed', 1)), PAGES = Number(arg('--pages', 8)), SECONDS = Number(arg('--seconds', 60)), PAGE = arg('--page', null);
const ONLY = arg('--only', 'kinds,chosen,findings,appears,through,paused,nowhere,stay,chance').split(',');

// ---------- in the page, before anything else: a clock that this file moves ----------
const CLOCK = `(() => {
  const raf = requestAnimationFrame.bind(window), channel = new MessageChannel(), waiting = [];
  channel.port1.onmessage = () => waiting.shift()();
  const T = window.__time = { now: 1000, timers: new Map(), frames: new Map(), id: 0 };
  performance.now = () => T.now;
  window.requestAnimationFrame = f => { T.frames.set(++T.id, f); return T.id; };
  window.cancelAnimationFrame = id => { T.frames.delete(id); };
  window.setTimeout = (f, ms = 0, ...args) => { T.timers.set(++T.id, { at: T.now + (Number(ms) || 0), f: () => f(...args) }); return T.id; };
  window.setInterval = (f, ms = 0) => { const id = ++T.id, again = () => { T.timers.set(id, { at: T.now + Math.max(1, ms), f: () => { again(); f(); } }); }; again(); return id; };
  window.clearTimeout = window.clearInterval = id => { T.timers.delete(id); };
  const step = ms => {
    T.now += ms;
    for (const [id, t] of [...T.timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= T.now && T.timers.get(id) === t) { T.timers.delete(id); t.f(); }
    const due = [...T.frames.values()]; T.frames.clear();
    for (const f of due) f(T.now);
  };
  // So many ms of its time, 33 a frame, four frames for each one that the browser draws. each() runs after every frame.
  T.run = async (ms, each = null) => {
    for (const end = T.now + ms; T.now < end;) {
      await new Promise(r => raf(r));
      for (let i = 0; i < 4 && T.now < end; i++) { step(33); await new Promise(r => { waiting.push(r); channel.port2.postMessage(0); }); if (await each?.()) return true; }
    }
    return false;
  };
})()`;

// ---------- in the page: the controls, what is under a companion, and the pages ----------
const PAGE_TOOLS = `(() => {
  const D = document, T = window.__time, controls = new WeakSet();
  const el = (name, style = {}, ...inner) => { const e = D.createElement(name); Object.assign(e.style, style); e.append(...inner); return e; };
  const set = (e, more) => { for (const [k, v] of Object.entries(more)) e.setAttribute(k, v); return e; };
  const many = (n, f) => { const all = D.createDocumentFragment(); for (let i = 0; i < n; i++) all.append(f(i)); return all; };
  const component = (name, mode, fill) => { if (!customElements.get(name)) customElements.define(name, class extends HTMLElement { constructor() { super(); fill(this.attachShadow({ mode })); } }); return D.createElement(name); };
  const inside = () => el('button', { width: '100%', height: '100%', padding: 0 }, 'Go');
  const KINDS = {
    link: () => set(el('a', {}, 'A link'), { href: '#x' }), button: () => el('button', {}, 'Buy'), input: () => el('input'), select: () => el('select', {}, el('option', {}, 'One')),
    textarea: () => el('textarea'), label: () => el('label', {}, 'A label'), summary: () => { const e = el('details', {}, el('summary', { width: '100%', height: '100%' }, 'More')); return e; },
    iframe: () => el('iframe', { border: 0 }), video: () => set(el('video'), { controls: '' }), editable: () => set(el('div', {}, 'Write here'), { contenteditable: 'true' }),
    role: () => set(el('div', {}, 'Tab'), { role: 'tab' }), onclick: () => set(el('div', {}, 'Tile'), { onclick: 'void 0' }), tabindex: () => set(el('div', {}, 'Focus'), { tabindex: '0' }),
    pointer: () => el('div', { cursor: 'pointer' }, 'Hand'),
    'in a shadow root': () => component('x-open', 'open', root => root.append(inside())),
    'in a shadow root in a shadow root': () => component('x-outer', 'open', root => { const e = component('x-open', 'open', r => r.append(inside())); Object.assign(e.style, { display: 'block', width: '100%', height: '100%' }); root.append(e); }),
    'around a slot': () => { const e = component('x-slotted', 'open', root => { const b = inside(); b.replaceChildren(el('slot')); root.append(b); }); e.append(el('span', {}, 'Buy')); return e; },
    'in a closed shadow root': () => component('x-closed', 'closed', root => root.append(inside())),
    'what opens the settings': () => set(el('div', {}, 'Companions'), { 'data-companions-settings': '' }),
  };
  // A control of a kind, with a size and a place of its own.
  function control(kind, style) {
    const e = KINDS[kind]();
    Object.assign(e.style, { position: 'absolute', display: 'block', boxSizing: 'border-box', margin: 0, overflow: 'hidden' }, style);
    controls.add(e); e.dataset.kind = kind;
    return e;
  }
  // The control that would get a click at this point if no companion were there, or null.
  function controlAt(x, y) {
    let e = D.elementsFromPoint(x, y).find(n => n.localName !== 'companions-overlay');
    for (let root; e && (root = e.shadowRoot);) { const inner = root.elementsFromPoint(x, y).find(n => n.getRootNode() === root); if (!inner) break; e = inner; }
    for (; e; e = e.assignedSlot || e.parentElement || e.getRootNode().host) if (controls.has(e)) return e;
    return null;
  }
  // Whether one is over a control on at least 16 x 16 px, with what can be seen of it or (clicks) with what the page's
  // clicks go to: which.
  function coversControl(r, clicks = false) {
    const cols = Math.floor(r.width / 8), rows = Math.floor(r.height / 8), grid = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      const x = r.x + 8 * j, y = r.y + 8 * i;
      if (clicks ? D.elementFromPoint(x, y)?.localName !== 'companions-overlay' : !T.body(r.id, x, y)) continue;
      const c = controlAt(x, y);
      if (c) grid[i * 100 + j] = c;
    }
    for (const at of Object.keys(grid).map(Number)) if ([1, 2, 100, 101, 102, 200, 201, 202].every(d => grid[at + d])) return grid[at + 101];
    return null;
  }
  // Watches: how long each of them has been resting over a control. over(limit) gives those it has been too long for.
  function watch() {
    const were = new Map(), taking = new Map();
    let next = 0, was = [scrollX, scrollY];
    return limit => {
      const now = performance.now(), bad = [];
      if (now < next) return bad;
      next = now + 200;
      const dy = scrollY - was[1], here = Companions.regions(); was = [scrollX, scrollY];
      for (const id of were.keys()) if (!here.some(r => r.id === id)) were.delete(id);
      for (const r of here) {
        const x = r.x + r.width / 2, y = r.y + r.height, w = were.get(r.id);
        const rests = w && Math.abs(x - w.x) < 6 && Math.min(Math.abs(y - w.y), Math.abs(y - w.y + dy)) < 6;
        const c = !r.asleep && !r.onHold && !T.me(r.id)?.dest ? coversControl(r) : null, since = c && rests ? w.since ?? now : c ? now : null;
        were.set(r.id, { x, y, since });
        const lost = coversControl(r, true), from = lost ? (rests && taking.get(r.id)) || now : null;
        if (lost) taking.set(r.id, from); else taking.delete(r.id);
        if (lost && now - from > limit) bad.push(r.id + (r.asleep ? ' (asleep)' : '') + ' has taken the clicks at ' + Math.round(x) + ', ' + Math.round(y) + ' for ' + Math.round(now - from) + ' ms from: ' + lost.dataset.kind);
        if (since !== null && now - since > limit) bad.push(r.id + ' has been at ' + Math.round(x) + ', ' + Math.round(y) + ' for ' + Math.round(now - since) + ' ms, over: ' + c.dataset.kind);
      }
      return bad;
    };
  }

  // ---------- a page by chance ----------
  const dice = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const WORDS = 'Some words that make a line of text on a page, and then a few more of them. ';
  const UNSEEN = {
    'rows hidden by visibility': () => el('div', { position: 'absolute', top: 0, height: '10px', overflow: 'hidden' }, many(6000, i => el('div', { visibility: 'hidden' }, 'Row ' + i))),
    'rows of a virtual list': () => el('div', { position: 'relative', height: '120px', overflow: 'hidden' }, many(5500, i => el('div', { position: 'absolute', top: 20 * i + 'px' }, 'Row ' + i))),
    'sections drawn later': () => el('div', {}, many(1000, () => el('section', { contentVisibility: 'auto', containIntrinsicSize: '10px 1px', height: '1px' }, many(6, i => el('p', {}, 'Line ' + i))))),
    'closed details': () => el('details', {}, el('summary', {}, 'More'), many(6000, i => el('div', {}, 'Line ' + i))),
    'rows that are not drawn': () => el('div', {}, many(22000, () => el('div', { display: 'none' }))),
  };
  function byChance(seed) {
    const R = dice(seed), rand = (a, b) => a + R() * (b - a), pick = list => list[Math.floor(R() * list.length)], some = p => R() < p;
    const kinds = Object.keys(KINDS), made = [], body = D.body, size = () => ({ width: Math.round(rand(24, 170)) + 'px', height: Math.round(rand(20, 52)) + 'px' });
    const boxed = some(0.25), page = boxed ? el('main', { height: '100%', overflow: 'auto', position: 'relative' }) : body;
    body.style.margin = 0;
    if (boxed) { for (const e of [D.documentElement, body]) Object.assign(e.style, { height: '100%', overflow: 'hidden' }); body.append(page); made.push('a box that scrolls'); }
    else { body.style.position = 'relative'; if (some(0.4)) { D.documentElement.style.height = body.style.height = '100%'; made.push('a low body'); } }
    if (some(0.5)) {                                           // a header that scrolls away, with a bar in it that doesn't
      const bar = el('div', { position: 'fixed', left: rand(0, 50) + '%', width: rand(20, 45) + '%', height: '56px', bottom: rand(0, 40) + 'px' });
      for (let i = 0; i < 4; i++) bar.append(control(pick(kinds), { ...size(), left: 25 * i + '%', top: '4px' }));
      page.append(el('header', { height: '80px' }, bar)); made.push('a fixed bar in the header');
    }
    for (const [name, make] of Object.entries(UNSEEN)) if (some(0.3)) { const e = make(); if (name === 'closed details') controls.add(e.firstChild), e.firstChild.dataset.kind = 'summary'; page.append(e); made.push(name); }
    const column = el('div', { width: rand(420, 1000) + 'px', marginLeft: rand(0, 200) + 'px' });
    for (let i = 0; i < 40; i++) column.append(el('h2', {}, 'Part ' + i), el('p', {}, WORDS.repeat(1 + Math.floor(rand(0, 5)))));
    page.append(column);
    const tall = 40 * 130, holder = () => (some(0.4) ? el('div', { position: 'absolute', left: 0, top: rand(0, tall) + 'px', width: '100%', height: '20px' }) : null);
    for (let i = 0; i < 130; i++) {
      const box = holder(), e = control(pick(kinds), { ...size(), left: rand(0, 1150) + 'px', top: (box ? rand(-2500, 400) : rand(0, tall)) + 'px' });   // (out of its box, up or down)
      if (box) { box.append(e); page.append(box); } else page.append(e);
    }
    const scroller = boxed ? page : D.scrollingElement;
    return { made, R, scroll: () => { scroller.scrollTop = rand(0, Math.min(scroller.scrollHeight, tall) - innerHeight); } };
  }

  // ---------- pages on which the walk alone misses something ----------
  const footer = () => { const e = control('button', { left: '500px', top: 'auto', bottom: '10px', width: '200px', height: '40px', position: 'fixed' }); return e; };
  const flow = (...unseen) => () => { D.body.append(...unseen.map(f => f()), el('footer', { position: 'relative', height: '1500px' })); const b = control('button', { left: '500px', bottom: '10px', width: '200px', height: '40px' }); D.body.lastChild.append(b); return () => b.scrollIntoView({ block: 'end' }); };
  const TRUNCATED = {
    ...Object.fromEntries(Object.entries(UNSEEN).map(([name, make]) => ['a button after ' + name, flow(make)])),
    'a button after 60,000 line breaks in one text': flow(() => el('p', { fontSize: '1px', lineHeight: 0.01 }, el('span', {}, many(60000, () => el('br')), 'words'))),
  };
  const FINDINGS = {
    ...TRUNCATED,
    'a button after a short list': flow(() => el('div', {}, many(10, i => el('div', {}, 'Row ' + i)))),
    'a fixed button in a header that has scrolled away': () => { D.body.append(el('header', { height: '80px', position: 'absolute', top: 0 }, footer()), el('div', { height: '6000px' })); scrollTo(0, 5000); },
    'a button that sticks up out of a box far below': () => { D.body.append(el('div', { height: '6000px' }), el('section', { position: 'relative', height: '200px' }, control('button', { left: '500px', top: '-3300px', width: '200px', height: '500px' }))); scrollTo(0, 2200); },
  };

  Object.assign(T, { el, set, many, component, control, controls, controlAt, coversControl, watch, byChance, FINDINGS, TRUNCATED, KINDS });
})()`;

const { base, close: closeServer } = await serve({ csp: "default-src 'self' 'unsafe-inline'; frame-src 'self' about:",
  rewrite: pathname => (pathname === '/web/test/source.html' ? '<!doctype html><html lang="en"><meta charset="utf-8"><title>Controls</title><body></body></html>' : null) });
const { cdp, close } = await launchBrowser();
let failed = 0;
const say = (ok, what, more = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${more ? `  (${more})` : ''}`); };

async function open() {
  const t = await openTarget(cdp), send = t.send;
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  await send('Page.navigate', { url: `${base}/web/test/source.html` });
  const evaluate = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  for (let i = 0; i < 100 && !(await evaluate(() => document.title === 'Controls' && !!window.__time && document.readyState === 'complete').catch(() => false)); i++) await sleep(50);
  await send('Runtime.evaluate', { expression: PAGE_TOOLS });
  // A click of a mouse, as the browser gets it.
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, x, y); };
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  return { eval: evaluate, click, mouse, close: () => t.close(), errors: () => t.logs.filter(l => l.level === 'error').map(l => l.text.slice(0, 200)) };
}
// Runs the companions on what the page has now.
const START = async options => {
  const T = window.__time, { default: C } = await import('/web/embed.js');
  window.Companions = C;
  const { cast } = await import('/engine/companion.js'), { takesClick } = await import('/engine/clickable.js');
  T.me = id => cast.find(me => me.design.id === id);
  T.body = (id, x, y) => { const hit = T.me(id)?.hit; return !!hit && takesClick(hit, x, y); };
  let ready = false;
  C.start({ companions: ['clawd', 'chrome', 'bit', 'duck', 'terminal'], activity: 'lively', gatherings: 'never', storage: 'controls', ...options }).then(() => { ready = true; }, e => { ready = e; });
  await T.run(60000, () => ready);
  if (ready !== true) throw ready || new Error('It did not start');
};

// (How soon one goes depends on how many questions fit into a frame, so on the computer's speed. What is wrong with a page is wrong with it each time: one that fails is asked a second time.)
async function chance(n, before = null) {
  const seed = SEED * 1000 + n, page = await open();
  let again = null;
  try {
    const made = await page.eval(s => { window.__page = window.__time.byChance(s); return window.__page.made; }, seed);
    await page.eval(START, { size: 3 + (n % 3) });
    const { bad, seen } = await page.eval(async ms => {
      const T = window.__time, { R, scroll } = window.__page, look = T.watch(), bad = [];
      let next = T.now + 4000, seen = 0, samples = 0;
      await T.run(ms, () => {
        if (T.now >= next) { scroll(); next = T.now + 5000 + 5000 * R(); }
        bad.push(...look(2500).map(b => Math.round((T.now - 1000) / 1000) + ' s: ' + b));
        samples++; seen += Companions.regions().length;
        return bad.length > 2;
      });
      return { bad, seen: seen / samples };
    }, SECONDS * 1000);
    const errors = page.errors();
    if (bad.length && !errors.length && !before) again = bad;
    else say(!bad.length && !errors.length && seen > 0, `chance: --seed ${SEED} --page ${n}: nobody rests over a control`, [...bad, ...errors, ...(before ? [`the first time ${before.join('; ')}`] : []), `with ${made.join(', ') || 'nothing special'}; ${seen.toFixed(1)} of 5 to be seen`].join('; '));
  } finally { await page.close(); }
  if (again) await chance(n, again);
}

// Every kind of control is known as one, and what looks like one but isn't, is none; where the browser is asked, a point
// costs one question for each shadow root it goes down into.
async function kinds() {
  const page = await open();
  try {
    const wrong = await page.eval(async () => {
      const T = window.__time, D = document, { createUnder } = await import('/web/under.js'), { reading } = await import('/web/dom.js');
      const under = createUnder(D, reading(D), () => false, () => performance.now()), wrong = [];
      const svg = D.createElementNS('http://www.w3.org/2000/svg', 'svg'), a = svg.appendChild(D.createElementNS('http://www.w3.org/2000/svg', 'a')), box = a.appendChild(D.createElementNS('http://www.w3.org/2000/svg', 'rect'));
      a.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#x'); box.setAttribute('width', 200); box.setAttribute('height', 100); a.style.cursor = 'auto';
      const none = { 'a link without a target': T.el('a', {}, 'words'), 'a video': T.el('video'), 'a heading': T.el('h2', {}, 'words'), 'a tabindex below 0': T.set(T.el('main', {}, 'words'), { tabindex: '-1' }), 'an unknown element': T.el('app-root', {}, 'words'),
        'an open component': T.component('x-plain', 'open', root => root.append(T.el('p', {}, 'words'))) };
      const check = (e, want, name) => {
        Object.assign(e.style, { position: 'absolute', display: 'block', left: '100px', top: '100px', width: '200px', height: '100px' }); D.body.append(e);
        if (name !== 'pointer' && want) e.style.cursor = 'auto';
        if (under.controlAt(200, 150) !== want) wrong.push(name);
        e.remove();
      };
      for (const kind of Object.keys(T.KINDS)) check(T.KINDS[kind](), true, kind);
      for (const [name, e] of Object.entries(none)) check(e, false, name);
      check(svg, true, 'a link in a drawing');
      for (const [k, v] of Object.entries({ onclick: 'void 0', tabindex: '0' })) D.body.setAttribute(k, v);
      D.body.style.cursor = 'pointer';
      if (under.controlAt(200, 150) !== false) wrong.push('a page that hears every click and has a hand all over');
      if (under.controlAt(-5, 150) !== undefined) wrong.push('outside the window');
      return wrong;
    });
    say(!wrong.length, 'kinds: each kind of control is known as one, and nothing else', wrong.join(', '));
  } finally { await page.close(); }
}

async function findings() {
  const names = await (async () => { const p = await open(); try { return await p.eval(() => Object.keys(window.__time.FINDINGS)); } finally { await p.close(); } })();
  for (const name of names) {
    const page = await open();
    try {
      const r = await page.eval(async name => {
        const T = window.__time, show = T.FINDINGS[name]();
        const { createPageWorld } = await import('/web/page-world.js'), world = createPageWorld({});
        // (What isn't drawn yet has another height: the page has to be scrolled there more than once.)
        for (let i = 0; i < 8; i++) { show?.(); await T.run(400, () => { world.snapshot(); }); }
        const { floor, air } = world.snapshot(), over = floor.rest.filter(([a, b]) => {
          if (T.controlAt(a, floor.y - 12) || T.controlAt(b - 0.25, floor.y - 12)) return true;
          for (let x = a + 1; x < b; x += 4) if (T.controlAt(x, floor.y - 12)) return true;
          return false;
        });
        let there = 0; for (let x = 0; x < innerWidth; x += 4) if (T.controlAt(x, floor.y - 12)) there++;
        return { over, there, air, long: Object.hasOwn(T.TRUNCATED, name), truncated: world.stats().truncated, rest: floor.rest.map(p => p.map(Math.round)) };
      }, name);
      const space = r.long ? r.truncated && r.air === false && !r.rest.length : !r.truncated && r.air && r.rest.length;
      say(r.there > 10 && !r.over.length && space, `findings: ${name}: the floor over it isn't offered`, JSON.stringify(r));
    } finally { await page.close(); }
  }
  const page = await open();
  try {
    // A body that cuts off what is in it, on a page that scrolls by itself: nobody stands on a button that isn't to be seen.
    const cut = await page.eval(async () => {
      const T = window.__time;
      Object.assign(document.documentElement.style, { height: '6000px', overflowY: 'scroll' });
      Object.assign(document.body.style, { height: '300px', overflow: 'hidden', position: 'relative' });
      document.body.append(T.el('div', { height: '6000px' }), T.control('button', { left: '500px', top: '3200px', width: '200px', height: '40px' }));
      scrollTo(0, 2900);
      const { createPageWorld } = await import('/web/page-world.js'), world = createPageWorld({});
      await T.run(1500, () => { world.snapshot(); });
      const { surfaces, floor } = world.snapshot();
      return { scrollY, surfaces: surfaces.map(s => s.id), rest: floor.rest.map(p => p.map(Math.round)) };
    });
    say(cut.scrollY > 2000 && !cut.surfaces.length && JSON.stringify(cut.rest) === '[[0,1280]]', "findings: a button that the body cuts off: it's neither a place nor in the way", JSON.stringify(cut));
  } finally { await page.close(); }
  const words = await open();
  try {
    const r = await words.eval(async () => {
      const T = window.__time, p = T.el('p', { width: '400px', marginTop: '200px' }, T.el('span', {}, T.many(6000, () => T.el('i', { display: 'none' }, 'x')), T.el('b', {}, 'Some words')));
      document.body.append(p);
      const { createPageWorld } = await import('/web/page-world.js'), world = createPageWorld({}), id = world.idOf(p);
      await T.run(500, () => { world.snapshot(); });
      return world.snapshot().surfaces.map(s => s.id).filter(s => s.startsWith(id + ':'));
    });
    say(r.length === 1, 'findings: words after 6,000 hidden parts of a line: the place at their end is there', JSON.stringify(r));
  } finally { await words.close(); }
}

// Where the page's author wants one (an opening spot, data-companions-surface) and inside a search field it may be over a
// control: nobody asks there. On the same link without the author's wish one is found.
async function chosen() {
  const page = await open();
  try {
    const found = await page.eval(async () => {
      const T = window.__time, { createPageWorld } = await import('/web/page-world.js'), out = {};
      for (const how of ['nobody', 'data-companions-surface', 'an opening spot', 'a search field']) {
        const link = T.control('link', { left: '100px', top: '200px', width: '400px', height: '200px' });
        if (how === 'data-companions-surface') link.setAttribute(how, '');
        document.body.replaceChildren(link);
        let id = '';
        const busy = async () => { await T.run(1500, () => { world.snapshot(); }); return world.snapshot().busy.length; };
        const world = createPageWorld({ resting: () => [{ l: 200, r: 256, t: 180, b: 230, id: id + ':top', kind: how === 'a search field' ? 'pill' : 'edge' }] });
        id = world.idOf(link);
        if (how === 'an opening spot') world.startIds(link);
        out[how] = await busy();
        if (how === 'data-companions-surface') { link.removeAttribute(how); out['the attribute taken away again'] = await busy(); }
        world.destroy();
      }
      return out;
    });
    const { nobody, 'the attribute taken away again': again, ...others } = found;
    say(again > 0, 'chosen: data-companions-surface counts as long as it is there', `${again} points`);
    say(nobody > 0 && Object.values(others).every(n => !n), 'chosen: over a control only where the author wants one, and in a search field', JSON.stringify(found));
  } finally { await page.close(); }
}

async function appears() {
  const page = await open();
  try {
    await page.eval(() => { for (let i = 0; i < 12; i++) document.body.append(window.__time.el('h2', { width: '500px' }, 'Part ' + i), window.__time.el('p', { width: '500px' }, 'Some words that make a line.'));
      document.body.append(window.__time.many(6000, () => window.__time.el('div', { visibility: 'hidden', height: 0 }))); });
    await page.eval(START, {});
    const r = await page.eval(async () => {
      const T = window.__time, times = [], clicks = [], who = [];
      let far = 0;
      for (let round = 0; round < 8; round++) {
        // One that has been where it is for a second.
        const since = new Map(); let one = null;
        await T.run(60000, () => {
          for (const q of Companions.regions()) { const key = Math.round(q.x + q.width / 2) + '|' + Math.round(q.y + q.height), s = since.get(q.id); if (s?.key !== key) since.set(q.id, { key, t: T.now }); else if (T.now - s.t > 1000 && !q.asleep) { one = q; return true; } }
          return false;
        });
        if (!one) break;
        const e = T.control('button', { position: 'fixed', left: one.x + 'px', top: one.y + 'px', width: one.width + 'px', height: one.height - 14 + 'px' }), t0 = T.now;
        document.body.append(e);
        let last = one, its = 0, before = t0;                // how long a click on it, over the button, went to the companion
        const middle = q => [q.x + q.width / 2, q.y + q.height];
        await T.run(8000, () => {
          const q = Companions.regions().find(q => q.id === one.id);
          if (!q) return true;
          const [x, y] = middle(q), [u, v] = middle(last); last = q;
          const b = e.getBoundingClientRect(), h = q.x + q.width / 2, k = q.y + q.height / 2;
          if (h > b.left && h < b.right && k > b.top && k < b.bottom && document.elementFromPoint(h, k) !== e) its += T.now - before;
          before = T.now;
          far = Math.max(far, Math.hypot(x - u, y - v));
          return Math.hypot(x - middle(one)[0], y - middle(one)[1]) > 12;
        });
        times.push(Math.round(T.now - t0)); clicks.push(Math.round(its)); who.push(one.id); e.remove();
        await T.run(3000);
      }
      return { times, clicks, who, far: Math.round(far) };
    });
    // (It gives its clicks up while it is there, and has them while it walks off over the button: so this is how long it had them, not
    // when it had them last. Most go at once; some ways away take a run-up of two or three seconds on the spot, and one in bed gets up first.)
    say(r.times.length === 8 && Math.max(...r.clicks) < 1900 && Math.max(...r.clicks) > 0, 'appears: a button that appears under one that rests lacks its clicks for less than 1.9 s', `it lacked them for ${r.clicks.map((ms, i) => `${ms} (${r.who[i]})`).join(', ')} ms`);
    say(r.times.length === 8 && r.times.filter(t => t < 1900).length >= 6, 'appears: and nearly all have gone by then', `after ${r.times.join(', ')} ms`);
    // (A hop up to a high place begins with 40 px in a frame of 33 ms and gets slower from there.)
    say(r.far < 60, 'appears: it goes on its way, without a jump', `${r.far} px in one frame at most`);
    say(!page.errors().length, 'appears: no error', page.errors().join('; '));
  } finally { await page.close(); }
}

// ---------- clicks: a page with one wide card and some companions, and what a click on one of them goes to ----------
async function clicks(options, check) {
  const page = await open();
  try {
    await page.eval(() => {
      const T = window.__time;
      document.body.append(T.el('div', { margin: '400px 0 0 150px', width: '900px', height: '300px', background: '#ddd', border: '1px solid #333' }));
      // (The walk over the page ends before the button that comes: it doesn't take their place away from under them.)
      document.body.append(T.many(6000, () => T.el('div', { visibility: 'hidden', height: 0 })));
    });
    await page.eval(START, options);
    await page.eval(() => {
      const T = window.__time;
      T.got = [];
      Companions.on('click', e => T.got.push(e.id));
      // A button under one of them, down to its feet: not over what it stands on (its place would be gone, and it would fall).
      T.under = (id, wide = 0, high = 12) => {
        const r = Companions.regions().find(q => q.id === id), top = r.y - high, e = T.control('button', { position: 'fixed', left: r.x - wide + 'px', top: top + 'px', width: r.width + 2 * wide + 'px', height: T.me(id).y - 2 - top + 'px' });
        e.addEventListener('click', () => T.got.push('button')); document.body.append(e);
        return e;
      };
      // A point on its body, high enough to be over the button, and what is on top there.
      T.at = id => { const r = Companions.regions().find(q => q.id === id); for (let y = Math.min(T.me(id).y - 6, r.y + r.height - 5); y > r.y; y -= 2) for (let d = 0; d < r.width / 2; d += 2) for (const x of [r.x + r.width / 2 - d, r.x + r.width / 2 + d]) if (T.body(id, x, y)) return [x, y]; return null; };
      T.top = ([x, y]) => document.elementFromPoint(x, y)?.localName;
      T.rests = id => T.run(60000, () => { const me = T.me(id); return me?.anchor && !me.moving && Companions.regions().some(r => r.id === id && r.free); });
    });
    // What a click on it goes to: its id, 'button', or nothing.
    const click = async id => { const at = await page.eval(id => { window.__time.got = []; return window.__time.at(id); }, id); if (!at) return 'nobody there'; await page.click(...at); return page.eval(() => window.__time.got.join()); };
    await check(page, click);
    say(!page.errors().length, 'no error', page.errors().join('; '));
  } finally { await page.close(); }
}

// It is over a button and can't leave: the button gets the clicks, all the time, and it goes on with what it does.
async function through() {
  await clicks({ companions: ['clawd'] }, async (page, click) => {
    for (const how of ['asleep', 'on hold']) {
      const there = await page.eval(async how => {
        const T = window.__time, is = () => { const r = Companions.regions()[0]; return !!r && (how === 'asleep' ? r.asleep : r.onHold); };
        await T.rests('clawd');
        T.show = how === 'asleep' ? Companions.showMe('clawd', 'nap') : null;
        if (how === 'on hold') Companions.hold('clawd');
        const there = await T.run(20000, is);
        await T.run(500);
        window.__is = is; window.__button = T.under('clawd');
        return there;
      }, how);
      const soon = await page.eval(() => window.__time.run(1500, () => window.__time.top(window.__time.at('clawd')) === 'button'));
      const got = await click('clawd'), [stays, back] = await page.eval(async () => {
        const T = window.__time, stays = window.__is();
        window.__button.remove();
        return [stays, await T.run(1000, () => T.top(T.at('clawd')) === 'companions-overlay')];
      });
      say(there && soon && got === 'button' && stays, `through: ${how} over a button: the button gets the click, and it goes on`, JSON.stringify({ there, soon, got, stays }));
      const again = await click('clawd');
      say(back && again === 'clawd', `through: ${how}: with the button gone it takes clicks again`, `${back}, ${again}`);
      await page.eval(() => { Companions.hold('clawd', false); return window.__time.run(20000, () => !Companions.regions()[0]?.asleep); });
    }
    // In the visitor's hand it stays there, over a button too, and is let go where they let it go.
    const from = await page.eval(async () => { const T = window.__time; await T.rests('clawd'); return T.at('clawd'); });
    await page.mouse('mousePressed', ...from);
    await page.mouse('mouseMoved', 700, 300);
    const held = await page.eval(async () => { const T = window.__time; await T.run(300); T.got = []; window.__button = T.under('clawd', 60, 60); await T.run(2000); return T.me('clawd').held; });
    await page.mouse('mouseMoved', 760, 330);
    const moved = await page.eval(async () => { const T = window.__time; await T.run(100); return T.me('clawd').held && Math.round(T.me('clawd').x); });
    await page.mouse('mouseReleased', 760, 330);
    const after = await page.eval(async () => { const T = window.__time; await T.run(100); return { held: T.me('clawd').held, got: T.got.join() }; });
    say(held && moved === 760 && !after.held && !after.got, 'through: in the visitor\'s hand over a button: the drag goes on to its end', JSON.stringify({ held, moved, after }));
  });
  await clicks({ companions: ['clawd', 'chrome'] }, async (page, click) => {
    // A button over the whole place of a duel. (Some duels are over in a few seconds, and one can end just before the click:
    // then another one.)
    const duel = round => page.eval(async round => {
      const T = window.__time, { duelOn } = await import('/engine/duel.js');
      window.__button?.remove();
      await T.rests('clawd'); await T.rests('chrome');
      window.__duel = () => !!duelOn();
      for (; ; round++) {
        const show = Companions.showMe('clawd', 'fight.duel', { with: 'chrome' }), out = { round, frames: 0, button: 0, longest: 0 }, since = {};
        out.begun = await T.run(60000, () => !!duelOn() && ['clawd', 'chrome'].every(id => T.me(id).anchor && T.at(id)));
        window.__button = T.under('clawd', 2000, 400);
        await T.run(1200);
        const cut = await T.run(3000, () => {
          for (const id of ['clawd', 'chrome']) { const at = Companions.regions().some(r => r.id === id) && T.at(id); if (at && T.controlAt(...at)) { out.frames++; if (T.top(at) === 'button') { out.button++; delete since[id]; } else out.longest = Math.max(out.longest, T.now - (since[id] ??= T.now)); } else delete since[id]; }
          return !duelOn();
        });
        const over = !cut && await T.run(1000, () => { const at = Companions.regions().some(r => r.id === 'clawd') && T.at('clawd'); return !!at && !!T.controlAt(...at); });
        if ((over && duelOn()) || round === 6) return out;
        window.__button.remove();
        let done = false; show.finally(() => { done = true; }); await T.run(60000, () => done);
        await T.rests('clawd'); await T.rests('chrome');
      }
    }, round);
    let r, got, on = false;
    for (let round = 1; !on && round <= 6; round = r.round + 1) { r = await duel(round); got = await click('clawd'); on = await page.eval(() => window.__duel()); }
    say(r.begun && r.frames > 30 && r.button / r.frames > 0.8 && r.longest < 700 && got === 'button' && on, 'through: in a duel over a button: the button gets the clicks', JSON.stringify({ ...r, got, on }));
  });
  // Where the page's author wants one it takes the clicks, over a control too.
  const link = `document.body.prepend(Object.assign(window.__time.set(window.__time.el('a', { display: 'block', margin: '150px 0 0 100px', width: '300px', height: '60px', background: '#ddd' }, 'A link'), { href: '#x' }), { id: 'spot' }))`;
  const page = await open();
  try {
    await page.eval(`() => { ${link}; }`);
    await page.eval(START, { companions: ['clawd'], spots: { clawd: { on: '#spot', rest: 'sit' } }, activity: 'calm' });
    const top = await page.eval(async () => { const T = window.__time; Companions.hold('clawd'); await T.run(3000); const { x, y, width, height } = Companions.regions()[0]; return document.elementFromPoint(x + width / 2, y + height / 2)?.localName; });
    say(top === 'companions-overlay', 'through: where the page wants it, it takes the clicks', top);
  } finally { await page.close(); }
}

// Paused by the page, and in a tab that isn't shown: nobody takes a click. On return whoever is over a button that came
// meanwhile gives it the clicks at once.
async function paused() {
  await clicks({ companions: ['clawd'] }, async (page, click) => {
    for (const how of ['paused', 'hidden']) {
      await page.eval(async how => {
        const T = window.__time, hide = on => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
        await T.rests('clawd'); Companions.hold('clawd'); await T.run(200);
        window.__spot = T.at('clawd'); window.__before = T.top(window.__spot);
        window.__go = on => (how === 'paused' ? (on ? Companions.pause() : Companions.resume()) : hide(on));
        window.__go(true);
        window.__button = T.under('clawd');
      }, how);
      const before = await page.eval(() => window.__before), got = await click('clawd');
      say(before === 'companions-overlay' && got === 'button', `paused: ${how}: the page gets the click`, `${before}, ${got}`);
      const after = await page.eval(async () => { const T = window.__time; await T.run(3000); window.__go(false); const from = T.now; let last = from; await T.run(1500, () => { if (T.top(window.__spot) !== 'button') last = T.now; }); return last - from; });
      say(after < 350, `paused: ${how}: on return the button has its clicks within 0.35 s`, `${after} ms`);
      const back = await page.eval(async () => { window.__button.remove(); return window.__time.run(1000, () => window.__time.top(window.__spot) === 'companions-overlay'); });
      say(back && await click('clawd') === 'clawd', `paused: ${how}: afterwards it takes clicks again`);
      await page.eval(() => { Companions.hold('clawd', false); });
    }
  });
}

async function nowhere() {
  const page = await open();
  try {
    await page.eval(() => { for (let i = 0; i < 12; i++) document.body.append(window.__time.el('h2', {}, 'Part ' + i)); });
    await page.eval(START, {});
    const r = await page.eval(async () => {
      const T = window.__time, all = T.control('link', { position: 'fixed', inset: 0, width: 'auto', height: 'auto' }), look = T.watch(), bad = [];
      await T.run(3000);
      document.body.append(all);
      const gone = await T.run(60000, () => { bad.push(...look(1500)); return !Companions.regions().length; }), after = T.now;
      let seen = 0;
      await T.run(15000, () => { if (Companions.regions().length) seen++; });
      all.remove();
      const back = await T.run(20000, () => Companions.regions().length === 5);
      return { bad, gone, seen, back };
    });
    say(r.gone && !r.bad.length, 'nowhere: on a page that is one link nobody stays, and they go out of sight', r.bad.slice(0, 3).join('; '));
    say(!r.seen, 'nowhere: and stay out of sight', `${r.seen} frames with somebody`);
    say(r.back, 'nowhere: all are back once the link is gone');
    say(!page.errors().length, 'nowhere: no error', page.errors().join('; '));
  } finally { await page.close(); }
}

// Nothing on the page changes, so nobody has a reason to go or to change how it rests: whoever comes to rest on top of a control
// stays for a while, wherever its edge lies between two pixels, and gets up once at most where only its legs were over it: as
// long as that is known under an edge, one only stands on it. (Getting up for something of its own doesn't count.)
async function stay() {
  const ON = async ({ page, options, ms }) => {
    const T = window.__time, D = document;
    Object.assign(D.body.style, { font: '17px/1.6 Arial', width: '940px', margin: '60px auto' });
    const words = () => T.el('p', { margin: '0 0 90px' }, 'Some words that are here to be read. '.repeat(5));
    if (page === 'buttons') for (let i = 0; i < 3; i++) D.body.append(words(), T.el('button', { display: 'block', width: '700px', height: '90px', margin: '20px 0' }, 'Buy'));
    else {
      const card = T.el('div', { marginTop: '400px', height: '420px', boxSizing: 'border-box', padding: '24px', cursor: 'pointer', background: '#ddd' }, T.el('p', {}, 'Some words'));
      card.addEventListener('click', () => {}); D.body.append(card);
    }
    const { default: C } = await import('/web/embed.js'), { cast } = await import('/engine/companion.js'), { baseOf } = await import('/engine/travel.js'), { busyIn } = await import('/engine/world.js');
    window.Companions = C;
    let ready = false; C.start({ gatherings: 'never', storage: 'stay', ...options }).then(() => { ready = true; });
    await T.run(20000, () => ready);
    const tops = [...D.querySelectorAll('button')].map(b => b.getBoundingClientRect().top), on = new Map(), sat = new Map(), out = { tops, stays: [], sits: [], gone: 0 };
    const spell = (since, me, is, list) => {
      if (is && !since.has(me)) since.set(me, T.now);
      if (!is && since.has(me)) { list.push((T.now - since.get(me)) / 1000); since.delete(me); }
    };
    const seen = new Map();
    await T.run(ms, () => {
      for (const me of cast) {
        const base = me.anchor && !me.moving && baseOf(me.anchor), y = base && base.geom()?.y;
        spell(on, me, tops.includes(y), out.stays);
        // A sit that ends with it standing where it sat, over something known under its legs.
        const sits = !!base && base.kind === 'edge' && ['sit', 'lounge'].includes(me.anchor.rest), was = sat.get(me);
        if (sits && !was) sat.set(me, { x: me.x, t: T.now });
        if (!sits && was) {
          if (base && Math.abs(me.x - was.x) < 2 && busyIn({ l: me.x - 14 * me.s, r: me.x + 14 * me.s, t: Math.floor(me.y), b: me.y + 6 * me.s })) out.sits.push((T.now - was.t) / 1000);
          sat.delete(me);
        }
        if (seen.get(me) && !me.alpha && !me.dest) out.gone++;   // (on its way through a wormhole nobody sees it either)
        seen.set(me, me.alpha > 0);
      }
    });
    for (const [me, since] of on) out.stays.push((T.now - since) / 1000);
    return out;
  };
  let page = await open();
  try {
    const r = await page.eval(ON, { page: 'buttons', options: { companions: ['clawd', 'chrome', 'bit'], activity: 'normal' }, ms: 150000 }), short = r.stays.filter(s => s < 1.5);
    say(r.stays.length > 2 && short.length <= 1, 'stay: on top of a button between two pixels they stay', `tops ${r.tops}; ${r.stays.map(s => s.toFixed(1)).join(' ')} s`);
    say(!page.errors().length, 'stay: no error', page.errors().join('; '));
  } finally { await page.close(); }
  for (const who of ['clawd', 'terminal', 'android']) {
    page = await open();
    try {
      const r = await page.eval(ON, { page: 'card', options: { companions: [who], activity: 'lively' }, ms: 100000 });
      say(r.sits.length <= 1 && !r.gone, `stay: ${who} gets up once at most on a card whose edge is a control`, `sat ${r.sits.map(s => s.toFixed(1)).join(' ')} s, out of sight ${r.gone} times`);
    } finally { await page.close(); }
  }
}

const parts = { kinds, chosen, findings, appears, through, paused, nowhere, stay, chance: async () => { for (let n = PAGE ? Number(PAGE) : 1; n <= (PAGE ? Number(PAGE) : PAGES); n++) await chance(n); } };
try { for (const name of ONLY) await parts[name](); }
catch (e) { failed++; console.error(e); }
await close(); closeServer();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
