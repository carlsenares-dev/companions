// The website's files and their sizes, and what single modules weigh by themselves.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
const { transformSync } = createRequire(new URL('../web/build.mjs', import.meta.url))('esbuild');
const out = mkdtempSync(join(tmpdir(), 'sizes-')), gz = text => gzipSync(text).length;
execFileSync(process.execPath, ['web/build.mjs', '--out', join(out, 'c.js')], { stdio: 'inherit' });
console.log('@size script', gz(readFileSync(join(out, 'c.js'))));
for (const name of readdirSync(join(out, 'companions')).sort()) if (/^(made|fights|together|directed|player[a-z]*|chunk)-.*\.js$/.test(name)) console.log('@size', name.replace(/-[A-Z0-9]{8}\.js$/, ''), gz(readFileSync(join(out, 'companions', name))));
for (const name of ['playerplaces', 'playerbedroom', 'playercover', 'playerground', 'playerbaseparts', 'playerbedfight', 'playerbedfeet', 'playerbedsword', 'playerbedmoves', 'playerbedraid', 'playerbedend', 'playerbedkit', 'playerbeddynamite', 'playerbedfire', 'playerbedparts', 'playerbeddrink', 'playerbedshots', 'playerbededge']) { const file = `engine/abilities/${name}.js`; if (existsSync(file)) console.log('@alone', name, gz(transformSync(readFileSync(file, 'utf8'), { minify: true, format: 'esm' }).code)); }
