// The page for trying out how somebody makes a hat (maker/editor/hat-editor.js): they draw one while a companion has it on, see it on
// five others, and at the end everybody walks along the lower edge of the page. What was made stays in this browser's storage. In the
// address:
//   ?theme=dark&color=mint     how it looks
import { hatHeight, OUTFITS } from '../engine/outfits.js';
import { newMadeId, numbered } from '../engine/made-name.js';
import { applyPlan } from '../engine/plans.js';
import { createHatEditor } from '../maker/editor/hat-editor.js';
import { drawWith, putIn, scaleFor } from '../maker/editor/hat-pictures.js';
import { h, textsWith } from '../maker/editor/kit.js';
import { EDITOR_CSS } from '../maker/editor/styles.js';
import { build } from '../maker/plans/free.js';
import { build as buildPlayer } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/index.js';
import { hatName } from '../ui/content.js';
import { wear, LOOK_CSS } from '../ui/menu/css/look.js';
import { COLORS, FLAT } from '../ui/menu/sample.js';
import { t as say } from '../ui/strings.js';
import { addStyles } from '../ui/styles.js';
import { createLive } from './hat-live.js';

const KEPT = 'companions.preview.hats', wants = new URLSearchParams(location.search), place = document.getElementById('place'), t = textsWith();
wear(place, { theme: wants.get('theme') ?? 'system', color: wants.get('color') ?? 'sky', density: 'comfortable' });
addStyles(document.body, `${LOOK_CSS}\n${EDITOR_CSS}
.hat-side { flex: none; display: flex; flex-direction: column; gap: 12px; }
.hat-box { position: relative; height: 46cqh; overflow: hidden; clip-path: var(--steps); background: linear-gradient(var(--floor) 0 0) 0 100% / 100% var(--floor-high) no-repeat, var(--clouds), var(--stage); }
.hat-box canvas { position: absolute; inset: 0 auto auto 0; }
.hat-others { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.companion-editor .hat-who { min-width: 0; display: grid; justify-items: center; align-content: end; padding: 6px 0 4px; overflow: hidden; --fill: var(--plate); clip-path: var(--steps); background: var(--fill); }
.companion-editor button.hat-who:hover { --fill: var(--plate-hover); }
.hat-who canvas, .hat-tile canvas { display: block; image-rendering: pixelated; }
.ed-beside:has(.ed-chooser) .hat-others { display: none; }
@container editor (max-width: 699px) { .hat-side { order: 1; } .hat-box { height: 200px; } }
.hat-end { --ctl: var(--control-high); height: 100%; overflow: auto; background: var(--sheet); }
.hat-end .hat-all { width: min(760px, 100% - 32px); margin: 20px auto 170px; display: grid; gap: 22px; }
.hat-end h2 { font-size: var(--text-head); font-weight: var(--bold); margin-bottom: 6px; }
.hat-end .hat-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 12px 8px; align-items: start; }
.hat-end .ed-pose { min-height: 116px; padding: 8px 6px 7px; align-content: end; --fill: var(--field); }
.hat-end .ed-pose[aria-pressed="true"] { --frame: var(--ring); --under: var(--frame); color: var(--ink); }
.hat-end .hat-mine { display: grid; gap: 4px; }
.hat-end .hat-does { display: flex; gap: 4px; }
.hat-end .hat-does .btn { flex: 1; justify-content: center; padding: 0 8px; }
.hat-end .hat-again { justify-self: start; }
.hat-end > canvas { position: fixed; inset: 0 auto auto 0; z-index: 2; pointer-events: none; }`);

// ---------- who is there ----------
const get = async path => (await fetch(path)).json(), ours = async id => applyPlan(await get(`../companions/${id}/design.json`));
const made = (id, name, built) => ({ ...applyPlan(built.design), id, name });
function player() {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  FLAT.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') data.set([1, 3, 5].map(i => parseInt(COLORS[ch].slice(i, i + 2), 16)).concat(255), (r * 64 + c) * 4); }));
  return buildPlayer(readSkin(normalize({ width: 64, height: 64, data })));
}
// (Clawd, a narrow head, a wide one, one with ears, a player skin and one that somebody made.)
const people = new Map((await Promise.all([ours('clawd'), ours('clippy'), ours('cassette'), ours('fox'), made('my-000000000001', 'Robin', player()),
  get('../tools/maker/jellyfish.json').then(source => made('my-000000000002', 'Jelly', build(source)))])).map(design => [design.id, design]));

// ---------- what is kept ----------
// who: the large one. hats: the ones made, each with isForAll and `on`, who it's for when it isn't for all. worn: id of a companion -> the key of its hat.
// draft: { id, isForAll, draft } of the one that is being made.
const EMPTY = { who: 'clawd', hats: [], worn: {}, draft: null };
let kept = { ...EMPTY };
try { kept = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEPT)) }; } catch { /* none, or no storage */ }
function keep(next) {
  kept = { ...kept, ...next };
  try { localStorage.setItem(KEPT, JSON.stringify(kept)); return true; } catch { return false; }
}
const hatOn = id => { const key = kept.worn[id] ?? 'none'; return Object.hasOwn(OUTFITS.head, key) ? key : 'none'; };
// "Cap", then "Cap 2".
function another(name) {
  const base = name.replace(/ \d+$/, '');
  for (let n = 2; ; n++) if (!kept.hats.some(one => one.name === numbered(base, n))) return numbered(base, n);
}
function keepHat({ hat, isForAll }) {
  const at = kept.hats.findIndex(one => one.id === hat.id), one = { ...hat, isForAll, on: kept.who };
  putIn(one);
  keep({ hats: at < 0 ? [...kept.hats, one] : kept.hats.with(at, one), draft: null });
}

