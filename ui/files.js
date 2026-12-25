// Files a person drags onto a part of the page and lets go there. Only files count: text and links dragged
// around change nothing, and the browser never opens what is dropped.
const hasFiles = e => [...(e.dataTransfer?.types ?? [])].includes('Files');
const isField = node => !!node?.closest?.('input, textarea, [contenteditable]');
// Some browsers say nothing when a drag ends or leaves in an unusual way. While one is over the page they
// report it all the time, so without a report for this long it's gone.
const GONE = 700;   // ms

// target: the element; over(on): files are above it now, or not any more; take(files): they were dropped.
// Returns a function that ends it.
export function takeDrops(target, { over, take }) {
  const ends = new AbortController(), on = (type, fn) => target.addEventListener(type, fn, { signal: ends.signal });
  let above = false, timer = 0;
  function set(now) {
    clearTimeout(timer);
    if (now) timer = setTimeout(() => set(false), GONE);
    if (now !== above) over(above = now);
  }
  function dragged(e) {
    if (!hasFiles(e) && isField(e.target)) return;   // text into a text field, as always
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = hasFiles(e) ? 'copy' : 'none';
    set(hasFiles(e));
  }
  on('dragenter', dragged);
  on('dragover', dragged);
  on('dragleave', e => {
    const r = target.getBoundingClientRect(), inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    if (!inside || !target.contains(e.relatedTarget ?? e.target)) set(false);
  });
  on('drop', e => {
    if (!hasFiles(e) && isField(e.target)) return;
    e.preventDefault();
    set(false);
    const files = [...(e.dataTransfer?.files ?? [])];   // (now: afterwards the drop is empty)
    if (files.length) take(files);
  });
  return () => { ends.abort(); set(false); };
}
