import { play } from './lib/page-fight.mjs';
import { designs } from './lib/page-fight.mjs';
const { read } = await import('../preview/fights/choices.js'), { duelOn } = await import('../engine/duel.js'), { env } = await import('../engine/core.js');
let n = 0, last = '';
const D0 = setInterval(() => {}, 1e6);
globalThis.TRACE = c => { const D = duelOn(); if (!D || n++ % 20) return; const line = D.fighters.map(me => { const f = D.f.get(me); return `${me.design.id} x${Math.round(me.x)} y${Math.round(me.y)} on ${me.anchor?.ledge.id} ${f.doing ?? ''}${f.attack ? ` [${f.attack.id}]` : ''} next ${f.next === Infinity ? 'never' : Math.round(f.next - D.start)}`; }).join(' | '); if (line !== last) console.log(`${n} ${line}`); last = line; };
const saw = await play(read('left=skin-keeper&right=poseidon&do=weapon&which=rod&on=windows'), { desk: 'narrow', seed: '7' });
console.log(JSON.stringify(saw.came), saw.winner);
clearInterval(D0);
