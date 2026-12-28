// The page for trying the editors by themselves: the one for a companion (maker/editor/editor.js), with ?skin the one for a
// skin (skin-editor.js), with ?play the one for an animation (play-editor.js), or with ?hat the one for a hat (hat-editor.js). The draft is kept in memory, so it's gone when the page is loaded again. In the address:
//   ?theme=dark&color=mint&dir=rtl     how it looks
//   ?drawing=lamp                          goes on with a drawing of tools/maker/
//   ?skin=medusa&from=golden               a skin for one of ours, from one it has (from can be left out)
//   ?play=bit&as=walk                      an animation for one of ours (as, the moment it's for, can be left out)
//   ?hat=bit                               a hat, drawn over that companion's head
//   ?shadow                                in a ShadowRoot, as the settings menu can be
import { newMadeId } from '../engine/made-file.js';
import { createEditor } from '../maker/editor/editor.js';
import { createHatEditor } from '../maker/editor/hat-editor.js';
import { createPlayEditor } from '../maker/editor/play-editor.js';
import { createSkinEditor } from '../maker/editor/skin-editor.js';
import { checkDesign } from '../maker/stage-check.js';
import { wear, LOOK_CSS } from '../ui/menu/css/look.js';
import { addStyles } from '../ui/styles.js';

const wants = new URLSearchParams(location.search), place = document.getElementById('place');
addStyles(document.body, LOOK_CSS);
wear(place, { theme: wants.get('theme') ?? 'system', color: wants.get('color') ?? 'sky', density: 'comfortable' });
document.documentElement.dir = wants.get('dir') ?? 'ltr';
const root = wants.has('shadow') ? place.attachShadow({ mode: 'open' }) : place;

let draft = { source: null, name: '' }, editor = null;
const colored = wants.get('skin'), played = wants.get('play'), covered = wants.get('hat');
const designOf = async id => (await fetch(`../companions/${encodeURIComponent(id)}/design.json`)).json();
const blank = colored && { design: await designOf(colored), id: newMadeId(), from: wants.get('from') ?? undefined };
if (colored) draft = blank;
if (played) draft = { design: await designOf(played), id: newMadeId(), as: wants.get('as') ?? undefined };
if (covered) draft = { design: await designOf(covered), id: newMadeId() };
const others = covered ? await Promise.all(['clawd', 'bit', 'cat', 'ghost', 'robot'].map(designOf)) : [];
const drawing = wants.get('drawing');
if (drawing) { const kept = await (await fetch(`../tools/maker/${encodeURIComponent(drawing)}.json`)).json(); draft = { source: kept.source ?? kept, name: drawing[0].toUpperCase() + drawing.slice(1) }; }
function open() {
  if (colored) editor = createSkinEditor(root, { ...draft, check: checkDesign, onChange: async (skin, name, why) => { if (skin) draft = { design: draft.design, skin, name }; else if (why === 'unchanged') draft = { ...blank, name }; }, onDone: ({ skin }) => { console.log('Use it:', skin); draft = { design: draft.design, skin }; reopen(); }, onBack: reopen });
  else if (played) editor = createPlayEditor(root, { ...draft, check: checkDesign, onChange: async (out, name) => { if (out) draft = { design: draft.design, ...out, name }; }, onDone({ name, ...out }) { console.log('Use it:', name, out); draft = { design: draft.design, ...out, name }; reopen(); }, onBack: reopen });
  else if (covered) editor = createHatEditor(root, { ...draft, check: checkDesign, people: () => others, onChange: async (hat, name) => { if (hat) draft = { ...draft, hat, name, mirror: hat.mirror, for: hat.for }; }, onDone({ hat, name }) { console.log('Use it:', name, hat); reopen(); }, onBack: reopen });
  else editor = createEditor(root, { ...draft, check: checkDesign,
    onChange: async (source, name) => { draft = { source, name }; },
    onDone: ({ design, name }) => { console.log('Use it:', name, design); reopen(); },
    onBack: reopen });
  window.editor = editor;
}
function reopen() { editor.destroy(); open(); }
open();
window.ready = true;
