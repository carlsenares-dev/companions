// Where the companions are (../overlay.js): starts what the menu's part for trying things asked for. Answers as a Show me does, as soon as it
// has begun or can't: { played, reason }, the reason with who it is about after a colon.
import { createFightTrials, createModeTrials } from './fight-trials.js';
import { MODES, unpack } from './choice.js';

let fights = null, modes = null;
export async function play(runtime, { id, with: partner, what, elsewhere }) {
  const choice = unpack(what);
  const { ok, why, who } = MODES.includes(choice.do)
    ? await (modes ??= createModeTrials(runtime))[choice.do]()
    : await (fights ??= createFightTrials(runtime)).start({ ...choice, left: id, right: partner }, elsewhere);
  return { played: Boolean(ok), reason: ok ? null : [why, who].filter(Boolean).join(':') };
}
