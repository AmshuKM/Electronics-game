// The strip of graph paper: one line, drawn as time passes on the mat. It keeps the highest and lowest of every stretch, so nothing quick is ever lost.

/** A stretch of the line. average is over its time, and last is where it ended. */
export interface Mark { from: number; to: number; low: number; high: number; average: number; last: number }
/** The part of the paper that shows, and what's on it. low and high cover all of it. */
export interface Sheet { from: number; to: number; marks: Mark[]; low: number; high: number }
export type Paper = ReturnType<typeof createPaper>;

const MOST = 4000; // marks kept
const FAST = 0.1; // volts between the highest and lowest of one mark, over which it's a blur and not a line

export function createPaper() {
  let marks: Mark[] = [], now = 0;
  const paper = {
    /** How long one mark is, in seconds of the mat's time. */
    grain: 0.04,
    /** How much has gone by since this line was begun. */
    get seconds() { return now; },
    add(passed: number, volts: number) {
      const mark = marks.at(-1), from = now;
      now += passed;
      if (mark && now - mark.from <= paper.grain) {
        const before = mark.to - mark.from;
        mark.average = (mark.average * before + volts * passed) / (before + passed);
        mark.to = now; mark.last = volts;
        mark.low = Math.min(mark.low, volts); mark.high = Math.max(mark.high, volts);
        return;
      }
      marks.push({ from, to: now, low: volts, high: volts, average: volts, last: volts });
      if (marks.length > MOST * 1.2) marks = marks.slice(-MOST);
    },
    clear() { marks = []; now = 0; },
    /** What it read at a moment, or null where nothing was drawn. */
    at(seconds: number): { volts: number; average: boolean } | null {
      const i = marks.findIndex(m => m.to >= seconds), mark = marks[i];
      if (!mark || seconds < mark.from - 1e-9) return null;
      if (mark.to - mark.from > 3 * paper.grain && mark.high - mark.low > FAST) return { volts: mark.average, average: true }; // drawn while the clock went faster, so all it knows is how high and how low
      const around = marks.slice(Math.max(0, i - 1), i + 2), turns = around.filter(m => m.high - m.low > FAST).length;
      return turns === around.length && turns > 1 && Math.abs(around[0]!.average - around.at(-1)!.average) < (mark.high - mark.low) / 2 ? { volts: mark.average, average: true } : { volts: mark.last, average: false };
    },
    /** The last stretch of the paper, this many seconds wide. It rolls once it's full. Calm, it turns to a new sheet instead. */
    sheet(wide: number, calm: boolean): Sheet {
      const from = calm ? Math.floor(Math.max(0, now - 1e-9) / wide) * wide : Math.max(0, now - wide), seen = marks.filter(m => m.to >= from);
      return { from, to: from + wide, marks: seen, low: Math.min(0, ...seen.map(m => m.low)), high: Math.max(0, ...seen.map(m => m.high)) };
    },
  };
  return paper;
}
