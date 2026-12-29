import { fight, over, all, WINDOW } from './lib/bedfights.mjs';
const names = { jump: 'leapt', blastjump: 'rode the blast', fireball: 'fire ball', dynamite: 'blast', speed: 'arrived', leap: 'arrived', unseen: 'arrived', fruit: 'ate', bow: 'pierced', rod: 'hooked', save: 'saved', fall: 'fell' };
for (const [name, event] of Object.entries(names)) {
  const edge = name === 'save' || name === 'fall';
  let hits = 0;
  for (let k = 0; k < 10; k++) await fight(`asks ${name} ${k}`, { brings: [name] }, async run => {
    await over(run);
    const first = all(run.D, event)[0], ok = first?.t <= 15000;
    if (ok) hits++;
    console.log('@asked', name, k, first ? (first.t / 1000).toFixed(3) : 'never', ok ? 'ok' : 'miss');
    if (!ok) console.log('@story', name, k, run.D.beds.told.map(q => [ (q.t / 1000).toFixed(1), q.who, q.what ].filter(Boolean).join(' ')).join(' | '));
  }, edge ? { screen: WINDOW, on: 'window' } : {});
  console.log('@within15', name, hits, 'of 10');
}
