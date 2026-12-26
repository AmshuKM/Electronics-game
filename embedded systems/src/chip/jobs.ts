// Several jobs on one chip: tasks that take turns on one core, a program on the other core, and the locks and queues between them. It decides who runs. It knows nothing about instructions.

/** Where a job has got to, so that it can be put aside and picked up again. */
export interface Place<F, B> { stack: number[]; frames: F[]; slots: number[]; pc: number; wakes: number; current: number; used: number; busy: boolean; blocked: B | null }
export interface Lock { kind: 'lock'; id: number; owner: Thread | null }
export interface Queue { kind: 'queue'; id: number; size: number; items: number[] }
/** What a job is waiting for, and until when. `put` is where on its stack the answer goes. */
interface Wait { until: number; on: Lock | Queue | null; put: number; item?: number; take?: (item: number) => void }
export interface Thread extends Place<unknown, unknown> {
  name: string;
  core: 0 | 1;
  is: 'main' | 'task' | 'interrupt';
  priority: number; own: number; // it may be lent a higher one than its own, while it holds something that a more important task is waiting for
  room: number; // bytes of stack
  waits: Wait | null;
  ended: boolean;
}
/** Somebody else is running on a core, or nobody. */
export interface Turn { at: number; core: 0 | 1; name: string | null }
/** What a job is up to, for whoever is watching. */
export interface Job { name: string; core: 0 | 1; line: number; is: 'running' | 'ready' | 'waiting' | 'asleep'; on: number | null; until: number }

export const FOREVER = 0xffffffff; // as portMAX_DELAY
const KEPT = 6000; // turns

export function createJobs() {
  const threads: Thread[] = [], things: (Lock | Queue)[] = [], turns: Turn[] = [], running: [Thread | null, Thread | null] = [null, null];
  let slice = false; // whether it's time for equals to change places
  const until = (now: number, ms: number) => (ms >>> 0 === FOREVER ? Infinity : now + (ms >>> 0) * 1000);
  const answer = (t: Thread, value: number) => { if (t.waits && t.waits.put >= 0) t.stack[t.waits.put] = value; t.waits = null; };
  /** Whoever is waiting for something: the most important, or between equals, the one that was made first. */
  const waiting = (on: Lock | Queue, giving: boolean) => threads.filter(t => t.waits?.on === on && (on.kind === 'lock' || giving === !!t.waits.take)).sort((a, b) => b.priority - a.priority)[0];
  /** Whoever holds a lock is as important as the most important one waiting for it. */
  const lend = () => {
    for (const t of threads) t.priority = t.own;
    for (let i = 0; i < 3; i++) for (const t of threads) { const owner = t.waits?.on?.kind === 'lock' ? t.waits.on.owner : null; if (owner && owner.priority < t.priority) owner.priority = t.priority; }
  };
  return {
    threads, turns, running, things,
    lock(): Lock { const l: Lock = { kind: 'lock', id: things.length + 1, owner: null }; things.push(l); return l; },
    queue(size: number): Queue { const q: Queue = { kind: 'queue', id: things.length + 1, size, items: [] }; things.push(q); return q; },
    find: (id: number) => things[id - 1],
    /** Takes a lock. Gives back 1 if it has it, or null if it has to wait. */
    take(t: Thread, lock: Lock, now: number, ms: number, put: number): number | null {
      if (!lock.owner) { lock.owner = t; return 1; }
      if (!ms) return 0;
      t.waits = { until: until(now, ms), on: lock, put };
      lend();
      return null;
    },
    give(t: Thread, lock: Lock): number {
      if (lock.owner !== t) return 0;
      const next = waiting(lock, true);
      lock.owner = next ?? null;
      if (next) answer(next, 1);
      lend();
      return 1;
    },
    send(t: Thread, q: Queue, item: number, now: number, ms: number, put: number): number | null {
      const who = waiting(q, true);
      if (who) { who.waits!.take!(item); answer(who, 1); return 1; }
      if (q.items.length < q.size) { q.items.push(item); return 1; }
      if (!ms) return 0;
      t.waits = { until: until(now, ms), on: q, put, item };
      return null;
    },
    receive(t: Thread, q: Queue, take: (item: number) => void, now: number, ms: number, put: number): number | null {
      if (q.items.length) {
        take(q.items.shift()!);
        const who = waiting(q, false);
        if (who) { q.items.push(who.waits!.item!); answer(who, 1); }
        return 1;
      }
      if (!ms) return 0;
      t.waits = { until: until(now, ms), on: q, put, take };
      return null;
    },
    delay(t: Thread, to: number) { t.waits = { until: to, on: null, put: -1 }; },
    /** Wakes whoever has waited long enough. */
    expire(now: number) {
      for (const t of threads) if (t.waits && t.waits.until <= now) { const { on } = t.waits; answer(t, 0); if (on) lend(); }
    },
    /** When the next one has waited long enough. */
    soonest: () => threads.reduce((least, t) => Math.min(least, t.waits?.until ?? Infinity), Infinity),
    /** A thousandth of a second is up. */
    tick() { slice = true; },
    /** Who runs on a core now. `held` is for when nothing may interrupt it. */
    pick(core: 0 | 1, now: number, held: boolean): Thread | null {
      const was = running[core], can = (t: Thread) => t.core === core && !t.ended && !t.waits;
      if (held && was && can(was)) return was;
      let next: Thread | null = null, top = -Infinity;
      for (const t of threads) if (can(t)) top = Math.max(top, t.priority);
      if (was && can(was) && was.priority === top && !slice) next = was;
      else { // equals take turns: it's the next one along
        const from = was ? threads.indexOf(was) : -1;
        for (let i = 1; i <= threads.length && !next; i++) { const t = threads[(from + i) % threads.length]!; if (can(t) && t.priority === top) next = t; }
      }
      if (core === 0) slice = false;
      if (next !== was) {
        running[core] = next;
        turns.push({ at: now, core, name: next?.name ?? null });
        if (turns.length > KEPT) turns.splice(0, KEPT / 2);
      }
      return next;
    },
    clear() { threads.length = things.length = turns.length = 0; running[0] = running[1] = null; slice = false; },
  };
}
