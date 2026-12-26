// Draws the whole gallery and writes its README and the pictures whose name has one of these words in it to the output as text.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
const words = process.argv[2].split(','), { status } = spawnSync(process.execPath, ['tools/gallery.mjs'], { stdio: ['ignore', 'ignore', 'inherit'] });
for (const name of readdirSync('gallery', { recursive: true })) if (name === 'README.md' || (name.endsWith('.png') && words.some(word => name.includes(word)))) {
  console.log(`PICTURE ${name}`);
  for (const line of readFileSync(`gallery/${name}`).toString('base64').match(/.{1,2000}/g)) console.log(`P:${line}`);
}
process.exitCode = status;
