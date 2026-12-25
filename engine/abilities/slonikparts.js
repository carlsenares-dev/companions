// The elephant's trunk tips in its hand-drawn looks. bodyPoint follows a whole-body tilt.
import { bodyPoint } from './snooze.js';

export function trunkTip(me) {
  const raised = me.pose.variant === 'trumpet';
  const vacuum = me.pose.variant === 'vacuum';
  return bodyPoint(me, me.view === 'side' ? (raised ? [18, 3] : vacuum ? [18, 10] : [15, 14]) : [9, 15]);
}

// These colors belong to the water, independently of the elephant's blue skin.
export const WATER = ['#F4FCFF', '#C6EAF9', '#75C3E8', '#3D8EBD', '#25577F'];
