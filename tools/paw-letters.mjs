globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { pawLetter } = await import('../engine/abilities/pawparts.js');
for (const hand of ['back', 'palm', 'slap']) {
  console.log('ART   ' + hand + ': [');
  for (let z = 30; z >= 0; z--) {
    let line = '';
    for (let c = -18; c <= 18; c++) line += pawLetter(hand, c, z) ?? '.';
    console.log("ART     '" + line + "',");
  }
  console.log('ART   ],');
}
