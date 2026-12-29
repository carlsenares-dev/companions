// What takes the picked color and what stays as it is, chosen on the companion's own pictures: a click on its hair,
// its jacket or its shoes (colorgroups.js) switches that one on or off (the setting `paint`: engine/paint.js).
// With the keyboard the arrow keys go from one to the next, and the space bar or Enter switches it.
import { colorGroups } from './colorgroups.js';
import { choose, eyesApart } from '../engine/paint.js';
import { settingsOf } from '../engine/settings.js';
import { SKINS, choicesOf, lookFor, usualIn } from '../engine/skins.js';
import { ownLook } from '../engine/look-over.js';
import { t } from './strings.js';
import { h, icon } from './dom.js';
import { svgFrom } from './svg.js';
import { sprites, picture, pixelsOf } from './portrait.js';

const known = new WeakMap();                              // (a companion a person changes gets a new design)
function figureOf(design) {
  if (!known.has(design)) known.set(design, colorGroups(design));
  return known.get(design);
}

// ---------- what is seen on its pictures ----------
// For each view { view, x, y, w, h, at, squares }: the box around it (portrait.js: sprites), what is seen on each of
// its squares, row by row (the number of its group, -1 for what isn't in one, like its eyes, null for nothing), and
// the squares of each group that are more than half there, for the line around it. Read from the pictures themselves,
// drawn again by the same code in colors that tell the groups apart: so whatever lies on top there is what counts.
// Three groups to a drawing, as its red, its green and its blue, everything else black, and one with all of it black.
const seen = new WeakMap(), TELLING = ['#FF0000', '#00FF00', '#0000FF'];
export function seenOn(design) {
  if (seen.has(design)) return seen.get(design);
  let its = readPictures(design);
  if (!its.isRead) its = readPictures(design);               // (what was drawn is lost: portrait.js. Drawn anew it's there)
  if (its.isRead) seen.set(design, its.shown);
  return its.shown;
}
function readPictures(design) {
  const { groups, views } = figureOf(design), { main } = choicesOf(design), usual = lookFor(design), groupOf = new Map();
  groups.forEach((g, i) => { for (const letter of [...g.letters, ...g.hidden]) groupOf.set(letter, i); });
  const telling = from => ({ ...usual, id: `groups:${from}`, eyes: { ...usual.eyes, ...eyesApart(design.body) }, color(tag, c, r, now) {
    const letter = tag.replace(/^@[~^_+]?/, ''), color = usual.color(tag, c, r, now);
    return (tag[0] === '@' && TELLING[groupOf.get(letter === 'main' ? main : letter) - from] || '#000000') + color.slice(7);   // (as see-through as it is)
  } });
  const looks = [groups.length, ...groups.keys()].filter((from, i) => !i || from % 3 === 0).map(telling);
  const drawn = sprites(views.flatMap(view => looks.map(its => [design, its, undefined, undefined, view])));
  const width = Math.max(...drawn.map(({ w }) => w)), tops = drawn.map((_, i) => drawn.slice(0, i).reduce((sum, { h }) => sum + h, 0)), height = tops.at(-1) + drawn.at(-1).h;
  const read = drawn.some(({ missed }) => missed) ? null : pixelsOf(width, height, ctx => drawn.forEach(({ canvas }, i) => ctx.drawImage(canvas, 0, tops[i])), { willReadFrequently: true }), px = read ?? new Uint8ClampedArray(width * height * 4);
  const most = groups.map(() => ({ share: 0 }));            // (where there is most of each)
  const shown = views.map((view, v) => {
    // (WebKit can leave out the faintest edge of a turned weapon in one drawing and not in another: each has a box of its own.)
    const first = v * looks.length, its = drawn.slice(first, first + looks.length), x = Math.min(...its.map(one => one.x)), y = Math.min(...its.map(one => one.y));
    const w = Math.max(...its.map(one => one.x + one.w)) - x, h = Math.max(...its.map(one => one.y + one.h)) - y, at = Array(w * h).fill(null), squares = groups.map(() => []);
    // How much of a square is in a color, 0 to 255; channel 3: how much of it is there at all.
    const part = (n, k, channel) => {
      const c = k % w + x - its[n].x, r = Math.floor(k / w) + y - its[n].y, p = ((tops[first + n] + r) * width + c) * 4;
      return c < 0 || r < 0 || c >= its[n].w || r >= its[n].h ? 0 : channel === 3 ? px[p + 3] : px[p + channel] * px[p + 3] / 255;
    };
    for (let k = 0; k < at.length; k++) {
      const all = Math.max(...its.map((_, n) => part(n, k, 3))), parts = groups.map((_, i) => part(1 + Math.floor(i / 3), k, i % 3) - part(0, k, i % 3)), largest = Math.max(...parts);
      if (!all) continue;
      at[k] = largest > 0 && largest >= all - parts.reduce((sum, its) => sum + its, 0) ? parts.indexOf(largest) : -1;
      if (at[k] >= 0 && all > 127) squares[at[k]].push([k % w + x, Math.floor(k / w) + y]);
      parts.forEach((share, i) => { if (share > most[i].share) most[i] = { share, v, k }; });
    }
    return { view, x, y, w, h, at, squares };
  });
  // A single square on a weapon that is turned can be a part of several, and the largest of none: it gets the one there
  // is most of it on.
  most.forEach(({ share, v, k }, i) => {
    if (!share || shown.some(({ squares }) => squares[i].length)) return;
    const { x, y, w, at, squares } = shown[v], square = [k % w + x, Math.floor(k / w) + y];
    if (at[k] >= 0) squares[at[k]] = squares[at[k]].filter(its => its.join() !== square.join());
    at[k] = i;
    squares[i].push(square);
  });
  return { shown, isRead: !!read };
}

