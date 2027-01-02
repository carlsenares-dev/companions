// Show me: a companion does one of its moves now, once, so the person can see what it does. It's
// the one exception to "companions act on their own": everything else they still decide
// themselves. Every action a companion can do has one, whatever its switch says, and
// so do its attacks (a pest of each kind it meets, each attack of one that has several, a duel, its last resort, turning evil), walking and hopping, going
// home and coming out (where the world has a home) and the games. Keys are stable strings without
// interface text: the menu has their labels. runtime/README.md documents the API:
//
//   list(id)                → [{ key, action, partner?, way? }]: action is the catalog action it belongs
//                             to (catalog.js; null for what has no switch), partner: true when it
//                             needs another companion the person may pick (a duel's foe), way: true for
//                             a way to travel, 'down' for one that only goes down
//   partners(id, key)       → the ids that could take part in one with a partner, best first: on
//                             screen and free, then on screen, then the others
//   partner(id, key)        → the one it takes when none is asked for, also the one an own thing of
//                             its needs (the elf helps Santa), or null
//   play(id, key, { with, what }) → resolves once the move is over: { played, reason }. played is false when
//                             it couldn't, and reason a word for why (null when it played): 'room' (no
//                             free spot on screen for it), 'paused' (the runtime isn't running),
//                             'partner' (nobody to take part, or not that one), 'elsewhere' (it's on
//                             another screen), 'unknown' (no such key), 'nothing' (nothing came of it),
//                             'replaced' (a newer Show me took it over, or somebody has one of them in their
//                             hand, or took it off while something loaded for it) or 'failed' (an error in it, or
//                             its partner, ended it, or it had too many and stays off).
//                             `elsewhere`: ids on screen in another runtime (the desktop's other
//                             monitors), never brought here as visitors; `puff`: visitors leave in a
//                             puff instead of walking off (a host whose companions hold still).
//                             `what` ('weather' only): 'fight', a snowball fight, or 'snowman', and nothing else;
//                             there `with` is who it does that with, though the menu offers nobody for it
//   run(id, key, { with })  → the same, and only whether it played: true or false
//
// It interrupts whatever the companion is doing and plays while Alive is off and at Still too
// (activity.js). One that isn't on screen comes for it as a visitor, and so does a partner it needs:
// a visit is no change of who is on screen (runtime/index.js), and once the move is over the
// visitor leaves again its own way, unless it was put on screen meanwhile. While it plays, the
// companions in it take part in nothing else (index.js: joins).
//
// What plays one is showme-play.js. Most hosts have it from the start. A host can also bring it with the first Show me, as the
// website does (showme-source.js, and later.js as for the fights): that one waits for it, and whoever is asked goes on with
// their life meanwhile. What there is to show can be asked at any time, here or not.
import { actionsFor, attackMoves, attackStyle, possible, can, ownDance, ownIdle, strikesFoe } from '../engine/catalog.js';
import { ability, readyUltras } from '../engine/abilities.js';
import { home } from '../engine/world.js';
import { WEATHER_PLAYS } from '../engine/weather-options.js';
import { skyWindowsFit, bringSky } from '../engine/skywindows.js';
import { bringPests } from '../engine/pestkinds.js';
import { pointerPlay } from '../engine/pointer-play.js';
import { comesLater, waitForFile } from './later.js';

// Who can be the partner in the games and fights that need one: the part that other one plays.
const ROLES = {
  'fight.duel': 'fight.duel',             // a duel: another that fights
  'fight.ultra': 'fight.duel',            // its last resort: one it strikes
  'fight.beds': 'fight.duel',             // a duel with their beds: another of its kind (abilities/playerbedfight.js)
  'basketball.throw': 'basketball.catch', // throwing files: one that catches
  'basketball.catch': 'basketball.throw', // catching them: one that throws
  'party.join': 'party.host',             // joining a party: one who throws it
};
// (An attack that takes another companion, or that somebody drew for a duel: one who fights, too.)
const roleOf = (me, key) => ROLES[key] ?? (strikesFoe(me.design, key) ? 'fight.duel' : undefined);
const FIGHTS = new Set(['fight.duel', 'fight.ultra', 'fight.beds', 'fight.evil']);   // what needs the fights (fights.js)
const TOGETHER = /^(basketball|party|dance)\./;          // ... and what needs engine/together.js (together.js), as a dance somebody made does

