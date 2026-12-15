/**
 * Calls `onIdle` once nothing has run for `ms`. Work that has begun and not ended
 * keeps it awake; the wait starts again when the last of it ends. Pure, no browser
 * API: the names model's page uses it to ask to be closed (entrypoints/offscreen).
 */
export interface IdleTimer {
  /** Work starts: no idle call until it ends. */
  begin(): void;
  /** Work ends: idle after `ms` more, if nothing else begins. */
  end(): void;
  /** No idle call any more. */
  stop(): void;
}

export function idleTimer(ms: number, onIdle: () => void): IdleTimer {
  let running = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (running === 0) onIdle();
    }, ms);
  };
  arm(); // a page that is never asked anything is idle too
  return {
    begin() {
      running++;
      clearTimeout(timer);
    },
    end() {
      running = Math.max(0, running - 1);
      if (running === 0) arm();
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
