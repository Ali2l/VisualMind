/**
 * @param {{now?: () => number, raf?: (fn: FrameRequestCallback) => number,
 *   caf?: (id: number) => void}} [clock]
 */
export function createMotion({
  now = () => performance.now(),
  raf = fn => requestAnimationFrame(fn),
  caf = id => cancelAnimationFrame(id)
} = {}) {
  const jobs = new Set();
  const waiters = new Set();
  let frame = null;
  let instant = false;

  function schedule() {
    if (jobs.size) {
      if (frame === null) frame = raf(tick);
      return;
    }
    if (frame !== null) caf(frame);
    frame = null;
    for (const resolve of waiters) resolve();
    waiters.clear();
  }

  function tick() {
    frame = null;
    const time = now();
    // A callback can cancel another job or enqueue one for the next frame.
    for (const job of [...jobs]) {
      if (!jobs.has(job)) continue;
      const t = instant ? 1 : Math.min(1, (time - job.start) / job.ms);
      if (t === 1) {
        job.update?.(1);
        if (jobs.delete(job)) job.done?.();
      } else if (job.update) {
        job.update(job.ease ? job.ease(t) : t);
      }
    }
    schedule();
  }

  /**
   * @param {{ms: number, ease?: (t: number) => number, update?: (t: number) => void,
   *   done?: () => void, scope?: unknown}} options
   */
  function tween({ ms, ease, update, done, scope }) {
    if (instant || ms <= 0) {
      update?.(1);
      done?.();
      return;
    }
    jobs.add({ ms, ease, update, done, scope, start: now() });
    schedule();
  }

  function cancel(scope) {
    for (const job of jobs) {
      if (job.scope === scope) jobs.delete(job);
    }
    schedule();
  }

  function setInstant(value) {
    instant = value;
    if (instant && frame !== null) {
      caf(frame);
      tick();
    }
  }

  return {
    get pending() { return jobs.size; },
    tween,
    after: (ms, fn, scope) => tween({ ms, done: fn, scope }),
    cancel,
    settled: () => jobs.size ? new Promise(resolve => waiters.add(resolve)) : Promise.resolve(),
    setInstant
  };
}
