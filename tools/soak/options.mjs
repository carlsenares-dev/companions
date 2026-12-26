// What a soak script is asked for on its command line. Anything it doesn't understand is refused, with exit
// code 2: "--for 54o" would never have stopped, and "--sede 3" would have played seed 1 again.
import { parseArgs } from 'node:util';

const KINDS = {
  seconds: { is: v => /^\d+(\.\d+)?$/.test(v) && Number(v) > 0, says: 'a number of seconds above 0', read: Number },
  count: { is: v => /^[1-9]\d{0,8}$/.test(v), says: 'a whole number from 1', read: Number },
  seed: { is: v => /^\d{1,9}$/.test(v), says: 'a whole number of up to nine digits', read: Number },
  commit: { is: v => /^[0-9a-f]{7,40}$/.test(v), says: 'a commit, 7 to 40 of its digits', read: v => v },
  list: { is: v => v.split(',').every(Boolean), says: 'names with commas between them', read: v => v.split(',') },
};

// spec: { name: 'flag' or one of KINDS }. Gives { name: its value }, and `names` (what comes without an option,
// also with commas between them) where those are allowed.
export function parseOptions(spec, args, { names = false } = {}) {
  const options = Object.fromEntries(Object.entries(spec).map(([k, kind]) => [k, { type: kind === 'flag' ? 'boolean' : 'string' }]));
  const { values, positionals } = parseArgs({ args, options, allowPositionals: names });
  const found = { names: positionals.flatMap(KINDS.list.read) };
  for (const [name, value] of Object.entries(values)) {
    const kind = KINDS[spec[name]];
    if (kind && !kind.is(value)) throw new Error(`--${name} ${value}: it takes ${kind.says}.`);
    found[name] = kind ? kind.read(value) : value;
  }
  return found;
}
export function readOptions(usage, ...rest) {
  try { return parseOptions(...rest); } catch (e) { return refuse(e.message, usage); }
}
export function refuse(why, usage) {
  console.error(`${why}\n${usage}`);
  process.exit(2);
}
