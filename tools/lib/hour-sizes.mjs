// How large each thing is, by the rule for it, until the abilities say it themselves:
//   big     it flashes or shakes more than itself, hits or throws somebody, fills more than about three times its own height, or three or more take part
//   small   it stays where it is or within a walk or a hop, what it shows stays close to it and about its own size, it moves gently, nobody else is in it (or only for a look), and it is over in 20 seconds
//   medium  everything else
// Whoever hesitates takes the larger one. 'big?': big only for that reason. [alone, with a friend]; a function goes by how long it was (ms). A trip to somewhere far is never small.
// (Three times its own height: of one that is wider than it is high, its width. What each shows was measured frame by frame, tools/idle-reach.mjs.)
// Only those that the companions of the count have. What isn't here counts as big.
export const SIZES = {
  // Clawd: its body stretches under a word; it swells to a block and things fly in; its little ones run five times its width; a small hop, with a friend high somersaults
  noodling: 'medium', headfull: 'big?', littlehelpers: 'big?', mayi: ['small', 'medium'], todosteps: 'medium', thinkspin: 'medium',
  // Chromie: a row of tabs and a dance; a small bird comes from above and sits down on its hat; a picture beside it
  toomanytabs: 'medium', nobodyatall: 'big?', guessload: 'small', pinwheel: 'small', skipstone: 'medium', airskip: 'medium',
  // Bit: four little ones hop in a row, just under three times its width; the others stay on itself
  minibits: 'medium', colorcycle: 'small', lowres: 'small', poppixel: 'small', softspread: 'small', drip: 'medium', scatter: 'medium',
  // Ares: the cry rolls along the ground and everybody near jumps; the bird comes out of the sky in a wide curve; horses, fire; the ground cracks and everybody near jumps
  whet: 'small', polish: 'small', warcry: 'big', vulture: 'big?', descend: 'medium', chariot: 'big', warleap: 'big',
  // The cat: it pounces back and forth; it strolls over to somebody and rubs along them
  laserdot: 'medium', headbunt: ['small', 'medium'], meltdown: 'small', sitdown: 'small', pourdown: 'medium', nekoleap: 'medium',
  // The duck goes over to the text to listen; its bath stays round it
  debug: 'medium', bubble: 'medium', bathtime: 'small', soapdrop: 'medium',
  // Byte: all its cells flash; with Bit it throws that one off in a high tumble
  bincount: 'medium', shiftwiggle: 'small', binaryhi: 'small', ninthbit: ['small', 'big'], backtoback: 'small', bitcascade: 'medium', bitstream: 'medium',
  // Termi: hops until it drops; pounces; a pipe beside it; a friend hops and spins. Rails across the screen
  typeaway: 'medium', cursorloose: 'medium', pipeworks: 'medium', remotecontrol: 'medium', clearscreen: 'small', lettertrain: 'big?', newline: 'medium',
  // Zeus: lightning on its own head; the ground trembles, lightning strikes; the eagle comes out of the sky; wings, a storm, lightning from top to bottom
  cloudthrone: 'medium', juggle: 'medium', rumble: 'big', eagle: 'big?', eaglelift: 'big?', stormride: 'big', boltstrike: 'big',
  // The dog runs after its ball, and back and forth
  fetchball: 'medium', headtilt: 'small', chinonball: 'small', zoomies: 'medium', earflap: 'medium',
  // The player skins. (Without a friend or room most of what needs that is only a look around.)
  playerbows: ['small', 'medium'], playerlikeness: 'medium', playerpockets: ms => (ms < 4000 ? 'small' : 'medium'), playerswap: ['small', 'medium'], playerhide: ['small', 'medium'],
  playerpillows: ['small', 'big'], playerrace: ['small', 'big'], playergiant: ms => (ms < 6000 ? 'small' : 'big'), playerarmor: 'medium', playercake: 'medium', playerbalcony: ms => (ms < 4000 ? 'small' : 'medium'), playerfishing: 'small',
  playerbridge: 'medium', playersave: 'medium', playertree: 'big?', playerfirework: 'big', playerbubble: 'medium',
  // The general ways
  jetpack: 'medium', hook: 'medium', wormhole: 'medium', parachute: 'medium', skywindows: 'big?',
};
