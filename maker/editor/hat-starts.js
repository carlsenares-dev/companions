// The hats somebody can begin with (hat-work.js): rows from the top down, centered on the head, the lowest one right on it.
// key: its text is "hat.<key>" in the editor's texts, and its name the same. mirrored: both halves are colored alike from here
// on, as long as nobody says otherwise: one that looks the same from both sides stays that way.
export const STARTS = [
  { key: 'blank', mirrored: true, colors: {}, art: [] },
  { key: 'cap', mirrored: false, colors: { a: '#2f6fd6', b: '#e5484d', c: '#ffffff' }, art: [
    '......bb......',
    '....aaaaaa....',
    '...aaaaaaaa...',
    '...aaaaccaa...',
    '...aaaaccaa...',
    '...aaabbbbbbbb',
  ] },
  { key: 'bow', mirrored: true, colors: { a: '#ff8fb8', b: '#e5484d' }, art: [
    '.aa......aa.',
    'aaaa....aaaa',
    'aabaa..aabaa',
    'aaabbbbbbaaa',
    'aabaabbaabaa',
    'aaaa.bb.aaaa',
    '.aa......aa.',
  ] },
  { key: 'crown', mirrored: true, colors: { a: '#ffd34e', b: '#e5484d', c: '#3db4f5' }, art: [
    'b....bb....b',
    'a....aa....a',
    'aa..aaaa..aa',
    'aaaaaaaaaaaa',
    'aabaaccaabaa',
    'aaaaaaaaaaaa',
  ] },
  { key: 'wizard', mirrored: false, colors: { a: '#8a5cd6', b: '#ffd34e' }, art: [
    '.........aa...',
    '.......aaaa...',
    '......aaa.....',
    '.....aaaa.....',
    '.....abaaa....',
    '....aaaaba....',
    '....bbbbbb....',
    '.aaaaaaaaaaaa.',
  ] },
  { key: 'duck', mirrored: false, colors: { a: '#ffd34e', b: '#f58f3c', c: '#1b2a40' }, art: [
    '......aaaa..',
    '.....aaacaa.',
    '.....aaaabbb',
    'a....aaaaa..',
    'aaaaaaaaaa..',
    'aabbbaaaaa..',
    '.aaaaaaaa...',
  ] },
];