// rt: what the runtime lends it (index.js): all, cast, order (every id the host can bring, in menu
// order), known(id), barred(id) (failed too often: it stays off), ready(ids), fights (fights.js), together (together.js), weather (null for a
// host without: brings the module's code, or null), letItSnow() (weather.js, show), companion(id), started(),
// destroyed(), run, runPair, startParty, turnEvil, visit(me), visiting(me), dismiss(me, { puff }),
// free(me), joins(me, asker), emit, intoSight (sight.js). source: showme-play.js itself, or a function that brings it (later.js, comesLater).
export function createShowMe(rt, source) {
  const plays = comesLater(source, 'no moves to show');
  let player = null;                      // what plays them, once the first is played (or a guest of the host's leaves as a visitor does)
  const thePlayer = () => (player ??= plays.code.createPlayer({ ...rt, sessions, skyWindowsFit, file }));
  const sessions = new Map();             // companion -> the Show me it is in (the one it's of, or a partner)

  // ---------- what there is to show ----------
  function list(id) {
    const me = rt.companion(id), keys = [];
    const add = (key, action, way) => keys.push({ key, action, ...(roleOf(me, key) && { partner: true }), ...(way && { way }) });
    add('near', null); add('far', null);
    for (const as of ['hop', 'win', 'lose']) if (me.design.plays?.some(play => play.as === as)) add(as, null);
    for (const a of actionsFor(me.design)) {
      if (a.id === 'weather' && !rt.weather) continue;
      if (a.id !== 'pests') {
        add(a.id, a.id, a.group === 'travel' && (ability(a.id)?.down ? 'down' : true));
        if (a.id === 'fight.duel' && readyUltras(me.design).length) add('fight.ultra', null);   // (its last resort, which comes in a duel and has no switch)
        if (a.id === 'fight.duel' && withBeds(me.design) && candidates(me, 'fight.beds').length) add('fight.beds', null);   // (as that; only with another one it could do it with)
        continue;
      }
      add('pests:bug', 'pests'); add('pests:glitch', 'pests');
      for (const { id: one } of attackMoves(me.design)) add(one, one);         // (each on a bug, or on another companion, who fights)
    }
    // File basketball, once: it throws, or it catches if it has nothing to throw with.
    const part = ['basketball.throw', 'basketball.catch'].find(p => possible(me.design, p));
    if (part) add(part, null);
    if (home()) { add('home', null); add('out', null); }
    return keys;
  }
  const has = (me, key) => list(me.design.id).some(e => e.key === key);

  // The ids of those that could take part, best first. For a game or a fight, those that could play
  // the other part: on screen and free (and taking part in things), then on screen, then the
  // others; among equals, those whose switch says they play it, in menu order. Only those whose
  // designs are here (a host that brings them later readies every design before its menu shows
  // them). For an own thing done with a particular friend (an ability's `partners`: the elf
  // helps Santa), those friends, the ones on screen first.
  const onScreen = id => rt.cast.includes(rt.all[id]), withBeds = design => !!ability(attackStyle(design))?.beds;
  function candidates(me, key) {
    const role = roleOf(me, key);
    if (role) {
      const rank = o => (rt.cast.includes(o) ? (rt.joins(o) ? 0 : 1) : 2) * 2 + (can(o, role) ? 0 : 1);
      return rt.order().map(id => rt.all[id]).filter(o => o && o !== me && possible(o.design, role) && (key !== 'fight.beds' || withBeds(o.design)))
        .map((o, i) => [o.design.id, rank(o), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([id]) => id);
    }
    if (ownIdle(me.design).includes(key)) {
      const friends = (ability(key)?.partners || []).filter(id => id !== me.design.id && rt.known(id) && !rt.barred(id));
      return [...friends.filter(onScreen), ...friends.filter(id => !onScreen(id))];
    }
    return [];
  }
  // Who can be named for one: for the snow anybody (whether that one plays along is known once it is due: showme-play.js), else a candidate. (For the snow it isn't among the candidates: nobody has to be chosen for that.)
  const mayName = (me, key, id) => (key === 'weather' ? id !== me.design.id && rt.known(id) && !rt.barred(id) : candidates(me, key).includes(id));
  const partners = (id, key) => { const me = rt.companion(id); return roleOf(me, key) ? candidates(me, key) : []; };
  const partnerOf = (me, key, away = new Set()) => candidates(me, key).find(id => !away.has(id)) ?? null;

  // ---------- asking for one ----------
  // What it answers comes from here: how it went (perform), and with a bare false that the companion
  // or the move isn't there (any more).
  const no = reason => ({ played: false, reason });
  const play = async (id, key, options) => {
    const pending = rt.modeEvents?.show(key);
    try { return (await perform(id, key, options, pending)) || no('unknown'); }
    finally { pending?.unused(); }
  };
  const run = async (id, key, options) => (await play(id, key, options)).played;
  const loading = new AbortController(), file = promise => waitForFile(promise, loading.signal);
  const ready = async id => { try { return await file(rt.ready([id]).then(() => true)); } catch { return false; } };

  // What one needs besides, and a host may bring later: the fights, what they play together, sky windows, pests and pointer play. That a dance
  // or an attack is the companion's own is known once its design is here (`me`).
  const sky = { bring: bringSky }, pests = { bring: bringPests };
  const onPest = (key, me) => /^pests:/.test(key) || (!!me && attackMoves(me.design).some(({ id }) => id === key));
  const partFor = (key, me) => (FIGHTS.has((me ? roleOf(me, key) : ROLES[key]) ?? key) ? rt.fights : TOGETHER.test(key) || (me && ownDance(me.design).includes(key)) ? rt.together
    : key === 'skywindows' || ability(key)?.part === 'sky' ? sky : key === 'pointer' ? pointerPlay : onPest(key, me) ? pests : null);

  async function perform(id, key, { with: chosen = null, what = null, ultra = null, elsewhere = [], puff, step, ended, wake } = {}, pending) {
    const turn = rt.nextTurn();
    if (rt.destroyed()) return no('paused');
    if (!rt.known(id)) throw new Error('Unknown companion: ' + id);
    if (what != null && !(key === 'weather' && WEATHER_PLAYS.includes(what))) throw new Error(`Unknown play for ${key}: ${what}`);
    if (rt.barred(id)) return no('failed');                    // failed too often: it stays off
    // `elsewhere`: on screen in another runtime (the desktop's other monitors), so not a visitor here.
    const away = new Set(elsewhere);
    if (away.has(id)) return no('elsewhere');
    // Whatever isn't here yet is asked for as soon as it's known to be needed, side by side, and each only once.
    const coming = new Map(), bring = part => { if (part && !part.code && !coming.has(part)) coming.set(part, part.bring()); };
    bring(plays);
    bring(partFor(key));
    // (With `wake` a runtime that stands still would be woken for it, so that is no reason then: whatever couldn't be had is.)
    const isPaused = () => rt.destroyed() || (!wake && !rt.started());
    const loaded = await ready(id);                            // its design and moves (a host that brings them later)
    if (isPaused()) return no('paused');
    if (pending?.over) return no('replaced');
    if (!loaded) return no('failed');
    const me = rt.all[id];
    if (!me || !has(me, key)) return false;                    // (removed meanwhile)
    let partner = null;
    if (chosen != null) {
      if (away.has(chosen) || !mayName(me, key, chosen)) return no('partner');
      partner = chosen;
    } else partner = partnerOf(me, key, away);
    const role = roleOf(me, key);
    if (role && !partner) return no('partner');                // a duel needs someone to fight
    // Record the request now. Answer once the load settles, when we also know if the runtime stopped.
    rt.request(partner && rt.all[partner] ? [me, rt.all[partner]] : [me], turn);
    bring(partFor(key, me));
    if (partner && !await ready(partner)) return no(isPaused() ? 'paused' : 'failed');
    const here = (await file(Promise.all(coming.values())))?.every(Boolean);
    if (isPaused()) return no('paused');
    if (roleOf(me, key) !== role) return false;                // (an attack somebody drew for a duel: it can be gone by now, or for another moment)
    if (!here) return no('failed');                            // a part it needs couldn't be had
    if (pending?.over) return no('replaced');
    wake?.();
    if (!rt.started()) return no('paused');
    return thePlayer().play({ me, partner, key, what, ultra, turn, puff, step, ended, pending });
  }

  return {
    api: { list, partners, partner: (id, key) => partnerOf(rt.companion(id), key), play, run, bring: plays.bring },
    of: me => sessions.get(me) || null,                    // the Show me a companion is in, if any
    leave: g => thePlayer().leave(g),                      // (a visitor is only here because one played, or in an app that has this from the start)
    frame(now) { player?.frame(now); },
    dispose() { loading.abort(); player?.dispose(); sessions.clear(); },
  };
}
