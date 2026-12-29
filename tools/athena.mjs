// Why the two didn't come once, with the places they had then (tools/old), and what the rod waits for.
import { play } from './old/page-fight.mjs';
const { read } = await import('../preview/fights/choices.js'), { duelOn } = await import('../engine/duel.js');
for (const seed of ['6', '5']) {
  const said = []; let last = '';
  globalThis.SAY = (...what) => { const D = duelOn(), line = what.map(w => (typeof w === 'number' ? Math.round(w * 10) / 10 : w)).join(' '); if (line === last) return; last = line;
    said.push(`${line}   |${D ? D.fighters.map(me => { const f = D.f.get(me); return ` ${me.design.id} x${Math.round(me.x)} hp${f.hp} ${f.doing ?? ''}${f.attack ? ` [${f.attack.id}]` : ''}`; }).join() : ''} help ${D?.help ? `${Math.round(D.help.me.x)} ${D.help.move?.id ?? JSON.stringify(D.help.move)} hit ${!!D.help.hit} closed ${!!D.help.closed}` : '-'}`); };
  const saw = await play(read('left=bit&right=athena&third=byte&do=together&which=bit%2Bbyte&on=floor'), { desk: 'wide', seed });
  console.log(`seed ${seed}: first ${saw.big[0]?.by} with ${saw.big[0]?.with}, helped ${saw.helped}, won by ${saw.winner}, ${JSON.stringify(saw.came)}\n  ${said.slice(0, 6).join('\n  ')}\n ...\n  ${said.slice(-40).join('\n  ')}`);
}
await import('./rod.mjs');
