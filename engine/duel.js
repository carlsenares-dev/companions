// The duel going on, for whoever asks at any time: the runtime in every frame, armor that loses a piece with each hit
// (abilities/playerarmor.js). The fights themselves (fights.js) are a file of their own on the website, which a page may
// not have loaded yet, or never does (runtime/fights.js). So who duels is kept here, once for the page, and an ability
// takes it from here, never from fights.js.

let current = null;
// Null when there's none.
export const duelOn = () => (current?.live() ? current : null);
// The two are kept out of each other in every frame (bodies.js), until all of it is over, the winner's joy too: once
// everything has moved and before they're drawn.
export const duelApart = now => { try { current?.apart(now); } catch { /* one of them can't be drawn: said where it's drawn (runtime/index.js) */ } };
// For fights.js: its duel begins, and all of it is over (unless another one has begun meanwhile).
export const duelBegins = D => { current = D; };
export const duelEnds = D => { if (current === D) current = null; };
