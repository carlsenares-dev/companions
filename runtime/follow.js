// What a host keeps, for somebody who follows it: the companions a person made (made.js) and the drawings they still
// work on (maker/drafts.js). The one rule for everything that comes from a host, in any order and any number of
// times: a change { id, rev, text } counts when its rev is higher than what is known of that id, or than the list's when
// nothing is. Answers and refusals are changes like the ones it tells. Only what a refusal says of an id that was never
// heard of counts with any rev: it can be a deletion from before the list, and a save builds on that. (The contract:
// README.md.)
//
//   const store = follow(host, change => ...);   // hears each change that counts, once
//   await store.ready;                            // the whole list is in; rejects when there is none
//   await store.ask(host.save(id, text, on));     // its change, heard already; rejects as the host does
export function follow(host, take, visit) {
  const known = new Map();                                     // id -> the rev of its newest change
  const there = new Set();                                     // the ids that weren't deleted with it
  let listed = 0;                                              // the list's: older than that is what isn't in it
  function hear(change, above = listed) {
    if (!(change.rev > (known.get(change.id) ?? above))) return;
    known.set(change.id, change.rev);
    if (change.text === null) there.delete(change.id); else there.add(change.id);
    try { take(change); } catch (error) { console.error(error); }   // (one that can't be taken costs the others nothing)
  }
  const stop = host.subscribe(change => hear(change));
  const ready = (async () => {
    const list = await host.list(), here = new Set(list.files.map(({ id }) => id));
    if (visit) await visit(list.files, file => hear(file));
    else for (const file of list.files) hear(file);
    // (One that was told before the list came and isn't in it has gone since. One that was told as gone keeps the rev it
    // has: the next save of it builds on that.)
    for (const id of [...there]) if (!here.has(id)) hear({ id, rev: list.rev, text: null });
    listed = list.rev;
    return list;
  })();
  ready.catch(() => {});
  return {
    ready,
    async ask(request) {
      try {
        const change = await request;
        hear(change);
        return change;
      } catch (error) {
        if (error?.now) hear(error.now, 0);
        throw error;
      }
    },
    stop: () => stop?.(),
  };
}
