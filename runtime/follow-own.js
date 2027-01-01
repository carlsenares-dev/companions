// The skins and animations a person made for companions of ours, while a runtime runs (setOwn in runtime/README.md): the
// newest set of each companion, the design they are laid into, and what it wears and does when one of them comes or goes. A
// set stays for a companion that isn't here, now or any more.
//
// Only a host that keeps a person's files has such things. The website's script goes without all this: its build
// (web/parts.mjs) puts WITHOUT_OWN in place of this module, and setOwn says so there. A choice of a skin or an animation
// that isn't here is kept and saved by every host (engine/settings.js).
//
//   const own = followOwn({ all, change, report });      all: the companions that are here, by id; change: hears each
//   own.lay(id, base, settings)  → laid, with laid.design: that design with its set laid in (own.js). settings: as they are
//                                saved, whatever that is: which animations are picked (plays) and switched off (does)
//   own.keep(id, laid)           it's the one the companion has now
//   own.tell(id)                 once it's here: what became of its set, if there is one for it
//   own.forget(id)               the companion is gone
//   own.set(id, { skins, animations, scenes })   the newest set (scenes: the animations with things in them). A kind that is left out stays
//                                as it is, [] takes all of it away
//   own.setIn(id, skins)         the skins that are in its design itself, for one that is here (a companion somebody made: setSkins
//                                in runtime/README.md): all of them, by their ids, or undefined for none. The rest of the design
//                                stays the very same, so whatever it's doing goes on. True once it has them; false when it isn't here
//   own.chosen(id)               its settings may be others now: another animation is picked, or one is switched on or off
//   own.base(id)                 its design as it was loaded or replaced last, with nothing of this laid in; null when it isn't here
//   own.state(id)                { again, gone, rests } as the last `change` of type "own" had them, of one that is here: copies, all
//                                empty when nobody has made anything for it
//   own.fault(me, error)         it couldn't be drawn. True when a picture of one of these animations was on: that one rests from now
//                                on, and the companion goes on
//
// When it is laid in anew: when the set, the base or the skins in it are others, when an animation has thrown, and when a
// setting changes which animations are to play: another pick, or the switch of one for now and then or of a dance (it says which go
// first where not all have room). Any other setting costs a comparison. What is worked out for that is kept (own.js), so what didn't
// change isn't fitted again, and an animation about which nothing changed goes on in the middle.
//
// It is always the same companion with another design, never a new one: it stays in the hand, asleep, in a duel, a group or
// a Show me. Only the animation that goes or was changed is cut, at once, if it is on (own-guard.js says how the companion goes on).
//
// An animation that throws rests from then on ("wrong" in `rests`), until its file is another one or was gone in between. Only one
// that lies in here does: what is in a base itself, as with a companion somebody made, stays the companion's own error.
import { registerDesigns } from '../engine/abilities.js';
import { clockNow } from '../engine/clock.js';
import { setShape, snapShape } from '../engine/companion.js';
import { withLayer } from '../engine/look-over.js';
import { isSwitched } from '../engine/play-moments.js';
import { playsFor } from '../engine/plays-here.js';
import { playName, sceneId } from '../engine/play-pictures.js';
import { dress, wornOf } from '../engine/settings.js';
import { bringBlocks } from '../engine/own-blocks.js';
import { bringColors, colorId, lookFor } from '../engine/skins.js';
import { guardNamedPlays, guardPlays } from './own-guard.js';
import { effective } from './own.js';

const KINDS = { skins: one => one?.id, animations: one => one?.play?.id, scenes: one => one?.id };         // what a set has, and where each has its id
const NOTHING = { text: JSON.stringify({ skins: [], animations: [], scenes: [] }), skins: [], animations: [], scenes: [] };

