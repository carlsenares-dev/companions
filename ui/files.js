// Files a person gives a part of the page: what is in them (bytesOf), and those they drag onto it and let go there (takeDrops). Only files
// count: text and links dragged around change nothing, and the browser never opens what is dropped.
const hasFiles = e => [...(e.dataTransfer?.types ?? [])].includes('Files');
const isField = node => !!node?.closest?.('input, textarea, [contenteditable]');
// Some browsers say nothing when a drag ends or leaves in an unusual way. While one is over the page they
// report it all the time, so without a report for this long it's gone.
const GONE = 700;   // ms
const READ = 20000; // ms: what hasn't been read by then never may be, as a file that is only in a cloud

// The first bytes of a file, as many as `most`. Null for one that can't be read (a folder, a file that is gone) or takes too long:
// whatever still comes of that is for nobody.
export function bytesOf(file, most) {
  let limit = 0;
  const late = new Promise(done => { limit = setTimeout(done, READ, null); });
  return Promise.race([file.slice(0, most).arrayBuffer().then(all => new Uint8Array(all), () => null), late]).finally(() => clearTimeout(limit));
}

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
