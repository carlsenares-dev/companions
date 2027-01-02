// How a companion answers a player skin that crouches at it (abilities/helloback.js). Most crouch back. The gods don't bend their knees
// to anyone, and a few others wouldn't either: each of them has a way of its own that suits it. By itself here, for whoever only
// needs to know who crouches (the editor of an animation offers it to nobody else).

// Who doesn't crouch, by what it does instead:
//   bless   a god: one slow nod in a light of its own, and a few sparks of that come down on whoever greeted it
//   salute  upright, it raises an arm and lowers it again
//   nod     upright, one slow nod with its eyes closed
//   hop     too stiff to bend, it hops, twice
//   dip     one that floats sinks a little, twice, and comes up again
//   wink    a picture can't do more than close its eyes for a moment
//   late    it crouches too, only a good while after
const WAYS = {
  bless: ['ares', 'athena', 'poseidon', 'zeus', 'hades', 'artemis', 'hermes', 'apollo', 'aphrodite', 'persephone', 'anubis', 'bastet'],
  salute: ['nutcracker', 'frankenstein', 'santa', 'robin-hood', 'puss-in-boots'],
  nod: ['anansi', 'medusa', 'midas', 'phoenix', 'cthulhu', 'dracula', 'krampus', 'sherlock', 'humpty-dumpty', 'unicorn', 'pegasus', 'kitsune', 'blue-jackal', 'scream'],
  hop: ['jiangshi', 'kasa-obake', 'cactus', 'matryoshka', 'chicken-hut', 'mine', 'goldfish', 'lull', 'hourglass', 'tin-man'],
  dip: ['cupid'],
  wink: ['mona-lisa'],
  late: ['lag'],
};
const BY = new Map(Object.entries(WAYS).flatMap(([way, ids]) => ids.map(id => [id, way])));

// By its design: one of the ways above, or 'crouch'.
export const answerOf = design => BY.get(design.id) || (design.body?.bob ? 'dip' : 'crouch');
export const crouches = design => ['crouch', 'late'].includes(answerOf(design));
