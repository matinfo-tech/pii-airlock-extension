/** The names model's page asks to be closed when unused (lib/idle.ts). */
import { describe, it, expect } from 'bun:test';
import { idleTimer } from '../lib/idle';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('idleTimer', () => {
  it('a page never asked anything is idle after the wait', async () => {
    let idle = 0;
    idleTimer(30, () => idle++);
    await wait(60);
    expect(idle).toBe(1);
  });

  it('work in progress keeps it awake, however long it takes', async () => {
    let idle = 0;
    const t = idleTimer(30, () => idle++);
    t.begin();
    await wait(80);
    expect(idle).toBe(0);
    t.end();
    await wait(15);
    expect(idle).toBe(0); // the wait starts again when the work ends
    await wait(40);
    expect(idle).toBe(1);
  });

  it('idle only once the last of several pieces of work ends', async () => {
    let idle = 0;
    const t = idleTimer(30, () => idle++);
    t.begin();
    t.begin();
    t.end();
    await wait(60);
    expect(idle).toBe(0);
    t.end();
    await wait(60);
    expect(idle).toBe(1);
  });

  it('work that begins during the wait cancels it', async () => {
    let idle = 0;
    const t = idleTimer(40, () => idle++);
    await wait(20);
    t.begin();
    await wait(60);
    expect(idle).toBe(0);
    t.stop();
  });

  it('stop: no idle call', async () => {
    let idle = 0;
    idleTimer(20, () => idle++).stop();
    await wait(50);
    expect(idle).toBe(0);
  });
});
