// The big picture (picture.js): laid over the place a page keeps for it.
export default `
.little { position: absolute; z-index: 1; overflow: hidden; display: flex; justify-content: center; align-items: flex-end; gap: 12px; }
.little.away { visibility: hidden; }
.little .stands { display: block; }
.little .stands[title] { cursor: pointer; }
`;
