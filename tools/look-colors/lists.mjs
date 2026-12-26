// The lists as they are written into ui/menu/css/look.js.   node tools/look-colors/lists.mjs
import { COLORS } from '../../ui/menu/css/look.js';
const ROWS = [['ground', 'list', 'stage', 'cloud', 'stage-ink', 'floor', 'shelf'], ['stage-window', 'stage-window-bar', 'stage-text', 'stage-shade', 'plate', 'plate-hover', 'plate-ink'],
  ['sheet', 'ink', 'ink-2', 'ink-3', 'rule', 'rule-on-ground'], ['field', 'field-hover', 'key-edge', 'set', 'set-hover', 'set-ink', 'off', 'track', 'ring', 'focus'], ['hover', 'hover-on-ground', 'play', 'check-on-plate', 'play-on-plate', 'pop']];
for (const [color, its] of Object.entries(COLORS)) {
  console.log(`  ${color}: {`);
  for (const [mode, list] of Object.entries(its)) {
    console.log(`    ${mode}: {`);
    for (const row of ROWS) console.log(`      ${row.map(name => `${/-/.test(name) ? `'${name}'` : name}: '${list[name]}'`).join(', ')},`);
    console.log('    },');
  }
  console.log('  },');
}
