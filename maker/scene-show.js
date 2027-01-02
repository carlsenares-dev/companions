// What happens in the menu's big picture (scene.js has the page and the messages): one runtime with the companions a page of the
// menu is about, in the small worlds of scene-world.js. They stand there at Still, so nothing happens by itself but what their
// drawings do, until a move is asked for: then one plays, once, by the runtime's Show me (runtime/showme.js), and scene-moves.js
// says where it begins and who comes along for it. What was put up last stays wanted: a move that took another scene, or left
// them standing elsewhere, says so when it's over (`moved`), and whoever asked puts it up again.
//
// Every design is looked at by itself (scene-check.js). One that isn't right, can't have its moves, or fails while it is drawn
// is missing in the scene, by name, and the others stay. A better one under its id brings it back.
import { createRuntime } from '../runtime/index.js';
import { can, possible } from '../engine/catalog.js';
import { clockNow } from '../engine/clock.js';
import { holdIdle, snapShape, spotPoint } from '../engine/companion.js';
import { clamp, env, tick } from '../engine/core.js';
import { loadDesigns } from '../engine/designs.js';
import { withPlays } from '../engine/plays.js';
import { placeOf } from '../engine/hat-place.js';
import { colorParts, hatOf, isForSome } from '../engine/own-file.js';
import { outfitHere } from '../engine/outfits.js';
import { settingsOf } from '../engine/settings.js';
import { ownLook } from '../engine/look-over.js';
import { holdSkins } from '../engine/skins.js';
import { arrive, parachuteTo } from '../engine/travel.js';
import { props } from '../engine/stage.js';
import { FLOOR, discoverLedges } from '../engine/world.js';
import { bodyOf, finest, hangsAt, lineUp } from '../ui/menu/line-up.js';
import { placeOutside } from '../runtime/edges.js';
import { showsHere } from './scene-keys.js';
import { TWIN, company, friendOf, needsOf, prepare } from './scene-moves.js';
import { SCENES, createSceneWorld, layOut, rowId, sizeIn } from './scene-world.js';
import { highWithPointer, measure } from './stage-world.js';

env.MAX_S = 14;                                                // (larger than on a screen: one alone is to fill the picture. This page has no other runtime)
const AWHILE = 300;                                            // ms after which a new scene counts as seen, also when nothing is drawn
const COMES_DOWN = 9000;                                       // ms a parachute takes at most
const FRIEND_WAIT = 9000;                                      // ms for a design that is needed for a move
const NO_FRIEND = new Error('The friend did not arrive.');
const STILL = 'still', JOINS = 'background';                   // the levels of those who only stand there, and of those who take part when somebody else begins something
const PALE = 0.28;                                             // how much is left to see of those who are hidden on the screen
const ELSEWHERE = 2;                                           // so many of its pixels beside its place a companion isn't in it any more
const NOBODY = { left: 9, right: 9, up: 24 };                  // the room for one that can't be measured
// What it has on when nothing is chosen. Said each time, because what isn't said stays as it was: whatever is only tried on comes off again.
const PLAIN = { skin: 'original', paint: {}, outfit: { head: 'none', body: 'none' }, parachute: { color: 'match', pattern: 'plain' }, block: null, plays: {} };
const NONE = '[null,null]';                                    // nobody is under the pointer
const STAYS = 2300, MOVES = 650;                               // ms our pointer rests in a place, and takes to the next
const OVER = 11, WAVE = 3;                                     // how far above its head that is, in its pixels, and how far it goes up on its way

