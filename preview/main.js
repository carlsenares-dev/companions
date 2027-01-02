// The fake desktop host: windows, writing/chat, keyboard shortcut and preview tools.
import { env, clamp, frame } from '../engine/core.js';
import { cast } from '../engine/companion.js';
import { discoverLedges } from '../engine/world.js';
import * as acts from '../engine/acts.js';
import * as together from '../engine/together.js';
import * as fights from '../engine/fights.js';
import { loadEveryone } from '../engine/designs.js';
import { order, screenMode } from '../engine/modes.js';
import { createRuntime } from '../runtime/index.js';
import { firstFiles, restoreCast } from '../runtime/first-files.js';
import { createBrowserInput } from '../runtime/input.js';
import { createStorage } from '../runtime/storage.js';
import { isMadeId, isOtherKind } from '../engine/made-file.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createAnimations } from '../maker/own-animations.js';
import { createBlocks } from '../maker/own-blocks.js';
import { createColors } from '../maker/own-colors.js';
import { createHats } from '../maker/own-hats.js';
import { createObjects } from '../maker/own-objects.js';
import { createScenes } from '../maker/own-scenes.js';
import { createSkins } from '../maker/own-skins.js';
import { copyOf } from '../maker/copy.js';
import { createEditor } from '../maker/editor/editor.js';
import { createHatEditor } from '../maker/editor/hat-editor.js';
import { createPlayEditor } from '../maker/editor/play-editor.js';
import { createSkinEditor } from '../maker/editor/skin-editor.js';
import { canCopy } from '../maker/editor/from-companion.js';
import { build } from '../maker/plans/free.js';
import { createScene } from '../maker/scene-link.js';
import { checkDesign } from '../maker/stage-check.js';
import { takeDrops } from '../ui/files.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { createOwnMoves } from '../ui/menu/own-moves.js';
import { chooseColor } from '../maker/editor/chooser.js';
import { createBlocksMenu } from '../ui/blocks-menu.js';
import { createColorsMenu } from '../ui/colors-menu.js';
import { createHatsMenu } from '../ui/hats-menu.js';
import { createSkinsMenu } from '../ui/skins-menu.js';
import { t } from '../ui/strings.js';
import { createKept } from './kept.js';
import { tellsFlashing } from './less-flashing.js';
import { previewModes } from './modes.js';
import { menuHost } from './menu-host.js';
import { createPreviewWorld } from './world.js';
import { createWriting } from './writing.js';

// A player skin's file can be dropped anywhere on the page. One that comes before the menu is there waits for it; the
// browser would open it in place of the page. (So this comes first, before anything is waited for.)
const early = [], endEarly = takeDrops(document.documentElement, { over() {}, take: files => early.push(...files) });
const $ = id => document.getElementById(id);
const hostEvents = new AbortController();
const on = (node, type, handler, options = {}) => node.addEventListener(type, handler, { ...options, signal: hostEvents.signal });
const scene = $('scene'), canvas = $('stage'), chatbar = $('chatbar'), chatInput = $('chatInput');
const windows = [...scene.querySelectorAll('.window')];
let zTop = 10, chatOpen = false;
const raise = () => ++zTop;
const world = createPreviewWorld(scene);
world.writing = createWriting($('writer'), $('reply'), raise, world.relEl);
let local;
try { local = localStorage; } catch { /* storage is optional */ }
$('unkept').hidden = !!local;
const store = tellsFlashing(createStorage(local), window);
const kept = createKept({ storage: local, page: window, locks: local && navigator.locks, setOnScreen: (id, visible) => runtime.setOnScreen(id, visible) });
// (Without a list the menu says so: runtime/made.js asks for it too.)
const { files } = await kept.list().catch(error => { console.error(error); return { files: [] }; });
function savedOnScreen() {
  try {
    const ids = JSON.parse(store.get('onScreen', 'null'));
    if (Array.isArray(ids)) {
      const here = ids.filter(id => !isMadeId(id) || files.some(file => file.id === id && !isOtherKind(file.text)));
      if (here.length || !ids.length) return here;
    }
  } catch { /* defaults */ }
  return ['clawd', ...['chrome', 'terminal', 'explorer'].filter(id => store.get('friend.' + id, '1') === '1')];
}
const params = new URLSearchParams(location.search), timer = params.has('timer');
// The language: the browser's ('auto'), or ?lang=<code> to try one (for this visit, not saved).
// Tables are i18n/<code>.json; a missing one is English.
const languages = {
  preferred: () => navigator.languages,
  async load(code) {
    const res = await fetch(new URL(`../i18n/${encodeURIComponent(code)}.json`, import.meta.url));
    return res.ok ? res.json() : null;
  },
};
const starting = savedOnScreen(), first = firstFiles(starting, files, store);
const pickedModes = previewModes(params.get('mode'), store, globalThis, { changeable: params.has('changeable') });
const runtime = await createRuntime({ canvas, designs: await loadEveryone(), world,
  input: createBrowserInput({ target: scene }), storage: store, languages,
  weather: () => import('../engine/weather/index.js'),
  clock: timer ? { requestFrame: cb => setTimeout(cb, 16), cancelFrame: clearTimeout } : undefined,
  options: { ...pickedModes?.options, snowByMode: true, companions: starting, waiting: first.keys(), size: 5, topCompanion: 'clawd', language: params.get('lang') ?? undefined,
    initialSpots: { clawd: { surfaceId: 'browser:box0', at: 0.78, rest: 'sit' } } },
});
const { all, state, clocks, props } = runtime.inspect, clawd = all.clawd;
const { run, runPair, runGroup, startParty, startDuel, turnEvil } = runtime.commands;

