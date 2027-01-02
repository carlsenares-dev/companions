// The companions a page brings itself (Companions.addDesign): what somebody made in the pixel editor or from a player skin.
// A part of its own (on-demand.js loads it), because few pages have one.
import { cleanDesign } from '../engine/design-check.js';
import { LIMITS, bytesIn, isMadeId, readMade, writeMade } from '../engine/made-file.js';
import { applyPlan } from '../engine/plans.js';
import { withPlays } from '../engine/plays.js';
import { bringMoves } from './made-moves.js';
import { fallSlowly } from './slow-fall.js';

const refuse = why => { throw new Error('This design can\'t be used: ' + why); };

// Whether writing it out would take more letters than a file may have. Looked at before that: a design can hold one part many
// times over, and so be small here and without end in a file. (It throws for one that goes round in a circle.)
function endless(value, left = { letters: LIMITS.file }, above = new Set()) {
  left.letters -= typeof value === 'string' ? value.length : 1;
  if (left.letters < 0) return true;
  if (value === null || typeof value !== 'object') return false;
  if (above.has(value)) throw new Error('It holds itself.');
  above.add(value);
  const is = Object.values(value).some(part => endless(part, left, above));
  above.delete(value);
  return is;
}

// The design as it would be read from the file of a made companion, checked by the same code (engine/made-file.js): a new
// object of the fields the engine knows, whatever was given. Throws why there is none.
export function checked(given) {
  const id = given?.id;
  if (!isMadeId(id)) refuse('its id has to be "my-" and 12 of a-z and 0-9.');
  let text;
  const large = `it is more than ${LIMITS.file / 1024} kB.`;
  try { text = endless(given) ? null : writeMade({ design: given }); } catch { refuse('no file can hold it.'); }     // (it goes round in a circle, or is far too deep)
  if (text === null || text.length > LIMITS.file || bytesIn(text) > LIMITS.file) refuse(large);
  const { design } = readMade(text, { id });
  if (design) return design;
  if (!Object.hasOwn(given, 'plan')) try { cleanDesign(given); } catch (e) { refuse(e.message + '.'); }     // (the check says why)
  return refuse('it isn\'t one that was made with Companions.');
}

// A design with its plan's moves, but only these of them: `only` is { travel, idle, attack, sleep }, a name or a list of names each, and
// what isn't in there it doesn't have (it sleeps sitting down then, and fights with its sword, as everybody can). How it walks and what it
// holds stay as they are. Its clothes and what it does in a fight go, for these have files of their own.
const KINDS = ['travel', 'idle', 'attack', 'sleep'];
function onlyWith(design, only) {
  if (!design.plan) refuse('it has no plan to choose moves from.');
  const { clothes, fight, ...rest } = design, theirs = rest.moves;
  const moves = Object.fromEntries(Object.entries(theirs).filter(([kind]) => !KINDS.includes(kind)));
  for (const [kind, given] of Object.entries(only)) {
    const wanted = [given].flat(), all = KINDS.includes(kind) ? [theirs[kind]].flat() : [], others = wanted.filter(name => !all.includes(name));
    if (!all.length || others.length) refuse(`its plan has no ${kind}${all.length ? ' called ' + others[0] : ''}.`);
    if (wanted.length) moves[kind] = Array.isArray(theirs[kind]) ? all.filter(name => wanted.includes(name)) : wanted[0];
  }
  return { ...rest, moves };
}

// For one page: page.starting() is its start, as a promise, while there is one; page.runtime() the runtime once it runs;
// page.paint brings what the looks of a player skin need (runtime/paint-source.js).
export function createMade(page) {
  // By id: the design once it's checked and all it needs is here, `coming` until then. They stay over a destroy(), a
  // reset() and another start().
  const made = new Map();
  const has = id => page.runtime()?.getCompanions().includes(id);

  // Resolves to true once it's there to be put on the page, to false when it was removed meanwhile. When it's refused, or
  // something it needs can't be loaded, it rejects and nothing on the page has changed. only: just these of its plan's moves (onlyWith).
  // What its looks need stays away with the others then, until the menu brings it.
  async function add(given, only = null) {
    const id = given?.id, mine = {}, wanted = () => made.get(id) === mine;
    if (made.has(id)) throw new Error(`There is a companion called ${id} already.`);         // (as the runtime says it)
    made.set(id, mine);
    try {
      mine.coming = (async () => {
        const whole = applyPlan(checked(given)), design = withPlays(only ? onlyWith(whole, only) : whole);
        await Promise.all([bringMoves(design), design.plan && !only && page.paint?.()]);
        mine.design = design;
      })();
      await mine.coming;
      await page.starting()?.catch(() => {});                  // (a start that was on its way may have gone without it)
      if (wanted() && page.runtime() && !has(id)) await page.runtime().addDesign(mine.design);
      return wanted();
    } catch (e) { if (wanted()) made.delete(id); throw e; }
  }

  // Off the page and out of the lists. (Its saved looks stay with the visitor: it finds them again when it comes back.)
  async function remove(id) {
    if (!made.delete(id)) throw new Error('Unknown companion: ' + id);
    if (!page.runtime()) await page.starting()?.catch(() => {});
    if (has(id)) page.runtime().removeDesign(id);
  }

  // For a start: those there are by now, by id. The ones still being looked at are waited for.
  async function designs() {
    await Promise.allSettled([...made.values()].map(one => one.coming));
    return Object.fromEntries([...made].filter(([, one]) => one.design).map(([id, one]) => [id, one.design]));
  }
  return { add, remove, designs, fallSlowly(id, times) { const me = page.runtime()?.inspect.all[id]; if (me) fallSlowly(me, times); } };
}
