// A sinking hill still rules out snowfall. The next pair can wait for it.
export function createBuilds() {
  return {
    begin(kind, tell) {
      if (this.current || (kind === 'snow' && this.placed)) return null;
      const controller = new AbortController();
      const job = this.current = {
        kind, tell, signal: controller.signal,
        end: () => { if (this.current === job) this.current = null; },
        stop: () => {
          if (this.current !== job) return;
          job.end();
          controller.abort();
          if (!job.drawn) tell?.('stopped');
        },
      };
      return job;
    },
    stop(kind) {
      const { current, placed } = this;
      if (!kind || current?.kind === kind) current?.stop();
      return placed;
    },
  };
}
