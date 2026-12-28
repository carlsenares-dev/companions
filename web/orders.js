// What a page asked last of each companion: a place for it, or to be there or not. next(id) answers with that order's signal. It is
// aborted as soon as something newer is asked of that companion, when it leaves, and with stop(), wherever the order is by then:
// also while a file it needs is still loading.
// The end of one can take a companion off the page, which hears of that at once and may ask for something else right then. So the
// newer order is in its place before the older one ends, and that its companion leaves with the older one doesn't end it, too.
export function createOrders(runtime) {
  const orders = new Map();
  let ending = null;                                       // whose older order ends just now
  function end(id, newer) {
    const older = orders.get(id), before = ending;
    if (newer) orders.set(id, newer); else orders.delete(id);
    ending = id;
    older?.abort();
    ending = before;
  }
  runtime.on('change', ({ type, id, on }) => {
    if (id !== ending && (type === 'failed' || ((type === 'onScreen' || type === 'visit') && !on))) end(id);
  });
  return {
    next(id) {
      const order = new AbortController();
      end(id, order);
      return order.signal;
    },
    stop() { for (const id of [...orders.keys()]) end(id); },
  };
}
