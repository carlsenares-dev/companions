// What the website's script has in place of engine/pointer-play.js. A companion
// rests while the play comes. A Show me waits for it.
import { comesLater } from '../runtime/later.js';
import { loadPart } from './designs.js';

export const pointerPlay = comesLater(() => loadPart('pointer'), 'no pointer play');
export const play = (...args) => pointerPlay.code.play(...args);