// ctx: { recolor: { open, at } (what the page remembers of it; at: the group that was last clicked or stepped to),
//   room (how wide a row of the card is), setCompanion(partial), undoable(from, what, partial), undo(…keys), say(text),
//   hold(on), rerender() }. Null for a companion with nothing to choose.
export function recolorRow(ctx, me) {
  const state = ctx.recolor;
  if (figureOf(me.design).groups.length < 2) return null;
  const line = h('button', { type: 'button', class: 'link eyes-open', 'aria-expanded': String(state.open), 'data-focus': 'recolor', onclick: () => { state.open = !state.open; ctx.rerender(); } },
    icon('down'), h('span', {}, t('recolor.open')));
  return h('div', { class: 'recolor' }, line, !state.open ? null : SKINS[ownLook(me).key]?.color ? picker(ctx, me) : h('p', { class: 'hint' }, t('recolor.pickFirst')));
}

// What is said of one: "Head: takes the color". What the parts of ours are has no name, so there it's only what it does.
const PARTS = { head: 'recolor.head', top: 'recolor.top', legs: 'recolor.legs' };
const DOES = { all: ['recolor.takes', 'recolor.partTakes'], some: ['recolor.partly', 'recolor.partPartly'], none: ['recolor.stays', 'recolor.partStays'] };
const wordsFor = ({ part }, takes) => (part ? t(DOES[takes][1], { part: t(PARTS[part]) }) : t(DOES[takes][0]));

// Its pictures side by side, as big as fits (px): a player skin in the smallest window has 10 for each square. PAD: the
// space around them (menu/css/looks.js: .recolor-pick). They fit beside scroll bars that take room, too.
const STAGE = { across: 340, high: 176, gap: 20, most: 10 }, PAD = 28;

