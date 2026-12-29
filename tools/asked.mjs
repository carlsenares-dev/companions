import { fight, over, all, WINDOW } from './lib/bedfights.mjs';
const names = { jump: 'leapt', blastjump: 'rode the blast', fireball: 'fire ball', dynamite: 'blast', speed: 'arrived', leap: 'arrived', unseen: 'arrived', fruit: 'ate', bow: 'pierced', rod: 'hooked', save: 'saved', fall: 'fell' };
const ways = ['arrow', 'blast', 'ball', 'edge', 'run', 'row', 'top', 'caught'];
for (const name of [...Object.keys(names), ...ways]) {
  const end = ways.includes(name), rules = end ? { ends: [name] } : { brings: [name] };
  const top = ['edge', 'save', 'fall'].includes(name);
  for (let k = 0; k < 5; k++) await fight(`asks ${name} ${k}`, rules, async run => {
    const { D } = run;
    await over(run);
    const e = all(D, 'ends')[0], first = all(D, names[name])[0];
    const ok = end ? e?.how === name : first && first.t < e?.t / 2;
    console.log('@asked', name, k, ok ? 'ok' : 'miss', first?.t, e?.t, e?.how, ok ? '' : D.beds.told.map(q => q.what).join(','));
  }, top ? { screen: WINDOW, on: 'window' } : {});
}