const modes = pickedModes?.bind(runtime, on);
if (modes) {
  const box = document.createElement('label'), select = document.createElement('select'), next = document.createElement('small');
  box.id = 'mode';
  box.append('Mode ', select, next);
  for (const mode of order) select.add(new Option(mode[0].toUpperCase() + mode.slice(1), mode));
  document.querySelector('.tools').prepend(box);
  const names = { party: 'Party', duel: 'Duel', ball: 'Basketball', evil: 'Evil spell', bug: 'Bug', own: 'Own move' };
  function update() {
    select.value = runtime.inspect.mode;
    const opening = screenMode.events.opening;
    const left = t => t.interval - t.elapsed;
    const timer = clocks.filter(t => t.possible).sort((a, b) => left(a) - left(b))[0];
    const kind = opening?.due.values().next().value ?? timer?.kind;
    const s = opening || !timer ? 0 : Math.ceil(left(timer) / 1000);
    const when = s <= 0 ? 'due now' : 'in ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    const text = kind ? names[kind] + ' ' + when : 'No event due';
    if (next.textContent !== text) next.textContent = text;
  }
  on(select, 'change', () => modes.set(select.value));
  runtime.on('mode', update);
  runtime.on('frame', update);
  update();
}
const setOnScreen = (me, on) => runtime.setOnScreen(me.design.id, on);
const restored = restoreCast(runtime, kept, first);
// Clawd starts on the search bar.
const lookAround = () => { if (cast.includes(clawd)) run(clawd, g => acts.lookAround(g)); };
if (!first.has('clawd')) lookAround();
runtime.start();
await restored;
if (first.has('clawd')) lookAround();
// ---------- chat bar (Clawd) ----------
function placeChatbar() {
  const w = chatbar.offsetWidth || 300, top = clawd.bbox ? clawd.bbox.t : clawd.y - 40;
  chatbar.style.left = clamp(clawd.x - w / 2, 8, env.W - w - 8) + 'px';
  chatbar.style.top = clamp(top - 52, 8, env.H - 52) + 'px';
}
function openChat() {
  chatOpen = true; runtime.commands.setBusy('clawd', true);
  setOnScreen(clawd, true);
  run(clawd, async g => { await acts.comeOut(g); clawd.pose.eyes = 'up'; await acts.wave(g); clawd.pose.eyes = 'up'; });
  chatInput.value = '';
  chatbar.classList.add('open');
  placeChatbar();
  chatInput.focus();
}
function closeChat() { chatOpen = false; runtime.commands.setBusy('clawd', false); chatbar.classList.remove('open'); }
on(chatInput, 'keydown', e => {
  if (e.key === 'Escape') { closeChat(); run(clawd, async () => {}); }
  if (e.key === 'Enter') {
    const text = chatInput.value.trim();
    closeChat();
    run(clawd, text ? g => acts.answer(text, g) : async () => {});
  }
});
on(document, 'keydown', e => {
  if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); chatOpen ? closeChat() : openChat(); }
});


