// Friendships are mutual. Someone named in an ability can just as easily be prey.
const pairs = [
  ['bit', 'byte'], ['santa', 'elf'], ['santa', 'krampus'], ['santa', 'easter-bunny'],
  ['clippy', 'word'], ['clippy', 'excel'], ['word', 'excel'], ['clawd', 'ferris'],
  ['android', 'tux'], ['dracula', 'bat'], ['hades', 'cerberus'], ['kitsune', 'kasa-obake'],
  ['kasa-obake', 'kappa'], ['leprechaun', 'midas'], ['snail', 'hermit-crab'], ['snail', 'tardigrade'],
  ['origami', 'sticky-note'], ['floppy', 'cassette'], ['floppy', 'usb'], ['frankenstein', 'dracula'],
  ['neko', 'cat'], ['cheshire-cat', 'cat'], ['recycle-bin', 'raccoon'], ['jack-o-lantern', 'ghost'],
  ['octopus', 'axolotl'],
  ['ares', 'aphrodite'],
  ['apollo', 'artemis'],
  ['frankenstein', 'zeus'],
  ['spider', 'anansi'],
];

export const friendsOf = id => pairs.flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []);
