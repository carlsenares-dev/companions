// The menu's own texts, a file for each page. They are `menu.<key>` like all the others (ui/strings.js), and every key begins with its
// page's name, so that no two pages have the same one. A sentence that is there already is used, not written again.
import { frame } from './frame.js';
import { everyone } from './everyone.js';
import { one } from './one.js';
import { looks } from './looks.js';
import { moves } from './moves.js';
import { add } from './add.js';
import { make } from './make.js';
import { settings } from './settings.js';
import { clicks } from './clicks.js';

export const PAGES = { frame, everyone, one, looks, moves, add, make, settings, clicks };
export const TEXTS = Object.assign({}, ...Object.values(PAGES));
