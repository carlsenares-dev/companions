import { spawnSync } from 'node:child_process';
spawnSync(process.execPath, ['tools/strings.mjs'], { stdio: 'inherit' });
console.log(spawnSync('git', ['diff', '-U1', 'i18n/source/en.json'], { encoding: 'utf8' }).stdout);
