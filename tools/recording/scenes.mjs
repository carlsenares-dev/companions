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
    steps: [[1, 'snow'], [300, 'level', 'normal'], [330, 'show', 'chrome', 'chair']],
  },
  'background-active': {
    person: 'active', cast: ['bit', 'terminal'], options: { activity: 'background', gatherings: 'never' },
    steps: [[1, 'dress']],
  },
  'page-default': { person: 'idle', page: {} },
  'page-scene': {
    person: 'active', page: { companions: four, activity: 'lively', gatherings: 'often', size: 3,
      looks: { bit: { skin: 'gold', size: 1 }, clawd: { outfit: { head: 'crown' } } } },
  },
};
export const duration = 600;
export const fps = 30;
