// All requests since the last removal share a signal, from before the first
// import until they can build. Removal targets only the scene already there.
export function createBuilds() {
  let pending;
  return {
    scene: null,
    get signal() { return (pending ??= new AbortController()).signal; },
    stop() {
      pending?.abort();
      pending = null;
      return this.scene;
    },
  };
}
