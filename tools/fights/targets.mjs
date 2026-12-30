// Name used in the counts, who makes that attack, and (for one with several) which move to switch on.
export const targets = {
  bident: ['hades', 'bident'], toast: ['baby-dragon'], sockstomp: ['spider'], burrow: ['gopher'], pinch: ['ferris'],
  patpat: ['frankenstein'], tribite: ['cerberus', 'tribite'], bunnykick: ['cat'], henpeck: ['chicken'],
  tailslam: ['medusa', 'tailslam'], ricochet: ['corner'], double: ['cursor', 'double'], switchswat: ['krampus', 'switchswat'],
  thrust: ['ares', 'thrust'], peck: ['tux'], ziggy: ['ziggy'], pounce: ['neko'],
  basketgrab: ['krampus', 'basketgrab'], cactus: ['cactus'], lag: ['lag'], tardigrade: ['tardigrade'],
  'cheshire-cat': ['cheshire-cat'], snail: ['snail'], jellyfish: ['jellyfish'], 'mantis-shrimp': ['mantis-shrimp'],
  axolotl: ['axolotl'], origami: ['origami'], discord: ['discord'], goldtouch: ['midas', 'goldtouch'],
};

export function selected(names) {
  const list = names === 'all' ? Object.keys(targets) : names.split(',');
  for (const name of list) if (!Object.hasOwn(targets, name)) throw new Error(`Unknown attack: ${name}`);
  return list;
}