function picker(ctx, me) {
  const { design } = me, look = ownLook(me), { paint } = settingsOf(me), state = ctx.recolor, { groups } = figureOf(design), views = seenOn(design), { names } = choicesOf(design);
  // A changed design can have another color at the same place in the list.
  if (state.groups !== groups || !groups[state.at]) Object.assign(state, { groups, at: -1 });
  const takesOf = ({ letters }, { keep } = look) => { const stay = letters.filter(letter => keep.has(letter)).length; return !stay ? 'all' : stay < letters.length ? 'some' : 'none'; };
  // (Some take the color in part, as their design says: a click makes all of it take it.)
  // As it is at the click, not as it was drawn: a second one can come before the menu is drawn anew.
  function toggle(g) {
    const on = takesOf(g, ownLook(me)) !== 'all';
    state.at = groups.indexOf(g);
    ctx.setCompanion({ paint: choose(names, settingsOf(me).paint, usualIn(design), new Set([...g.letters, ...g.hidden].map(letter => names.get(letter))), on) });
    ctx.say(wordsFor(g, on ? 'all' : 'none'));
  }

  const pictures = sprites(views.map(({ view }) => [design, look, undefined, undefined, view]));
  const across = Math.min(STAGE.across, ctx.room - PAD) - STAGE.gap * (views.length - 1), sum = pictures.reduce((all, { w }) => all + w, 0), highest = Math.max(...pictures.map(({ h }) => h));
  const k = Math.max(1, Math.min(STAGE.most, Math.floor(Math.min(across / sum, STAGE.high / highest))));
  const shown = pictures.map((sprite, i) => {
    const line = h('span', { class: 'recolor-line' });
    return { its: views[i], sprite, line, node: h('div', { class: 'recolor-pic' }, picture(sprite, k), line) };
  });
  const says = h('p', { class: 'recolor-says' });

  // The line around the one the pointer or the keyboard is at, or was last, and what it does.
  let marked = null;
  function mark(g = groups[state.at]) {
    pick.classList.toggle('on', !!g);
    if (g === marked) return;
    marked = g;
    for (const { its, sprite, line } of shown) line.replaceChildren(...g ? [outline(its.squares[groups.indexOf(g)], sprite)] : []);
    says.textContent = g ? wordsFor(g, takesOf(g)) : '';
  }
  function under(e) {
    for (const { node, sprite, its: { x, y, w, h, at } } of shown) {
      const box = node.getBoundingClientRect(), c = Math.floor((e.clientX - box.left) / box.width * sprite.w) + sprite.x - x, r = Math.floor((e.clientY - box.top) / box.height * sprite.h) + sprite.y - y;
      if (c >= 0 && c < w && r >= 0 && r < h) return groups[at[r * w + c]];
    }
    return undefined;
  }
  // One that is stepped to is heard with its number: many have the same words.
  const step = to => { state.at = to; mark(); ctx.say(`${t('recolor.nth', { n: to + 1, all: groups.length })}. ${wordsFor(groups[to], takesOf(groups[to]))}`); };

  let down = null;                                        // { id, g }: a pointer that is down, and what it went down on
  function up(e) {
    if (e.pointerId !== down?.id) return;
    const { g } = down;
    down = null;
    if (e.type === 'pointerup' && g && under(e) === g) toggle(g); else mark();
    ctx.hold(false);
  }
  const pick = h('div', { class: 'recolor-pick', role: 'application', tabindex: '0', 'data-focus': 'recolor:pick', 'aria-label': t('recolor.its'), 'aria-describedby': 'recolor-keys',
    onpointerdown: e => {
      if (down || e.button > 0) return;
      down = { id: e.pointerId, g: under(e) };
      ctx.hold(true);
      try { pick.setPointerCapture(e.pointerId); } catch { /* (already let go) */ }
      mark(down.g);
    },
    onpointermove: e => { if (!down && e.pointerType !== 'touch') mark(under(e)); },
    onpointerleave: () => { if (!down) mark(); },
    onpointerup: up, onpointercancel: up, onlostpointercapture: up,
    onfocus: () => { if (!groups[state.at] && pick.matches(':focus-visible')) step(0); },
    onkeydown: e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const last = groups.length - 1, now = state.at, to = { ArrowRight: now + 1, ArrowDown: now + 1, ArrowLeft: now - 1, ArrowUp: now - 1, Home: 0, End: last }[e.key];
      if (to !== undefined) step(Math.max(0, Math.min(last, to)));
      else if (e.key !== ' ' && e.key !== 'Enter') return;
      else if (groups[now] && !e.repeat) toggle(groups[now]);
      e.preventDefault();
    } }, shown.map(({ node }) => node));
  mark();

  const changed = Object.keys(paint).length > 0, undo = ctx.undo('recolor:back');
  return h('div', { class: 'eyes-in' }, pick, h('div', { class: 'eyes-side' },
    h('p', {}, t('recolor.how')), h('p', { class: 'hint', id: 'recolor-keys' }, t('recolor.keys')), says,
    changed || undo ? h('div', { class: 'eyes-does', 'data-else': 'recolor:pick' },
      changed ? h('button', { type: 'button', class: 'btn', 'data-focus': 'recolor:back', onclick: () => ctx.undoable('recolor:back', t('recolor.back'), { paint: {} }) }, icon('undo'), t('recolor.back')) : null, undo) : null));
}

// A line around these squares, over a picture of w by h squares that begins at (x, y).
function outline(squares, { x, y, w, h }) {
  const its = new Set(squares.map(String));
  const path = squares.map(([c, r]) => [[c, r - 1, `M${c} ${r}h1`], [c, r + 1, `M${c} ${r + 1}h1`], [c - 1, r, `M${c} ${r}v1`], [c + 1, r, `M${c + 1} ${r}v1`]]
    .map(([a, b, side]) => (its.has(`${a},${b}`) ? '' : side)).join('')).join('');
  return svgFrom(`<svg viewBox="${x} ${y} ${w} ${h}" aria-hidden="true" focusable="false"><path d="${path}"/><path d="${path}"/></svg>`);
}