// The menu, with the preview's own row: chatting with Clawd. Show me plays on this page's runtime. From here on it
// takes the files that are dropped. (With ?timer nobody waits for the browser's frames, which the big picture in it lives on: a still one then.)
const making = createMade({ runtime, host: kept }), drafts = createDrafts({ host: kept, made: making });
const own = { runtime, made: making, drafts, host: kept }, skins = createSkins(own), animations = createAnimations(own), hats = createHats(own), blocks = createBlocks(own), colors = createColors(own), scenes = createScenes(own), objects = createObjects(own);
const { remove, removeFile, restore, deleted, restoreDeleted } = drafts, made = { ...making, remove, removeFile, restore, deleted, restoreDeleted };   // (a companion's draft goes and comes back with it)
await made.ready;
on(document, 'visibilitychange', () => { if (document.hidden) drafts.flush(); });
on(window, 'pagehide', () => drafts.flush());
scene.dataset.drop = t('made.dropNow');
const { mountSettings } = await import('../ui/menu.js');   // (not above: that waits for the menu, and a file dropped meanwhile would be lost)
const panel = mountSettings({ root: $('settings'), runtime, modes, made, scene: timer ? null : createScene, drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build, copy: { of: copyOf, offered: canCopy }, skins: { menu: createSkinsMenu, skins, open: createSkinEditor }, animations: { menu: createOwnMoves, animations, open: createPlayEditor }, blocks: { menu: createBlocksMenu, blocks }, colors: { menu: createColorsMenu, colors, open: chooseColor }, hats: { menu: createHatsMenu, hats, open: createHatEditor } }, dropOn: document.documentElement,
  ...menuHost({ runtime, canvas }),
  rows: me => (me === clawd ? [{ group: 'idle', label: t('chatsWithYou'), buttons: [{ label: t('chat'), title: t('chatHint'), run: openChat }] }] : []) });
