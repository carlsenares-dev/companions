// The page of the fights: who fights, what is to be seen, and it comes.
import { lookFor } from '../engine/skins.js';
import { lazyPicture } from '../ui/portrait.js';
import { takeDrops } from '../ui/files.js';
import { everyone } from './fights/designs.js';
import { addSkin, ownSkins } from './fights/own-skins.js';
import { FIRST, doersFor, isGod, isSkin, placesFor, read, rowsFor, settled, thingsFor, thirdFor, whoFor, write } from './fights/choices.js';
import { createDesk } from './fights/desk.js';
import { DESKS } from './fights/screen.js';

const $ = id => document.getElementById(id), el = (tag, props = {}, ...inside) => { const node = Object.assign(document.createElement(tag), props); node.append(...inside); return node; };
const fresh = () => String(1 + crypto.getRandomValues(new Uint32Array(1))[0] % 9999);

const all = await everyone(), own = await ownSkins();
// (In the order they are shown: gods, Clawd, player skins, and then everybody else.)
const rank = d => (isGod(d) ? 0 : d.fight?.godmode ? 1 : isSkin(d) ? (own[d.id] ? 2 : 3) : 4);
let designs = {}, choice = null, played = null;
function sortAll() { designs = Object.fromEntries(Object.entries({ ...all, ...own }).sort(([, a], [, b]) => rank(a) - rank(b))); }
sortAll();

const wrong = $('wrong');
let wrongFor = 0;
function says(text) { wrong.textContent = text; wrong.hidden = false; clearTimeout(wrongFor); wrongFor = setTimeout(() => { wrong.hidden = true; }, 6000); }

const failed = [];
const desk = createDesk({ canvas: $('stage'), designs: new Proxy({}, { get: (_, id) => designs[id] }), changed: () => showRun(), failed: text => { failed.push(text); says(text); } });

// ---------- the desk ----------
let shown = null;
const CHOICES = 242;             // pixels: what the choices take under it, at most
function fit() {
  const name = innerWidth < 760 ? 'narrow' : 'wide', D = DESKS[name], px = devicePixelRatio || 1, S = 3;
  // As big as it is on a screen, or as big as there is room for. (Whole pixels of the screen for each of theirs, where that costs little.)
  const room = Math.min(1, (document.documentElement.clientWidth - 28) / D.w, name === 'wide' ? Math.max(0.55, (innerHeight - CHOICES - 42) / D.h) : 1);
  const whole = Math.floor(room * S * px + 0.01) / (S * px), k = whole > room * 0.88 ? whole : room;
  const scene = $('scene'), place = $('place');
  Object.assign(scene.style, { width: `${D.w}px`, height: `${D.h}px`, transform: `scale(${k})` });
  Object.assign(place.style, { width: `${D.w * k}px`, height: `${D.h * k}px` });
  for (const id of ['browser', 'writer']) { const [l, t, w, h] = D[id]; Object.assign($(id).style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px` }); }
  desk.fit(name, Math.max(1, Math.ceil(k * px * S - 0.01)) / S);
  const other = shown !== null && shown !== name;
  shown = name;
  if (other) stand();
}

// ---------- what is chosen ----------
const picture = id => { const design = designs[id]; return lazyPicture(() => [design, lookFor(design, 'original')], { w: 72, h: 60 }); };
function stand() { played = null; desk.paused = false; desk.show({ ...choice }); }
function choose(change, seed = fresh()) {
  const next = settled(designs, { ...choice, ...change, seed });
  if (choice && write(designs, { ...next, seed: '' }) === write(designs, { ...choice, seed: '' })) return;
  choice = next;
  address(); show(); stand();
}
// (A browser may refuse that for a while when it comes too often.)
function address() { try { history.replaceState(null, '', `#${write(designs, choice)}`); } catch (e) { console.warn(e); } }

function part(options, value, pressed, content = o => o.word) {
  return el('div', { className: `part${options.length > 4 ? ' many' : ''}` }, ...options.map(o => {
    const button = el('button', { onclick: () => pressed(o.id) }, content(o));
    button.setAttribute('aria-pressed', o.id === value);
    return button;
  }));
}
const face = id => el('span', { className: 'face' }, picture(id), designs[id].name);
function show() {
  for (const side of ['left', 'right']) $(side).replaceChildren(picture(choice[side]), el('span', {}, designs[choice[side]].name));
  $('things').replaceChildren(...thingsFor(designs, choice).map(t => {
    const button = el('button', { onclick: () => choose({ do: t.id }) }, t.word);
    button.setAttribute('aria-pressed', t.id === choice.do);
    return button;
  }));
  const rows = rowsFor(designs, choice), doers = doersFor(designs, choice), third = thirdFor(designs, choice);
  const sides = options => options.map(o => ({ ...o, who: choice[o.id] }));
  const withFace = o => (o.who ? face(o.who) : o.word);
  $('ways').replaceChildren(...[
    doers.length > 1 && part(sides([{ id: 'left' }, { id: 'right' }]), choice.by, by => choose({ by }), withFace),
    rows.which && part(rows.which, choice.which, which => choose({ which })),
    rows.end && part(rows.end, choice.end, end => choose({ end })),
    third && choice.do !== 'together' && el('button', { id: 'third', className: 'face', onclick: () => open('third') }, ...(choice.third ? [picture(choice.third), designs[choice.third].name] : ['+ Friend'])),
    rows.wins && part(rows.wins, choice.wins, wins => choose({ wins })),
    rows.winner && part(sides(rows.winner), choice.winner, winner => choose({ winner }), withFace),
    placesFor(designs, choice).length > 1 && part(placesFor(designs, choice), choice.on, on => choose({ on })),
  ].filter(Boolean));
  showRun();
  fit();
}
function showRun() {
  if (!choice) return;
  $('go').textContent = played ? 'Again' : 'Start';
  $('other').disabled = $('pause').disabled = !played;
  $('slow').setAttribute('aria-pressed', desk.slow);
  $('pause').setAttribute('aria-pressed', desk.paused);
}

// ---------- it goes ----------
function go() { played = choice; desk.start({ ...choice }); showRun(); }
function another() { choice = { ...choice, seed: fresh() }; address(); go(); }
const slower = () => { desk.slow = !desk.slow; }, pauses = () => { if (played) desk.paused = !desk.paused; };
$('go').onclick = go; $('other').onclick = another; $('slow').onclick = slower; $('pause').onclick = pauses;
const KEYS = { Enter: go, n: another, s: slower, ' ': pauses };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || $('everybody').open || e.target.closest?.('input')) return;
  // (Enter and space on a button that has been reached with the keyboard press that one.)
  if (e.target.matches?.('button:focus-visible') && (e.key === 'Enter' || e.key === ' ')) return;
  const act = KEYS[e.key.length > 1 ? e.key : e.key.toLowerCase()];
  if (act && !(act === another && !played)) { e.preventDefault(); act(); }
});

