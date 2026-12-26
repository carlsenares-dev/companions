// Beside which snowmen companions build a tiny one (building.js), as close as parent and child and looking the same way. There are two kinds of parents, and all that differs between them is here:
//
//   one of theirs       every second big one (`awaits`), when it has stood there for a while
//   one of the person's own (stacks.js), two of three of them, a while after it has come to life, when its lowest ball is at least as wide as that of a big one of theirs would be
//
// The person's is theirs, and so nobody builds beside it who was asked to build one, nor while they press anything or have a ball in the hand: that hand comes first. What is being built there ends as soon as they press again, and until
// it has its head also when anything becomes of the parent. From then on it stands for itself.
//
// What is known of one lies with its lowest ball, for as long as that is there: `seed` (whether it gets one at all, and after how long, is drawn from that), `waited` (for how long it has been awake, things moving; from when it last came to
// life) and `had` (its one child has had its head on). The rest is the page's and goes with its snow (clear). The numbers are `building.beside` in snow.js, those of the person's under `own`.
import { hash, lerp } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld } from '../companion.js';
import { activity, gatherings } from '../activity.js';
import { pressBegan } from '../pointer.js';
import { ballsOf, reachOf } from './manlook.js';

const TINY = 1e-6, FOOT = ballsOf({ size: 'big' })[0].across, CHILD = ballsOf({ size: 'tiny' })[0].across, TWIGS = reachOf({ size: 'tiny' });

// `men`: snowman.js. handFree(): the person's hand has been off everything for a while. leaves(man, boxes): what is in these leaves that hand what it needs at a snowman of theirs (handroom.js).
export function createParents({ kind, men, handFree = () => true, leaves = () => true }) {
  const { beside: { gap, stood: [least, most], own }, sizes, again } = kind.building;
  let last = null, begun = null;                         // the clock of the last step; the last one that was begun by itself, of whichever kind: { at, own: whether it was beside one of the person's }

  // ---------- what one is like for a child whose pixels are `s` ----------
  const pixelsOf = man => (man.own ? man.u : man.s);
  // How far it reaches to that side of its middle, up to where the child ends.
  const sideOf = (man, dir, s) => (man.own ? Math.max(...man.balls.filter(({ bottom }) => -bottom * man.s < sizes.tiny.high * s).map(({ across, dc }) => across / 2 + dir * dc)) : man.balls[0].across / 2) * man.s;
  const away = (man, dir, s) => sideOf(man, dir, s) + (CHILD / 2 + gap) * s;
  // How large the pixels of a child are whose builders have such: no larger than its own, for one of theirs. (0: beside that one it wouldn't look like its child.)
  const sizeFor = (man, its) => (!man.own ? Math.min(its, man.s) : man.balls[0].across * man.s >= FOOT * its - TINY ? its : 0);
  const childAt = (man, dir, s) => man.x + dir * away(man, dir, s);
  const facing = man => (man.own ? man.faces : man.look.face);
  // How far from its middle somebody stands who ends on that side of it.
  const endsAt = (man, dir) => (man.own ? sideOf(man, dir, Infinity) + (sizes.big.back - FOOT / 2) * man.u : sizes.big.back * man.s);
  // How much more of the edge is taken with a child beside it.
  const takes = man => { const s = pixelsOf(man); return man.own ? Math.min(away(man, 1, s), away(man, -1, s)) + TWIGS * s - man.form.reach(man) : away(man, 1, s) + (TWIGS - reachOf(man.look)) * s; };

  // ---------- which, and when ----------
  const drawn = ({ seed }, k) => hash(Math.floor(seed * 2 ** 30), k, 5);
  function isOwnDue(man) {
    const [low] = man.stack;
    return man.woke !== null && man.stack.length > 1 && !low.had && !man.gift && !man.company && !man.wobble && man.leaves === null && drawn(low, 1) < own.share && low.waited >= lerp(...own.after, drawn(low, 2)) && !idleIsHeld() && handFree();
  }
  // Whether that one gets one now. (Room and snow for it are building.js's to say.)
  const isDue = man => man.shown && !man.stage && (man.own ? isOwnDue(man) : !!man.awaits && !man.headless && clockNow() - man.born >= lerp(least, most, hash(Math.round(man.at), 17, 3)));
  // Between two that begin by themselves there is a while, when either is beside one of the person's: for two of them as between all they do together, for one alone after the page's own pace.
  const isTime = (alone, beside) => !begun || !(begun.own || beside) || clockNow() - begun.at > again * (alone ? activity().together : gatherings().wait);

  // One has been begun there: what snowman.js asks for as long as it is being built, `holds`, and what it says once the head is on, `heads`.
  function begins(man) {
    const { turns, stack: [low] } = man, pressed = pressBegan();
    let grown = false;
    return { holds: () => pressBegan() === pressed && (grown || (men.has(man) && man.turns === turns && man.shown && man.heap.goneAt == null)), heads() { grown = low.had = true; } };
  }

  return {
    sizeFor, childAt, facing, endsAt, takes, isDue, isTime, begins, leaves,
    notes(beside) { begun = { at: clockNow(), own: beside }; },
    // For how long each has been awake. (Not while nothing moves by itself, nor over a gap. In every frame, also where nothing stands: nothing is made for it then.)
    step(at, still, gap) {
      const ms = last === null || still || gap ? 0 : Math.max(0, at - last);
      last = at;
      for (let i = 0; i < men.all.length; i++) { const { own: theirs, woke, stack } = men.all[i]; if (theirs && stack.length) stack[0].waited = woke === null ? 0 : stack[0].waited + ms; }
    },
    clear() { last = begun = null; },
  };
}
