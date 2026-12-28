// Which moves somebody can pick for the companion they draw, without a page: a row for each moment, its tiles, and what a
// click on one does. What a move is called, its picture and how it all looks: animations.js.
//
//   momentsOf(source, design)            its rows, in the order they're shown: [ROW, ...]
//   placesOf(kind)                       which rows a kind of body has: ["walk", ...]
//   picked(source, design, as, id)       a click on a tile → { source, key, full }: the drawing with it (the same one when
//                                        nothing changes), what the preview plays then (a Show me key, null: nothing), and
//                                        whether there are as many as there can be already
//
// design: what the build step made of the source (../plans/free.js), null while there is none. What is on is read from
// that, not from the picks, so what it does by itself is marked too. The picks stay in the source whatever happens to the
// drawing: one that doesn't fit any more waits there, and is on again once it fits.
//
// ROW: { as, several, on: [id], waits: [{ id, needs }], own: [id], tiles: [TILE], opens }
//   as        its place in "moves": walk, hop, travel, sleep, attack, idle or pointer, or "fly": how one that floats looks on its
//             way, or "dance". Only an animation somebody made can be picked in those two (the ready dances are everybody's, so
//             "dance" has no tiles)         several: more than one can be on
//   on        what it does now       waits: what was picked and doesn't fit       opens: one that is on, or waits, is behind "More"
//   own       the animations somebody made that are picked there (own-moves.js has all there is about them). While one plays, none of
//             the tiles is on where only one can be
// TILE: { id, on, needs, part, waits, stays, more, mood }
//   id        a move of engine/made-moves.js, null (its plain hop, how it flies by itself, or the play with the pointer everyone has)
//             or GENERAL (the general ways to travel, as a jetpack: they're on when it has none of its own)
//   needs     what it lacks: "arms", "wideArms" or "legs", null when it can do it. part: the row of "Body" that has it
//   stays     it can't be taken off: one that floats needs a way that goes up, and this is the one it has by itself
//   more      behind "More"          mood: calm, funny, magic or null
// In `waits` needs can also be "floats", "ground" or "other": another kind of body, or what nobody can add in the editor.
import { possible } from '../../engine/catalog.js';
import { NEEDS } from '../../engine/design-check.js';
import { MADE_DEFAULTS, MADE_MOVES } from '../../engine/made-moves.js';
import { isMadeId } from '../../engine/made-name.js';
import { SOME } from '../../engine/made-source.js';
import { SWITCHED, isSwitched } from '../../engine/play-moments.js';
import { GENERAL } from '../film-moves.js';
import { pickMove } from '../source.js';
import { nameOnStage } from '../stage-name.js';

export const MOODS = ['calm', 'funny', 'magic'], MOST = 12;   // (MOST: as many as picksOf in engine/made-source.js keeps)
const MOMENTS = ['walk', 'hop', 'fly', 'travel', 'sleep', 'attack', 'win', 'lose', 'idle', 'dance', 'pointer'], SEVERAL = new Set([...SOME, ...SWITCHED]), GROUND = new Set(['walk', 'hop']), AIR = new Set(['fly']);
export const UP = MADE_DEFAULTS.floats.travel[0];              // the way one that floats has by itself
const resultOfFight = as => as === 'win' || as === 'lose';
export const placesOf = (kind, design) => MOMENTS.filter(as => !(kind === 'floats' ? GROUND : AIR).has(as)
  && (!resultOfFight(as) || !design || possible(design, 'fight.duel')));

// What a drawing lacks for a move: { needs, part } with the words above, null when nothing.
function lack(id, { kind }, design, table) {
  const wants = table[id]?.needs ?? {}, bodyless = { legs: yes => (kind === 'legs') === yes, floats: yes => (kind === 'floats') === yes };
  const has = (need, wanted) => (design ? NEEDS[need]?.(wanted, design.body) : bodyless[need]?.(wanted) ?? true);
  const missing = Object.keys(wants).filter(need => !has(need, wants[need]));
  if (!missing.length) return null;
  const words = missing.map(need => {
    if (need === 'arms') return { needs: wants.arms === 'block' ? 'wideArms' : 'arms', part: 'arms' };
    // (Legs can be added to one that is to have some. The others are another kind of body.)
    if (need === 'legs') return { needs: wants.legs ? 'legs' : 'other', part: wants.legs && kind === 'legs' ? 'legs' : null };
    return { needs: need === 'floats' ? (wants.floats ? 'floats' : 'ground') : 'other', part: null };
  });
  return words.find(({ part }) => !part) ?? words[0];
}

