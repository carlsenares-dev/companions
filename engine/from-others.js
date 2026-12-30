// Whether the files of what somebody else made are opened: a companion, a skin, an animation, a hat, a color or a block (KINDS in
// made-file.js). They aren't: a drawing or an animation can flash, and that can harm somebody. What comes from others is a player skin (a PNG
// picture) and nothing else, and nothing is offered as a file to give away.
//
// This is the only switch. takeIn in maker/companions.js asks it before it does anything, the menu for what it offers and says. What a person
// made is never asked about: whatever is kept, unfinished or deleted here is theirs.
let opens = false;
export const opensOthers = () => opens;
// Tests turn it on for what is only done and said with it (tools/lib/files-from-others.mjs). A menu asks when it's made, so before that.
export function openOthers(on) { opens = on; }