export function followOwn({ all, change, report, registerGuard = install => install() }) {
  const now = new Map();                                       // id -> laid, { base, design, again, gone, rests, wants }: base as it was loaded or replaced last
  const sets = new Map();                                      // id -> the newest set, { text, skins, animations, scenes }: a copy, so nobody else can change it
  const wrong = new Map();                                     // id -> the animations that threw, with things in them or without, as text
  const ours = new WeakSet();                                  // the plays that were ever laid in here (an editor's preview has others, for the same id)

  // Which of its animations are to play by these settings. (Those that are picked for walking, flying, sleeping and a bug, and
  // those for now and then and dances that are switched on. One with things in it takes no room from the others, on or off.)
  const wantsOf = (id, base, { plays, does }) => (sets.get(id) ?? NOTHING).animations.map(({ play }) => (isSwitched(play.as) ? does?.[playName(base, play)] !== false : plays?.[play.as] === play.id)).join();
  function layInto(id, base, settings) {
    const { skins, animations, scenes } = sets.get(id) ?? NOTHING, bad = new Set([...animations, ...scenes].filter(one => wrong.get(id)?.has(JSON.stringify(one)))), good = list => list.filter(one => !bad.has(one)), { plays, does } = settings;
    const { rests, ...laid } = effective(base, { skins, animations: good(animations), scenes: good(scenes), plays: plays ?? {}, does: does ?? {} }, report, now.get(id)?.design), whys = new Map(rests.map(({ id: its, why }) => [its, why]));
    if (laid.design.plays !== base.plays) { for (const play of laid.design.plays) if (!base.plays?.includes(play)) ours.add(play); guardNamedPlays(laid.design); }
    const resting = kind => (sets.get(id) ?? NOTHING)[kind].flatMap(one => { const its = KINDS[kind](one), why = bad.has(one) ? 'wrong' : whys.get(kind === 'scenes' ? sceneId(its) : its); return why ? [{ id: its, why }] : []; });
    return { base, ...laid, wants: wantsOf(id, base, settings), rests: [...resting('animations'), ...resting('scenes')] };
  }
  const tell = id => {
    const { again, gone, rests } = now.get(id);
    change({ type: 'own', id, again, gone, rests });
  };
  // It has this design from now on, and wears it at once.
  function wear(id, laid) {
    now.set(id, laid);
    changeDesign(all[id], laid.design);
    registerDesigns({ [id]: laid.design });
    tell(id);
  }
  const anew = id => layInto(id, now.get(id).base, all[id]);

  // An animation has thrown. True when it is out of that companion's design now.
  function rest(me, play, error) {
    const { id } = me.design, laid = now.get(id);
    if (!laid || !ours.has(play)) return false;
    report(error);
    if (laid.design.plays?.includes(play)) {
      const { animations, scenes } = sets.get(id), file = play.scene ? scenes.find(one => sceneId(one.id) === play.id) : animations.find(one => one.play.id === play.id);
      wrong.set(id, new Set([...(wrong.get(id) ?? []), JSON.stringify(file)]));
      wear(id, anew(id));
    }
    // (A helper called up by a move, like Cerberus by Hades, has the design from when it came.)
    if (me.design.plays?.includes(play)) me.design = now.get(id).design;
    return true;
  }
  registerGuard(() => guardPlays(rest));

  return {
    lay: layInto,
    keep: (id, laid) => { now.set(id, laid); },
    tell: id => { if (sets.has(id) && now.has(id)) tell(id); },
    forget: id => { now.delete(id); },
    set(id, own = {}) {
      const given = Object.keys(KINDS).filter(kind => own?.[kind] !== undefined);
      if (typeof id !== 'string' || !id || !own || !given.every(kind => Array.isArray(own[kind]) && own[kind].every(one => typeof KINDS[kind](one) === 'string'))) throw new Error('setOwn needs the id of a companion and lists of skins, animations and scenes.');
      const { text: before, ...was } = sets.get(id) ?? NOTHING, text = JSON.stringify({ ...was, ...Object.fromEntries(given.map(kind => [kind, own[kind]])) });
      if (text === before) return;
      if (text === NOTHING.text) sets.delete(id); else sets.set(id, { text, ...JSON.parse(text) });
      // (One that threw gets another try once its file was changed, or was gone.)
      if (wrong.has(id)) { const { animations, scenes } = sets.get(id) ?? NOTHING, there = new Set([...animations, ...scenes].map(one => JSON.stringify(one))); wrong.set(id, new Set([...wrong.get(id)].filter(one => there.has(one)))); }
      if (now.has(id)) wear(id, anew(id));
    },
    setIn(id, skins) {
      if (!now.has(id)) return false;
      const { skins: before, ...base } = now.get(id).base;
      wear(id, layInto(id, skins ? { ...base, skins } : base, all[id]));
      return true;
    },
    chosen(id) {
      const laid = now.get(id), wants = wantsOf(id, laid.base, all[id]);
      playsFor(all[id].design)?.settingsChanged(all[id]);
      if (wants === laid.wants) return;
      const next = anew(id), isSame = ['plays', 'body', 'moves'].every(part => next.design[part] === laid.design[part]) && JSON.stringify(next.rests) === JSON.stringify(laid.rests);
      if (isSame) now.set(id, { ...laid, wants }); else wear(id, next);
    },
    blocks(list) {
      bringBlocks(list);
      change({ type: 'blocks' });
    },
    colors(list) {
      bringColors(list);
      for (const me of Object.values(all)) {
        if (colorId(me.chosen.skin)) refreshLook(me);
        else if (colorId(me.chosen.chute)) dress(me);
      }
      change({ type: 'colors' });
    },
    base: id => now.get(id)?.base ?? null,
    state: id => { const { again, gone, rests } = now.get(id); return structuredClone({ again, gone, rests }); },
    fault(me, error) {
      // (While one with things in it plays, everything that is drawn there is its own.)
      const play = me && (me.around?.play ?? pictureOf(me));
      return !!play && rest(me, play, error);
    },
  };
}

