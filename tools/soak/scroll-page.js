// What scroll.mjs runs inside the page: it scrolls and changes the page at random while the companions move, and
// watches them after every frame they draw. (The website runs from its own modules there, so these imports are the very
// ones it uses.)
import { cast, spotPoint, heightOf } from '../../engine/companion.js';
import { discoverLedges, viewport, FLOOR } from '../../engine/world.js';
import { baseOf } from '../../engine/travel.js';
import { chooseSpot } from '../../engine/acts.js';
import { env } from '../../engine/core.js';
import { randomFrom } from '../../preview/gallery/random.js';
import { TALL, isLine, sameLine, sameStretch, unchanged, hiddenBy, sameAround, sort } from './lines.js';

const FRAME = 1000 / 60;                 // ms of the pretend clock a frame of the screen takes
const BUSY = 26000, QUIET = 13000;       // ms the page moves and changes, then holds still, twice in a round
const AGAIN = 1000;                      // ms in which a line that comes back was never really gone
const NOWHERE = 2000, UNSEEN = 10000;    // ms off the page and going nowhere, and ms out of sight, that are too long
const ROOMY = 3000;                      // ms of these there has to be room for it
const SEEN = 1000;                       // ms a line may go unseen and still be compared with what it was

// ---------- the page as it is now ----------
const T = globalThis.__soak;             // the pretend clock (scroll.mjs)
const elementOf = id => T?.elements.get(id.split(':')[0]) ?? null;
const looks = el => { const r = el.getBoundingClientRect(); return { tag: el.localName, text: el.textContent, w: r.width, h: r.height, x: r.left, y: r.top }; };
const ours = el => /^companions-/.test(el.localName);
// Every element with where it is, how it looks, and whether it cuts off what is in it or stays while the page scrolls.
function photograph() {
  const all = new Map(), bars = [];
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (ours(el) || cs.display === 'none' || cs.visibility !== 'visible' || parseFloat(cs.opacity) < 0.05) continue;
    const one = looks(el);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')
      one.inside = { l: one.x + el.clientLeft, t: one.y + el.clientTop, r: one.x + el.clientLeft + el.clientWidth, b: one.y + el.clientTop + el.clientHeight };
    if (cs.position === 'fixed' || cs.position === 'sticky') bars.push({ el, l: one.x, t: one.y, r: one.x + one.w, b: one.y + one.h });
    all.set(el, one);
  }
  return { all, bars, screen: { l: 0, t: 0, r: viewport().width, b: FLOOR.geom().y } };
}
// hiddenBy() for a line of an element at the moment of a photograph.
function hiddenIn(photo, el, line) {
  const clip = { ...photo.screen };
  let boxed = false;
  for (let n = el.parentElement; n; n = n.parentElement) {
    const q = photo.all.get(n)?.inside;
    if (!q) continue;
    boxed ||= line.y < q.t || line.y > q.b;
    Object.assign(clip, { l: Math.max(clip.l, q.l), t: Math.max(clip.t, q.t), r: Math.min(clip.r, q.r), b: Math.min(clip.b, q.b) });
  }
  const bars = photo.bars.filter(b => !b.el.contains(el) && !el.contains(b.el));
  return { why: hiddenBy(line, clip, bars), boxed };
}
// What lies around a line of an element in a photograph, for sameAround() (not what holds it, or what is in it).
function aroundIn(photo, el, { x1, x2, y, s }) {
  const own = photo.all.get(el);
  return [...photo.all].filter(([q, r]) => r.x < x2 && r.x + r.w > x1 && r.y < y + 4 * s && r.y + r.h > y - TALL * s && !q.contains(el) && !el.contains(q))
    .map(([q, r]) => [q, r.x - own.x, r.y - own.y, r.w, r.h]);
}
// Where a line is on the page itself: scrolling (of the window, and of the boxes around it) taken out.
function onPage(el, g) {
  let x = 0, y = 0, fixed = false;
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (getComputedStyle(n).position === 'fixed') fixed = true;
    if (n !== el) { x += n.scrollLeft; y += n.scrollTop; }
  }
  if (!fixed) { x += scrollX; y += scrollY; }
  return { x1: g.x1 + x, x2: g.x2 + x, y: g.y + y };
}
const measured = (id, el, g) => ({ id, x1: g.x1, x2: g.x2, y: g.y, s: Math.min(env.S, g.s ?? env.S), look: looks(el), page: { id, ...onPage(el, g) } });

