// What stands in the way of somebody who comes to help, in a few fights of the page.
import { designs, play } from './lib/page-fight.mjs';
const { read } = await import('../preview/fights/choices.js');
for (const [desk, at] of [['wide', 'left=bit&right=athena&third=byte&do=together&which=bit%2Bbyte&on=floor'], ['narrow', 'left=bit&right=ares&third=byte&do=together&which=bit%2Bbyte&on=floor'], ['narrow', 'left=bit&right=apollo&third=byte&do=together&which=bit%2Bbyte&on=floor'],
  ['wide', 'left=hades&right=floppy&third=usb&do=friend&winner=right&on=floor'], ['wide', 'left=aphrodite&right=jack-o-lantern&third=ghost&do=friend&winner=left&on=floor'], ['wide', 'left=anubis&right=bat&third=dracula&do=friend&winner=left&on=window'],
  ['narrow', 'left=anubis&right=bat&third=dracula&do=friend&winner=left&on=floor'], ['narrow', 'left=apollo&right=ghost&third=artemis&do=together&which=apollo%2Bartemis&on=floor']])
  for (const seed of ['1', '2', '3', '4', '5', '6', '7']) {
    const said = [];
    globalThis.SAY = (...what) => { const line = what.map(w => (typeof w === 'number' ? Math.round(w * 100) / 100 : w)).join(' '); if (said.at(-1) !== line) said.push(line); };
    try {
      const saw = await play(read(at), { desk, seed });
      console.log(`\n${desk} ${at} seed ${seed}: first ${saw.big[0]?.by} with ${saw.big[0]?.with}, helper ${saw.helper}, helped ${saw.helped}, won by ${saw.winner}, ${JSON.stringify(saw.came)}\n  ${said.slice(0, 5).join('\n  ')}\n  ...\n  ${said.slice(-9).join('\n  ')}`);
    } catch (e) { console.log(`\n${at} ${e.stack}`); }
  }
