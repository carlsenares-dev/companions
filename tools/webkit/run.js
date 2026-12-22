// Chrome has no way in from outside without a debugger: with ?run in the page's address it runs that script
// itself, once the page is ready, and sends back what it returns (tools/check-menu.mjs).
export async function runHere() {
  const run = new URLSearchParams(location.search).get('run');
  if (!run) return;
  const AsyncFunction = (async () => {}).constructor;
  const work = new AsyncFunction(await (await fetch(run)).text());
  const result = await work().catch(error => JSON.stringify([{ what: 'the script', saw: String(error?.stack || error), ok: false }]));
  await fetch(run, { method: 'POST', body: result });
}
