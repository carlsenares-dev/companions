// What tools/webkit/page.swift says beside its result: that a page got its canvases in memory, where this computer's WebKit can't read
// a plain one back. A check prints it, because its results are about such canvases then.
//   const result = saysMemory(await run(page, [address, script]));      { stdout, stderr } → stdout
export function saysMemory({ stdout, stderr }, print = console.log) {
  for (const line of stderr.split('\n')) if (line.startsWith('canvases in memory: ')) print(`  (${line.trim()})`);
  return stdout;
}
