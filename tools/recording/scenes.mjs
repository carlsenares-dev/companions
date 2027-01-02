const stack = [[2, 'snow'], [4, 'hand', 'pile'],
  ...[7, 13].flatMap((t, i) => [[t, 'hand', 'take', i ? 7 : 10], [t + 0.1, 'hand', 'lift'],
    [t + 0.4, 'hand', 'carry'], [t + 0.8, 'hand', 'set'], [t + 1.2, 'hand', 'let']])];
const four = ['clawd', 'bit', 'chrome', 'terminal'];
export const scenes = {
  'lively-active': {
    person: 'active', cast: four, options: { activity: 'lively', gatherings: 'often' },
    steps: [
      [10, 'show', 'clawd', 'party.host'],
      [95, 'show', 'clawd', 'fight.duel', { with: 'terminal' }],
      [190, 'show', 'clawd', 'fight.evil'],
      [290, 'show', 'bit', 'pest'],
      [390, 'cross', 'bit'],
    ],
  },
  'normal-idle': {
    person: 'idle',
    cast: [...four, 'spark', 'robot', 'byte', 'cursor', 'sticky-note', 'unread', 'usb', 'packet'],
    options: { activity: 'normal', gatherings: 'sometimes' },
  },
  'calm-away': {
    person: 'away', cast: ['skin-gardener', 'clawd'],
    options: { activity: 'calm', gatherings: 'sometimes', alive: false },
    steps: [[3, 'nap'], [3.3, 'share'], [50, 'alive']],
  },
  'chill-snow': {
    person: 'idle', cast: four, snow: true,
    saved: { 'companion.bit': { activity: 'lively' }, 'companion.chrome': { activity: 'still' } },
    options: { activity: 'chill' },
    steps: [[1, 'snow'], [300, 'level', 'normal'], [330, 'show', 'chrome', 'pinwheel']],
  },
  'background-active': {
    person: 'active', cast: ['bit', 'terminal'], options: { activity: 'background', gatherings: 'never' },
    steps: [[1, 'dress']],
  },
  'moving-text': {
    person: 'active', cast: ['bit', 'clawd'], keepFree: true, options: { activity: 'normal', alive: false, ride: true },
    steps: [[1, 'put', 'bit', 'browser:top', 280], [2, 'ride', true], [5, 'ride', false], [6, 'move', 60],
      [7, 'move', 180], [8, 'move', 280], [10, 'full', true], [25, 'full', false],
      [35, 'leave', 'bit'], [53, 'enter', 'bit'], [60, 'hold', 'clawd'], [61, 'drop'], [65, 'alive']],
  },
  'friends': {
    person: 'idle', cast: ['red-panda', 'panda', 'lag', 'terminal', 'krampus', 'santa', 'bit', 'explorer', 'clawd'],
    options: { activity: 'lively', alive: false },
    steps: [[2, 'line', 'red-panda', 'panda', 'lag', 'bit'], [3, 'show', 'red-panda', 'standtall'],
      [22, 'line', 'lag', 'bit'], [23, 'show', 'lag', 'latereply'], [50, 'list'],
      [85, 'show', 'clawd', 'basketball.throw', { with: 'explorer' }],
      [115, 'show', 'clawd', 'babies'], [170, 'show', 'clawd', 'bed'], [195, 'show', 'bit', 'pointer'],
      [215, 'show', 'bit', 'softspread'], [230, 'show', 'clawd', 'lounge'], [245, 'show', 'clawd', 'sunglasses'],
      [260, 'show', 'clawd', 'pests:glitch'], [315, 'alone'], [317, 'show', 'terminal', 'remotecontrol']],
  },
  'wake-up': {
    person: 'idle', cast: ['skin-gardener', 'chrome', 'baku', 'clock', 'bit', 'spark', 'bat'],
    snow: true, hour: true, options: { activity: 'lively', alive: false },
    steps: [[2, 'gift'], [6, 'show', 'baku', 'dreameat'], [22, 'sleep', 'clock'], [45, 'sleep', 'bit'],
      [50, 'snow'], [62, 'wake'], [75, 'lion'], [85, 'armor'], [100, 'air'], [130, 'wake'],
      [150, 'hang'], [175, 'aside'], [197, 'show', 'spark', 'wander'], [220, 'snow'],
      [235, 'pointer'], [300, 'pointer'], [380, 'pointer']],
  },
  'snow-at-play': {
    person: 'idle', cast: ['bit', 'clawd', 'chrome', 'terminal'], snow: true, piles: true,
    options: { activity: 'lively', alive: false },
    steps: [[1, 'line', 'bit', 'clawd', 'chrome', 'terminal'], ...stack,
      [17, 'hand', 'watch'], [75, 'alive'], [95, 'hand', 'pile'], [250, 'hand', 'pile'], [385, 'hand', 'pile']],
  },
  'duel-help': {
    person: 'active', cast: ['zeus', 'aphrodite', 'ares', 'bit', 'clawd', 'chrome'], saved: { 'gods.wins': '8' },
    options: { activity: 'normal' },
    steps: [[2, 'duel'], [125, 'duel'], [255, 'duel'], [375, 'scare'], [500, 'room']],
  },
  'called-in': {
    person: 'active', cast: ['ares', 'bit', 'byte', 'santa', 'krampus'], saved: { 'gods.wins': 4 },
    keepFree: true, options: { activity: 'normal', alive: false, gatherings: 'never' },
    steps: [[1, 'put', 'byte', 'browser:top', 285], [2, 'shake'], [10, 'click', 'byte'],
      [18, 'rescue'], [120, 'rescue'], [215, 'rescue'], [320, 'alive'],
      [324, 'list'], [420, 'list'], [510, 'list']],
  },
  'clear-floor': {
    person: 'active', cast: ['ares', 'bit', 'byte'], clearFloor: true,
    options: { activity: 'normal', alive: false, gatherings: 'never' },
    steps: [[4, 'firstWords', 'byte', 'Click me'],
      ...Array.from({ length: 8 }, (_, i) => [20 + 70 * i, 'friendsDuel'])],
  },
  'snow-for-one': {
    person: 'idle', cast: ['bit'], snow: true, piles: true, options: { activity: 'lively', alive: false },
    steps: [[1, 'put', 'bit', 'floor', 240], ...stack, [17, 'hand', 'visit'], [18, 'alive'],
      [125, 'hand', 'pile'], [210, 'hand', 'pile'], [290, 'hand', 'pile'], [430, 'hand', 'pile']],
  },
  'page-default': { person: 'idle', page: {} },
  'page-scene': {
    person: 'active', page: { companions: four, activity: 'lively', gatherings: 'often', size: 3,
      looks: { bit: { skin: 'gold', size: 1 }, clawd: { outfit: { head: 'crown' } } } },
  },
};
export const duration = 600;
export const fps = 30;
