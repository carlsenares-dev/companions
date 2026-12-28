// A placement ends when its companion leaves, even while directed.js loads or the first frame waits.
export function createOrders(runtime) {
  const orders = Object.create(null);
  function end(id) {
    const order = orders[id];
    delete orders[id];
    order?.cancel?.();
  }
  runtime.on('change', ({ type, id, on }) => {
    if (type === 'failed' || ((type === 'onScreen' || type === 'visit') && !on)) end(id);
  });
  return {
    next(id) {
      end(id);
      const order = orders[id] = { newest: () => orders[id] === order };
      return order;
    },
    stop() { Object.keys(orders).forEach(end); },
  };
}
