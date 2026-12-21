// Deliberately exercise uncommon group actions during a long live check.
import { ability } from '../engine/abilities.js';
export function exercisePreview() {
  const api = window.__companion;
  if (!api) { setTimeout(exercisePreview, 16); return; }
  const { all, run, startParty, startDuel, turnEvil, runPair, acts, together } = api;
  api.runtime.setOptions({ activity: 'lively', gatherings: 'often' });
  const later = (ms, name, action) => setTimeout(() => { console.log('EXERCISE', name); action(); }, ms);
  const wake = setInterval(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' })), 10000);
  later(5000, 'party', () => startParty(all.clawd));
  later(25000, 'interrupt party', () => run(all.clawd, async () => {}));
  later(35000, 'pest', () => run(all.duck, g => acts.pestFight(g, all.duck.anchor, 'bug')));
  later(55000, 'duel', () => startDuel(all.athena, all.artemis));
  later(105000, 'evil', () => turnEvil(all.ares));
  later(175000, 'basketball', () => runPair(all.clawd, all.explorer, together.basketball));
  later(205000, 'babies', () => run(all.clawd, g => acts.spawnBabies(g)));
  later(225000, 'glitch', () => run(all['recycle-bin'], g => acts.pestFight(g, all['recycle-bin'].anchor, 'glitch')));
  later(235000, 'done', () => clearInterval(wake));
  later(240000, 'letters', () => run(all.mail, g => ability('letters').idle(g)));
  later(245000, 'chat', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, code: 'Space' }));
    const input = document.querySelector('#chatInput');
    input.value = 'hello'; input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  });
  later(275000, 'chat check', () => {
    console.assert(document.querySelector('#reply').textContent.includes('hello'), 'chat did not write its answer');
    console.assert(!document.querySelector('#chatbar').classList.contains('open'), 'chat remained open');
  });
  later(280000, 'removed windows', () => {
    for (const win of document.querySelectorAll('.window')) win.hidden = true;
  });
  later(290000, 'reopen windows and race', () => {
    document.querySelector('#reopen').click(); run(all.ferris, g => ability('race').idle(g));
  });
}
