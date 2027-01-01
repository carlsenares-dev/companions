// What happens in the live preview (stage.js has the page and the messages): one runtime with the one
// companion somebody is drawing, in the small world of stage-world.js. By itself it plays a tour that repeats:
// along the floor and back, a dance with jumps, up to a shelf, where most sit down, and down again, with a
// rest in between where it looks around. All of it is the runtime's Show me (runtime/showme.js), so it
// does here what it will do on the screen. Moves that need another companion bring one of ours along,
// which leaves again. Or it does one animation of its design over and over, for as long as somebody wants that
// (stage-loop.js has the rounds): then there is no tour, and a newer design goes on with it.
//
// A design counts as good once it has been drawn without an error. One that fails is named, and the last
// good one is back: the one before it, or itself when only a move failed, which it then no longer does
// here. If that fails as well, the stage stays empty until the next design.
//
// While it rests no design is looked at: the newest is, once the rest is over.
import { createRuntime } from '../runtime/index.js';
import { effective } from '../runtime/own.js';
import { ability } from '../engine/abilities.js';
import { loadDesigns } from '../engine/designs.js';
import { STILL } from '../engine/activity.js';
import { ownFight } from '../engine/catalog.js';
import { clockNow, later } from '../engine/clock.js';
import { Cancelled, clamp, rand, still, wait } from '../engine/core.js';
import { applyRest, drawCompanion, holdIdle, makeCompanion, spotPoint, spotScale } from '../engine/companion.js';
import { placeOf } from '../engine/hat-place.js';
import { EVERYONE } from '../engine/made-name.js';
import { OUTFITS, outfitHere } from '../engine/outfits.js';
import { hatOf } from '../engine/own-file.js';
import { plays } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { clearOf } from '../engine/pointer.js';
import { holdSkins } from '../engine/skins.js';
import { arrive, fallDown, hopTo, travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { beginsWith, goRound, lookOn } from './stage-loop.js';
import { STAGE as ID } from './stage-name.js';
import { createStageWorld, fitStage, highWithPointer, measure, roomFor, sizesFor, spaceOf } from './stage-world.js';

// The tour: Show me keys (those it doesn't have, or that don't fit, are left out), and whether it is to
// stay on the floor or come down to it.
const TOUR = [{ key: 'far', floor: true }, { key: 'far', floor: true }, { key: 'dance.jumpy' }, { key: 'far' }, { key: 'far', floor: true }, { key: 'wander' }];
const PAUSE = [1600, 3400];                                    // ms between two of them
const AGAIN = 350;                                             // ms after a new design until the tour goes on
const SHUT = 260;                                              // ms its eyes are shut when it's asked to blink
const HOP = 'hop', RISES = 160;                                // besides the Show me keys: once on the spot; ms from sitting to that
const ACROSS = new Set(['leap']), ASIDE = 16;                  // hops that on the spot are only the plain one: they go this many of its pixels aside
const NEAR = 'near';                                           // the key that shows how it walks. (Show me's own is a short trip to anywhere, often only a step or two)
const POINTER = 'pointer', ACROSS_AT = 0.7, OVER = 5;          // the key for playing with the pointer. One of ours is this far across, from its side, and so many of its pixels over its head
const NOTHING = 4000;                                          // ms until it looks again, when none of them can be played
const TRIES = 2;                                               // other places on the floor where a move is tried that came to nothing
// Who comes for a game or a fight that needs another: someone who can take the other part. (Its own things name
// theirs: `partners` in the ability.)
const PARTNERS = { 'fight.duel': 'bit', 'party.join': 'bit', 'basketball.catch': 'clawd', 'basketball.throw': 'recycle-bin' };

// canvas; view(): the frame now, { width, height, dpr, unit } in canvas pixels; scenery(fit): draws the floor and
// the shelves, and shows the canvas so much smaller as the fit says (`zoom`); pretend(at): shows a pointer of ours with its tip there, or none (null); tell(type, data): a message to the
// editor; check(design, scenes): { design, notes, scenes } or an error with a `code`. bring(ids): our own companions' designs; clock: the
// runtime's (tests).
export function createShow({ canvas, view, scenery, pretend = () => {}, tell, check, bring = ids => loadDesigns(ids), clock }) {
  const world = createStageWorld(), worn = { block: null, blocks: [], skin: 'original', head: 'none', made: null };       // made: the hat that somebody makes, when it has that on
  let runtime = null, sizes = null, fit = null;
  let current = null, good = null;                             // { n, design, scenes, notes, begins, shown, off, broken }: on the stage, and the last good one
  let next = null, back = null, working = null;                // a design that came, one to bring back, and the work on them
  let resting = false, calm = false, tourWanted = null, asked = false, gone = false;
  let playing = null, turns = 0;                               // the Show me under way (or HOP), and how many aren't over
  let ticket = 0, at = 0, asks = 0;                            // whose turn it is, where the tour is, and what was asked for last
  // The animation it does over and over: { id, call, told, on, picture, c, run, way, seen, from, over }, or null. call: who
  // still waits for an answer; told: the editor heard that it began; on: the look of the picture that is on, as the editor
  // heard it last; picture: the number of the one its next companion is to begin with, if one was asked for; c: the companion
  // that does it (null: it has to begin); run: that one's run, null when it was cut short. The others are for stage-loop.js.
  let loop = null;
  let bare = false;                                            // it does one on the floor, so no shelves are drawn, until it's on the way to somewhere again

  const me = () => runtime?.inspect.all[ID];
  const onStage = () => !!runtime && runtime.inspect.cast.includes(me());

  // ---------- designs ----------
  // As it runs in here: under its id here, with the animations somebody drew for it among its moves. (The frame is a page
  // of its own, so nobody else loads what plays them: engine/plays-here.js.) Those with things in them go in the way they do in the app.
  function running({ design, scenes = [] }) {
    const its = withPlays({ ...design, id: ID });
    return scenes.length ? effective(its, { scenes }, undefined, me()?.design).design : its;
  }
  // The latest one counts: what came before it and hasn't been looked at yet is left out.
  // begins: { id, picture }, the picture one of its animations is to begin with if it goes on with that, or null. scenes: its animations with
  // things in them, as a text too, if there are any.
  function show(n, text, begins = null, scenes = undefined) { next = { n, text, begins, scenes }; take(); }
  function take() {
    if (working || resting || !(next || back)) return;         // (with nothing to do it would be over before `working` is set, for good)
    working = (async () => {
      while (!gone && !resting && (next || back)) {
        const job = next ?? back;
        if (job === next) next = null; else back = null;       // (the one to bring back waits until a newer one is there: putOn)
        try { await (job.text === undefined ? putOn(job) : read(job)); } catch (e) { console.error(e); }
      }
      working = null;
    })();
  }
  async function read({ n, text, begins, scenes }) {
    let checked;
    try { checked = await check(JSON.parse(text), ...(scenes === undefined ? [] : [JSON.parse(scenes)])); }
    catch (e) { tell('refused', { design: n, code: String(e?.code ?? 'unreadable'), text: String(e?.message ?? e), notes: [] }); return; }
    if (next) return;                                          // a newer one came meanwhile
    if (resting) { next = { n, text, begins, scenes }; return; }       // ... or the rest began
    await putOn({ n, design: checked.design, scenes: checked.scenes, notes: checked.notes ?? [], begins, broken: new Set() });
  }
  let arriving = null, settled = null;                         // the one that takes the stage now; done once it wears and measures what it's to
  async function putOn(entry) {
    let done;
    settled = new Promise(resolve => { done = resolve; });
    try { await takeStage(entry); } finally { settled = null; done(); }
  }
  async function takeStage(entry) {
    entry.shown = entry.off = false;
    arriving = entry;
    try {
      if (runtime) await runtime.replaceDesign(ID, running(entry)); else await begin(entry);
    } catch (e) {                                              // (its moves can't be had: whoever was there still is)
      tell('failed', { design: entry.n, key: null, text: String(e?.message ?? e), empty: !onStage() && !back });
      return;
    }
    if (gone || entry.off) return;                             // (it failed as it came)
    runtime.setCompanion(ID, { activity: STILL, skin: worn.skin, block: worn.block, outfit: { head: worn.head, body: 'none' } });
    refit();
    if (entry.off) return;
    back = null;
    if (!onStage()) { runtime.setOnScreen(ID, true); run(); }  // (a still picture counts from here on)
    asked = false; hold();                                     // (a move that was asked for ended with the one before)
    if (!loop) soon(AGAIN);
  }
  async function begin(entry) {
    sizes = sizesFor(view().unit);
    world.set(view(), { floor: { x1: 0, x2: view().width, y: view().height }, shelves: [] });
    runtime = await createRuntime({ canvas, world, input, clock, designs: { [ID]: running(entry) },
      options: { companions: [ID], pixelScale: sizes.pixelScale, gatherings: 'never', language: 'en' } });   // (what is built in: nobody loads a language here)
    if (gone) { runtime.destroy(); return; }
    runtime.setBlocks(worn.blocks);
    if (worn.made) bringIn();
    current = entry;
    runtime.on('change', change => {
      if (change.type === 'designs' && change.id === ID) { current = arriving; playing = null; carryOn(); }
      if (change.type === 'failed' && change.id === ID) failed(change.text);
      if (change.type === 'visit' && !change.on) queueMicrotask(() => sendHome(change.id));
    });
    runtime.on('showMe', ({ id, key, playing: on }) => {
      if (id !== ID) return;
      if (on) { turns++; playing = key; } else if (--turns === 0) playing = null;
      if (on || !turns) tell('playing', { key: playing });
    });
    runtime.on('frame', now => { drawn(); shut(now); if (leading) lead(); if (loop) look(); });
  }
  // Asked to blink: for a while its next blink is always about to begin, so it's long enough to be seen.
  let shutting = null;                                         // since when
  function shut(now) {
    if (shutting === null || !onStage()) return;
    shutting ||= now;
    if (now - shutting < SHUT) me().nextBlink = now; else shutting = null;
  }
  function drawn() {
    if (!current || current.shown || !onStage()) return;
    current.shown = true;
    good = current;
    report();
  }
  // It's off the stage (runtime/index.js: fail). A move that failed once isn't played again.
  function failed(text) {
    const entry = current, key = loop?.c ? loop.id : playing;
    entry.off = true;
    end('failed');
    const to = !entry.shown ? (good === entry ? null : good) : entry.broken.has(key) ? null : entry;
    if (entry.shown) entry.broken.add(key);
    ticket++;
    back = to;
    tell('failed', { design: entry.n, key, text, empty: !to });
    if (to) queueMicrotask(take);
  }

  // ---------- its size and its world ----------
  // One whose drawing can't even be measured has failed.
  function refit() {
    const space = view();
    if (gone || !current || !me() || !space.width || !space.height) return;
    const was = JSON.stringify(fit);
    let body;
    try { body = measure(me()); } catch (e) {
      console.error(e);
      if (onStage()) runtime.commands.remove(ID);
      failed(String(e?.message ?? e));
      return;
    }
    fit = fitStage(space, body, sizes);
    world.set(spaceOf(space, fit), fit);
    if (loop && playOf(me(), loop.id)?.as !== 'travel') world.offer([]);
    draw();
    runtime.setOptions({ size: sizes.option(fit.size) });
    run();
    if (was === JSON.stringify(fit)) return;
    if (fit.still) end('room'); else if (loop?.c && !settled) goOn();   // (its way may have another end now)
    if (current.shown) report();
  }
  const draw = () => scenery(bare ? { ...fit, shelves: [] } : fit);
  function shelves(on) { if (bare === on) { bare = !on; draw(); } }
  function run() {
    if (!runtime || !fit || gone) return;
    if (!resting && !fit.still) { runtime.start(); return; }
    runtime.stop();
    if (fit.still && !resting) picture();
  }
  // One that is too big to move about in here, as large as a whole pixel each allows.
  function picture() {
    const { width, height, dpr } = view(), still = makeCompanion(me().design, 1), pen = canvas.getContext('2d');
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(still, { look: me().look, outfit: outfitHere(me()), x: Math.round(width / 2), y: fit.floor.y });
    try { drawCompanion(still, 0); } catch (e) { failed(String(e?.message ?? e)); return; }
    drawn();
  }
  const keys = () => runtime.showMe.list(ID).map(entry => entry.key);
  function report() {
    const all = keys();
    tell('shown', { design: current.n, notes: current.notes, still: fit.still, size: fit.size / spaceOf(view(), fit).unit, keys: all,
      noRoom: all.filter(key => !roomFor(fit, me(), key)) });
  }

  // ---------- what it does ----------
  const touring = () => !loop && (tourWanted ?? !calm);
  const playable = key => !current.broken.has(key) && keys().includes(key) && roomFor(fit, me(), key);
  // The next step of the tour in `ms`, unless something else begins before.
  function soon(ms) {
    const mine = ++ticket;
    later(() => { if (mine === ticket && touring() && onStage()) step(mine); }, ms);
  }
  async function step(mine) {
    for (const _ of TOUR) {
      const { key, floor } = TOUR[at % TOUR.length];
      if (floor) keepLow(); else world.offer();
      const { played } = playable(key) ? await runtime.showMe.play(ID, key) : { played: false };
      if (mine !== ticket) return;                             // cut short: the tour goes on with this step later
      at++;
      if (played) { soon(rand(...PAUSE)); return; }
    }
    soon(NOTHING);
  }
  // The floor is all there is to go to, but for the shelf it is on.
  const keepLow = () => world.offer([me().anchor?.ledge.id]);
  // Asked for in the editor: now, whatever else it does. A pest needs more room beside it than there is
  // on a shelf, for example, so a move that comes to nothing is tried from the floor.
  // `call` is the number the editor knows the answer by.
  async function play(key, call) {
    const answer = (played, reason = null) => tell('played', { call, played, reason }), turn = ++asks;
    await working;
    if (turn !== asks) return answer(false, 'replaced');
    if (resting) return answer(false, 'paused');
    if (gone || !onStage()) return answer(false, 'empty');
    if (key !== HOP && !keys().includes(key)) return answer(false, 'unknown');
    if (current.broken.has(key)) return answer(false, 'failed');
    if (!roomFor(fit, me(), key)) return answer(false, 'room');
    end('replaced'); shelves(true);
    const mine = ++ticket;
    asked = true; hold();
    letGo();
    let result;
    try {
      const partner = PARTNERS[key] ?? (ownFight(me().design).includes(key) ? PARTNERS['fight.duel'] : null), friend = partner ?? ability(key)?.partners?.[0];
      if (friend) await invite(friend).catch(e => { if (partner) throw e; console.error(e); });   // (its own thing it does alone then)
      if (mine !== ticket) { if (!gone) answer(false, 'replaced'); return; }   // (something else was asked for while the friend came)
      for (let tries = 0; ; tries++) {
        world.offer(key === NEAR ? [] : null);                  // (how it walks is seen on the floor, so that is all there is then)
        if (key === POINTER) { leading = mine; led = null; lead(); }
        result = key === HOP ? await perform(key, hop) : key === NEAR ? await perform(key, stroll, { low: true }) : await runtime.showMe.play(ID, key, partner ? { with: partner } : {});
        if (result.reason !== 'nothing' || tries === TRIES || mine !== ticket) break;
        keepLow();
        await runtime.showMe.play(ID, 'far');
        if (mine !== ticket) break;
      }
    } catch (e) { result = { played: false, reason: 'partner' }; console.error(e); }
    if (leading === mine) letGo();
    if (gone) return;
    if (result.played && mine !== ticket) answer(false, 'replaced'); else answer(result.played, result.reason);
    if (mine !== ticket) return;
    asked = false; hold();
    soon(rand(...PAUSE));
  }

  // ---------- one animation, over and over ----------
  // That one of design n, from the next frame on (so of a thousand at once only the last begins), until something else is
  // asked for: null, a move, or a design without it. The answer comes with its first picture. One that rests in the skin it
  // wears doesn't begin; under way it stands there for as long as it wears that. picture: the number of the one to begin
  // with. It counts once for each design: the design can have brought it along, and then this one has begun with it already.
  function repeat(id, n, call, picture) {
    const answer = (reason = null) => tell('played', { call, played: !reason, reason });
    if (gone) return;
    if (id === null) { asks++; end('stopped'); answer('stopped'); return; }
    if (typeof id !== 'string') { answer('unknown'); return; }
    if (n !== current?.n || current.off || !onStage()) { answer('dropped'); return; }
    const play = playOf(me(), id), why = !play ? 'unknown' : current.broken.has(id) ? 'failed' : fit.still ? 'room' : !plays(me(), play) ? 'skin' : null;
    if (why) { answer(why); return; }
    asks++;
    const isNew = beginsWith(play, picture) !== undefined && current.begins?.id !== id;
    if (isNew) current.begins = { id, picture };
    if (loop?.id !== id) {
      const way = loop?.way;
      end('replaced', { stands: false });
      loop = { id, way, told: false, on: null, picture, c: null, run: null };
      ticket++; asked = false;
      letGo(); hold(); shelves(false);
    } else {
      tellCaller('replaced');
      // Restart after drawing the current frame. Cancelling between frames can take
      // off the old picture before the new run has put its first one on.
      if (isNew) { loop.picture = picture; loop.seen = false; }
    }
    if (loop.told && loop.seen) answer(); else loop.call = call;
  }
  const playOf = ({ design }, id) => design.plays?.find(play => play.id === id);
  // Whoever waits hears that it's seen, or why it won't be.
  function tellCaller(reason = null) {
    const { call } = loop;
    if (call === undefined) return;
    loop.call = undefined;
    tell('played', { call, played: !reason, reason });
  }
  // Every frame: it has to begin, also again when something in here cut it short (a floor that jumped), or it's seen now.
  function look() {
    const c = me();
    if (!c) return;
    if (loop.c !== c || !loop.run || loop.picture !== undefined) { goOn(); return; }
    const on = lookOn(c, loop);
    if ((on || c.around?.play.id === loop.id) && !loop.seen) {
      loop.seen = true;
      tellCaller();
      if (!loop.told) tell('looping', { key: loop.id, reason: null });
      loop.told = true;
    }
    mark(on);
  }
  // Which picture is on, for whoever wants to know.
  function mark(on) { if (on !== loop.on) tell('picture', { look: loop.on = on }); }
  // A new design has the stage: one with the same animation goes on with it, before anything else of it is seen.
  function carryOn() {
    if (!loop) return;
    if (current.begins?.id === loop.id) loop.picture = current.begins.picture;
    if (!playOf(me(), loop.id) || current.broken.has(loop.id)) end('gone', { stands: false }); else if (loop.c) goOn();
  }
  // It begins, or goes on from where it is, or was as the design before: seen from the side its pictures are for, if that
  // one's were too, also when it was turning just then. (After one that hadn't begun yet: where the one before that was.)
  function goOn() {
    const mine = loop, c = me(), was = mine.c, play = playOf(c, mine.id), ready = settled;
    if (was !== c || mine.picture !== undefined) c.playFrom = beginsWith(play, mine.picture);
    const view = was && (playOf(was, mine.id)?.view === play.view ? play.view : was.view);
    Object.assign(mine, { picture: undefined, c, seen: mine.seen && was === c, from: was && (mine.from ?? { x: was.x, y: was.y, view, face: was.face }) });
    runtime.commands.run(c, async g => {
      await ready;
      still(g);
      Object.assign(mine, { over: fit.over, room: fit.rooms?.[mine.id] });
      shelves(play.as === 'travel');
      world.offer(play.as === 'travel' ? null : []);
      if (play.as === POINTER) {
        const at = besideIt();
        hear?.({ type: 'move', pointerType: 'mouse', ...at });
        pretend(at);
      }
      try {
        const why = await goRound(g, play, mine);
        if (loop === mine) end(why);
      } finally {
        if (play.as === POINTER) { hear?.({ type: 'out' }); pretend(null); }
      }
    }, { snap: false });
    const run = mine.run = c.running;
    run.then(() => { if (mine.run === run) mine.run = null; });
  }
  // It's over, and the companion stands there. (stands: whether nothing else is to come at once.)
  function end(reason, { stands = true } = {}) {
    if (!loop) return;
    tellCaller(reason);
    mark(null);
    const { told, c } = loop;
    loop = null;
    if (c) c.playFrom = undefined;
    if (told) tell('looping', { key: null, reason });
    if (touring()) shelves(true);
    if (!stands || !onStage()) return;
    if (c) runtime.commands.run(me(), async g => { if (!me().anchor) await fallDown(g); world.offer(); }, { snap: false });
    hold();
    if (touring()) soon(rand(...PAUSE));
  }

  // ---------- the pointer it plays with ----------
  // Only while it was asked to: the person's own where that is in here, and until it comes, or when it's gone again, one of
  // ours on the other side, which stays where it is.
  let hear = null, theirs = null, ours = null, led = null, leading = 0;   // the runtime's ear for input; where each of them is; the one it was told of last; the turn it's for
  const input = { subscribe(listener) { hear = listener; return () => { hear = null; }; } };
  function lead() {
    const at = theirs ?? (ours ??= besideIt());
    if (at === led) return;
    if (!led || (led === ours) !== (at === ours)) { if (at === ours) keepLow(); else world.offer(); }   // (ours is over the floor, theirs can be over a shelf)
    led = at;
    hear?.({ type: 'move', pointerType: 'mouse', ...at });
    pretend(theirs ? null : ours);
  }
  function letGo() {
    if (!leading) return;
    leading = 0; ours = led = null;
    hear?.({ type: 'out' });
    pretend(null);
  }
  function besideIt() {
    const { width, unit } = spaceOf(view(), fit), c = me();
    return { x: Math.round(width * (c.x < width / 2 ? ACROSS_AT : 1 - ACROSS_AT)), y: Math.round(Math.max(2 * unit, fit.floor.y - highWithPointer(c) - clearOf(c) - OVER * c.s)) };
  }

  // Once up and down on the spot. One that sits gets up and sits down again. (Show me has none: there it first walks or
  // flies somewhere.)
  async function hop(c, g) {
    const spot = c.anchor;
    if (c.pose.sit) { applyRest(c, { ...spot, rest: 'stand' }); await wait(RISES, g); }
    const to = ACROSS.has(c.design.moves?.hop) ? aside(c, spot) : spot;
    await hopTo(() => spotPoint(c, to), g, spotScale(c, to), true);
    arrive(c, to);
  }
  // Along the floor, to the end that is farther away.
  const stroll = (c, g) => travelTo({ ...aside(c, c.anchor, Infinity), rest: 'stand' }, g);
  // A place beside it on what it stands on, on the side with more room, `by` of its pixels away or as far as there is.
  function aside(c, spot, by = ASIDE) {
    const { x1, x2 } = spot.ledge.geom(), edge = Math.min(c.shapes.normal.bw * c.s / 2, (x2 - x1) / 2), left = spot.dx > (x2 - x1) / 2;
    return { ...spot, dx: clamp(spot.dx + (left ? -1 : 1) * by * c.s, edge, x2 - x1 - edge) };
  }
  // Something it does in here that isn't in Show me. One that is on its way somewhere (or was, when its new design came)
  // comes down first. low: so does one that isn't on the floor.
  function perform(key, does, { low = false } = {}) {
    return new Promise(answer => {
      const c = me(), over = reason => { if (playing === key) playing = null; answer({ played: !reason, reason }); };
      runtime.commands.run(c, async g => {
        playing = key;
        try {
          if (!c.anchor || (low && c.anchor.ledge !== FLOOR)) await fallDown(g);
          await does(c, g);
          over(null);
        } catch (e) {
          if (e instanceof Cancelled) over('replaced'); else answer({ played: false, reason: 'failed' });   // (failed() is to see what it was)
          throw e;
        }
      }, { snap: false });
      c.running.then(() => answer({ played: false, reason: 'replaced' }));   // (something else began before it did)
    });
  }
  const bringIn = () => runtime.setHats(worn.made ? [{ ...worn.made, for: EVERYONE }] : [], placeOf);
  async function invite(id) {
    if (!runtime.getCompanions().includes(id)) await runtime.addDesign((await bring([id]))[id]);
  }
  function sendHome(id) {
    if (!gone && id !== ID && runtime.getCompanions().includes(id) && !runtime.inspect.cast.some(c => c.design.id === id)) runtime.removeDesign(id);
  }
  // With reduced motion set in the system it stands, and what its drawing does by itself is held, until
  // it's asked for something.
  function hold() { const on = calm && !asked && !loop && !touring(); holdIdle(on); holdSkins(on); }

  return {
    show, play,
    loop: repeat,
    refit() { if (onStage()) refit(); },                       // (else the next design is measured as it comes)
    wear({ hat = 'none', skin = 'original', block = null, blocks = [] } = {}) {
      const had = worn.made;
      worn.made = typeof hat === 'object' ? hatOf(hat) : null;
      worn.head = worn.made?.id ?? (Object.hasOwn(OUTFITS.head, hat) ? hat : 'none');
      worn.skin = String(skin);
      worn.block = block;
      worn.blocks = blocks;
      runtime?.setBlocks(blocks);
      if (runtime && (had || worn.made)) bringIn();
      if (!onStage()) return;
      runtime.setCompanion(ID, { skin: worn.skin, block: worn.block, outfit: { head: worn.head } });
      refit();
    },
    blink() { shutting = 0; },
    pointer(at) { theirs = at; },                              // where the person's own is in here, null when it isn't
    tour(on) { tourWanted = !!on; if (!loop) shelves(true); hold(); if (on) soon(0); },
    // (Over a rest the runtime forgets where the pointer is.)
    rest(on) { resting = !!on; led = null; run(); take(); },
    reducedMotion(on) { calm = !!on; hold(); if (!calm) soon(AGAIN); },
    current: () => current?.n ?? 0,
    runtime: () => runtime,                                    // (for tests)
    async destroy() { gone = true; ticket++; next = back = null; await runtime?.destroy(); },
  };
}