// What it does now, in each place. (Without a design: what was picked, or what its kind of body does by itself.)
function movesNow({ kind, picks }, design) {
  if (design) return design.moves;
  const moves = { ...MADE_DEFAULTS[kind], ...picks };
  return kind === 'floats' && !moves.travel.length ? { ...moves, travel: [UP] } : moves;
}

export function momentsOf(source, design, table = MADE_MOVES) {
  const moves = movesNow(source, design), floats = source.kind === 'floats';
  return placesOf(source.kind, design).map(as => {
    const several = SEVERAL.has(as), lacks = id => lack(id, source, design, table);
    const all = [source.picks[as] ?? []].flat(), own = all.filter(isMadeId), picks = all.filter(id => !isMadeId(id));
    const isPlayed = !several && own.length > 0 && !!design?.plays?.some(play => own.includes(play.id)), on = isPlayed || resultOfFight(as) ? [] : [moves[as] ?? (several ? [] : null)].flat().filter(id => !isMadeId(id));
    if (as === 'travel' && !floats && !on.length) on.push(GENERAL);
    const waits = picks.filter(id => !on.includes(id) && lacks(id)).map(id => ({ id, needs: lacks(id).needs }));
    // One that floats keeps the way it has by itself for as long as none of the others goes up.
    const stays = id => as === 'travel' && floats && id === UP && !on.some(other => other !== id && !table[other]?.down);
    const tile = (id, { more = false, mood = null } = {}) => {
      const missing = lacks(id), isOn = on.includes(id);
      return { id, on: isOn, needs: missing?.needs ?? null, part: missing?.part ?? null, waits: waits.some(one => one.id === id), stays: isOn && stays(id), more: !!more, mood: as === 'idle' ? mood : null };
    };
    let tiles = Object.entries(table).filter(([, entry]) => entry.as.includes(as)).map(([id, entry]) => tile(id, entry)).filter(one => !one.needs || one.part);
    if (as === 'idle') { const place = ({ mood }) => (MOODS.includes(mood) ? MOODS.indexOf(mood) : MOODS.length); tiles = tiles.sort((a, b) => place(a) - place(b)); }
    if (as === 'travel' && !floats) tiles.unshift(tile(GENERAL));
    if (as === 'pointer' || as === 'fly') tiles.unshift(tile(null));
    // (Without legs its own hop is another, one of the tiles.)
    if (as === 'hop' && (!moves.hop || (source.kind === 'legs' && (!design || NEEDS.legs(true, design.body))))) tiles.unshift(tile(null));
    tiles = [...tiles.filter(one => !one.more), ...tiles.filter(one => one.more)];
    return { as, several, on, waits, own, tiles, opens: tiles.some(one => one.more && (one.on || one.waits)) };
  });
}

// The Show me key (runtime/showme.js) that plays a move, or an animation somebody made for that moment.
export function keyOf(as, id) {
  if (isSwitched(as) && isMadeId(id)) return nameOnStage(id);
  if (as === 'walk') return 'near';
  if (as === 'fly') return 'far';
  if (as === 'hop' || resultOfFight(as)) return as;
  if (as === 'sleep') return id === 'bed' ? 'bed' : 'nap';
  if (as === 'attack') return 'pests:bug';
  if (as === 'pointer') return 'pointer';
  return id === GENERAL ? 'jetpack' : id;
}

export function picked(source, design, as, id, table = MADE_MOVES) {
  const row = momentsOf(source, design, table).find(one => one.as === as), tile = row?.tiles.find(one => one.id === id), same = { source, key: null, full: false };
  if (!tile || tile.needs) return same;
  const played = { ...same, key: keyOf(as, id) }, waiting = row.waits.map(one => one.id);
  // One choice: another one takes the place of what is on, and of one that waits.
  if (!row.several) return tile.on && !waiting.length && !row.own.length ? played : { ...played, source: pickMove(source, as, id) };
  if (tile.stays || (id === GENERAL && tile.on)) return played;
  // The general ways are there while it has none of its own. What waits stays.
  if (id === GENERAL) return { ...played, source: pickMove(source, as, [...waiting, ...row.own]) };
  // What it is chosen from: the picks, as long as one of them fits. Else what it does by itself, which is what is on then.
  // (An animation somebody made stays picked beside them, whether or not it can be played.)
  const picks = source.picks[as], isChosen = picks && (!picks.length || picks.some(one => !waiting.includes(one) && !row.own.includes(one)));
  const list = isChosen ? picks : [...(picks ?? []), ...row.on.filter(one => one !== GENERAL)];
  if (tile.on) return { ...same, source: pickMove(source, as, list.filter(one => one !== id)) };
  if (list.length >= MOST) return { ...same, full: true };
  return { ...played, source: pickMove(source, as, [...list, id]) };
}
