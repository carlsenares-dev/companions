// Run one existing test in a fresh process with one change in memory.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';

export const omissions = [
  ['stale choice', 'mode-change', 'a stale decision', 'engine/records', 'what.revision !== screenMode.events?.revision', 'false'],
  ['outer group', 'mode-change', 'a quiet inner action', 'runtime/mode-change', 'for (const r of chain) if (!allowed(r))', 'for (const r of chain.slice(-1)) if (r.runs.size === 1 && !allowed(r))'],
  ['floor age', 'mode-change', 'floor age survives', 'engine/mode-trips', 'if (!minutes) { off(me);', 'if (!minutes) { floors.delete(me);'],
  ['late wake', 'mode-change', 'a nap in preparation', 'runtime/mode-change', 'clockNow() + 5000', 'clockNow() + 15000'],
  ['late landing', 'mode-change', 'midair change from lively', 'runtime/mode-change', 'Math.min(1500, by - start)', '5000'],
  ['unearned ball', 'mode-director', 'a refused party cannot', 'runtime/mode-director',
    'if (!forced && timer.elapsed < timer.interval) continue;', "if (!forced && timer.elapsed < timer.interval && !(timer.kind === 'ball' && events.reserved)) continue;"],
  ['late square', 'mode-events', 'the pale layer comes off', 'runtime/mode-events', 'fx.clear();',
    "$& queueMicrotask(() => fx.emit({ kind: 'square', x: 400, y: 400, life: 1500, color: '#EEEEEE' }));"],
  ['late cup', 'mode-events', 'ending a sip', 'engine/abilities/playerdrink', '!D.cancelled && me.alpha', 'me.alpha'],
  ['last blow', 'mode-events', 'the last blow cannot', 'engine/fights', 'S.struck || D.cancelled', 'S.struck'],
  ['loose feathers', 'mode-events', 'giant feathers disappear', 'engine/abilities/playergiantfight', 'props.add(prop, me);', 'props.add(prop);'],
  ['lingering notes', 'mode-events', 'music stops', 'runtime/mode-events', 'fx.clear();'],
  ['late helper', 'mode-events', 'a booked helper', 'runtime/mode-events', 'if (!isCurrent(g) || me.held)', "if (duel?.help?.me === me || !isCurrent(g) || me.held)"],
  ['borrowed turn', 'mode-events', 'music stops', 'engine/records', 'r.turn.owner = null;'],
  ['silent loss', 'mode-trips', 'the last horizontal sample', 'engine/mode-trips', 'hooks.lostTrip?.(g);', 'return;'],
  ['stand too soon', 'mode-ways', 'an Ambient far refusal', 'engine/travel', 'if (checked && !trips.plan', 'me.pose.sit = false; $&'],
  ['second far draw', 'mode-ways', 'one far roll', 'engine/mode-trips', 'check.far ??=', 'check.far ='],
  ['refused rescue', 'mode-ways', 'rescues compare all classes', 'engine/mode-trips', 'if (check.rescue) return rescueWays(p)[0];', 'if (check.rescue) return null;'],
  ['loud bee', 'mode-ways', 'the bee bumbles', 'engine/abilities/beeline', 'dist < FAR || calmly(me, dist * s)', 'dist < FAR'],
  ['ordinary tired time', 'mode-sleep', 'five quiet minutes', 'engine/mode-rules', 'return !its ? ordinary', 'return true ? ordinary'],
  ['second key', 'mode-sleep', 'the first key during descent', 'engine/mode-rules', 'if (!nap || nap.wakeAt != null) continue;', 'if (!nap) continue;'],
  ['minimum sleep', 'mode-sleep', 'a deadline during the yawn', 'engine/acts', '...how, minMs: 0', '...how, minMs: 15000'],
  ['missed movement', 'mode-sleep', 'a pointer crossing', 'engine/mode-rules', 'did && travelled(2000, now) > 600 * env.unit', 'false'],
  ['missed click', 'mode-sleep', 'a click wakes inside', 'runtime/index', 'request([me]); me.wakeRequest = true;', 'request([me]);'],
  ['same second', 'mode-sleep', 'a shared bed carries', 'engine/mode-rules', 'taken.add(second + delay);'],
  ['early bed removal', 'mode-sleep', 'two waking together', 'engine/abilities/playerbedshare', 'if (!timed) bed.leaves(me);', 'bed.leaves(me);'],
  ['abandoned naps', 'mode-sleep', 'interrupting the shared approach', 'engine/records', 'naps.cut(me);'],
  ['random refusal', 'modes', 'reasons are ordered', 'engine/records', 'return limits(me, what, others, outer);', 'Math.random(); $&'],
  ['cut first', 'admission-runtime', 'party.host cannot cut', 'runtime/index', 'const decision = !destroyed && admit(me, what, [], null);\n      if (!decision) return false;\n      const g = startRun(me), before',
    'const g = startRun(me); const decision = !destroyed && admit(me, what, [], null); if (!decision) return false; const before'],
  ['missing size', 'sizes', 'everything a companion', 'engine/abilities/afteryou', "size: 'small',"],
  ['lost turn', 'modes', 'one owner, raised', 'engine/records', 'r.turn.owner = null;'],
  ['second roll', 'admission-runtime', 'a medium draw rolls', 'engine/acts', 'if (modesAvailable && losesRoll(decision))', 'losesRoll(decision); $&'],
  ['third without permission', 'admission-runtime', 'recruitment, a third', 'runtime/index', 'admit(me, game, others, what?.by', 'admit(me, game, others.slice(0, 1), what?.by'],
  ['unasked look', 'mode-bystanders', 'only Ambient refuses a look', 'engine/abilities/recipient', "if (!bystander(me, 'look')) return () => {};"],
  ['unasked flinch', 'admission-runtime', 'a refused startle', 'engine/abilities/warcry', " || !bystander(o, 'flinch')"],
  ['saved snow', 'mode-weather', 'only the active switch', 'runtime/weather', 'const wall = Date.now(), now = inForce(wall);', 'const wall = Date.now(), now = options(wall);'],
  ['saving a mode change', 'mode-weather', 'only the active switch', 'runtime/weather', 'rules.mode(mode, wall);', '$& set({ kind: inForce(wall).kind });'],
  ['unasked crossing', 'mode-monitors', 'a loud outside leg', 'runtime/index', "plan.size ? { id: 'leave', kind: 'crossing', size: plan.size, turn: true, raise: true } : "],
  ['late crossing', 'mode-monitors', 'leave left with a change every tenth frame', 'runtime/mode-change', "r.kind === 'crossing' && (!row(modeOf(me)).travel.leaves || !allowed(r)) ||"],
  ['unchecked finish', 'mode-bystanders', 'race from lively past ambient', 'engine/abilities/race', 'if (!canMakeRoom([players[1], players[0]], 14 * s, points)) continue;'],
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