endEarly();
if (early.length) panel.takeFiles(early);
if (!local) on(window, 'beforeunload', e => {
  panel.finish();
  const goes = drafts.unfinished().length || Object.keys(all).some(made.isMade) || skins.whose().length || animations.whose().length || hats.list().hats.length || colors.list().colors.length || blocks.list().blocks.length || scenes.whose().length || objects.list().objects.length;
  if (goes || panel.unsaved() || drafts.unsent().length) { e.preventDefault(); e.returnValue = true; }
});
const reopen = $('reopen');
// ---------- windows: drag by the title bar; the dots close or shrink them ----------
windows.forEach(win => {
  win.style.zIndex = raise();
  const bar = win.querySelector('.titlebar');
  on(bar, 'pointerdown', e => {
    const dot = e.target.closest('.dot');
    if (dot) {
      if (dot.dataset.do === 'close') win.hidden = true;
      if (dot.dataset.do === 'shrink') win.classList.toggle('small');
      return;
    }
    e.preventDefault();
    const b = scene.getBoundingClientRect(), r = win.getBoundingClientRect();
    const l0 = r.left - b.left, t0 = r.top - b.top, sx = e.clientX, sy = e.clientY;
    win.style.left = l0 + 'px'; win.style.top = t0 + 'px';
    win.style.zIndex = raise();
    bar.setPointerCapture(e.pointerId);
    win.dataset.dragged = '';                                // (world.js tells the companions on it how it goes)
    const move = ev => {
      win.style.left = clamp(l0 + ev.clientX - sx, -r.width + 80, env.W - 80) + 'px';
      win.style.top = clamp(t0 + ev.clientY - sy, 7 * env.MAX_S, env.H - 40) + 'px';
    };
    const up = () => { delete win.dataset.dragged; bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
    on(bar, 'pointermove', move);
    on(bar, 'pointerup', up);
    on(bar, 'pointercancel', up);
  });
});
on(reopen, 'click', () => windows.forEach(w => { w.hidden = false; w.classList.remove('small'); }));
// Switched on, the snow begins with a shower; while it is on, another click begins the next one. (In the menu the snow is on the page Everyone, too.)
const snowChoice = value => runtime.setOptions({ weather: { [runtime.inspect.mode === 'ambient' ? 'calm' : 'kind']: value } });
const snowing = () => runtime.inspect.inForce().kind === 'snow', thaw = $('thaw'), more = $('more-snow'), bottom = $('snow-bottom'), below = () => runtime.inspect.inForce().bottom, overFull = $('snow-over-full'), over = () => runtime.inspect.inForce().overFull;
const offerThaw = () => { thaw.hidden = more.hidden = bottom.hidden = overFull.hidden = !snowing(); bottom.textContent = below() ? 'No snow at the bottom' : 'Snow at the bottom, too'; overFull.textContent = over() ? 'No snow over full-screen windows' : 'Snow over full-screen windows'; };
on($('snow'), 'click', () => { if (snowing()) runtime.commands.startShower(); else snowChoice('snow'); });
on(more, 'click', () => runtime.commands.moreSnow());
on(thaw, 'click', () => snowChoice('off'));
on(bottom, 'click', () => runtime.setOptions({ weather: { bottom: !below() } }));
on(overFull, 'click', () => runtime.setOptions({ weather: { overFull: !over() } }));
runtime.on('change', offerThaw);
runtime.on('mode', offerThaw);
offerThaw();

const pointerCalm = $('pointer-calm');
const ambientPointerOn = () => runtime.getOptions().pointer?.calm === 'on';
function offerPointer() {
  pointerCalm.hidden = !runtime.inspect.mode;
  pointerCalm.setAttribute('aria-pressed', ambientPointerOn());
}
on(pointerCalm, 'click', () => runtime.setOptions({ pointer: { calm: ambientPointerOn() ? 'off' : 'on' } }));
runtime.on('change', offerPointer);
offerPointer();

runtime.on('frame', () => { if (chatOpen) placeChatbar(); });

// A handle for poking at the preview from the console.
window.__companion = { runtime, panel, made, drafts, skins, animations, clawd, all, cast, acts, together, fights, clocks, props, discoverLedges,
  run, runPair, runGroup, startParty, startDuel, turnEvil, setOnScreen, state, showMe: runtime.showMe };
runtime.on('destroy', () => {
  hostEvents.abort(); world.writing.destroy(); drafts.stop();
  chatOpen = false; chatbar.classList.remove('open');
  delete window.__companion;
});
// With ?debug in the address: a magnifier that shows the area around Clawd at 4x.
if (params.has('debug')) {
  const mag = document.createElement('canvas'), Z = 4, MW = 120, MH = 70;
  mag.width = MW * Z; mag.height = MH * Z;
  Object.assign(mag.style, { position: 'fixed', right: '12px', top: '12px', zIndex: 9999, border: '2px solid #d77757', borderRadius: '8px', background: '#000', imageRendering: 'pixelated' });
  document.body.append(mag);
  runtime.on('destroy', () => mag.remove());
  const mctx = mag.getContext('2d');
  mctx.imageSmoothingEnabled = false;
  (function magnify() {
    const dpr = window.devicePixelRatio || 1, b = scene.getBoundingClientRect();
    const cx = clamp(clawd.x - MW / 2, 0, env.W - MW), cy = clamp(clawd.y - MH * 0.65, 0, env.H - MH);
    // The page under the canvas isn't on it, so paint a plain backdrop with the windows' boxes first.
    mctx.fillStyle = '#232a3a'; mctx.fillRect(0, 0, mag.width, mag.height);
    for (const w of windows) {
      if (w.hidden) continue;
      const r = w.getBoundingClientRect();
      mctx.fillStyle = '#f2eee8';
      mctx.fillRect((r.left - b.left - cx) * Z, (r.top - b.top - cy) * Z, r.width * Z, r.height * Z);
      for (const part of w.querySelectorAll('[role=searchbox], [role=toolbar], .titlebar, p, h2')) {
        const q = part.getBoundingClientRect();
        mctx.fillStyle = part.matches('[role=searchbox]') ? '#dcd4c8' : part.matches('.titlebar,[role=toolbar]') ? '#e4ddd2' : '#ece7df';
        mctx.fillRect((q.left - b.left - cx) * Z, (q.top - b.top - cy) * Z, q.width * Z, q.height * Z);
      }
    }
    mctx.drawImage(canvas, cx * dpr, cy * dpr, MW * dpr, MH * dpr, 0, 0, mag.width, mag.height);
    frame(magnify);
  })();
}
