// The armor a player skin has (playerarmor.js puts it on): data only, in the form playerworn.js draws.
// None of it is a shell of one material: each set has a shape of its own that stands out past the body,
// parts that swing, its wearer's face free, and its wearer's own colors in it.

const LACQUER = { K: '#2E2C3E', k: '#514F69', D: '#1B1A26', G: '#F6C945', g: '#CB9130', y: '#FFEDA6', w: '#FFFBE6', v: '#E4D9B4', u: '#6B6787' };
const LION = { Y: '#F0BC50', y: '#CF9434', O: '#FBDD95', o: '#A8702A', K: '#2A1B12', W: '#FFF9EA', E: '#B87633', e: '#E8948A', T: '#7C4B26', t: '#5C3519', R: '#B5403A' };
const WOOD = { T: '#84552F', t: '#573619', U: '#B08250', V: '#CDA06A', l: '#4F9A45', L: '#86CB5E', d: '#2C6532', O: '#FFE27A', W: '#FFFFFF' };
const OWN = { M: 'main', m: '~main', N: '+main', B: 'bright', b: '~bright', S: 'second', s: '~second' };

// The moon in eight steps, from a new one (0) over a full one (4) and back: w lit, v its spots, u its dark side.
const DISC = ['.wwww.', 'wwvwww', 'wwwwvw', 'wvwwww', 'wwwvww', '.wwww.'];
const PHASES = Array.from({ length: 8 }, (_, n) => DISC.map((row, r) => {
  const edge = Math.sqrt(9 - (r - 2.5) ** 2) * Math.cos(n * Math.PI / 4);        // where its light ends, on this row
  return [...row].map((ch, c) => (ch === '.' ? ch : (n <= 4 ? c - 2.5 > edge : c - 2.5 < -edge) ? ch : 'u')).join('');
}));

// The lion's head, from the front and from the side, and the tips of its mane when it's ruffled.
const LION_HEAD = [
  '......n.MM.n......',
  '....BMMnMMnMMB....',
  '...MEEMMnMMMEEM...',
  '..MMEeYYYYYYeEMM..',
  '.BMMYooYYYYooYMMB.',
  '..MMYYYYYYYYYYMM..',
  '.MnMYYYOKKOYYYMnM.',
  'BMMMyYOOKKOOYyMMMB',
  '.MMnyWyyyyyyWynMM.',
  'MMMn.W......W.nMMM',
  '.nMM..........MMn.',
  'BMMn..........nMMB',
  '.MMM..........MMM.',
  'MnMM..........MMnM',
  '.BMMM........MMMB.',
  '..MnMMMB..BMMMnM..',
  '....BMM....MMB....'];
const LION_SIDE = [
  '....n.MM.n......',
  '..BMMnMMMMB.....',
  '.MMMMMEEMMnM....',
  'MMnMMMEeYYYYY...',
  'BMMMnMYYYYooYY..',
  '.MMMMMYYYYYYYYY.',
  'MnMMnMYYYYYYYOKK',
  'BMMMMMYYYYYYOOOK',
  '.MMMnMMYYYYYWyW.',
  'MMMMMMnM....W...',
  'BMnMMMMM........',
  '.MMMnMMM........',
  'MnMMMMM.........',
  'BMMMMnM.........',
  '.MMnMMMMM.......',
  '..BMMMnMMM......',
  '....BMMB........'];
const LION_TIPS = [
  '.......M..n..M......',
  '.....M........n.....',
  '....M..........M....',
  '...n............M...',
  '..M..............n..',
  '.M................M.',
  '..n..............M..',
  '.M................n.',
  'M..................M',
  '.n................M.',
  'M..................n',
  'M..................M',
  'n..................M',
  '.M................M.',
  'M..................n',
  '.M................M.',
  '..n..............M..'];

