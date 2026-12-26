// The listening half of a serial port. It waits for its pin to fall, looks at it eight times, and holds what it heard until the program asks.

/** A letter as it was heard. One that came when there was no room is lost. */
export interface Heard { at: number; byte: number; lost: boolean }
export type Port = ReturnType<typeof createPort>;

export const QUEUE = 32; // letters a port holds, each way, unless its queue is switched off. Then it's one
const ENOUGH = 4, HUSH = 32; // it speaks up when it has this many, or when it has been quiet for this many bits

export function createPort() {
  let bit = 0, queue = true, level = 1, began = -1, changes: { at: number; level: number }[] = [], last = 0;
  const held: number[] = [];
  const lookAt = (t: number) => changes.reduce((was, c) => (c.at <= t ? c.level : was), 1);
  return {
    held,
    get bit() { return bit; },
    get size() { return queue ? QUEUE : 1; },
    /** When it will have a whole letter. */
    get due() { return began < 0 ? Infinity : began + 9.5 * bit; },
    start(baud: number) { bit = baud > 0 ? 1e6 / baud : 0; queue = true; began = -1; held.length = 0; },
    stop() { bit = 0; began = -1; held.length = 0; },
    setQueue(on: boolean) { queue = on; held.length = Math.min(held.length, on ? QUEUE : 1); },
    /** Its pin has changed. */
    hear(at: number, to: number) {
      if (bit && began < 0 && level && !to) { began = at; changes = []; }
      level = to;
      if (began >= 0) changes.push({ at, level: to });
    },
    /** Takes in the letter that's due. */
    take(): Heard {
      let byte = 0;
      for (let b = 0; b < 8; b++) if (lookAt(began + (b + 1.5) * bit)) byte |= 1 << b;
      last = began + 9.5 * bit;
      began = -1;
      const lost = held.length >= (queue ? QUEUE : 1);
      if (!lost) held.push(byte);
      return { at: last, byte, lost };
    },
    /** When it will want to interrupt, if nobody has read what it's holding. */
    get wants() { return !held.length ? Infinity : !queue || held.length >= ENOUGH ? last : last + HUSH * bit; },
  };
}

/** The changes on a wire that sending some bytes makes: a 0 to begin each one, eight bits with the smallest first, and a 1 to end. */
export function wavesFor(bytes: number[], bit: number): { after: number; level: 0 | 1 }[] {
  const changes: { after: number; level: 0 | 1 }[] = [];
  let was = 1;
  bytes.forEach((byte, i) => {
    for (let b = 0; b < 10; b++) {
      const is = b === 0 ? 0 : b === 9 ? 1 : ((byte >> (b - 1)) & 1) as 0 | 1;
      if (is !== was) changes.push({ after: (i * 10 + b) * bit, level: is });
      was = is;
    }
  });
  return changes;
}
