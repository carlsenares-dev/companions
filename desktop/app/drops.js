// Files dropped on the settings window, from the page's first moment on. The browser would open a dropped
// file in place of the page, also while the page still starts and over a dialog. So this module loads before
// the rest (settings.html) and holds what comes, until the menu takes every drop on the window (settings.js).
import { takeDrops } from '../ui/files.js';

export const everywhere = document.documentElement;
const early = [];
const end = takeDrops(everywhere, { over() {}, take: files => early.push(...files) });

// From now on somebody else takes them. Returns the files that came before.
export function handOver() {
  end();
  return early.splice(0);
}
