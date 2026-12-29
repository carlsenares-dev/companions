import { screenMode } from '../engine/modes.js';
import { modeRecords } from './mode-records.js';
export { cleans, settling } from '../engine/record-settling.js';

const real = () => screenMode.mode ? modeRecords : undefined;
export const why = (...args) => real()?.why(...args) ?? true;
export const effect = (...args) => real()?.effect(...args) ?? true;
export const may = (...args) => real()?.may(...args) ?? true;
export const refusal = (...args) => real()?.refusal(...args) ?? null;
export const doing = me => real()?.doing(me);
export const cut = me => real()?.cut(me);
export const puppetOf = (me, g) => real()?.puppetOf(me, g);
export const open = (...args) => real()?.open(...args);
export const close = (r, g) => real()?.close(r, g);
export const handOn = (members, decision) => real()?.handOn(members, decision);

// Without a mode, callers still use the chosen action and its members.
export function admit(me, what, others = [], outer) {
  const records = real();
  if (records) return records.admit(me, what, others, outer);
  if (what.members) return what;
  if (typeof what === 'string') what = { id: what };
  return { what, by: what.by ?? outer?.by ?? me, asked: what.asked ?? outer?.asked ?? false, members: [me, ...others] };
}

export function during(g, what, script, others) {
  const records = real();
  return records ? records.during(g, what, script, others) : script(g);
}

export function apart(gs, begin) {
  const records = real();
  if (records) records.apart(gs, begin);
  else for (const { me } of gs) begin(me, me.wakeRequest);
}