const canvas = h('canvas', { 'aria-hidden': 'true' }), live = createLive(canvas);
let editor = null;

// ---------- making one ----------
function openEditor({ hat = null, id = hat?.id ?? newMadeId(), isForAll = hat?.isForAll ?? true, draft = null } = {}) {
  place.replaceChildren();
  const box = h('div', { class: 'hat-box' }, canvas), others = h('div', { class: 'hat-others' });
  let worn = hat;
  function show() {
    // (The five others, and the large one from its other side.)
    const list = [...[...people.values()].filter(one => one.id !== kept.who), people.get(kept.who)], size = { wide: Math.floor((others.clientWidth - 12) / 3), high: 90, scale: 3 };
    if (others.dataset.who !== kept.who) {
      others.dataset.who = kept.who;
      others.replaceChildren(...list.map(one => (one.id === kept.who ? h('div', { class: 'hat-who' }, h('canvas', { 'aria-hidden': 'true' }))
        : h('button', { type: 'button', class: 'hat-who', 'data-who': one.id, title: one.name, 'aria-label': one.name, onclick: () => dress(one.id) }, h('canvas', { 'aria-hidden': 'true' })))));
    }
    list.forEach((one, i) => drawWith(others.children[i].firstChild, one, worn, { ...size, isTurned: one.id === kept.who }));
  }
  function dress(who) {
    keep({ who });
    editor.dress(people.get(who));
    live.one(people.get(who));
    show();
  }
  editor = createHatEditor(place, { design: people.get(kept.who), hat, draft, id, isForAll,
    preview(parent) { parent.append(h('div', { class: 'hat-side' }, box, others)); return { wear(next) { worn = next; live.wear(next); show(); } }; },
    onChange: ({ isForAll: all, draft: about }) => Promise.resolve(about.start ? keep({ draft: { id, isForAll: all, draft: about } }) : null),
    onDone(made) { keepHat(made); keep({ worn: { ...kept.worn, [kept.who]: made.hat.id } }); openEnd(); },
    onBack: kept.hats.length ? () => { const made = editor.now(); if (made.hat) keepHat(made); openEnd(); } : null });
  live.wear(worn);
  live.one(people.get(kept.who));
  show();
}

// ---------- everybody ----------
function openEnd() {
  editor?.destroy(); editor = null;
  const list = h('div', { class: 'hat-all' }), el = h('div', { class: 'companion-editor hat-end' }, list, canvas);
  place.replaceChildren(el);
  const picture = (design, key, name, more) => {
    const one = h('canvas', { 'aria-hidden': 'true' }), size = { wide: 84, high: 78 };
    drawWith(one, design, key, { ...size, scale: scaleFor(design, { ...size, hat: Math.max(6, hatHeight(key)), most: 3 }) });
    return h('button', { type: 'button', class: 'ed-pose hat-tile', title: name, ...more }, one, h('b', {}, name));
  };
  function show() {
    const focus = document.activeElement?.dataset?.focus, design = people.get(kept.who), on = hatOn(kept.who), mine = kept.hats.filter(one => one.isForAll || one.on === kept.who);
    const puts = key => () => { const next = key === hatOn(kept.who) ? 'none' : key; keep({ worn: { ...kept.worn, [kept.who]: next } }); live.puts(kept.who, next); show(); };
    const hat = (key, name) => picture(design, key, name, { 'data-focus': `hat:${key}`, 'aria-pressed': String(on === key), onclick: puts(key) });
    // (Nobody wears a copy until somebody says so.)
    const does = one => h('div', { class: 'hat-does' }, h('button', { type: 'button', class: 'btn', 'data-focus': `change:${one.id}`, onclick: () => openEditor({ hat: one }) }, t('own.change')),
      h('button', { type: 'button', class: 'btn', 'data-focus': `copy:${one.id}`, onclick() { const copy = { ...one, id: newMadeId(), name: another(one.name) }; putIn(copy); keep({ hats: [...kept.hats, copy] }); show(); } }, t('copy')));
    list.replaceChildren(
      h('div', { class: 'hat-row' }, [...people.values()].map(one => picture(one, hatOn(one.id), one.name, { 'data-focus': `who:${one.id}`, 'aria-pressed': String(one.id === kept.who), onclick() { keep({ who: one.id }); show(); } }))),
      h('section', {}, h('h2', {}, say('looks.yours')), h('div', { class: 'hat-row' }, mine.map(one => h('div', { class: 'hat-mine' }, hat(one.id, one.name), does(one))), h('button', { type: 'button', class: 'btn', 'data-focus': 'new', style: { alignSelf: 'center' }, onclick: () => openEditor() }, say('frame.newOnes')))),
      h('section', {}, h('div', { class: 'hat-row' }, ['none', 'tophat', 'crown', 'party', 'nightcap', 'fedora'].map(key => hat(key, hatName(key))))),
      h('button', { type: 'button', class: 'btn quiet hat-again', 'data-focus': 'over', onclick() { localStorage.removeItem(KEPT); kept = { ...EMPTY }; openEditor(); } }, 'Start over'));
    if (focus) [...list.querySelectorAll('[data-focus]')].find(one => one.dataset.focus === focus)?.focus({ preventScroll: true });
  }
  show();
  live.all(new Map([...people.values()].map(one => [one, hatOn(one.id)])));
}

for (const hat of kept.hats) putIn(hat);
if (kept.draft) openEditor(kept.draft.draft ? { ...kept.draft, hat: null } : {}); else if (kept.hats.length) openEnd(); else openEditor();
Object.assign(window, { ready: true, live });
