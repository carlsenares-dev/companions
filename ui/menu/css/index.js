// The menu's styles, a file for each page, joined. In them & stands for whatever the menu draws itself (menu.js), so
// that no rule reaches the host's page or an open editor, which brings its own.
import add from './add.js';
import ask from './ask.js';
import clicks from './clicks.js';
import everyone from './everyone.js';
import everyoneModes from './everyone-modes.js';
import frame from './frame.js';
import look, { LOOK_CSS, scoped } from './look.js';
import looks from './looks.js';
import make from './make.js';
import moves from './moves.js';
import movesModes from './moves-modes.js';
import one from './one.js';
import parts from './parts.js';
import picture from './picture.js';
import settings from './settings.js';

export const PARTS = { frame, parts, everyone, 'everyone-modes': everyoneModes, one, looks, moves, 'moves-modes': movesModes, add, make, settings, clicks, ask, look };
export const css = `${LOOK_CSS}\n${picture}\n${scoped(Object.values(PARTS))}`;
