// Runs in readback.html (tools/check-readback.mjs). Returns a JSON list: who looked (`agent`), then each canvas with what came
// of each way to read it.
const ways = await import('/tools/webkit/readback-ways.js');
const parts = new URLSearchParams(location.search).getAll('part'), seen = [{ agent: navigator.userAgent }];
if (parts.includes('read')) seen.push(...await ways.inPage(), ...await ways.inWorker());
if (parts.includes('ended')) seen.push(...await ways.ended());
return JSON.stringify(seen.map(one => ({ ok: true, ...one })));