// ---------- a round ----------
export function createRound({ seed, ride, widths }) {
  const random = randomFrom(seed), chance = p => random() < p, between = (a, b) => a + random() * (b - a), pick = list => list[Math.floor(random() * list.length)];
  const began = T.now, seconds = t => ((t - began) / 1000).toFixed(2) + ' s';
  const found = [], notes = [];                                // { cause, text }; what isn't a finding but worth a look
  const count = { trips: 0, right: {}, wrong: {}, midway: { lost: 0, back: 0, late: 0, open: 0, longest: 0 } };
  const add = (counts, key) => { counts[key] = (counts[key] || 0) + 1; };
  const finding = (cause, text) => found.push({ cause, text });

  // ---------- what the page does ----------
  const done = [];                                             // the last things: { at, what }
  const did = what => { if (done.at(-1)?.what === what) done.at(-1).at = T.now; else done.push({ at: T.now, what }); if (done.length > 30) done.shift(); };
  const before = ({ at, gone }) => done.filter(d => d.at >= at - gone - 600 && d.at <= at).reverse().slice(0, 5).map(d => `${d.what} ${Math.round(at - d.at)} ms before`).join(', ') || 'nothing had changed just before';
  let todo = [], scripts = [], width = innerWidth, resize = null, out = false, sending = 0;
  const soon = (ms, act) => todo.push({ at: T.now + ms, act });
  const room = () => document.documentElement.scrollHeight - innerHeight;
  const by = d => { scrollBy(0, d); did('scrolled'); };

  const TEXT = 'h1,h2,h3,h4,p,li,td,figcaption', BLOCKS = `${TEXT},figure,blockquote,pre,ul,.item,.card,.callout,.comment`;
  const shows = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; };
  const underWay = () => cast.filter(me => me.moving && !me.idle);
  // Often something a companion is on its way to or along, else something on the screen, else anything.
  function choose(selector, ok = () => true) {
    const all = [...document.body.querySelectorAll(selector)].filter(el => !el.closest('companions-overlay') && ok(el));
    const grounds = underWay().flatMap(me => [me.dest && baseOf(me.dest).id, me.along?.id]).filter(isLine).map(elementOf);
    const wanted = chance(0.5) ? all.filter(el => grounds.some(q => q && (el === q || el.contains(q)))) : [];
    const near = all.filter(shows);
    return pick(wanted.length ? wanted : near.length && chance(0.8) ? near : all);
  }
  const WORDS = 'the river reads one page more and then another while the heron waits on its stone in the slow green water'.split(' ');
  // A page can write into the text that is there, or put a new one in its place.
  function write(el, text) { if (chance(0.5)) el.firstChild.data = text; else el.textContent = text; }
  const plain = el => el.childNodes.length === 1 && el.firstChild.nodeType === 3 && /\S/.test(el.firstChild.data);
  function longer() {
    const el = choose(TEXT, plain);
    if (!el) return;
    write(el, `${el.textContent} ${Array.from({ length: Math.ceil(between(2, 24)) }, () => pick(WORDS)).join(' ')}`);
    did('a text got longer');
  }
  function shorter() {
    const el = choose(TEXT, q => plain(q) && q.textContent.split(' ').length > 3);
    if (!el) return;
    const words = el.textContent.split(' ');
    write(el, words.slice(0, Math.ceil(words.length * between(0.3, 0.9))).join(' '));
    did('a text got shorter');
  }
  // Out and in again: at once (a page that draws a part of itself anew), after a frame, or after a while; the same
  // element or a copy of it. One at a time, or a piece could be put back into something that is out itself.
  function takeOut() {
    const el = !out && choose(BLOCKS);
    if (!el) return;
    const parent = el.parentNode, next = el.nextSibling, back = chance(0.5) ? el : el.cloneNode(true), copy = back === el ? '' : ' (a copy)';
    const put = () => { parent.insertBefore(back, next); out = false; };
    el.remove();
    out = true;
    const ms = pick([0, 0, 0, FRAME, 100, 400, 1500]);
    if (!ms) { put(); did(`an element was out and in again at once${copy}`); return; }
    did('an element was taken out');
    soon(ms, () => { put(); did(`an element was put back${copy}`); });
  }
  function glide() {                                           // a wheel or a finger: many small steps, slower and slower
    let d = between(8, 70) * (chance(0.5) ? 1 : -1);
    const step = () => { by(d); d *= 0.93; if (Math.abs(d) > 2) soon(FRAME, step); };
    step();
  }
  function jump() {
    const from = scrollY;
    scrollTo(0, between(0, room())); did('scrolled');
    if (chance(0.5)) soon(between(FRAME, 900), () => { scrollTo(0, from); did('scrolled'); });
  }
  function inBox() {
    const box = pick([...document.body.querySelectorAll('*')].filter(el => el.scrollHeight > el.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(el).overflowY) && shows(el)));
    if (!box) { glide(); return; }
    const from = box.scrollTop, d = between(20, 300) * (chance(0.5) ? 1 : -1);
    box.scrollTop += d; did('a box scrolled');
    if (chance(0.5)) soon(between(FRAME, 900), () => { box.scrollTop = from; did('a box scrolled'); });
  }
  // A page's script that scrolls in a frame of its own, ahead of the companions' (a smooth-scrolling library): they see
  // the page moved before the browser has told anyone.
  function byScript() {
    let left = chance(0.5) ? 1 : 20, d = between(5, 90) * (chance(0.5) ? 1 : -1);
    const step = () => { scrollBy(0, d); did('scrolled by a script'); if (--left > 0) scripts.push(step); };
    scripts.push(step);
  }
  const ACTS = [[4, () => by(between(10, 120) * (chance(0.5) ? 1 : -1))], [4, glide], [3, jump], [2, inBox], [2, byScript], [3, longer], [3, shorter], [4, takeOut],
    [1, () => { resize = width = pick(widths.filter(w => w !== width)); did('the window got another width'); }]];
  function act() {
    let k = random() * ACTS.reduce((sum, [w]) => sum + w, 0);
    ACTS.find(([w]) => (k -= w) <= 0)[1]();
  }
  // They set off by themselves too, but not often enough to meet all of this on the way.
  function send() {
    const free = Companions.regions().filter(r => r.free).map(r => r.id);
    if (free.length) Companions.showMe(pick(free), chance(0.4) ? 'near' : 'far').catch(e => console.error(e));
  }

  // ---------- what they stand on, and lose ----------
  const ways = new Map(), setOff = new Map(), lines = new Map(), watched = new Set(), midway = new Set();
  T.sent = (me, way) => { ways.set(me, way.route ? 'hops' : way); setOff.set(me, T.now); if (way !== 'falling') count.trips++; };
  // What a move needs: where it goes (`spot`), what it moves along and what it is still on, as groundGone in
  // runtime/index.js asks for them. there(): its place, or nothing once that is gone.
  const grounds = me => [['on the way to it', me.dest && baseOf(me.dest), me.dest], ['along it', me.along], ['still on it', me.anchor && baseOf(me.anchor)]]
    .filter(([, ledge]) => ledge).map(([role, ledge, spot]) => ({ role, id: ledge.id, ledge, there: () => (!spot || spotPoint(me, spot)) && ledge.geom() }));
  const nameOf = id => { const el = elementOf(id); return `${id}, <${el?.localName}> "${(el?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`; };

  // The runtime ends a move whose ground is gone (follow in runtime/index.js) and asks this first.
  T.lost = me => {
    const { role, id, ledge, there } = grounds(me).find(ground => !ground.there()) || {};
    if (!isLine(id)) { add(count.right, 'not a line of the page'); return; }
    if (ledge.geom()) { add(count.right, me.dest.rest === 'lean' ? 'nothing to lean on any more' : 'too short for its place now'); return; }
    const el = elementOf(id), photo = photograph(), then = photo.all.get(el), was = lines.get(id);
    // (Somebody who can't be seen on the way, in a wormhole, say, loses the line only when it comes out.)
    const gone = was ? T.now - was.at : 0, early = gone < 4 * FRAME ? '' : was.at < setOff.get(me) ? ' (gone before it set off)' : ` (gone ${Math.round(gone)} ms ago)`;
    const lost = { at: T.now, gone, id, el, photo, was, there, text: `${seconds(T.now)}  ${me.design.id}, ${ways.get(me) || 'a move of its own'}, ${role}: ${nameOf(id)}${early}` };
    if (!was || !then) { watched.add(lost); return; }          // (taken out, or gone before anybody saw it)
    const place = { ...was, x1: was.x1 + then.x - was.look.x, y: was.y + then.y - was.look.y };
    const { why, boxed } = hiddenIn(photo, el, place);
    if (!why || !unchanged(was.look, then)) { watched.add(lost); return; }
    // Out of view. With `ride` the page keeps the line somebody stands on or is on the way to, as long as only the
    // window scrolled; one in the middle of a route it doesn't keep, which is counted on its own.
    if (ride && why === 'scrolled out' && !boxed) {
      if (role === 'along it') { count.midway.lost++; midway.add({ me, at: T.now, text: lost.text }); return; }
      const only = was.width === innerWidth && was.scrollY !== scrollY && done.every(d => d.at < was.at || d.what.startsWith('scrolled'));
      // What stays on the screen while the page scrolls (a fixed bar, a sticky head that has stuck) didn't go out with the
      // page: the page moved against it, and what the website keeps is a line that scrolled out.
      const withPage = Math.abs(then.y - was.look.y - (was.scrollY - scrollY)) < 1;
      if (only && withPage) { wrong(lost, 'not kept though the page only scrolled'); return; }
      if (only) { add(count.right, 'on something that stays while the page scrolls under it'); return; }
    }
    add(count.right, why);
  };
  function wrong(lost, cause, more = '') {
    add(count.wrong, cause);
    finding(cause, `${lost.text}: ${cause}${more}; ${before(lost)}`);
  }
  // When what is new on the page came there. A line under another id is the lost one only in an element that came since: one
  // that was there all along and looks the same is a neighbor that moved up into its place (the next entry of a list).
  const came = new WeakMap(), went = new WeakMap();           // (went: when, from where and between which neighbors)
  new MutationObserver(records => {
    for (const r of records) {
      for (const n of r.removedNodes) went.set(n, { at: T.now, parent: r.target, prev: r.previousSibling, next: r.nextSibling });
      for (const n of r.addedNodes) came.set(n, T.now);
    }
  }).observe(document.body, { childList: true, subtree: true });
  const cameSince = (el, at) => { for (let n = el; n; n = n.parentElement) if (came.get(n) >= at) return true; return false; };
  // When an element went off the page (with what it was in), and when what another one came with was put there.
  const wentAt = el => { let n = el; while (n.parentNode) n = n.parentNode; return n === document ? null : went.get(n)?.at ?? null; };
  const cameAt = el => { let at = null; for (let n = el; n; n = n.parentElement) if (came.has(n)) at = Math.max(at ?? 0, came.get(n)); return at; };
  // For a second: whether the line is there again, under its own id or another.
  function lookAgain(lost) {
    let g = lost.there(), id = lost.id, el = lost.el;
    if (!g && lost.was) {
      for (const l of discoverLedges()) {
        const other = isLine(l.id) && l.id !== lost.id ? elementOf(l.id) : null, place = other && l.geom();
        if (!place || !cameSince(other, lost.was.at) || !sameLine(lost.was.page, { id: l.id, ...onPage(other, place) })) continue;
        g = place; id = l.id; el = other;
        break;
      }
    }
    if (!g) {
      if (T.now - lost.at < AGAIN) return;
      const then = lost.photo.all.get(lost.el);
      const why = !then ? 'taken out by the page' : lost.was && !unchanged(lost.was.look, then) ? 'changed by the page' : 'no place any more';
      if (why === 'no place any more') notes.push(`${lost.text}: no place for more than a second, though it is in view and looks the same; ${before(lost)}`);
      add(count.right, why);
      watched.delete(lost);
      return;
    }
    watched.delete(lost);
    // Under another id because its element was off the page when the website looked: taken out in one frame and a copy
    // put back in a later one. Then it really was gone, and what came is another one. (Out and in again between two
    // frames is the page drawing itself anew: that one has to keep its id.)
    const out = id === lost.id ? null : wentAt(lost.el), back = out === null ? null : cameAt(el);
    if (back !== null && back > out) { add(count.right, 'off the page for a frame or more, then a copy came'); return; }
    const line = measured(id, el, g), then = lost.photo.all.get(el);
    const place = then && { ...line, x1: line.x1 + then.x - line.look.x, x2: line.x2 + then.x - line.look.x, y: line.y + then.y - line.look.y };
    const verdict = sort({ was: lost.was?.look, then, now: line.look, sameId: id === lost.id, hidden: then && hiddenIn(lost.photo, el, place).why,
      around: then && sameAround(aroundIn(lost.photo, el, place), aroundIn(photograph(), el, line)) });
    if (verdict.right) add(count.right, verdict.right);
    else wrong(lost, verdict.wrong, ` (${id === lost.id ? 'there again' : `it's ${id} now, seen`} ${Math.round(T.now - lost.at)} ms later)`);
  }

  // ---------- where they are ----------
  let quietSince = null;
  const away = new Map(), unseen = new Map(), roomy = new Map(), told = new Set();
  function whereabouts(me) {
    const size = heightOf(me), y = me.y - me.jump, beyond = Math.max(-(me.x + size / 2), me.x - size / 2 - env.W, -y, y - size - env.H);
    // (Waiting on a line that is scrolled out is where it should be with `ride`.)
    const waits = me.held || me.riding, off = me.alpha > 0.05 && beyond > size && !waits, hidden = (me.alpha <= 0.05 || beyond > 0) && !waits;
    const since = (map, is) => { if (!is) map.delete(me); else if (!map.has(me)) map.set(me, T.now); return is ? T.now - map.get(me) : 0; };
    const id = me.design.id, tell = (cause, more) => { if (!told.has(id + cause)) { told.add(id + cause); finding(cause, `${seconds(T.now)}  ${id}, ${ways.get(me) || 'no trip yet'}: ${cause}, ${more}`); } };
    // (On its way to a place in view it is coming back: a slow one after the window got narrower, say.)
    const goal = me.moving && me.dest && spotPoint(me, me.dest), coming = goal && goal.x >= 0 && goal.x <= env.W && goal.y >= 0 && goal.y <= env.H;
    if (since(away, off) > (coming ? UNSEEN : NOWHERE)) tell('nowhere', `${Math.round(beyond)} px off the page for ${coming ? 'ten' : 'two'} seconds, at ${Math.round(me.x)}, ${Math.round(y)}, ${goal ? `on its way to ${me.dest.ledge.id} at ${Math.round(goal.x)}, ${Math.round(goal.y)}` : me.anchor ? `on ${me.anchor.ledge.id}` : 'on nothing'}`);
    since(unseen, hidden);
    // (Room for a while: with `ride` the website looks for a place only once a second, while the others move about.)
    const long = hidden && quietSince !== null ? T.now - Math.max(quietSince, unseen.get(me)) : 0;
    if (since(roomy, long > UNSEEN - ROOMY && freeRoom(me)) > ROOMY - FRAME && long > UNSEEN)
      tell('out of sight', `for ten seconds on a quiet page, the last three with room for it; ${me.anchor ? `on ${me.anchor.ledge.id}` : 'on nothing'}`);
    if (!hidden && me.alpha > 0.5) for (const one of midway) if (one.me === me && T.now > one.at + 100) { midway.delete(one); count.midway.back++; count.midway.longest = Math.max(count.midway.longest, Math.round(T.now - one.at)); }
  }
  // Room as the website sees it: it brings nobody back into a search field (spotFor in web/still.js). (Asked with random
  // numbers of its own, or the question would change what they do next.)
  function freeRoom(me) {
    const was = Math.random;
    Math.random = randomFrom(1);
    try { return !!chooseSpot(me, { near: { x: me.x, y: me.y }, filter: l => !l.pill }); } finally { Math.random = was; }
  }

  // A line that goes on in another element (the page drew a part of itself anew) has to be the same to the eye: it looks
  // as before, and it is where it was, or where the page's own changes put it, never on the other side of something
  // that stayed. Looked at for everybody, whether on the way or standing: who stands on a line that jumps, jumps.
  const lastSeen = new Map();
  function sameToTheEye(me, role, id, el, g) {
    const was = lastSeen.get(id), now = { el, at: T.now, ...measured(id, el, g) };
    lastSeen.set(id, now);
    // (Compared with what it was when last seen, by the page's changes since then. Only when that was a moment ago: a
    // line can be without a place for some frames while it is drawn anew, but one nobody was on for longer may have
    // been changed and drawn anew in between, rightly.)
    if (!was || was.el === el || T.now - was.at > SEEN || told.has(`jumped${id}`)) return;
    const since = was.at, alike = unchanged(was.look, now.look), stretch = sameStretch(was.el, el, went, n => came.get(n) >= since);
    if (alike && (stretch || (sameLine(was.page, now.page) && cameSince(el, since) && !was.el.isConnected))) return;
    told.add(`jumped${id}`);
    finding('jumped', `${seconds(T.now)}  ${me.design.id}, ${role}: ${nameOf(id)}: jumped, the line is in another element now that ${!alike ? 'doesn\'t look the same' : 'isn\'t where the old one was among those that stayed'}`
      + ` (from ${Math.round(was.page.x1)}, ${Math.round(was.page.y)} to ${Math.round(now.page.x1)}, ${Math.round(now.page.y)} on the page, last seen ${Math.round(T.now - was.at)} ms before)`);
  }
  function watch() {
    for (const lost of [...watched]) lookAgain(lost);
    for (const me of cast) {
      whereabouts(me);
      for (const { role, id, there } of grounds(me)) {
        const el = isLine(id) && elementOf(id), g = el && there();
        if (!g || !el.isConnected) continue;
        sameToTheEye(me, role, id, el, g);
        if (me.moving && !me.idle) lines.set(id, { ...measured(id, el, g), width: innerWidth, scrollY, at: T.now });
      }
    }
    for (const one of midway) if (quietSince !== null && T.now - Math.max(quietSince, one.at) > UNSEEN) { midway.delete(one); count.midway.late++; }
  }
  Companions.on('frame', watch);

  // ---------- the clock's hand ----------
  const phases = [['busy', BUSY], ['quiet', QUIET], ['busy', BUSY], ['quiet', QUIET]];
  let phase = -1, until = 0, next = 0;
  const report = () => ({ found, notes, count: { ...count, midway: { ...count.midway, open: midway.size } } });
  // Plays up to `frames` frames and gives the report so far, with `over` at the end of the round, or `resize` when the
  // window should get another width before it goes on.
  async function play(frames) {
    while (frames-- > 0) {
      await new Promise(done => T.realFrame(done));
      const now = scripts; scripts = [];
      for (const step of now) step();
      if (frames % 15 === 0) globalThis.__beat?.(((T.now - began) / 1000).toFixed(1));   // (a sign of life for scroll.mjs)
      T.step(FRAME);
      const due = todo.filter(d => d.at <= T.now);
      todo = todo.filter(d => d.at > T.now);
      for (const d of due) d.act();
      if (T.now >= until && !todo.length && !scripts.length) {
        const [name, ms] = phases[++phase] || [];
        if (!name) return { report: report(), over: true };
        until = T.now + ms; quietSince = name === 'quiet' ? T.now : null; next = T.now;
      }
      if (quietSince === null && T.now < until) {
        if (T.now >= next) { next = T.now + between(60, 1400); act(); }
        if (T.now >= sending) { sending = T.now + between(100, 700); send(); }
      }
      if (resize) { const w = resize; resize = null; return { report: report(), resize: w }; }
    }
    return { report: report() };
  }
  return { play };
}
