// The page of the fights (preview/fights.html) as one file that opens by itself, with a double click: no server, nothing fetched. It has the page,
// the engine, every companion with its moves, and the made-up player skins.
//   node tools/fights/page.mjs --out <file.html>
// Needs `npm ci` in web/ once (esbuild).
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { abilityNames } from '../../engine/abilities.js';
import { testDesign } from '../skin/test-design.mjs';
import { ROOT, companionIds } from '../../web/parts.mjs';

const { values: { out } } = parseArgs({ options: { out: { type: 'string' } } });
if (!out) { console.error('Where to? node tools/fights/page.mjs --out <file.html>'); process.exit(1); }
const esbuild = createRequire(path.join(ROOT, 'web/package.json'))('esbuild');

// In the place of preview/fights/designs.js: the same, all of it here already.
async function everybody() {
  const designs = {};
  for (const id of await companionIds()) designs[id] = JSON.parse(await fs.readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'));
  const names = [...new Set([...Object.values(designs), testDesign('gardener')].flatMap(abilityNames))].sort();
  return [
    "import { registerAbilities, registerDesigns } from './engine/abilities.js';",
    "import { TEST_SKINS } from './tools/skin/test-skins.mjs';",
    "import { testDesign } from './tools/skin/test-design.mjs';",
    ...names.map((name, i) => `import ability${i} from ${JSON.stringify(`./engine/abilities/${name}.js`)};`),
    `const designs = ${JSON.stringify(designs)};`,
    'for (const key of Object.keys(TEST_SKINS)) { const design = testDesign(key); designs[design.id] = design; }',
    `registerAbilities({ ${names.map((name, i) => `${JSON.stringify(name)}: ability${i}`).join(', ')} });`,
    'registerDesigns(designs);',
    'export const everyone = async () => designs;',
  ].join('\n');
}

const contents = await everybody();
const built = await esbuild.build({
  entryPoints: [path.join(ROOT, 'preview/fights.js')], absWorkingDir: ROOT, bundle: true, write: false, minify: true, format: 'esm', platform: 'browser', target: ['es2022', 'safari16.4'],
  charset: 'utf8', legalComments: 'none', logLevel: 'warning', define: { 'import.meta.url': '"about:invalid"' },
  plugins: [{ name: 'everybody', setup(build) { build.onLoad({ filter: /[\\/]preview[\\/]fights[\\/]designs\.js$/ }, () => ({ contents, resolveDir: ROOT, loader: 'js' })); } }],
});
const script = built.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const page = await fs.readFile(path.join(ROOT, 'preview/fights.html'), 'utf8'), tag = '<script type="module" src="./fights.js"></script>';
if (!page.includes(tag)) throw new Error('preview/fights.html has its script another way than this one expects.');
const whole = page.replace(tag, () => `<script type="module">${script}</script>`);
await fs.mkdir(path.dirname(path.resolve(out)), { recursive: true });
await fs.writeFile(out, whole);
console.log(`${out}: ${(Buffer.byteLength(whole) / 1e6).toFixed(1)} MB`);
