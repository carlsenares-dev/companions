// The grid to choose companions from (ui/menu/picker.js) by itself, in the sizes a host can have for it. This one has room for five: the sixth
// sends the first one home. In the address: ?theme=dark, color=mint, lang=de, dir=rtl, own (with two of somebody's own).
import { loadEveryone } from '../engine/designs.js';
import { createRuntime } from '../runtime/index.js';
import { mountPicker } from '../ui/menu/picker.js';

const SIZES = [[393, 300], [320, 300], [760, 400]], MOST = 5;
const asked = new URLSearchParams(location.search), look = Object.fromEntries(['theme', 'color'].filter(key => asked.has(key)).map(key => [key, asked.get(key)]));
document.documentElement.dir = asked.get('dir') ?? 'ltr';

const runtime = await createRuntime({
  canvas: document.createElement('canvas'), designs: await loadEveryone(),
  world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) },
  languages: { preferred: () => ['en'], load: async code => (await fetch(`../i18n/${encodeURIComponent(code)}.json`)).json() },
  options: { companions: [], language: asked.get('lang') ?? undefined },
});
if (asked.has('own')) for (const [id, name, from] of [['my-000000000001', 'Pip', 'bit'], ['my-000000000002', 'Moss', 'fox']]) await runtime.addDesign({ ...runtime.inspect.all[from].design, id, name, group: 'Yours', kind: '', about: '' });

let here = ['bit', 'clawd', 'tux'];
const pick = (id, on) => {
  here = on ? [...here, id].slice(-MOST) : here.filter(one => one !== id);
  for (const picker of pickers) picker.refresh();
};
const pickers = SIZES.map(([width, height]) => {
  const root = Object.assign(document.createElement('div'), { className: 'root' });
  Object.assign(root.style, { width: `${width}px`, height: `${height}px` });
  document.body.append(root);
  return mountPicker({ root: root.attachShadow({ mode: 'open' }), runtime, look, chosen: () => here, pick });
});
window.ready = true;
