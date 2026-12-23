// The page for trying the editor (maker/editor/editor.js) by itself. The draft is kept in memory, so it's gone when the
// page is loaded again. In the address:
//   ?theme=dark&colors=neutral&dir=rtl     how it looks
//   ?drawing=lamp                          goes on with a drawing of tools/maker/
//   ?shadow                                in a ShadowRoot, as the settings menu can be
import { createEditor } from '../maker/editor/editor.js';
import { checkDesign } from '../maker/stage-check.js';
import { applyTheme, THEME_CSS } from '../ui/theme.js';
import { addStyles } from '../ui/styles.js';

const wants = new URLSearchParams(location.search), place = document.getElementById('place');
addStyles(document.body, THEME_CSS);
applyTheme(place, { theme: wants.get('theme') ?? 'system', colors: wants.get('colors') ?? 'blue', density: 'comfortable' });
document.documentElement.dir = wants.get('dir') ?? 'ltr';
const root = wants.has('shadow') ? place.attachShadow({ mode: 'open' }) : place;

let draft = { source: null, name: '' }, editor = null;
const drawing = wants.get('drawing');
if (drawing) { const kept = await (await fetch(`../tools/maker/${encodeURIComponent(drawing)}.json`)).json(); draft = { source: kept.source ?? kept, name: drawing[0].toUpperCase() + drawing.slice(1) }; }
function open() {
  editor = createEditor(root, { ...draft, check: checkDesign,
    onChange: async (source, name) => { draft = { source, name }; },
    onDone: ({ design, name }) => { console.log('Use it:', name, design); reopen(); },
    onBack: reopen });
  window.editor = editor;
}
function reopen() { editor.destroy(); open(); }
open();
window.ready = true;
