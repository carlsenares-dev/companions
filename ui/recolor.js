// What takes the picked color and what stays as it is, chosen on the companion's own pictures (the setting `paint`:
// engine/paint.js; how it changes: recolor-choice.js). What takes it is there in full, and the rest is pale, so there
// needn't be a color yet. Two ways:
//   Areas    a click on its hair, its jacket or its shoes (colorgroups.js) switches that one on or off
//   Pixels   a click switches one square, and a pull across several does with all of them what it does with the first. An arm in one
//            color has no squares of its own: all of it is switched. What a square changes elsewhere (such an arm, the other profile
//            where both have one drawing) is seen on every picture while the pull goes on
// With the keyboard the arrow keys go from one to the next, and the space bar or Enter switches it.
import { asShown, colorGroups, placesOn } from './colorgroups.js';
import { canChoose, choiceOf } from './recolor-choice.js';
import { eyesApart } from '../engine/paint.js';
import { settingsOf } from '../engine/settings.js';
import { recipe, choicesOf, lookFor } from '../engine/skins.js';
import { ownLook } from '../engine/look-over.js';
import { t } from './strings.js';
import { h, icon, seg } from './dom.js';
import { svgFrom } from './svg.js';
import { sprites, picture, pixelsOf } from './portrait.js';

const kept = of => { const known = new WeakMap(); return design => { if (!known.has(design)) known.set(design, of(design)); return known.get(design); }; };   // (a companion a person changes gets a new design)
const figureOf = kept(colorGroups), placesOf = kept(placesOn);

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
function readPictures(given) {
  const { groups, views } = figureOf(given), design = asShown(given), { main } = choicesOf(design), usual = lookFor(design), groupOf = new Map();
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

// ctx: { recolor: { open, at, by, square } (what the page remembers of it; at: the group that was last clicked or stepped to; by: 'areas'
//   or 'pixels'; square: the one the keyboard is at), room (how wide a row of the card is), set(paint), undo (takes the last step back, or
//   null), say(text), hold(on), rerender() }. Null for a companion with nothing to choose.
export function recolorRow(ctx, me) {
  const state = ctx.recolor;
  if (figureOf(me.design).groups.length < 2 || !canChoose(me.design)) return null;
  const line = h('button', { type: 'button', class: 'link eyes-open', 'aria-expanded': String(state.open), 'data-focus': 'recolor', onclick: () => { state.open = !state.open; ctx.rerender(); } },
    icon('down'), h('span', {}, t('recolor.open')));
  return h('div', { class: 'recolor' }, line, state.open ? picker(ctx, me) : null);
}

// What is said of one: "Head: takes the color". What the parts of ours are has no name, so there it's only what it does.
const PARTS = { head: 'recolor.head', top: 'recolor.top', legs: 'recolor.legs' };
const DOES = { all: ['recolor.takes', 'recolor.partTakes'], some: ['recolor.partly', 'recolor.partPartly'], none: ['recolor.stays', 'recolor.partStays'] };
const wordsFor = ({ part }, takes) => (part ? t(DOES[takes][1], { part: t(PARTS[part]) }) : t(DOES[takes][0]));

// Its pictures side by side, as big as fits (px): a player skin in the smallest window has 10 for each square. PAD: the
// space around them (menu/css/looks.js: .recolor-pick). They fit beside scroll bars that take room, too.
const STAGE = { across: 340, high: 176, gap: 20, most: 10 }, PAD = 28;
// How far (px) a pointer can go while it's down and still be a click on an area. One can be as large as all of its body (Mallow is
// nearly one color): a press that goes on over it is meant for something else, and would switch the whole companion.
const SLIP = 8;

function picker(ctx, me) {
  const { design } = me, { key } = ownLook(me), { paint } = settingsOf(me), state = ctx.recolor, { groups } = figureOf(design), views = seenOn(design), places = placesOf(design), figure = asShown(design), isPixels = state.by === 'pixels';
  // (In a skin without a color of ours a choice changes nothing yet: it's seen as it was drawn then.)
  const hasColor = !!recipe(key)?.color, look = hasColor ? lookFor(figure, key, paint) : lookFor(figure), choice = () => choiceOf(design, settingsOf(me).paint, key), first = choice();
  // A changed design can have another color at the same place in the list.
  if (state.groups !== groups) Object.assign(state, { groups, at: -1, square: null });
  // (Some take the color in part, as their design says: a click makes all of it take it.)
  // As it is at the click, not as it was drawn: a second one can come before the menu is drawn anew. Gives what to say of it:
  // with a pointer it's seen on the picture and stands beside it, with the keyboard it's said as well.
  function toggle(g) {
    const now = choice(), on = now.area(g) !== 'all';
    state.at = groups.indexOf(g);
    ctx.set(now.withArea(g, on));
    return wordsFor(g, on ? 'all' : 'none');
  }

  const drawn = (its, of = views) => sprites(of.map(({ view }) => [figure, its, undefined, undefined, view])), pictures = drawn(look);
  const across = Math.min(STAGE.across, ctx.room - PAD) - STAGE.gap * (views.length - 1), sum = pictures.reduce((all, { w }) => all + w, 0), highest = Math.max(...pictures.map(({ h }) => h));
  const k = Math.max(1, Math.min(STAGE.most, Math.floor(Math.min(across / sum, STAGE.high / highest))));
  // One square of a picture on one of the canvases that show it, from a drawing of it in any look.
  const put = (canvas, { x, y }, from, [c, r]) => canvas.getContext('2d').drawImage(from.canvas, c - from.x, r - from.y, 1, 1, (c - x) * k, (r - y) * k, k, k);
  const wipe = (canvas, { x, y }, [c, r]) => canvas.getContext('2d').clearRect((c - x) * k, (r - y) * k, k, k);
  // The squares of a picture that can be chosen: Map("column,row" -> { at: [column, row], g, … where it is on its drawing }).
  const squaresOn = ({ view, x, y, w, at }) => new Map(at.flatMap((n, i) => {
    const cell = [i % w + x, Math.floor(i / w) + y], place = n >= 0 ? places[view].get(cell.join()) : null;
    return place ? [[cell.join(), { ...place, at: cell, g: groups[n] }]] : [];
  }));
  const shown = pictures.map((sprite, i) => {
    const line = h('span', { class: 'recolor-line' }), all = picture(sprite, k, 'spr pale'), chosen = picture({ ...sprite, canvas: document.createElement('canvas') }, k), squares = squaresOn(views[i]);
    return { its: views[i], sprite, line, all, chosen, squares, node: h('div', { class: 'recolor-pic' }, all, chosen, line) };
  });
  // Which squares are in full now, of all pictures: as it's chosen, or as it will be after the pull that goes on. Only those that change
  // are drawn, from the pictures above, or from the companion with all of it colored or none (made once somebody begins).
  const full = new Set();
  let both = null;
  function place(i, one, isOn) {
    const { sprite, all, chosen } = shown[i];
    if (first.takes(one) !== isOn) both ??= { on: hasColor ? drawn(lookFor(figure, key, ALL(design))) : pictures, off: drawn(lookFor(figure)) };
    wipe(all, sprite, one.at);
    wipe(chosen, sprite, one.at);
    put(isOn ? chosen : all, sprite, first.takes(one) === isOn ? sprite : both[isOn ? 'on' : 'off'][i], one.at);
    if (isOn) full.add(one); else full.delete(one);
  }
  function see(its) {
    shown.forEach(({ squares }, i) => { for (const one of squares.values()) if (its.takes(one) !== full.has(one)) place(i, one, !full.has(one)); });
  }
  see(first);
  const says = h('p', { class: 'recolor-says' });

  // The line around what the pointer or the keyboard is at, or was last, and what it does: an area, or one square ({ i, one }: of which picture).
  let marked = null;
  function show(what, lines, words) {
    pick.classList.toggle('on', !!what);
    if (what === marked) return;
    marked = what;
    shown.forEach(({ line, sprite }, i) => { const its = lines(i); line.replaceChildren(...its.length ? [outline(its, sprite)] : []); });
    says.textContent = words;
  }
  const heard = one => wordsFor(one.g, choice().takes(one) ? 'all' : 'none');
  function mark(what = isPixels ? state.square : groups[state.at]) {
    if (isPixels) show(what?.one ?? null, i => (i === what?.i ? [what.one.at] : []), what ? heard(what.one) : '');
    else show(what, i => (what ? views[i].squares[groups.indexOf(what)] : []), what ? wordsFor(what, choice().area(what)) : '');
  }
  // Which square of which picture is under the pointer: { i, cell: [column, row] }, or null beside them.
  function cellAt(e) {
    for (const [i, { node, sprite }] of shown.entries()) {
      const box = node.getBoundingClientRect(), c = Math.floor((e.clientX - box.left) / box.width * sprite.w), r = Math.floor((e.clientY - box.top) / box.height * sprite.h);
      if (c >= 0 && c < sprite.w && r >= 0 && r < sprite.h) return { i, cell: [c + sprite.x, r + sprite.y] };
    }
    return null;
  }
  const squareAt = ({ i, cell }) => { const one = shown[i].squares.get(cell.join()); return one ? { i, one } : null; };
  function under(e) {
    const it = cellAt(e);
    if (!it || isPixels) return it && squareAt(it);
    const { x, y, w, h, at } = views[it.i], c = it.cell[0] - x, r = it.cell[1] - y;
    return c >= 0 && c < w && r >= 0 && r < h ? groups[at[r * w + c]] : null;
  }

  // ---------- a pull across squares ----------
  // It's seen at once and saved when the pointer is let go of: only the squares it met, onto what is chosen by then (in another window, say).
  function meet({ squares, on }, those) {
    const now = choice(), had = squares.size;
    for (const one of those) if (now.takes(one) !== on) squares.add(one);
    if (squares.size > had) see(choiceOf(design, now.withSquares([...squares], on), key));
  }
  // Every square between two places of one picture: a quick pull has gaps.
  function* between([c, r], [toC, toR]) {
    const n = Math.max(Math.abs(toC - c), Math.abs(toR - r), 1);
    for (let i = 1; i <= n; i++) yield [Math.round(c + (toC - c) * i / n), Math.round(r + (toR - r) * i / n)];
  }
  function pullTo(e) {
    const to = cellAt(e), { stroke, last } = down;
    if (to && last?.i === to.i) meet(stroke, [...between(last.cell, to.cell)].map(cell => squareAt({ i: to.i, cell })?.one).filter(Boolean));
    down.last = to;
  }
  const finish = ({ squares, on }) => ctx.set(choice().withSquares([...squares], on));

  // { id, what, at }: a pointer that is down, what it went down on and where. For squares also { stroke: { on, squares }, last }: what the pull
  // does with those it has met (a Set), and where it is.
  let down = null;
  const slipped = e => Math.hypot(e.clientX - down.at[0], e.clientY - down.at[1]) > SLIP;
  function up(e) {
    if (e.pointerId !== down?.id) return;
    const { what, stroke } = down, isDone = e.type === 'pointerup', isClick = isDone && !stroke && !slipped(e);
    down = null;
    if (isDone && stroke?.squares.size) finish(stroke);
    else if (isClick && what && under(e) === what) toggle(what);
    else { mark(); if (stroke) see(choice()); }
    ctx.hold(false);
  }
  // With the keyboard.
  function switchOne(one) {
    if (!one) return;
    const on = !choice().takes(one);
    finish({ squares: [one], on });
    ctx.say(t(DOES[on ? 'all' : 'none'][0]));
  }
  // One that is stepped to is heard with its number: many have the same words.
  const step = to => { state.at = to; mark(); ctx.say(`${t('recolor.nth', { n: to + 1, all: groups.length })}. ${wordsFor(groups[to], choice().area(groups[to]))}`); };
  // To the next square that way: past what can't be chosen, and at the side of a picture on to the one beside it.
  function go(right, down) {
    const nearest = (i, [c, r]) => { let best = null; for (const one of shown[i].squares.values()) { const d = Math.abs(one.at[0] - c) + 3 * Math.abs(one.at[1] - r); if (!best || d < best.d) best = { d, one }; } return best && { i, one: best.one }; };
    let to = null;
    if (!state.square) to = nearest(0, [0, -999]);
    else {
      const { i, one: { at: [c, r] } } = state.square, { x, y, w, h } = views[i];
      for (let [col, row] = [c + right, r + down]; !to && col >= x && col < x + w && row >= y && row < y + h; col += right, row += down) to = squareAt({ i, cell: [col, row] });
      if (!to && right && shown[i + right]) to = nearest(i + right, [right > 0 ? -999 : 999, r]);
    }
    if (to) { state.square = to; mark(); ctx.say(heard(to.one)); }
  }
  const STEPS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  const pick = h('div', { class: isPixels ? 'recolor-pick pixels' : 'recolor-pick', role: 'application', tabindex: '0', 'data-focus': 'recolor:pick', 'aria-label': t('recolor.its'), 'aria-describedby': 'recolor-keys',
    onpointerdown: e => {
      if (down || e.button > 0) return;
      const what = under(e);
      down = { id: e.pointerId, what, at: [e.clientX, e.clientY], stroke: isPixels && what ? { on: !choice().takes(what.one), squares: new Set() } : null, last: isPixels ? cellAt(e) : null };
      ctx.hold(true);
      try { pick.setPointerCapture(e.pointerId); } catch { /* (already let go) */ }
      mark(what ?? undefined);
      if (down.stroke) { state.square = what; meet(down.stroke, [what.one]); }
    },
    onpointermove: e => {
      if (!down) { if (e.pointerType !== 'touch') mark(under(e) ?? undefined); }
      else if (e.pointerId !== down.id) return;
      else if (down.stroke) pullTo(e);
      else if (down.what && slipped(e)) { down.what = null; mark(); }
    },
    onpointerleave: () => { if (!down) mark(); },
    onpointerup: up, onpointercancel: up, onlostpointercapture: up,
    onfocus: () => { if (pick.matches(':focus-visible') && !(isPixels ? state.square : groups[state.at])) { if (isPixels) go(0, 0); else step(0); } },
    onkeydown: e => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const last = groups.length - 1, now = state.at, to = { ArrowRight: now + 1, ArrowDown: now + 1, ArrowLeft: now - 1, ArrowUp: now - 1, Home: 0, End: last }[e.key], isPress = e.key === ' ' || e.key === 'Enter';
      if (isPixels && STEPS[e.key]) go(...STEPS[e.key]);
      else if (!isPixels && to !== undefined) step(Math.max(0, Math.min(last, to)));
      else if (!isPress) return;
      else if (e.repeat) { /* (one press is one switch) */ }
      else if (isPixels) switchOne(state.square?.one);
      else if (groups[now]) ctx.say(toggle(groups[now]));
      e.preventDefault();
    } }, shown.map(({ node }) => node));
  mark();

  const changed = Object.keys(paint).length > 0, press = (key, does, ...words) => h('button', { type: 'button', class: 'btn', 'data-focus': `recolor:${key}`, onclick: does }, words);
  return h('div', { class: 'eyes-in' }, pick, h('div', { class: 'eyes-side' },
    seg({ label: t('recolor.by'), focus: 'recolor:by', value: isPixels ? 'pixels' : 'areas', options: ['areas', 'pixels'].map(by => [by, t(`recolor.${by}`)]), onPick: by => { state.by = by; ctx.rerender(); } }),
    says, h('p', { class: 'heard', id: 'recolor-keys' }, t('recolor.keys')),
    changed || ctx.undo ? h('div', { class: 'eyes-does', 'data-else': 'recolor:pick' },
      ctx.undo ? press('undo', ctx.undo, icon('undo'), t('undo')) : null, changed ? press('reset', () => ctx.set({}), t('recolor.reset')) : null) : null));
}
// A choice in which all of its colors take it.
const ALL = design => Object.fromEntries([...choicesOf(design).names.values()].map(name => [name, true]));

// A line around these squares, over a picture of w by h squares that begins at (x, y).
function outline(squares, { x, y, w, h }) {
  const its = new Set(squares.map(String));
  const path = squares.map(([c, r]) => [[c, r - 1, `M${c} ${r}h1`], [c, r + 1, `M${c} ${r + 1}h1`], [c - 1, r, `M${c} ${r}v1`], [c + 1, r, `M${c + 1} ${r}v1`]]
    .map(([a, b, side]) => (its.has(`${a},${b}`) ? '' : side)).join('')).join('');
  return svgFrom(`<svg viewBox="${x} ${y} ${w} ${h}" aria-hidden="true" focusable="false"><path d="${path}"/><path d="${path}"/></svg>`);
}