export const SETS = [
  // Lacquered plates laced in its own color, big boards on the shoulders, and the moon on its helmet.
  { id: 'moonarmor', label: 'Moon armor', high: 9, colors: { ...LACQUER, ...OWN },
    pieces: [
      { id: 'legs', way: 'jumpIn',
        front: [{ on: 'leg', at: [0, 1], art: ['gKkg', 'DKKD'] }],
        side: [{ on: 'leg', at: [0, 1], art: ['gKkg', 'DKKD'] }] },
      { id: 'chest', way: 'drop',
        front: [
          { on: 'body', at: [0, 8], art: ['gK....Kg', 'KkkKKkkK', 'DKKGGKKD', 'MMMMMMMM', 'mMMNNMMm'] },
          { on: 'body', at: [2, 13], art: ['kKKK', 'BBBb'] },
          { on: 'body', at: [-2, 12], art: ['.gKK', 'kKKD', 'BBBb'], hang: { at: [1, 12], flare: 0.5, sway: 0.12, pair: true } }],
        side: [
          { on: 'body', at: [2, 8], art: ['gKK.', 'KkkK', 'DKKG', 'MMMM', 'MNMm'] },
          { on: 'body', at: [1, 13], art: ['kKKKKK', 'BBBBBb'], hang: { at: [4, 13], sway: 0.2 } }] },
      { id: 'hands', way: 'punch',
        front: [{ on: 'arm', at: [0, 2], art: ['Kk', 'gG'] }],
        side: [{ on: 'arm', at: [0, 2], art: ['Kk', 'gG'] }] },
      { id: 'shoulders', way: 'shrug',
        front: [{ on: 'body', at: [-5, 7], art: ['yGGg', 'kKKD', 'BBBb', 'kKKD', 'BBBb'], hang: { at: [-1, 8], arm: 'L', with: 0.45, flare: 0.7, sway: 0.1, pair: true } }],
        side: [{ on: 'body', at: [2, 7], art: ['yGGg', 'kKKD', 'BBBb', 'kKKD'], hang: { at: [4, 8], arm: 'R', with: 0.45, sway: 0.25 } }] },
      { id: 'helmet', way: 'kick', head: true,
        front: [
          { on: 'body', at: [-4, -2], art: [
            '.....kKkKKk.....',
            '....kKkKKkKK....',
            '..GKkKKkKKkKKG..',
            '..GggggggggggG..',
            '..gG........Gg..',
            '..BB........BB..',
            '.kKK........KKk.',
            '.BBB........BBB.',
            'kKKK........KKKk'] }],
        side: [
          { on: 'body', at: [-4, -2], art: [
            '.....kKkKKk.....',
            '...KkKKkKKkKK...',
            '...KkKKkKKkKKK..',
            '...KggggggggggG.',
            '..GgG...........',
            '..BBBb..........',
            '.kKKD...........',
            '.BBBb...........',
            'kKKD............'] }] },
      // The moon between the horns is tonight's (PHASES: its light from the right as it grows, from the left as it wanes).
      { id: 'moon', way: 'balance', head: true,
        front: [
          ...PHASES.map((art, n) => ({ on: 'body', at: [1, -9], when: 'moon' + n, art, hang: { at: [4, -2], sway: -0.06 } })),
          { on: 'body', at: [-4, -8], art: [
            '..G..........G..',
            '.GG..........GG.',
            '.GG..........yG.',
            '.GyG........GyG.',
            '..GyGG....GGyG..',
            '...GGyyyyyyGG...',
            '.....gGGGGg.....'], hang: { at: [4, -2], sway: -0.06 } }],
        side: [{ on: 'body', at: [5, -8], art: ['...G.', '...GG', '..GyG', '..GyG', '.GyG.', 'GyG..', 'gG...'], hang: { at: [6, -1], sway: -0.06 } }] },
    ] },

  // A lion with its arms round its wearer, whose face looks out under its teeth. Its mane is in the wearer's color.
  { id: 'lionarmor', label: 'Lion armor', high: 8, hatOn: -6, colors: { ...LION, ...OWN, M: 'vivid', N: '+vivid', n: '~vivid' },
    pieces: [
      { id: 'legs', way: 'jumpIn',
        front: [{ on: 'leg', at: [0, 1], art: ['yYOY', 'WyWy'] }],
        side: [{ on: 'leg', at: [0, 1], art: ['yYOY', 'yyWy'] }] },
      { id: 'chest', way: 'drop', loose: true,
        front: [
          { on: 'body', at: [0, 8], art: ['TTTTTTTT', 'oTtTTtTo', 'YoTtTToY', 'BBBBBBBB', 'yYYOOYYy'] },
          { on: 'body', at: [-1, 13], art: ['tTtBBBBtTt', '.t.TbbT.t.'] }],
        side: [
          { on: 'body', at: [2, 8], art: ['TTTT', 'tTtT', 'ToTt', 'BBBB', 'yYOY'] },
          { on: 'body', at: [1, 13], art: ['tTtTBB', '.t.t.b'] }] },
      { id: 'tail', way: 'tail',
        front: [{ on: 'body', at: [8, 6], back: true, art: ['....BMM.', '....MMMB', '.....MM.', '.....yY.', '.....yY.', 'YY..yYY.', '.yYYYY..'], hang: { at: [8, 12], wind: 0.1, sway: 0.25 } }],
        side: [{ on: 'body', at: [-7, 7], back: true, art: ['.MMB.....', 'BMMM.....', '.MM......', '.Yy......', '.YYy..YYY', '..YYYYYy.'], hang: { at: [1, 12], wind: 0.1, sway: 0.35 } }] },
      { id: 'shoulders', way: 'paws',
        front: [{ on: 'body', at: [-4, 8], art: ['.yYY', 'yYYO', 'YYOY', 'WyWy'], hang: { at: [0, 8], arm: 'L', with: 0.5, flare: 0.15, pair: true } }],
        side: [{ on: 'body', at: [2, 8], art: ['yYYY', 'YYOY', 'WyWy'], hang: { at: [4, 8], arm: 'R', with: 0.5 } }] },
      // Its head can open wide (a roar) and shut (it has the wearer's in its mouth).
      { id: 'helmet', way: 'chomp', head: true,
        front: [
          { on: 'body', at: [-5, -7], when: 'calm', art: LION_HEAD },
          { on: 'body', at: [-5, -9], when: 'roar', art: LION_HEAD },
          { on: 'body', at: [-6, -8], when: 'ruffled', art: LION_TIPS },
          { on: 'body', at: [1, -2], when: 'awake', art: ['WK..KW'] },
          { on: 'body', at: [1, -2], when: 'asleep', art: ['oo..oo'] },
          { on: 'body', at: [1, -2], when: 'watch', art: ['oo..KW'] },
          { on: 'body', at: [1, -4], when: 'roar', art: ['Ko..oK'] },
          { on: 'body', at: [-1, 7], when: 'roar', art: ['.W......W.', '.yYYOOYYy.'] },
          { on: 'body', at: [-1, 2], when: 'shut', art: ['YOOOKKOOOY', 'YOOOKKOOOY', 'YKOOKKOOKY', 'YOKKOOKKOY', 'yYOOOOOOYy', '.yYYYYYYy.'] }],
        side: [
          { on: 'body', at: [-5, -7], when: 'calm', art: LION_SIDE },
          { on: 'body', at: [-5, -9], when: 'roar', art: LION_SIDE },
          { on: 'body', at: [5, -2], when: 'awake', art: ['WK'] },
          { on: 'body', at: [5, -2], when: 'asleep', art: ['oo'] },
          { on: 'body', at: [5, -2], when: 'watch', art: ['WK'] },
          { on: 'body', at: [5, -4], when: 'roar', art: ['Ko'] },
          { on: 'body', at: [3, 7], when: 'roar', art: ['....W', 'YYYYY'] }] },
    ] },

  // Bark and thorns grown round it, and antlers that flower in its wearer's color.
  { id: 'thornarmor', label: 'Thorn armor', high: 11, hatOn: -2, colors: { ...WOOD, ...OWN },
    pieces: [
      { id: 'legs', way: 'seed',
        front: [{ on: 'leg', at: [0, 0], art: ['l..l', 'TUTt', 'tTTt'] }],
        side: [{ on: 'leg', at: [0, 0], art: ['l..l', 'TUTt', 'tTTt'] }] },
      { id: 'chest', way: 'sprout',
        front: [
          { on: 'body', at: [0, 8], art: ['Ll....lL', 'TUtttTUT', 'UtBttBtU', 'TUtBBtUT', 'lLdlLdLl'] },
          { on: 'body', at: [2, 9], when: 'open', art: ['.BB.', 'BOOB', '.BB.'] },
          { on: 'body', at: [2, 13], art: ['LlLl', '.dl.'] },
          { on: 'body', at: [-2, 12], art: ['..Ll', '.LlL', 'Lld.'], hang: { at: [1, 12], flare: 0.4, sway: 0.12, wind: 0.04, pair: true } }],
        side: [
          { on: 'body', at: [2, 8], art: ['lL..', 'TUTU', 'UTtB', 'TUTt', 'lLdL'] },
          { on: 'body', at: [1, 13], art: ['LlLdLl', 'd.l.Ld'], hang: { at: [4, 13], sway: 0.2, wind: 0.04 } }] },
      { id: 'shoulders', way: 'sprouts',
        front: [{ on: 'body', at: [-6, 5], art: ['.t....', '.Tt...', '..TU..', 'tTTUUU', '.tTTUV', '..tTTU', '.lLlLl', '..d.l.'], hang: { at: [-1, 8], arm: 'L', with: 0.4, flare: 0.3, pair: true } }],
        side: [{ on: 'body', at: [1, 6], art: ['t.....', '.TU...', 'TTUUVU', 'tTTUUT', '.lLlL.'], hang: { at: [4, 8], arm: 'R', with: 0.4 } }] },
      { id: 'crown', way: 'sprout', head: true,
        front: [{ on: 'body', at: [-2, -2], art: ['...UVUVVU...', '..TUVUUVUT..', '.lTUTUUTUTl.', 'LlTTtTTtTTlL', 'lLt..tt..tLl', 'dl........ld', '.l........l.', '.d........d.'] },
          { on: 'body', at: [1, -2], when: 'snow', art: ['WWWWWW'] }],
        side: [{ on: 'body', at: [-2, -2], art: ['...UVUVVU...', '..TUVUUVUT..', '.lTUTUUTUTU.', 'LlTTtTTtTTT.', 'lLdt........', 'dl..........', '.l..........', '.d..........'] },
          { on: 'body', at: [1, -2], when: 'snow', art: ['WWWWWW'] }] },
      // Its three flowers open one after the other ('open1' to 'open3'), and shut again.
      { id: 'antlers', way: 'antlers', head: true, open: true,
        front: [
          { on: 'body', at: [-7, -11], art: [
            '......................',
            '......................',
            '..T................T..',
            '..T...........L....T..',
            '..TU..T.......TL..UT..',
            '...TU.T........T.UT...',
            'L...UTT........TTU...L',
            'TT...UT........TU...TT',
            '.TTTTTTT......TTTTTTT.',
            '.....TTTT....TTTT.....'], hang: { at: [4, -1], sway: 0.04 } },
          ...[[-6, -11], [11, -11], [-2, -9]].flatMap(([c, r], n) => [
            { on: 'body', at: [c, r], when: 'open' + (n + 1), art: ['.B.', 'BOB', '.B.'], hang: { at: [4, -1], sway: 0.04 } },
            { on: 'body', at: [c + 1, r + 1], when: 'shut' + (n + 1), art: ['b', 'l'], hang: { at: [4, -1], sway: 0.04 } }]),
          { on: 'body', at: [-7, -9], when: 'snow', art: [
            'W....................W', '......................', '......................', 'W...W............W...W', 'WW..................WW', '.WWWW............WWWW.'], hang: { at: [4, -1], sway: 0.04 } }],
        side: [
          { on: 'body', at: [-5, -11], art: [
            '..............',
            '..............',
            '..T...........',
            '..T.....T.....',
            '..TU....T.....',
            '...TU..TU.....',
            'L...UTTTU.....',
            'TT...TTU......',
            '.TTTTTT.......',
            '.....TTT......'], hang: { at: [3, -1], sway: 0.04 } },
          ...[[-4, -11], [2, -10]].flatMap(([c, r], n) => [
            { on: 'body', at: [c, r], when: 'open' + (n + 1), art: ['.B.', 'BOB', '.B.'], hang: { at: [3, -1], sway: 0.04 } },
            { on: 'body', at: [c + 1, r + 1], when: 'shut' + (n + 1), art: ['b', 'l'], hang: { at: [3, -1], sway: 0.04 } }]),
          { on: 'body', at: [-5, -5], when: 'snow', art: ['W....WWW......', 'WW...WW.......', '.WWWW.........'], hang: { at: [3, -1], sway: 0.04 } }] },
    ] },
];
