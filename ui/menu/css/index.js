// The menu's styles, a file for each page, joined. In them & stands for whatever the menu draws itself (menu.js), so
// that no rule reaches the host's page or an open editor, which brings its own.
import add from './add.js';
import clicks from './clicks.js';
import everyone from './everyone.js';
import frame from './frame.js';
import look, { LOOK_CSS } from './look.js';
import looks from './looks.js';
import make from './make.js';
import moves from './moves.js';
import one from './one.js';
import parts from './parts.js';
import picture from './picture.js';
import settings from './settings.js';

export const PARTS = { frame, parts, everyone, one, looks, moves, add, make, settings, clicks, look };
const scoped = Object.values(PARTS).join('\n').replaceAll('&', '.companions-drawn');
export const css = `${LOOK_CSS}\n${picture}\n${scoped}`;
