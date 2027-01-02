// A bystander keeps its own run. Stop addressing it when it leaves or starts something else.
import { modeOf } from '../modes.js';
import { bystander } from '../records.js';
import { later } from '../clock.js';
import { isCurrent } from '../core.js';
import { cast } from '../companion.js';

// Shaking and startling reach even a bystander that's exactly half visible.
export const standingBy = (me, o, visible = o.alpha > 0.5) => o !== me && visible && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing;

export function recipient(me) {
  const gen = me.gen;
  return () => me.gen === gen && cast.includes(me);
}

// A second reaction can choose the very same expression. It inherits the first one's
// starting gaze, and only the most recent reaction may give it back.
const gazes = new WeakMap();
export function glance(me, eyes) {
  if (!bystander(me, 'look')) return () => {};
  const old = gazes.get(me), here = recipient(me);
  const before = old?.here() && me.pose.eyes === old.eyes ? old.before : me.pose.eyes;
  const gaze = { here, before, eyes };
  gazes.set(me, gaze);
  me.pose.eyes = eyes;
  const restore = () => {
    if (gazes.get(me) !== gaze) return;
    gazes.delete(me);
    if (me.restoreGaze === restore) delete me.restoreGaze;
    if (here() && me.pose.eyes === eyes) me.pose.eyes = before;
  };
  if (modeOf(me)) me.restoreGaze = restore;
  return restore;
}

// A gift can outlast many actions, but never a departure and return.
// The runtime calls depart even when no frame passes between the two.
function departure(me) {
  const depart = me.depart ??= () => {
    me.depart = null;
    depart.listeners?.forEach(end => end());
  };
  return depart;
}

export function whileHere(me) {
  const depart = departure(me);
  return () => me.depart === depart && cast.includes(me);
}

export function onDeparture(me, end) {
  const listeners = departure(me).listeners ??= new Set();
  listeners.add(end);
  return () => listeners.delete(end);
}

// A delayed part of a move still belongs to the same participants.
export function laterIn(g, effect, ms, other) {
  const here = run => isCurrent(run) && cast.includes(run.me);
  later(() => { if (here(g) && (!other || here(other))) effect(); }, ms);
}