// The animation of which a picture shows, or undefined. (A look of one is called by its id and a number: lay-plays.js.)
const playOfLook = ({ design }, look) => (look ? design.plays?.find(({ id }) => look.startsWith(`${id}-`)) : undefined);
// (Asked after an error, so anything about it can be broken: then no picture of these shows.)
function pictureOf(me) {
  try { return playOfLook(me, me.pose.variant ?? me.pose.fly?.(clockNow(), me.view)); } catch { return undefined; }
}

// Gives it `design`: the same companion, only with other skins and animations somebody made. It wears what was chosen as far
// as that is there now, and its babies with it. What lies over its skin for a while (look-over.js) stays as far as it is, over the
// new one. A picture of an animation that isn't there any more is off, and it has its own size again. Nothing else about it
// changes, also in the middle of a move.
function changeDesign(me, design) {
  const shown = playOfLook(me, me.pose.variant);
  if (me.around && !design.plays?.includes(me.around.play)) me.around.end();
  me.design = design;
  if (shown && !design.plays?.includes(shown)) {
    me.pose.variant = null;
    setShape(me, me.view === 'side' ? 'side' : 'normal', me.view, me.target.face);
    snapShape(me);
  }
  refreshLook(me);
  playsFor(design)?.settingsChanged(me);
}
function refreshLook(me) {
  const { look: before, design } = me;
  const { skin } = wornOf(me), over = look => onAnother(look, lookFor(design, skin, me.paint), design);
  me.look = over(before);
  dress(me);
  for (const { c } of me.babies) {
    c.design = design;
    c.look = c.look === before ? me.look : over(c.look);
  }
}
// `worn` with everything over it that lies over `look`.
const onAnother = ({ laid }, worn, design) => (laid ? withLayer(onAnother(laid.under, worn, design), laid.layer, design) : worn);
