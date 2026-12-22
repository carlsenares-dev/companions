// A script's way into the preview (tools/check-menu.mjs adds this to the page): the steps, and the preview's own
// runtime and menu, once they are there.
import * as steps from './steps.js';
import { runHere } from './run.js';
// A file is dropped before the page is ready (menu-made.js looks at what became of it).
const files = new DataTransfer();
files.items.add(new File(['hello'], 'early.txt', { type: 'text/plain' }));
const drop = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: files });
document.body.dispatchEvent(drop);
window.early = { before: !window.__companion, stopped: drop.defaultPrevented };
while (!window.__companion) await new Promise(done => setTimeout(done, 50));
Object.assign(window, { steps, runtime: window.__companion.runtime, panel: window.__companion.panel, ready: true });
await runHere();
