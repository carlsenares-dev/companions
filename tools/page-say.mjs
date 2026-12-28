// What stands in the way of somebody who comes to help, in a few fights of the page.
import { designs, play } from './lib/page-fight.mjs';
const { read } = await import('../preview/fights/choices.js');
for (const [desk, at] of [['wide', 'left=bit&right=zeus&third=byte&do=together&which=bit%2Bbyte&on=floor&seed=1'], ['wide', 'left=bit&right=bastet&third=byte&do=together&which=bit%2Bbyte&on=floor&seed=2'], ['narrow', 'left=bit&right=ares&third=byte&do=together&which=bit%2Bbyte&on=floor&seed=1'],
  ['wide', 'left=hades&right=floppy&third=usb&do=friend&winner=right&on=floor&seed=1'], ['narrow', 'left=anubis&right=bat&third=dracula&do=friend&winner=left&on=window&seed=1'], ['narrow', 'left=apollo&right=ghost&third=artemis&do=together&which=apollo%2Bartemis&on=floor&seed=1']])
  for (const seed of ['1', '2', '3', '4', '5', '6', '7']) {
    const said = [];
    globalThis.SAY = (...what) => { const line = what.map(w => (typeof w === 'number' ? Math.round(w * 100) / 100 : w)).join(' '); if (said.at(-1) !== line) said.push(line); };
    try {
      const saw = await play(read(at), { desk, seed });
      console.log(`\n${desk} ${at} seed ${seed}: first ${saw.big[0]?.by} with ${saw.big[0]?.with}, helper ${saw.helper}, helped ${saw.helped}, won by ${saw.winner}, ${JSON.stringify(saw.came)}\n  ${said.slice(0, 5).join('\n  ')}\n  ...\n  ${said.slice(-9).join('\n  ')}`);
    } catch (e) { console.log(`\n${at} ${e.stack}`); }
  }