// canvas; view(): the picture now, { width, height, dpr, unit, floorHigh } in canvas pixels (and square: scene-world.js, sizeIn); scenery(boxes, floor): draws the scene's
// boxes and the floor; pretend(at): shows a pointer of ours with its tip there, or none (null); tell(type, data): a message to the menu;
// check(design): the design that may run in here, or it throws; bring(ids): our own companions' designs; clock: the runtime's (tests).
export function createSceneShow({ canvas, view, scenery, pretend = () => {}, darkens = () => {}, tell, check, bring = ids => loadDesigns(ids), clock }) {
  const world = createSceneWorld();
  let runtime = null, beginning = null;
  let wanted = null;                                           // what the menu wants to see: { scene, cast: [{ id, settings }], front, size, hidden }
  let up = null, now = null;                                   // which of those was put up last, and what is there: the same, and beam and needs (scene-moves.js)
  let turn = 0;                                                // counts whatever ends a move
  let resting = false, needsFit = false, calm = false, playing = false, gone = false;
  let round = 0;                                               // whose turn it is in a line
  let shade = '#A9B4C2', shared = [], building = [], made = [];                            // made: the hats of hats()
  const slots = new Map();                                     // id -> where it belongs: { at: 0..1 along the floor or its shelf, row: 0 (the floor), 1, … }
  const coming = new Map(), wrong = new Set();                 // id -> its newest design being looked at, a promise; those that can't be shown

  const idOf = me => me.design.id;
  const one = id => runtime?.inspect.all[id];
  const cast = () => runtime?.inspect.cast ?? [];
  const ids = list => list.map(({ id }) => id);

  // ---------- designs ----------
  // The newest design for a companion counts. A move that is on ends when it's that one's.
  function design(id, n, text) {
    const mine = { n }, before = coming.get(id)?.done;
    mine.done = (async () => {
      await before;
      if (coming.get(id) !== mine || gone) return;
      try {
        const checked = await check(JSON.parse(text));
        if (checked.id !== id) throw new Error('This is another companion.');
        if (coming.get(id) !== mine || gone) return;
        await putIn(checked);
        wrong.delete(id);
        refresh(id);
      } catch (e) {
        if (gone || coming.get(id) !== mine) return;
        wrong.add(id);
        if (one(id) && cast().includes(one(id))) runtime.commands.remove(id);
        tell('refused', { id, n, code: String(e?.code ?? 'error'), text: String(e?.message ?? e) });
      }
    })();
    coming.set(id, mine);
  }
  const given = new Map();                                     // id -> its design as it came, with its `scenes` (scene-check.js)
  function putIn(design) {
    const { scenes, ...rest } = design;
    let it = withPlays(rest);
    given.set(it.id, design);
    return inTurn(it.id, async () => {
      // (The way they go in in the app, which only somebody who has such an animation needs.)
      if (scenes) { const { effective } = await import('../runtime/own.js'); it = effective(it, { scenes }, undefined, one(it.id)?.design).design; }
      if (!runtime) { beginning ??= begin(it); await beginning; if (one(it.id)) return; }
      if (runtime.getCompanions().includes(it.id)) await runtime.replaceDesign(it.id, it); else await runtime.addDesign(it);
    });
  }
  // The menu's design for a companion and ours, for a move that needs it, or the same one for two moves: each waits for the one before.
  const turns = new Map();                                     // id -> the last of them, a promise
  function inTurn(id, does) {
    const its = (turns.get(id) ?? Promise.resolve()).catch(() => {}).then(does);
    turns.set(id, its);
    return its;
  }
  async function begin(it) {
    put(layOut('close', space(), 5));
    try {
      runtime = await createRuntime({ canvas, world, input, clock, designs: { [it.id]: it }, weather: () => import('../engine/weather/index.js'),
        options: { companions: [], pixelScale: view().unit, gatherings: 'never', language: 'en', place } });   // (what is built in: nobody loads a language here)
    } catch (e) { beginning = null; throw e; }
    if (gone) { runtime.destroy(); return; }
    runtime.on('change', change => { if (change.type === 'failed') failed(change); });
    runtime.on('frame', drawn);
    runtime.on('hitRegions', regions => { boxes = regions; });
    if (snowing) runtime.setOptions({ weather: snowing });
    runtime.setBlocks(building);
    runtime.setColors(shared);
    if (made.length) runtime.setHats(made, placeOf);
    hold(); run();
  }
  // A frame has no files. Check each recipe before giving it to this runtime.
  function blocks(given) {
    building = Array.isArray(given) ? given : [];
    runtime?.setBlocks(building);
  }
  function colors(given) {
    shared = (Array.isArray(given) ? given : []).map(color => colorParts({ for: 'everyone', color })?.color).filter(Boolean);
    runtime?.setColors(shared);
  }
  // The hats that people made, for whoever has one of them on: in the place of those before. One that isn't a hat is left out.
  function hats(given) {
    made = (Array.isArray(given) ? given : []).flatMap(one => { const hat = isForSome(one?.for) && hatOf(one); return hat ? [{ ...hat, for: one.for }] : []; });
    if (!runtime) return;
    runtime.setHats(made, placeOf);
    if (now && !playing) fit();
  }
  // Another design took its place where it was, without what this page did to it.
  function refresh(id) {
    if (playing || !now?.cast.some(entry => entry.id === id) || !cast().includes(one(id))) return;
    fit(); color();
    if (now.scene === 'chute') hang(one(id)); else settleDown(one(id));
  }
  function failed({ id, text }) {
    if (wanted?.cast.some(entry => entry.id === id)) wrong.add(id);
    tell('failed', { id, text: String(text) });
  }
  const missing = () => wanted.cast.filter(({ id }) => wrong.has(id) || !one(id)).map(({ id }) => id);

  // ---------- the scene ----------
  const space = () => { const { width, height, unit, dpr, floorHigh, square } = view(); return { width: Math.max(1, width), floor: Math.max(1, height - floorHigh), unit, dpr, square }; };
  function put({ world: parts, boxes: all }) { const { width, height, dpr } = view(); world.set({ width: Math.max(1, width), height: Math.max(1, height), dpr }, parts); scenery(all, parts.floor.y); }

  // What the menu wants to see from now on. The newest is always put up and answered, also when a move is ended or asked for meanwhile.
  let arriving = Promise.resolve();                            // until it is there
  function show({ scene, cast: list, front = null, size = 5, hidden = false, call }) {
    ends(); hold();
    const mine = wanted = { scene: SCENES.includes(scene) ? scene : 'close', cast: list.map(({ id, settings }) => ({ id, settings })), front, size: Number(size) || 5, hidden: !!hidden };
    arriving = (async () => {
      await Promise.all(ids(list).map(id => coming.get(id)?.done));
      if (mine !== wanted || gone) return;
      if (runtime) {
        try { putUp({ ...wanted }); } catch (e) { console.error(e); }
        up = wanted;
        await seen();
      }
      if (mine === wanted && !gone) tell('shown', { call, missing: missing() });
    })();
  }
  function putUp(next) {
    const before = now, here = cast().map(idOf), them = ids(next.cast).filter(id => one(id) && !wrong.has(id));
    now = { beam: false, needs: null, ...next };
    for (const id of here) if (!them.includes(id)) runtime.commands.remove(id);
    them.forEach((id, i) => slots.set(id, { at: now.scene === 'wide' ? 0.4 : (i + 0.5) / them.length, row: 0 }));
    for (const { id, settings } of next.cast) if (them.includes(id)) runtime.setCompanion(id, settingsHere(settings));
    fit();
    // (On the same floor nobody is moved: what they do goes on. In a line whoever isn't in its place goes there.)
    const anew = next.anew || !before || before.scene !== now.scene || !!before.needs || (now.scene !== 'line' && String(here) !== String(them));
    for (const id of them) {
      if (!here.includes(id)) { runtime.setOnScreen(id, true); continue; }
      plain(one(id));
      if (anew || (now.scene === 'line' && !isInPlace(one(id), 1))) settleDown(one(id));
    }
    color();
    if (now.scene === 'chute' && them.length) hang(one(them[0]));
  }
  // Until the runtime has seen the new scene: the floor may begin somewhere else in it, and then whoever stands there is put on it
  // anew, which would end a move that has only begun (follow in runtime/index.js).
  const seen = () => new Promise(done => {
    if (resting) { done(); return; }
    const go = () => { off(); clearTimeout(late); done(); }, off = runtime.on('frame', go), late = setTimeout(go, AWHILE);
  });
  // Of the settings only what is seen in here. (Everybody's level is Still: what they do, they do when they are asked to. Only
  // beside each other a larger one is larger.)
  const settingsHere = ({ size = 0, does, outfit, parachute, ...settings } = {}) => ({ ...PLAIN, ...settings, outfit: { ...PLAIN.outfit, ...outfit }, parachute: { ...PLAIN.parachute, ...parachute },
    does: does ?? {}, activity: STILL, size: now.scene === 'line' ? size : 0 });

  function fit() {
    const room = space(), them = now.cast.map(({ id }) => one(id)).filter(me => me && !wrong.has(idOf(me)));
    let S = 5 * room.unit, rows = [];
    if (now.scene === 'line' && them.length) {
      const line = lineUp(them.map(me => ({ id: idOf(me), ...standing(me), more: me.size || 0 })), { ...room, size: now.size * room.unit, by: finest(room) });
      ({ size: S, rows } = line);
      for (const [id, spot] of line.slots) slots.set(id, spot);
    } else if (them.length) S = sizeIn(now.scene, room, roomOf(them[0]), now.needs ?? undefined);
    put(layOut(now.scene, room, S, { rows, beam: now.beam, needs: now.needs ?? undefined }));
    const size = S / room.unit;
    if (runtime.getOptions().size !== size) runtime.setOptions({ size });
  }
  // How much room one takes, on its own (measure in stage-world.js) and beside others.
  const measured = new WeakMap();                              // design -> its look -> outfit -> { up, side, bare }
  function roomOf(me) {
    const outfit = outfitHere(me), key = `${outfit.head}|${outfit.body}`, looks = measured.get(me.design) ?? measured.set(me.design, new WeakMap()).get(me.design);
    const outfits = looks.get(me.look) ?? looks.set(me.look, new Map()).get(me.look);
    if (!outfits.has(key)) {
      let room;
      try { room = { ...measure(me), bare: bodyOf(me.design, me.look, { ...outfit, head: 'none' }).up }; } catch (e) { console.error(e); room = { up: NOBODY.up, side: 12, bare: NOBODY.up }; }
      outfits.set(key, room);
    }
    return outfits.get(key);
  }
  function standing(me) { try { return bodyOf(me.design, me.look, outfitHere(me)); } catch (e) { console.error(e); return NOBODY; } }

  // Where one comes to stand that is new here.
  function place(me, why) {
    if (why !== 'new') return false;
    plain(me); stand(me);
    return true;
  }
  const floor = part => { const { x1, x2 } = FLOOR.geom(); return { ledge: FLOOR, dx: Math.round((x2 - x1) * part), rest: 'stand' }; };
  const on = (id, part) => { const ledge = discoverLedges().find(l => l.id === id), q = ledge?.geom(); return q ? { ledge, dx: Math.round((q.x2 - q.x1) * part), rest: 'stand' } : null; };
  const spotOf = me => { const { at, row } = slots.get(idOf(me)) ?? { at: 0.5, row: 0 }; return (row && on(rowId(row), at)) || floor(at); };
  function stand(me, spot = spotOf(me)) { arrive(me, spot ?? spotOf(me)); snapShape(me); }
  // (At once, and as its next run too: the shelf it is on may be gone, and then it would begin to fall.)
  function settleDown(me) { stand(me); runtime.commands.run(me, async () => { stand(me); }); }
  const isUp = me => !!me.anchor && spotPoint(me, me.anchor)?.y < FLOOR.geom().y - 4 * me.s;
  const isInPlace = (me, within = ELSEWHERE * me.s) => {
    const spot = spotOf(me), at = me.anchor && spotPoint(me, me.anchor), its = spotPoint(me, spot);
    return !!at && !!its && Math.abs(at.x - its.x) <= within && Math.abs(at.y - its.y) <= within;
  };

  // Those one is only compared with are gray shapes, and whoever is hidden on the screen is pale.
  const gray = () => shade;
  function color() {
    for (const me of cast()) {
      if (now.hidden) me.alpha = PALE; else if (me.alpha === PALE) me.alpha = 1;
      const other = now.front && idOf(me) !== now.front;
      if (other) me.tint = gray; else if (me.tint === gray) me.tint = null;
    }
  }
  let playsOut = Promise.resolve();
  // Under its open parachute, swinging a little, for as long as somebody looks at parachutes.
  // (In the air at once: as long as it counts as standing, a floor that is another one in this scene would put it down there again.)
  function hang(me, again = true) {
    const scene = now;
    // Show me can still send it back to its own life after its partner has left.
    if (again) playsOut.then(() => { if (!gone && now === scene && cast().includes(me)) hang(me, false); });
    const lets = () => Object.assign(me, { anchor: null, dest: null, along: null, moving: true });
    lets();
    runtime.commands.run(me, async g => {
      lets(); me.chute = 1;
      Object.assign(me.pose, { armL: 'up', armR: 'up' });
      try {
        for (;;) {
          const { width, floor: y } = space(), t = calm ? 0 : clockNow() / 1000;
          me.x = width / 2 + Math.sin(t * 1.1) * 5 * me.s; me.rot = calm ? 0 : Math.sin(t * 1.1 + 0.6) * 0.06;
          me.y = hangsAt(roomOf(me).up, y, me.s) + Math.sin(t * 1.7) * me.s;
          await tick(g);
        }
      } finally { Object.assign(me, { chute: 0, rot: 0, moving: false }); }
    }, { snap: false });
  }

  // Another look for one that is there, at once and without moving anybody but where they'd stand in each other's way.
  function wear(id, settings) {
    const entries = [wanted, now].map(scene => scene?.cast.find(entry => entry.id === id)).filter(Boolean);
    for (const entry of entries) entry.settings = settings;
    if (!now || !one(id) || !cast().includes(one(id))) return;
    runtime.setCompanion(id, playing ? { ...settingsHere(settings), activity: one(id).activity } : settingsHere(settings));
    if (playing) return;
    fit();
    if (now.scene === 'line') for (const me of cast()) if (!isInPlace(me, 1)) settleDown(me);
    color();
  }

  // ---------- a move, on request ----------
  const no = reason => ({ played: false, reason });
  // `call` is the number the menu knows the answer by. moved: the scene that was wanted isn't what is there any more.
  // Whoever asked for one that is ended hears it at once, whatever is still under way in here: at rest nothing goes on.
  let tellsEnd = () => {};                                     // the one that plays: it is ended
  async function play(id, key, how = {}, call) {
    const mine = ends(), ended = new Promise(done => { tellsEnd = () => done(no('replaced')); });
    const answer = await Promise.race([ended, plays(id, key, how, mine)]);
    if (gone) return;
    const over = mine === turn;
    if (over) hold();
    tell('played', { call, ...(over || !answer.played ? answer : no('replaced')), moved: over && hasMoved() });
  }
  async function plays(id, key, how, mine) {
    await arriving;
    if (wanted) await Promise.all(ids(wanted.cast).map(its => coming.get(its)?.done));
    if (mine !== turn || gone) return no('replaced');
    if (resting) return no('paused');
    if (!runtime || !now || !cast().length) return no('empty');
    playing = true; hold(); isThere();
    let answer;
    try { answer = await (now.scene === 'line' ? among(key, mine) : alone(id, key, how, mine)); } catch (e) {
      if (e !== NO_FRIEND) console.error(e);
      answer = no(e === NO_FRIEND && resting ? 'paused' : 'failed');
    }
    if (mine === turn) { playing = false; tidy(); }
    return answer;
  }
  function hasMoved() {
    if (!now || wanted !== up) return false;                   // (nothing yet, or a scene is on its way: that puts everybody in their places)
    if (now.scene !== wanted.scene || now.needs) return true;
    const them = ids(wanted.cast).filter(id => !wrong.has(id)), here = cast().map(idOf);
    return them.some(id => !here.includes(id)) || here.some(id => !them.includes(id)) || (now.scene === 'line' && cast().some(me => !isInPlace(me)));
  }
  // What a move changed for itself is as it was again: the pointer of ours, the beam, whoever came along. (Its room stays until the menu,
  // which hears that this is another scene now, has put up the one it wants: that is done out of sight.)
  function tidy() {
    letGo();
    if (!now || !runtime) return;
    for (const me of [...cast()]) if (!now.cast.some(entry => entry.id === idOf(me))) runtime.commands.remove(idOf(me));
    for (const { id, settings } of now.cast) if (one(id) && one(id).activity !== STILL) runtime.setCompanion(id, settingsHere(settings));
    if (now.beam) { now.beam = false; fit(); }
  }
  // Whatever is on ends here, and nothing of it stays on anybody. As it stops, a frame later, it may put something back that was there
  // before it (stuffcheeks.js), so that goes once more then.
  function ends() {
    const was = playing;
    turn++; playing = false;
    tellsEnd(); tidy();
    if (was) for (const me of [...cast()]) {
      plain(me);
      me.running?.then(() => plain(me));
      runtime.commands.run(me, async () => {});
    }
    return turn;
  }
  // What a move can leave on one for longer than it lasts: it is evil, in another form, has paint or clothes of its own on, or little ones.
  function plain(me) {
    me.evil = me.over = me.pose.form = null;
    me.look = ownLook(me);
    me.babies.length = 0;
  }
  // The runtime's Show me. One that is ended while something still loads for it doesn't begin.
  function showMe(id, key, mine, options) {
    const its = runtime.showMe.play(id, key, { ...options, ended: () => mine !== turn });
    playsOut = its.catch(() => {});
    return its;
  }
  // One of a companion's moves, with room to move.
  async function alone(id, key, how, mine) {
    const me = one(id);
    if (!me || wrong.has(id) || !now.cast.some(entry => entry.id === id)) return no('unknown');
    if (!showsHere(id, key)) return no('elsewhere');
    const { scene, beam, needs, guest, visitor } = needsOf(me, key, how);
    const isOther = now.scene !== scene || !!needs || !!now.needs;
    if (isOther || beam) {
      if (isOther) putUp({ ...now, scene, cast: now.cast.filter(entry => entry.id === id), front: null, beam, needs, anew: true }); else { now.beam = beam; fit(); }
      await seen();
    }
    if (visitor) await know(visitor);
    if (mine !== turn) return no('replaced');
    if (needs || me.anchor?.ledge.kind === 'text' || !me.anchor) stand(me);   // (between two lines of text it's small)
    if (key === 'parachute') return possible(me.design, key) ? comeDown(me, mine) : no('unknown');
    if (guest) { await beside(guest, me, mine); if (mine !== turn) return no('replaced'); }
    const play = prepare(me, key, how, { floor, on, isUp, stand }), options = { ...(play.step && { step: play.step }), ...(how.ultra && { ultra: how.ultra }), ...(guest && !guest.joins && { with: guest.id }) };
    if (play.pointer) lead(me);
    const once = more => showMe(id, play.key, mine, { ...options, ...more }), comesToNothing = answer => !answer.played && ['room', 'nothing'].includes(answer.reason) && mine === turn;
    let answer = await once();
    // Up on a window there isn't room for all of them: once more from the middle of the floor. And some do it only with a friend.
    if (comesToNothing(answer)) { settleDown(me); answer = await once({ step: play.key === 'pests:bug' ? play.step : undefined }); }   // (an attack that was asked for stays that one)
    if (comesToNothing(answer) && !guest && !visitor) { await beside(company(id), me, mine); if (mine === turn) answer = await once({ step: undefined }); }
    return answer;
  }
  // From above the picture under its parachute, also one that has a way down of its own or doesn't use one on the screen.
  async function comeDown(me, mine) {
    await playsOut;
    if (mine !== turn || gone) return no('replaced');
    const spot = floor(0.4), until = clockNow() + COMES_DOWN;
    let isDown = false;
    placeOutside(me, 'top', 0.4);
    runtime.commands.run(me, async g => { await parachuteTo(spot, g); arrive(me, spot); isDown = true; }, { snap: false });
    await frames(() => isDown || mine !== turn || !cast().includes(me) || clockNow() > until);
    return isDown ? { played: true, reason: null } : no(mine === turn ? 'failed' : 'replaced');
  }
  const frames = done => new Promise(over => { const off = runtime.on('frame', () => { if (done() || gone) { off(); over(); } }); });

  // Somebody of ours who isn't on the page, for a move that needs two.
  const loadingFriends = new Set();
  function loadFriend(id) {
    return new Promise((done, fail) => {
      const by = clockNow() + FRIEND_WAIT;
      const cancel = () => finish(null, NO_FRIEND);
      const off = runtime.on('frame', () => { if (clockNow() >= by) cancel(); });
      function finish(design, error) {
        if (!loadingFriends.delete(cancel)) return;
        off();
        if (error) fail(error); else done(design);
      }
      loadingFriends.add(cancel);
      Promise.resolve().then(() => bring([id])).then(all => finish(all?.[id]), error => finish(null, error ?? NO_FRIEND));
    });
  }
  function stopLoadingFriends() { for (const cancel of loadingFriends) cancel(); }
  async function know(id) {
    await coming.get(id)?.done;
    await inTurn(id, async () => {
      if (gone || resting) throw NO_FRIEND;
      if (runtime.getCompanions().includes(id)) return;
      const design = await loadFriend(id);
      if (!design || gone || resting) throw NO_FRIEND;
      await runtime.addDesign(design);
    });
  }
  // Another one of its kind, as it is now and with what it has on.
  async function knowTwin(me) {
    const { plays, scenes, ...design } = given.get(idOf(me));
    await putIn({ ...design, id: TWIN });
    runtime.setCompanion(TWIN, settingsHere(now.cast.find(entry => entry.id === idOf(me))?.settings));
  }
  // Who is only put somewhere has nothing of its own going on yet, and isn't free for anything before it has.
  const lives = me => { if (!me.idle) runtime.commands.run(me, async () => {}); };
  async function beside({ id, at, from, joins, twin }, me, mine) {
    await (twin ? knowTwin(me) : know(id));
    if (mine !== turn) return;                                 // (ended meanwhile: nobody comes any more)
    slots.set(id, { at, row: 0 });
    runtime.setCompanion(id, { activity: joins ? JOINS : STILL, size: 0 });
    if (!cast().includes(one(id))) runtime.setOnScreen(id, true);
    if (joins) runtime.setCompanion(idOf(me), { activity: JOINS });
    stand(me, floor(from));
    lives(one(id));
    await frames(() => one(id)?.idle || !cast().includes(one(id)) || mine !== turn);
  }

  // What all of them do now and then, among those who stand here, each time by another one: 'parties', 'fights', 'bugs' or 'evil'.
  // For that long they take part in things.
  async function among(key, mine) {
    const them = cast().filter(me => !me.held), able = habit => them.filter(me => possible(me.design, habit)), next = list => list[round++ % list.length];
    const habit = { parties: 'party.host', fights: 'fight.duel', bugs: 'pests', evil: 'fight.evil', pointer: 'pointer' }[key];
    if (!habit) return no('unknown');
    const willing = able(habit).filter(me => can(me, habit)), who = next(willing.length ? willing : able(habit));
    if (!who) return no('nothing');
    let foe = null;
    if (key === 'fights' || key === 'evil') {
      const far = me => Math.abs(me.x - who.x) + Math.abs(me.y - who.y), near = able('fight.duel').filter(me => me !== who).sort((a, b) => far(a) - far(b))[0];
      foe = near ? idOf(near) : friendOf(idOf(who));
      if (!near) { await know(foe); if (mine !== turn) return no('replaced'); slots.set(foe, { at: 0.75, row: 0 }); runtime.setCompanion(foe, { activity: STILL, size: 0 }); runtime.setOnScreen(foe, true); }
    }
    if (key === 'parties' || key === 'evil') for (const me of [...cast()]) {
      runtime.setCompanion(idOf(me), { activity: JOINS, does: { ...settingsOf(me).does, 'party.join': true, 'fight.duel': true } });
      if (me !== who) lives(me);
    }
    if (key === 'pointer') lead(who);
    return showMe(idOf(who), key === 'bugs' ? 'pests:bug' : habit, mine, key === 'fights' ? { with: foe } : {});
  }
  function halt() {
    ends(); hold();
    tell('halted', { moved: hasMoved() });
  }

  // ---------- the pointer ----------
  // The person's own, when it's over the picture. While a companion plays with one it's that, else one of ours, which moves on now
  // and then. Beside each other whoever it is on is named.
  let hear = null, theirs = null, ours = null, leading = null, began = 0, boxes = [], over = NONE;
  const input = { subscribe(listener) { hear = listener; return () => { hear = null; }; } };
  // Whoever has asked for a move is there, however long ago the pointer was last over the picture. Else those who take part in it fall
  // asleep, as they do on the screen when nobody has been at the computer for a while, and it never begins.
  const isThere = () => hear?.({ type: 'idle', ms: 0 });
  function lead(me) { leading = me; ours = null; began = clockNow(); follow(); }
  function letGo() {
    if (!leading) return;
    leading = null; ours = null;
    hear?.({ type: 'out' });
    pretend(null);
  }
  function follow() {
    const at = theirs ?? (cast().includes(leading) ? whereOurs(leading) : null);
    if (!at) return;
    pretend(theirs ? null : at);
    if (ours && ours.x === at.x && ours.y === at.y) return;
    ours = at;
    hear?.({ type: 'move', pointerType: 'mouse', ...at });
  }
  // (Over the floor and never over the window at the right: there it would be too low to be under, and nobody goes past one that is.)
  function whereOurs(me) {
    const { x1, x2: end, y } = FLOOR.geom(), x2 = discoverLedges().find(({ id }) => id === 'low')?.geom()?.x1 ?? end, high = Math.max(6 * env.unit, y - highWithPointer(me) - OVER * me.s), places = [0.9, 0.2, 0.74, 0.4].map(part => x1 + (x2 - x1) * part);
    const time = (clockNow() - began) / (STAYS + MOVES), n = Math.floor(time), way = clamp(((time - n) * (STAYS + MOVES) - STAYS) / MOVES, 0, 1), k = way * way * (3 - 2 * way), from = places[n % places.length];
    return { x: Math.round(from + (places[(n + 1) % places.length] - from) * k), y: Math.round(high - Math.sin(k * Math.PI) * WAVE * me.s) };
  }
  const who = at => boxes.findLast(({ id, x, y, width, height }) => now?.cast.some(entry => entry.id === id) && at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height) ?? null;
  const inPage = box => { const { unit } = view(); return box && { x: box.x / unit, y: box.y / unit, width: box.width / unit, height: box.height / unit }; };
  function tellOver() {
    const box = theirs && now?.scene === 'line' ? who(theirs) : null, words = JSON.stringify([box?.id ?? null, inPage(box)]);
    if (words === over) return;
    over = words;
    tell('over', { id: box?.id ?? null, box: inPage(box) });
  }

  let isDark = false;
  function drawn() {
    if (!now) return;
    const storms = [...props].some(({ kind }) => kind === 'storm');
    if (storms !== isDark) darkens(isDark = storms);
    if (now.front || now.hidden) color();
    if (playing) isThere();
    if (leading) follow();
    if (theirs || over !== NONE) tellOver();
  }

  // ---------- the rest ----------
  let snowing = null;
  function run() { if (!runtime || gone) return; if (resting) runtime.stop(); else runtime.start(); }
  // With less motion set in the system what their drawings do by themselves is held, until a move is asked for.
  function hold() { const on = calm && !playing; holdIdle(on); holdSkins(on); }

  const scene = {
    design, show, hats, colors, blocks, wear, play, halt,
    // The picture has another size. (While a move plays nobody is put back in place: that would end it.)
    refit() {
      if (!runtime || !now?.cast.length) return;
      const { width, height } = view();
      if (resting || !width || !height) { needsFit = true; return; }
      needsFit = false;
      fit();
      if (!playing && ['close', 'line'].includes(now.scene)) for (const me of cast()) settleDown(me);
    },
    dress({ behind, gray: other }) { if (behind) world.behind(behind); if (other) shade = other; },
    snow(on) { snowing = on ? { kind: 'snow', started: Date.now() } : { kind: 'off' }; runtime?.setOptions({ weather: snowing }); },
    pointer(at) { theirs = at; if (!at) tellOver(); },         // where the person's own is over the picture, null when it isn't
    who: at => { const box = who(at); return { id: box?.id ?? null, box: inPage(box) }; },
    // (Out of sight nothing stays of a move that is over, either: the next page may show the same scene, which isn't put up anew.)
    rest(on) {
      resting = !!on;
      if (resting) {
        stopLoadingFriends();
        if (!playing) cast().forEach(plain);
      } else if (needsFit) scene.refit();
      run();
    },
    reducedMotion(on) { calm = !!on; hold(); },
    runtime: () => runtime,                                    // (for tests)
    async destroy() { gone = true; turn++; stopLoadingFriends(); await runtime?.destroy(); },
  };
  return scene;
}
