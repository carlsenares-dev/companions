// The hands of a clock (Ticki), for its moves (tentoten, windup, latecuckoo, stopwatch, beforeitleft). They show the
// real time by themselves; a move sets them to another one for a while (setHands, turnHands) and gives the real one
// back at its end, cut short or not (realTime). A time here is a number of ms, as Date.now() gives it, so the two hands
// always stand as they would at that time. Not an ability itself.

import { animate, easeInOut, lerp } from '../core.js';
import { dialTurns } from '../clock.js';

export const HOUR = 3600000, MINUTE = 60000;
// companion -> how many ms its clock is ahead of the real time (a picture of another time of day).
export const ahead = new WeakMap();

export const timeNow = me => Date.now() + (ahead.get(me) ?? 0);
export const shownTime = me => me.pose.time ?? me.frozenPose?.time ?? timeNow(me);
export const setHands = (me, time) => { me.pose.time = time; };
export function realTime(me) { if (ahead.has(me)) me.pose.time = timeNow(me); else delete me.pose.time; }

// The next time from what it shows that is `hour`:`minute` (the hour on the dial, 1 to 12), or the last one before (dir -1).
export function dial(me, hour, minute, dir = 1) {
  const d = new Date(shownTime(me)), half = 12 * HOUR;
  const now = ((d.getHours() % 12) * 60 + d.getMinutes()) * MINUTE + d.getSeconds() * 1000 + d.getMilliseconds(), then = ((hour % 12) * 60 + minute) * MINUTE;
  const on = ((then - now) % half + half) % half;
  return shownTime(me) + (dir > 0 || !on ? on : on - half);
}
// How far from that time it is just now, in ms (0 to 6 hours).
export const awayFrom = (me, hour, minute) => Math.min(dial(me, hour, minute) - shownTime(me), shownTime(me) - dial(me, hour, minute, -1));

// The hands turn to a time in ms (`ease` of 0..1).
export async function turnHands(g, time, ms, ease = t => t) {
  const from = shownTime(g.me);
  await animate(ms, g, t => setHands(g.me, lerp(from, time, ease(t))));
}

export const restingTime = me => dialTurns(shownTime(me));

// Each hand takes the shorter way around the dial.
export function poseHands(g, ms, to) {
  const { me } = g, p = me.pose, from = p.handTurns ?? restingTime(me);
  return animate(ms, g, t => {
    p.handTurns = to().map((end, i) => {
      const step = ((end - from[i] + 1.5) % 1 + 1) % 1 - 0.5;
      return from[i] + step * easeInOut(t);
    });
  });
}
