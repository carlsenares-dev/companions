// A person's skin and animation for tests: whole files as objects, with everything a small one can have.
export const SKIN = { format: 'companion-skin', version: 1, for: 'ghost', skin: {
  id: 'my-k3v9x0qpl2aa', name: 'Sunset',
  palette: { W: '#f4f1ff', S: '#d9d2f0cc', K: '#2a2238', arms: '#f4f1ff' },
  colors: { S: '#e8854a', iris: '#40210f' },
  inks: { a: '#ff5fa2', b: '#ffe08a' },
  drawings: {
    front: { on: ['..WWW..', '.WWWWW.', 'WKWWKWW', 'WWWWWWW', 'WSWSWSW'], ink: ['.......', '.aaaaa.', '.......', 'bbbbbbb', '.......'] },
    'front.shy': { on: ['..WWW..', '.WWWWW.', 'WWKWKWW', 'WWWWWWW', 'WSWSWSW'], ink: ['.......', '.aaaaa.', '.......', 'bbbbbbb', '.......'] },
    side: { on: ['.WWWW.', 'WWWWKW', 'WWWWWW', 'WWWWWW', 'WSWSWS'], ink: ['......', 'aaaaaa', '......', 'bbbbbb', '......'] },
    'side.shy': { on: ['.WWWW.', 'WWWKWW', 'WWWWWW', 'WWWWWW', 'WSWSWS'], plain: true } } } };
export const ANIMATION = { format: 'companion-animation', version: 1, for: 'nessie',
  colors: { a: '#3f8f6b', k: '#1c2b24', b: '#ff5fa2' },
  follows: { a: 'G', k: 'K' },
  on: { view: 'front', palette: { G: '#3f8f6b', K: '#1c2b24' }, art: ['..GG..', '.GGGG.', 'GKGGKG', '.GGGG.', '.G..G.'] },
  play: { id: 'my-7hq2m0c4ztpe', name: 'Wing dance', as: 'idle', view: 'front', back: true, times: 3,
    pictures: [{ art: ['..aa..', '.aaaa.', 'akaaka', '.aaaa.', '.b..b.'], ms: 130 }, { art: ['a.aa.a', '.aaaa.', 'akaaka', '.aaaa.', '..bb..'], ms: 130, head: { cols: [2, 3], top: 0 } }] } };
