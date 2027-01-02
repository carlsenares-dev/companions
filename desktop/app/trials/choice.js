// What is to be tried, on its way through the app. It goes as a Show me does (src-tauri: show_me), which carries a key and at
// most 64 characters of what: the words one after the other, always in this order. Who stands on the left is the one it is asked
// of and who stands on the right its partner, so only a third one is in here.
const WORDS = ['do', 'by', 'which', 'brings', 'covers', 'end', 'winner', 'third'];
export const MODES = ['spread'];                            // what the calmer modes do: nobody's to choose, who does it finds itself

export const pack = choice => WORDS.map(word => choice[word] ?? '').join(',');
export function unpack(what) {
  const words = String(what ?? '').split(',');
  return Object.fromEntries(WORDS.map((word, i) => [word, words[i] || null]));
}
