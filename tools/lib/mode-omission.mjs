// Run one existing test in a fresh process with one change in memory.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export const omissions = [
  ['random refusal', 'modes', 'reasons are ordered', 'engine/records', 'return limits(me, what, others, outer);', 'Math.random(); $&'],
  ['cut first', 'admission-runtime', 'party.host cannot cut', 'runtime/index', 'const decision = !destroyed && admit(me, what, [], null);\n      if (!decision) return false;\n      const g = startRun(me), before',
    'const g = startRun(me); const decision = !destroyed && admit(me, what, [], null); if (!decision) return false; const before'],
  ['missing size', 'sizes', 'everything a companion', 'engine/abilities/afteryou', "size: 'small',"],
  ['lost turn', 'modes', 'one owner, raised', 'engine/records', 'if (r.turn?.owner === r) r.turn.owner = null;'],
  ['second roll', 'admission-runtime', 'a medium draw rolls', 'engine/acts', 'if (modesAvailable && losesRoll(decision))', 'losesRoll(decision); $&'],
  ['third without permission', 'admission-runtime', 'recruitment, a third', 'runtime/index', 'admit(me, game, others, what?.by', 'admit(me, game, others.slice(0, 1), what?.by'],
  ['uncommitted effect', 'admission-runtime', 'a refused startle', 'engine/abilities/warcry', 'import { effect, env,', 'import { why as effect, env,'],
  ...['own?.cutShort', '{ g.me.napGear', 'me.atIt = 0', 'me.napping = me.wakeRequest'].map(line =>
    ['late ' + line, 'records', 'late idle and nap cleanup', 'engine/acts', 'if (cleans(g)) ' + line, line]),
];
if (process.env.OMIT_MOVE !== undefined) {
  const [name, , , file, from, to = ''] = omissions[Number(process.env.OMIT_MOVE)];
  const target = new URL('../../' + file + '.js', import.meta.url).href;
  registerHooks({ load(url, context, next) {
    const result = next(url, context);
    if (url !== target) return result;
    const source = result.source.toString();
    assert.equal(source.split(from).length, 2, name);
    console.log('Changed ' + name);
    return { ...result, source: source.replace(from, to) };
  } });
}