// ---------- who ----------
let forWhom = 'left';
const list = $('list'), dialog = $('everybody');
function open(place) {
  forWhom = place;
  $('name').value = '';
  showList();
  dialog.showModal();
  if (!matchMedia('(hover: hover)').matches) document.activeElement?.blur();       // (or a phone's keyboard comes up over the pictures)
  dialog.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
}
function showList() {
  const wanted = $('name').value.trim().toLowerCase(), can = whoFor(designs, choice, forWhom).filter(id => designs[id].name.toLowerCase().includes(wanted));
  const tile = id => {
    const button = el('button', { className: 'who', onclick: () => take(id) }, picture(id), el('span', {}, designs[id].name));
    button.setAttribute('aria-pressed', id === choice[forWhom]);
    return button;
  };
  const at = id => { const n = rank(designs[id]); return n < 2 ? 0 : n < 4 ? 1 : 2; };
  const groups = forWhom === 'third' ? [can] : [0, 1, 2].map(n => can.filter(id => at(id) === n));
  const add = () => el('button', { className: 'who', id: 'add', onclick: () => $('file').click() }, el('b', {}, '+'), el('span', {}, 'Your skin'));
  const nobody = () => el('button', { className: 'who', onclick: () => take(null) }, el('span', {}, 'Nobody'));
  list.replaceChildren(...groups.map((ids, n) => el('section', {}, ...(forWhom === 'third' ? (thirdFor(designs, choice) === 'may' && choice.third ? [nobody()] : []) : n === 1 && !wanted ? [add()] : []), ...ids.map(tile))).filter(s => s.children.length));
}
function take(id) {
  dialog.close();
  if (id === choice[forWhom]) return;
  const change = { [forWhom]: id };
  // (The one who is there already changes sides. And two who do something together aren't the two any more once the first is somebody else.)
  if (forWhom !== 'third') { const other = forWhom === 'left' ? 'right' : 'left'; if (choice[other] === id) change[other] = choice[forWhom]; }
  if (forWhom === 'left' && choice.do === 'together') change.do = 'fight';
  choose(change);
}
$('left').onclick = () => open('left'); $('right').onclick = () => open('right');
$('close').onclick = () => dialog.close();
$('name').oninput = showList;
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

// ---------- a skin of one's own ----------
async function bring(file, place) {
  try {
    const design = await addSkin(file);
    own[design.id] = design;
    sortAll();
    forWhom = place;
    take(design.id);
    if (choice[place] !== design.id) choose({ do: 'fight', [place]: design.id }); else show();   // (it can't do what was chosen)
  } catch (e) { says(e.message); }
}
$('file').onchange = e => { const [file] = e.target.files; e.target.value = ''; if (file) bring(file, forWhom === 'third' ? 'left' : forWhom); };
let under = 'left';
addEventListener('dragover', e => { under = e.target.closest?.('#right') || e.clientX > innerWidth / 2 ? 'right' : 'left'; lit(); }, true);
let above = false;
function lit() { for (const side of ['left', 'right']) $(side).classList.toggle('over', above && under === side); }
takeDrops(document.body, { over: on => { above = on; lit(); }, take: ([file]) => bring(file, dialog.open && forWhom !== 'third' ? forWhom : under) });

// ---------- the start ----------
function fromAddress() {
  const asked = read(location.hash);
  choice = settled(designs, { ...FIRST, seed: fresh(), ...asked });
  address(); show(); stand();
}
addEventListener('hashchange', fromAddress);
addEventListener('resize', fit);
fromAddress();
// (For a script that looks at the page.)
window.fights = { desk, failed, get choice() { return choice; } };
