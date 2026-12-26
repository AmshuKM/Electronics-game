// The truth hunt on the try-out mat. The judge is in judge.ts. What only this mat's card says is tried again here, from scratch.
import { expect, test } from 'vitest';
import { read, stepOf } from '../game/game';
import { tryOut } from '../gadgets/tryout';
import { fail, type Board, type Part, type Placed } from '../mat/board';
import { handMixer, stairLight } from '../mat/circuits';
import { circuitOf } from '../mat/rails';
import { createLive } from '../sim/live';
import { walk, type Ground, type Seen } from './judge';

/** What the card says of one press, tried again from scratch on an engine of our own. */
const tries = new Map<string, string>();
function onePress(board: Board): string {
  const key = JSON.stringify(board), known = tries.get(key);
  if (known !== undefined) return known;
  const says = press(board), closer = press(board, 8), secs = (words: string) => Number(/ for ([\d.]+)$/.exec(words)?.[1]); // where the size of the steps changes the answer, two legs are balanced to within a thousandth of a volt, and nobody can judge
  if (says !== closer && !(Math.abs(secs(says) / secs(closer) - 1) < 0.03)) { tries.set(key, ''); return ''; }
  tries.set(key, says);
  return says;
}
function press(board: Board, finer = 3): string {
  const button = board.placed.find(p => p.part.kind === 'button')!.part.id, lights = board.placed.filter(p => p.part.kind === 'bulb' || p.part.kind === 'led'), the = (p: Placed) => (/^LED/.test(p.part.name) ? p.part.name : `the ${p.part.name[0]!.toLowerCase()}${p.part.name.slice(1)}`);
  let now = board, most = 0; // most: how often a chip has flipped on in any fiftieth of a second
  const put = (down: boolean) => circuitOf({ ...now, placed: now.placed.map(p => (p.part.id === button ? { ...p, part: { ...p.part, down } as Part } : p)) }), live = createLive(put(false), { finer }), gone: Placed[] = [], ons: number[] = [];
  const seen = new Map(lights.map(p => [p.part.id, 0])), look = (h: number) => { for (const [id, was] of seen) seen.set(id, was + (Math.abs(live.now.amps(id)) - was) * -Math.expm1(-h / 0.02)); }, on = (p: Placed) => seen.get(p.part.id)! > (p.part.kind === 'led' ? 0.005 : 0.05), off = (p: Placed) => seen.get(p.part.id)! < (p.part.kind === 'led' ? 0.0025 : 0.025);
  const go = (t: number, each: (h: number) => void) => {
    for (const h of live.go(t, each)) {
      if (h.what === 'high') { ons.push(h.at); while (ons[0]! < h.at - 0.02) ons.shift(); most = Math.max(most, ons.length); }
      else if (h.what === 'blew' || h.what === 'burst' || h.what === 'overvolts' || h.what === 'overheated') { gone.push(board.placed.find(p => p.part.id === h.id)!); now = fail(now, h.id, h.what); }
    }
  };
  const flaps = () => (most > 125 ? 'the chip flips on and off thousands of times a second.' : most > 80 ? '' : null); // the card draws the line at 100, and this near it either sentence is true
  go(0.02, () => {}); go(0.48, look);
  if (flaps() !== null) return flaps()!;
  if (gone.length) return '';
  const dark = lights.filter(off), pressed = live.seconds;
  let lit: Placed | undefined, came = 0, went: number | null = null;
  const see = (h: number) => { look(h); lit ??= dark.find(p => { if (!on(p)) return false; came = live.seconds; return true; }); if (lit && went === null && off(lit)) went = live.seconds; };
  live.change(put(true)); go(0.1, see);
  live.change(put(false)); go(0.02, see);
  if (flaps() !== null) return flaps()!;
  if (gone.length) return `by the end of one press, ${gone.some(p => p.part.kind === 'pack') ? 'the fuse has popped' : gone.length > 1 ? `${gone.length} parts have broken` : `${the(gone[0]!)} has broken`}.`;
  while (!lit && live.seconds - pressed < 3.4) go(0.1, see);
  if (most > 80) return ''; // a chip that flaps later on, before or after a light came on or went out: either is true
  if (!lit) return "doesn't light anything in the first 3 seconds.";
  if (came - pressed > 2.9) return ''; // as near as that to the line, either will do
  while (went === null && live.seconds - came < 60) go(0.5, see);
  return most > 80 ? '' : `lights ${the(lit)}${went === null ? ", and a minute later it's still on." : ` for ${went - came}`}`;
}
function untrueCard(body: string, s: Seen): string | null {
  const laid = (list: Placed[]) => s.board.placed.length === list.length && list.every(l => s.board.placed.some(p => JSON.stringify([p.part.name, p.part.kind, p.part.fault ?? 0, 'leak' in p.part ? p.part.leak : 0, p.a, p.b]) === JSON.stringify([l.part.name, l.part.kind, 0, 0, l.a, l.b].map((x, i) => (i === 3 ? ('leak' in l.part ? l.part.leak : 0) : x)))));
  if (/laid out as the stair light/.test(body) && !laid(stairLight)) return "it isn't the stair light";
  if (/laid out as the hand mixer/.test(body) && !laid(handMixer)) return "it isn't the hand mixer";
  const press = /On an imagined copy,\*\* (?:one press )?(.+)$/.exec(body)?.[1];
  if (!press) return null;
  if (s.board.placed.filter(p => p.part.kind === 'button').length !== 1) return 'there is no one button';
  const rest: Board = { ...s.board, placed: s.board.placed.map(p => (p.part.kind === 'button' ? { ...p, part: { ...p.part, down: false } } : p)) }, want = onePress(rest);
  if (!want) return null;
  const said = /^lights (.+) for (less than a second|about ([\d.]+) seconds)\.$/.exec(press), is = /^lights (.+) for ([\d.]+)$/.exec(want);
  if (!said || !is) return press === want ? null : `it says "${press}", and "${want}" is so`;
  const secs = Number(is[2]); return said[1] === is[1] && (said[3] ? Math.abs(Number(said[3]) / secs - 1) < 0.06 : secs < 1.05) ? null : `it says "${press}", and ${secs} is so`;
}

const MAT: Ground = { gadget: tryOut, card: s => untrueCard(read(stepOf(s.g).body, s.g), s), choices: [0, 0, 1, 2] };
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, FROM = Number(env.HUNT_FROM ?? 1), WALKS = Number(env.HUNT ?? 120); // HUNT=2000 for a longer one
test('nothing on the try-out mat is ever untrue, whatever is done to it and whenever', () => {
  let unsure = 0, said = 0;
  const wrong: string[] = [];
  for (let seed = FROM; seed < FROM + WALKS; seed++) { const w = walk(MAT, seed * 7919 + 13, 25); unsure += +w.unsure; said += w.said; if (w.wrong) wrong.push(w.wrong); }
  if (env.HUNT) console.log(`${WALKS} walks, ${said} things said, ${unsure} cut short, ${wrong.length} wrong`);
  expect(wrong.slice(0, 12).join('\n'), `${wrong.length} wrong`).toBe('');
  expect(said).toBeGreaterThan(WALKS * 3); expect(unsure / WALKS).toBeLessThan(0.35);
}, 600_000);
