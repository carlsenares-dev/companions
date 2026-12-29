import { modesAvailable, screenMode } from '../engine/modes.js';
import { modeRecords } from './mode-records.js';
export { cleans, settling } from '../engine/record-settling.js';

const nothing = () => {}, yes = () => true;
const record = (name, ordinary = nothing) => modesAvailable
  ? (...args) => (screenMode.mode && modeRecords?.[name] || ordinary)(...args)
  : ordinary;
export const bystander = record('bystander', yes), canMakeRoom = record('canMakeRoom', yes);
export const why = record('why', yes), effect = record('effect', yes), may = record('may', yes);
export const refusal = record('refusal', () => null), doing = record('doing');
export const cut = record('cut'), puppetOf = record('puppetOf'), open = record('open'), close = record('close'), handOn = record('handOn');

// Without a mode, callers still use the chosen action and its members.
export const admit = record('admit', (me, what, others = [], outer) => {
  if (what.members) return what;
  if (typeof what === 'string') what = { id: what };
  return { what, by: what.by ?? outer?.by ?? me, asked: what.asked ?? outer?.asked ?? false, members: [me, ...others] };
});

export const during = record('during', (g, what, script) => script(g));

export const apart = record('apart', (gs, begin) => {
  for (const { me } of gs) begin(me, me.wakeRequest);
});
