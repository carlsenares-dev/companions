// The party going on, for whoever asks at any time: the runtime in every frame, and the little ones, who bounce to the music
// (`hooks.beat`, acts.js). The party itself (together.js) is a file of its own on the website, which a page may not have
// loaded yet, or never does (runtime/together.js). So who has one on is kept here, once for the page, and whoever wants to
// know takes it from here, never from together.js.
import { hooks } from './hooks.js';

let current = null;
// Null when there's none.
export const partyOn = () => (current?.live() ? current : null);
// For together.js: its party begins with the first beat, and is over (unless another one has begun meanwhile).
export const partyBegins = P => { current = P; };
export const partyEnds = P => { if (current === P) current = null; };
hooks.beat = now => partyOn()?.beat(now) ?? null;
