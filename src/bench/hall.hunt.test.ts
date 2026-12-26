// The truth hunt in the hallway: walks that follow each story some of the time and wander the rest, with every card, hint and remark checked. What each thing has to do is worked out here again from the
// design's table, on an engine of our own. Nothing is asked of the stories' own trials or rules.
import { expect, test } from 'vitest';
import { doorAlarm } from '../gadgets/alarm';
import { doorbell } from '../gadgets/doorbell';
import { nightLight } from '../gadgets/nightlight';
import { porchLight } from '../gadgets/porch';
import { stairLight } from '../gadgets/stairlight';
import { read, stepOf, type Action, type Bar, type Gadget } from '../game/game';
import { fail, type Board, type Part, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { circuitOf } from '../mat/rails';
import { createLive } from '../sim/live';
import { ALWAYS } from './always';
import type { Bench } from './bench';
import { legs, path, plainWire, shut, walk, type Move, type Seen, type Sentence } from './judge';
import type { Dice } from './random';

// ---- a mat of our own
const without = (board: Board): Board => ({ ...board, placed: board.placed.map(p => (p.part.kind === 'button' ? { ...p, part: { ...p.part, down: false } } : p.part.kind === 'pack' ? { ...p, part: { id: p.part.id, name: p.part.name, kind: 'pack', volts: p.part.volts } } : p.part.kind === 'door' ? { ...p, part: { ...p.part, open: false } } : p)) }); // nobody pressing, the box on, the door shut
function own(from: Board, slow = false) {
  let board = without(from), high = 0;
  const live = createLive(circuitOf(board), { finer: slow ? 1 : 2 }), gone: string[] = [], started: number[] = [];
  const to = (kind: Part['kind'], more: object) => { board = { ...board, placed: board.placed.map(p => (p.part.kind === kind ? { ...p, part: { ...p.part, ...more } as Part } : p)) }; live.change(circuitOf(board)); };
  return {
    live, gone, started, to, get high() { return high; }, get tired() { return high >= 800; }, has: (...kinds: Part['kind'][]) => board.placed.some(p => kinds.includes(p.part.kind)),
    most: (...kinds: Part['kind'][]) => Math.max(0, ...board.placed.filter(p => kinds.includes(p.part.kind)).map(p => Math.abs(live.now.amps(p.part.id)))),
    /** A chip that flips all the time is given up on, since two days of it would take for ever. No time passes from then on, so whoever waits for something has to ask tired as well. */
    run(t: number, each?: (h: number) => void) { for (let left = t, busy = high > 0; left > 1e-9 && !this.tired;) { const now = Math.min(left, busy ? 0.5 : left), was = high; left -= this.some(now, each); busy = high > was + 3; } },
    some(t: number, each?: (h: number) => void) { const from = live.seconds; let steps = 0; for (const h of live.go(t, each, () => ++steps > 5000)) { if (h.what === 'high') high++; else if (h.what === 'started') started.push(h.at); else if (['blew', 'burst', 'overvolts', 'overheated'].includes(h.what)) { gone.push(h.id); board = fail(board, h.id, h.what as 'blew'); } } return live.failed ? t : Math.max(live.seconds - from, t * 1e-9); },
    press(t = 0.1, each?: (h: number) => void) { this.to('button', { down: true }); this.run(t, each); this.to('button', { down: false }); },
  };
}
const known = new Map<string, unknown>(), once = <T>(what: string, board: Board, work: () => T): T => { const key = what + JSON.stringify(without(board)); if (!known.has(key)) known.set(key, work()); return known.get(key) as T; };
/** A light in the light, in the dark, and in the light again, in amps. */
const night = (b: Board) => once('night', b, () => { const m = own(b), at = (lux: number) => { m.to('sensor', { level: lux }); m.run(3); return m.most('led', 'bulb'); }; const all = [at(720), at(0.139), at(720)]; return { day: Math.max(all[0]!, all[2]!), dark: all[1]!, whole: !m.gone.length }; });
const ring = (b: Board) => once('ring', b, () => {
  const m = own(b); m.run(1); const before = m.most('sounder') > 0.005; if (!m.has('button') || !m.has('sounder')) return { before, lasts: 0, whole: true };
  m.press(); let past = 0, lasts: number | null = m.most('sounder') < 0.015 ? 0 : null; while (lasts === null && past < 62 && !m.tired) m.run(0.5, h => { past += h; if (lasts === null && m.most('sounder') < 0.015) lasts = past; }); return { before, lasts: lasts ?? Infinity, whole: !m.gone.length };
});
const stair = (b: Board) => once('stair', b, () => {
  const m = own(b), level = () => Math.max(m.most('led') / 0.005, m.most('bulb') / 0.05), lit = (most: number) => { let past = 0, came = false, went = -1; const see = (h: number) => { past += h; if (level() > 1) came = true; else if (came && went < 0 && level() < 0.5) went = past; }; m.press(0.1, see); while (!came && past < 3.1 && !m.tired) m.run(0.1, see); while (came && went < 0 && past < most && !m.tired) m.run(0.5, see); return came ? (went < 0 ? Infinity : went) : 0; };
  m.run(0.5); if (!m.has('button') || level() > 0.75) return { lasts: 0, again: 0, whole: true }; const lasts = lit(61); m.run(1); return { lasts, again: lasts && lasts < 61 ? lit(6) : 0, whole: !m.gone.length };
});
const alarm = (b: Board) => once('alarm', b, () => { const [one, other] = [true, false].map(rough => { const m = own(b, rough); m.run(0.5); return m.most('sounder') > 0.01; }), m = own(b), loud = () => m.most('sounder'); m.run(0.5); const before = loud(); m.to('door', { open: true }); m.run(0.5); const open = loud(); m.to('door', { open: false }); m.run(1); const shut = loud(); m.press(); m.run(0.5); return { before, open, shut, quiet: loud(), whole: !m.gone.length, race: one !== other }; }); // race: which transistor wins as the power comes on is down to the last decimal
const SKY: [number, number][] = [[0, 1000], [1200, 300], [3000, 3.4], [4800, 0.05], [40800, 0.05], [42600, 3.4], [48000, 1000], [86400, 1000]], skyAt = (t: number) => { const i = Math.max(1, SKY.findIndex(([at]) => at >= t % 86400)), [a, x] = SKY[i - 1]!, [z, y] = SKY[i]!; return Math.exp(Math.log(x) + (Math.log(y / x) * ((t % 86400) - a)) / (z - a)); };
interface Two { on: [from: number, to: number][]; nights: number; waits: number; burns: number; whole: boolean; stopped: 'starts' | 'often' | null; at: number; gone: string[] } // at: when it was stopped
const two = (b: Board) => once('two', b, (): Two => {
  const m = own(b, true), level = () => Math.max(m.most('led') / 0.005, m.most('bulb') / 0.05); if (!m.has('pack') || !m.has('led', 'bulb')) return { on: [], nights: 0, waits: 0, burns: 0, whole: true, stopped: null, at: 0, gone: [] };
  const on: [number, number][] = []; let clock = 0, amp = 0, burn = 0, lit = false, stopped: Two['stopped'] = null; const pack = b.placed.find(p => p.part.kind === 'pack')!.part.id;
  m.to('sensor', { level: 1000 }); for (let t = 0; t < 1200 && m.high < 200; t += 1) m.run(t ? 20 : 1); const flips = m.high, begun = m.started.length;
  let was = Math.abs(m.live.now.amps(pack)); const see = (h: number) => { const now = Math.abs(m.live.now.amps(pack)); clock += h; amp += (h * (now + was)) / 2; if (lit) burn += (h * (now + was)) / 2; was = now; if (!lit && level() > 1) { lit = true; on.push([clock, Infinity]); } else if (lit && level() < 0.5) { lit = false; on.at(-1)![1] = clock; } };
  if (level() > 1) { lit = true; on.push([0, Infinity]); }
  while (clock < 172_800 - 1 && !stopped && !m.gone.length) { const t = clock % 86400, flat = (t > 4800 && t < 40_700) || t > 48_000; const lux = skyAt(clock), h = flat && m.high - flips < 40 ? Math.min(400, (t < 40_800 ? 40_800 : 86_400) - t) : lux < 500 && lux > 2 ? 5 : 20; m.to('sensor', { level: skyAt(clock + h / 2) }); was = Math.abs(m.live.now.amps(pack)); m.run(h, see); if (m.started.length - begun > 8) stopped = 'starts'; else if (on.length > 14 || m.high - flips > 520 || flips >= 200 || m.tired) stopped = 'often'; }
  return { on, nights: 2000 / (amp / 3.6 / 2), waits: (amp - burn) / 7.2, burns: burn / 7.2, whole: !m.gone.length, stopped, at: clock, gone: m.gone.map(id => b.placed.find(p => p.part.id === id)!.part.kind) };
});
const evening = (t: Two, day: 0 | 1) => t.on.find(([from]) => from >= day * 86400 && from < day * 86400 + 40_800), porchWorks = (t: Two) => !t.stopped && t.whole && t.on.length === 2 && ([0, 1] as const).every(d => { const s = evening(t, d); return !!s && skyAt(s[0]) <= 100 && skyAt(s[0]) >= 10 && s[1] - s[0] >= 240 && s[1] - s[0] <= 360; }) && t.nights >= 150;
const WORKS: Record<string, (b: Board) => boolean> = {
  'night-light': b => { const n = night(b); return n.whole && n.day < 5e-4 && n.dark >= 0.015; }, doorbell: b => { const r = ring(b); return r.whole && !r.before && r.lasts >= 2 && r.lasts <= 60; }, 'stair-light': b => { const s = stair(b); return s.whole && s.lasts >= 5 && s.lasts <= 60 && s.again >= 5; },
  'door-alarm': b => { const a = alarm(b); return a.whole && a.before <= 0.005 && a.open >= 0.015 && a.shut >= 0.015 && a.quiet <= 0.005 && b.placed.some(p => p.part.kind === 'button'); }, 'porch-light': b => porchWorks(two(b)),
};
/** Whether it's so near the line that two engines might not agree. */
const nearly = (got: number, line: number, by = 0.03) => Math.abs(got / line - 1) < by;
const close = (id: string, b: Board): boolean => {
  if (id === 'night-light') { const n = night(b); return nearly(n.dark, 0.015) || (n.day > 2e-4 && n.day < 1e-3); } if (id === 'doorbell') { const r = ring(b); return nearly(r.lasts, 2) || nearly(r.lasts, 60); }
  if (id === 'stair-light') { const s = stair(b); return nearly(s.lasts, 5) || nearly(s.lasts, 60); } if (id === 'door-alarm') { const a = alarm(b); return a.race || [a.open, a.shut].some(x => nearly(x, 0.015, 0.1)) || [a.before, a.quiet].some(x => nearly(x, 0.005, 0.1)); }
  const t = two(b); return !!t.stopped || nearly(t.nights, 150) || t.on.some(([from, to]) => nearly(skyAt(from), 100, 0.06) || nearly(skyAt(from), 10, 0.06) || nearly(to - from, 240) || nearly(to - from, 360));
};

// ---- what's on the mat, from the picture
const same = (p: Placed, s: Placed) => p.part.kind === s.part.kind && (p.part.kind === 'transistor' ? p.a === s.a && legs(p).slice().sort().join() === legs(s).slice().sort().join() : [p.a, p.b].sort().join() === [s.a, s.b].sort().join());
const mat = (s: Seen) => s.g.board, start = (s: Seen) => s.g.gadget.start, is = (s: Seen, id: string) => s.g.gadget.id === id, name = (part: Part) => part.name.toLowerCase().replace(/^led/, 'led');
const off = (s: Seen) => start(s).filter(x => !mat(s).placed.some(p => same(p, x))), pack = (s: Seen) => mat(s).placed.find(p => p.part.kind === 'pack')?.part, boxOff = (s: Seen) => { const p = pack(s); return p?.kind === 'pack' && !!p.off; };
const lux = (s: Seen) => mat(s).placed.flatMap(p => (p.part.kind === 'sensor' ? [p.part.level] : []))[0] ?? NaN, isOpen = (s: Seen) => mat(s).placed.some(p => p.part.kind === 'door' && p.part.open);
const loud = (s: Seen) => Math.max(0, ...mat(s).placed.filter(p => p.part.kind === 'sounder').map(p => Math.abs(s.live.now.amps(p.part.id))));
const good = (s: Seen) => WORKS[s.g.gadget.id]!(mat(s)) || close(s.g.gadget.id, mat(s)), bad = (s: Seen) => !WORKS[s.g.gadget.id]!(mat(s)) || close(s.g.gadget.id, mat(s));
const old = (s: Seen) => start(s).find(p => p.part.fault || (p.part.kind === 'capacitor' && (p.part.leak || p.part.holds)))!.part.id, onMat = (s: Seen, id: string) => mat(s).placed.some(p => p.part.id === id);
const A: Record<string, string> = { 'night-light': 'r3c1', doorbell: 'r3c1', 'stair-light': 'r1c2', 'door-alarm': 'r1c2' }, at = (s: Seen) => s.live.now.volts(A[s.g.gadget.id]!, '-');
const joins = (s: Seen, a: string, b: string) => path(mat(s), a, b, plainWire);
const heard = new WeakSet<object>();
/** Only for what's said in the past tense, or in general. It has to be so when it's first said, and after that it stays true. Anything in the present tense is judged again as time goes by, since it's still on show. */
const past = (fits: Sentence[1]): Sentence[1] => (m, s) => { if (s.action && heard.has(s.action)) return true; const ok = fits(m, s); if (ok === true && s.action) heard.add(s.action); return ok; };
const all = (work: (s: Seen) => boolean) => (_: RegExpMatchArray, s: Seen) => work(s);

/** What a card or a hint claims about this mat, or about what has been seen. */
const CLAIMS: Sentence[] = [
  // what comes first
  [/^The fuse has popped$|^Tap Press the fuse\.$|^Nothing can work until (?:the fuse is pressed|you press it)\.$/, all(s => mat(s).fuse === 'popped')], [/^The (?:extra )?(.+?) lets the battery's push straight round\.$/, (_, s) => mat(s).fuse === 'popped' && path(mat(s), '+', '-', p => p.kind !== 'pack' && (plainWire(p) || p.fault === 'bridged' || (['door', 'button'].includes(p.kind) && shut(p))))],
  [/^Something lets the battery's push straight round\.$/, all(s => mat(s).fuse === 'popped')], [/^The battery box is switched off$|^Nothing will happen until it's switched back on\.$|^The battery is off\.$/, all(s => boxOff(s))], [/^Tap Battery: off\.$/, all(s => boxOff(s))], [/^Tap Battery: on\.$/, all(s => !boxOff(s))],
  [/^An LED has died$|^More than 30 mA went through it, which is more than it can take\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'led' && !!p.part.fault))], [/^Tap a new one in the tray, then tap the dead one\.$/, all(s => mat(s).placed.some(p => p.part.name.startsWith('Dead')))], [/^The capacitor has burst$|^It was in backwards, so it warmed up until it burst\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'capacitor' && p.part.fault === 'open' && p.part.name.startsWith('Burst')))], [/^The transistor has died, stuck on$|^It got too hot\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'transistor' && p.part.fault === 'bridged' && p.part.name.startsWith('Dead')))],
  // what's different
  [/^Something has changed$/, all(s => off(s).length > 0 || mat(s).placed.length !== start(s).length || mat(s).placed.some(p => { const x = start(s).find(x => same(p, x)); return !x || x.part.name !== p.part.name || x.a !== p.a || x.b !== p.b; }))],
  [/^(One of the wires|The .+|Transistor \d) is off the mat\.$/, ([, what], s) => off(s).some(p => !onMat(s, p.part.id) && (what === 'One of the wires' ? p.part.kind === 'wire' : [`the ${name(p.part)}`, name(p.part)].includes(what!.toLowerCase())))], [/^(One of the wires|The .+|Transistor \d) isn't where it was\.$/, (_, s) => off(s).some(p => onMat(s, p.part.id))],
  [/^(\d+) parts (?:are off the mat|aren't where they were)\.$/, ([, n], s) => off(s).length >= Number(n)], [/^There's an? (.+) where the (.+) was\.$/, ([, now, was], s) => mat(s).placed.some(p => name(p.part) === now!.toLowerCase() && start(s).some(x => same(p, x) && name(x.part) === was!.toLowerCase()))],
  [/^(?:The |)(.+) lies the other way round from how you found it\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase().replace(/^the /, '') && start(s).some(x => same(p, x) && (x.a !== p.a || x.b !== p.b)))], [/^There's an extra (.+?) on the mat(?:, across .+)?\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase() && !start(s).some(x => same(p, x)))],
  [/^(?:If it isn't in your hand, t|T)ap Old (.+) in the tray(?:, then tap the .+)?\.$/, ([, what], s) => s.g.aside.some(p => name(p) === what!.toLowerCase())], [/^The tray has what came off\.$/, all(s => off(s).some(p => s.g.aside.some(q => q.id === p.part.id)))], [/^Tap the extra (.+), then Lift off\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase() && !start(s).some(x => same(p, x)))], [/^It's a different size\.$/, all(s => mat(s).placed.some(p => start(s).some(x => same(p, x) && x.part.name !== p.part.name)))],
  [/^There's a wire on A that wasn't there before\.$|^Lift off any other wire that you put on A\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'wire' && [p.a, p.b].includes('r1c2') && !start(s).some(x => same(p, x))))], [/^Look for what has moved\.$/, all(s => off(s).length > 0)],
  [/^(?:The .+|Transistor \d) is off the mat, and it won't work again\.$|^Swap it for a new one like that, or press Reset\.$/, all(s => s.g.aside.some(p => !!p.fault && /^(?:Burst|Dead|Blown)/.test(p.name)))], [/^Tap [\d,]+ (?:\u00b5F|ohms), then tap the (.+)\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase() || (what === 'capacitor on the mat' && p.part.kind === 'capacitor'))], [/^Tap New transistor, then tap the transistor\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'transistor'))],
  // fitting a new one
  [/^It's in your hand, or in the tray\.$|^If it isn't in your hand, tap it in the tray\.$|^It's the tile that says Old\.$/, all(s => s.g.aside.some(p => p.id === old(s)))],
  [/^Swap it for a new one from the tray\.$|^Tap (?:New )?[^.]+, then tap the old one\.$/, all(s => onMat(s, old(s)) || mat(s).placed.some(p => !!p.part.fault))], [/^Take a new one from the tray, and put it where the old one was\.$/, all(s => !onMat(s, old(s)))], [/^The (?:capacitor|transistor) is the other way round$|^The old one lay the other way\.$/, all(s => { const x = start(s).find(p => p.part.id === old(s))!; return mat(s).placed.some(p => same(p, x) && (p.a !== x.a || p.b !== x.b)); })],
  [/^Not yet\.$|^It isn't doing its job like this\.$|^It isn't working properly now$/, all(s => bad(s) || boxOff(s))], [/^Lift the capacitor off, and test it on the meter\.$/, all(s => onMat(s, old(s)))], [/^The old capacitor is off the mat, so test it on the meter\.$/, all(s => !onMat(s, old(s)))], [/^To see what was wrong, (lift off|test) the old/, ([, how], s) => (how === 'lift off') === onMat(s, old(s))],
  // mended
  [/^(?:Off by day, on by night|Dinnnng|Out by itself|Now it remembers|There's a light on the porch|That fixed it\. How did you know\?|The (?:night light|doorbell|stair light|door alarm) works again)$|^It works, and it counts\.$|^It goes out by itself, and the next press lights it again\.$/, all(good)],
  // the night light
  [/^The toadstool never goes off$|^Light or dark, the LED stays on\.$/, all(s => { const n = night(mat(s)); return n.day > 0.005 && n.dark > 0.005; })], [/^A is the point between the sensor and the resistor above it\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'sensor' && [p.a, p.b].some(x => joins(s, x, 'r3c1'))))], [/^With the sensor in the light, nothing is telling it to close\.$/, all(s => lux(s) >= 100 && at(s) < 0.6)], [/^Put the sensor back in the light, so that nothing tells it to close\.$/, all(s => !(lux(s) >= 200))],
  [/^In the light A had hardly any push, and in the dark it had more\.$|^Not the sensor\.$|^The push at A followed the light\.$/, all(s => s.notes.has('low') && s.notes.has('high'))], [/^In the light, the push goes straight through the sensor to minus, so A has hardly any and the transistor stays open\.$|^In the dark, A rises and it closes: a little current/, all(s => { const b = mat(s); return good(s) && b.placed.some(p => p.part.kind === 'sensor' && [p.a, p.b].includes('-') && [p.a, p.b].some(x => joins(s, x, 'r3c1'))); })],
  [/^A read (\d\.\d) V, with the sensor in the (light|dark)\.$/, past(([, v, how], s) => Math.abs(Number(v) - at(s)) < 0.1 && (how === 'dark' ? lux(s) <= 5 : lux(s) >= 200))], [/^That's enough push to close a transistor\.$/, past((_, s) => at(s) > 0.6)], [/^That's hardly any push\.$/, past((_, s) => at(s) < 0.55)],
  [/^There was no push across the transistor, with the sensor in the light\.$|^A switch with no push across it is a closed switch, and nothing is telling this one to close\.$/, past((_, s) => s.live.now.volts('r2c2', '-') < 0.06 && at(s) < 0.55 && lux(s) >= 200)], [/^There was some push across the transistor, with the sensor in the light\.$|^So it's open, as it should be\.$/, past((_, s) => s.live.now.volts('r2c2', '-') > 0.4)],
  // the doorbell
  [/^The line fell off a cliff$|^When you let go, the push at A was gone almost at once\.$/, all(s => s.notes.has('cliff'))], [/^On an imagined copy, the chime was down to half in (\d+\.\d) seconds\.$/, ([, n], s) => { const { lasts } = ring(mat(s)); return Number(n) <= lasts * 1.02 && Number(n) > lasts * 0.95 - 0.1; }], [/^It doesn't ring for long enough$|^It needs at least 2, or nobody gets to the door in time\.$/, all(s => ring(mat(s)).lasts < 2.05)],
  [/^While the button is down, the capacitor fills/, all(good)], [/^After that the only way out is through 10,000 ohms/, all(s => good(s) && mat(s).placed.some(p => p.part.kind === 'resistor' && p.part.ohms === 10_000))], [/^The big one is in\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'capacitor' && p.part.farads > 4e-4))], [/^Swap the 470 µF capacitor in for the one on the mat\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'capacitor'))], [/^Put the 470 µF capacitor in/, all(s => !mat(s).placed.some(p => p.part.kind === 'capacitor'))],
  // the stair light
  [/^Not the button\.$|^The push at A shot up when you pressed it\.$|^Not the chime\.$|^It rang for as long as anything was working it\.$/, all(s => s.notes.has('cliff'))], [/^Not the chip\.$|^It lets go when leg 6 gets to 4 V, and leg 6 never got there\.$|^The chip was waiting for 4, so it went on waiting\.$/, all(s => s.notes.has('stalled'))],
  [/^It never gets there$|^The capacitor filled as far as 3 V, and there it stopped\.$/, all(s => s.notes.has('stalled'))], [/^It stays on too long$|^On an imagined copy, the light was still on after a minute\.$/, all(s => is(s, 'porch-light') || stair(mat(s)).lasts > 59)], [/^On an imagined copy, the light was out again in (\d+\.\d) seconds, which is hardly enough to climb the stairs\.$/, ([, n], s) => { const { lasts } = stair(mat(s)); return Number(n) <= lasts * 1.03 && Number(n) > lasts * 0.95 - 0.1; }], [/^It goes out too soon$/, all(s => (is(s, 'porch-light') ? (() => { const e = evening(two(mat(s)), 0) ?? evening(two(mat(s)), 1); return !!e && e[1] - e[0] < 245; })() : stair(mat(s)).lasts < 5.2))],
  [/^On an imagined copy, the light stayed on for about (\d+) seconds\.$/, ([, n], s) => Math.abs(Number(n) - stair(mat(s)).lasts) < 0.6 + 0.03 * Number(n)], [/^The tired pack is in\.$/, all(s => { const p = pack(s); return p?.kind === 'pack' && p.volts === 4.4; })], [/^Swap the tired pack in for the one on the mat\.$/, all(s => { const p = pack(s); return p?.kind === 'pack' && p.volts !== 4.4; })],
  [/^The capacitor fills until leg 6 has what the chip was waiting for\.$|^Then the chip switches the light off, and leg 7 empties the capacitor, ready for the next time\.$/, all(s => good(s) && mat(s).placed.some(p => p.part.kind === 'chip') && joins(s, 'r1c1', 'r1c2') && joins(s, 'r1c2', 'r3c2'))], [/^It was still on from the last press, and a press while it's on doesn't start it over\.$/, past((_, s) => Math.abs(s.live.now.amps('bulb')) > 0.045 && at(s) > 0.05 && joins(s, 'r1c1', 'r1c2') && !joins(s, 'r3c1', 'r1c2'))],
  [/^(?:Waiting costs more than lighting: about|It takes about) ([\d.]+) mAh a day to wait, and ([\d.]+) to light\.$/, ([said, w, l], s) => { const t = two(mat(s)); return Math.abs(Number(w) - t.waits) < 0.6 + 0.04 * t.waits && Math.abs(Number(l) - t.burns) < 0.1 + 0.05 * t.burns && (!said!.startsWith('W') || t.waits > t.burns * 0.97); }], [/^In the trial it came on at|^A set of batteries lasts|^On an imagined copy, it |^On an imagined copy, |^Two evenings went by on an imagined copy, and |^So one set lasts [\d.]+ nights, and it needs 150\.$|^The timer won't settle$|^Something gives out$|^The batteries won't last the winter$|^The timer keeps restarting at/, all(s => is(s, 'porch-light'))], // checked with the rest of its card
  // the door alarm
  [/^An LED can take 30 mA, and it got more than that\.$/, all(s => !two(mat(s)).whole && mat(s).placed.some(p => p.part.kind === 'led'))], [/^A big one has a plus side, and at some point the push came from the other way\.$/, all(s => !two(mat(s)).whole && mat(s).placed.some(p => p.part.kind === 'capacitor'))], [/^At some point, too much was let through\.$/, all(s => !two(mat(s)).whole)], [/^Nothing here gives light yet$/, all(s => !mat(s).placed.some(p => p.part.kind === 'led' || p.part.kind === 'bulb'))],
  [/^Now see what it reads while it sounds\.$/, () => true], [/^It has forgotten(?:\. You called it\.)?$/, all(s => s.notes.has('forgot'))],
  [/^It went quiet by itself$/, all(s => s.notes.has('gave up'))], [/^The door is open now, so measure from A to the minus rail while it sounds\.$|^The door is open\.$/, all(s => isOpen(s))], [/^It's sounding, and the door is shut\.$/, all(s => !isOpen(s) && (loud(s) > 0.014 || (bad(s) && mat(s).placed.some(p => p.part.kind === 'sounder' && Math.abs(s.g.reading?.amps(p.part.id) ?? 0) > 0.014))))] /* wired some other way, either transistor may win as the power comes on, and two engines can pick different ones */, [/^Open the door, and measure from A/, all(s => !isOpen(s))], [/^Tap Door: shut\.$/, all(s => !isOpen(s) || s.g.gadget.id !== 'door-alarm')], [/^Tap Door: open\.$/, all(s => isOpen(s))], [/^It spends more on lighting than on waiting\.$/, all(s => { const t = two(mat(s)); return t.burns > t.waits * 0.97; })], [/^There's an? (.+) on the mat, and this needs a 100 \u00b5F one, or the two packs can't be compared\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'capacitor' && p.part.farads !== 1e-4))], [/^Every part here is fine\.$/, all(s => mat(s).placed.every(p => !p.part.fault))], [/^But while the alarm was sounding, A still had the battery's whole push\.$/, all(s => s.notes.has('never told'))],
  [/^A read (\d\.\d) V while it was sounding, just as it does when it's quiet\.$|^Whatever the alarm does, A never hears of it\.$/, past(([, v], s) => loud(s) > 0.014 && joins(s, 'r1c2', '+') && (!v || Math.abs(Number(v) - at(s)) < 0.1))], [/^A read (\d\.\d) V, with the alarm quiet\.$/, past(([, v], s) => loud(s) < 0.006 && Math.abs(Number(v) - at(s)) < 0.1)],
  [/^Lift off the wire that goes from A to the plus rail\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'wire' && [p.a, p.b].sort().join() === ['r1c2', '+'].sort().join()))], [/^Now join A to B with a wire\.$/, all(s => !joins(s, 'r1c2', 'r2c1'))], [/^When it sounds, B drops to almost nothing, and now A drops with it\.$|^That keeps transistor 2 open, whatever the door does\.$/, all(s => good(s) && joins(s, 'r1c2', 'r2c1'))], [/^Whichever transistor is on keeps the other one off\.$/, all(good)],
  [/^It's only quiet while you hold that\.$|^With the door open, it sounds again when you let go\.$/, all(s => isOpen(s) && !boxOff(s) && mat(s).fuse === 'ok' && WORKS['door-alarm']!(mat(s)))],
];
// ---- the porch light's card, against two days worked out here
/** When in the day something was. */
const whenIs = (t: number) => { const h = ((t % 86400) + 86400) % 86400; return t < 1200 || h < 1200 ? 'in the afternoon' : h < 4800 ? 'at dusk' : h < 40_800 ? 'in the night' : h < 48_000 ? 'at dawn' : 'in the daytime'; };
function porchCard(title: string, body: string, s: Seen): string | null {
  if (!/^(It |The batteries|There's a light|The timer|Something gives)/.test(title) || title === "It isn't working properly now") return null; // none of the others says anything about two days
  const b = mat(s), t = two(b), first = evening(t, 0), second = evening(t, 1), long = [first, second].map(e => (e ? (e[1] - e[0]) / 60 : NaN)), no = (is: boolean, why: string) => (is || close('porch-light', b) ? null : `"${title}" ${why}: ${JSON.stringify(t)} | ${body}`), num = (re: RegExp) => Number(re.exec(body)?.[1]);
  if (!t.whole && title !== 'Something gives out') return null; // something died before the end, on one engine a little before the other
  switch (title) {
    case "It doesn't come on yet": return no(!t.on.length, 'but it lights');
    case 'It comes on too early': return no(!!(first && skyAt(first[0]) > 98) || !!(second && skyAt(second[0]) > 98), 'but not so early') ?? (/already on/.test(body) ? no(first?.[0] === 0, 'not at the start') : no([first, second].some(e => e && Math.abs(skyAt(e[0]) / num(/at ([\d.]+) lux/) - 1) < 0.05), 'other lux'));
    case 'It comes on too late': return no([first, second].some(e => e && skyAt(e[0]) < 10.2 && Math.abs(skyAt(e[0]) - num(/at ([\d.]+) lux/)) < 0.8), 'but not so late');
    case 'It only comes on one evening': return no(!first !== !second || t.on.some(([, to]) => to === Infinity), 'but both');
    case 'It stays on too long': return no(long.some(m => (/for more than 60 minutes/.test(body) ? m > 60 : m > 5.9 && Math.abs(m / num(/for ([\d.]+) minutes/) - 1) < 0.04)), 'other minutes'); case 'It goes out too soon': return no(long.some(m => m < 4.1 && Math.abs(m - num(/for ([\d.]+) minutes/)) < 0.1 + 0.04 * m), 'other minutes');
    case 'It comes on at other times too': return no(t.on.length > 2, 'but no more'); case "The batteries won't last the winter": return no(t.nights < 153 && Math.abs(t.nights / num(/lasts ([\d.]+) nights/) - 1) < 0.03, 'other nights');
    case "There's a light on the porch": return no(porchWorks(t), "but it doesn't work") ?? no(Math.abs(t.nights / num(/\*\*(\d+)\*\*/) - 1) < 0.03 && Math.abs(long[0]! - num(/for ([\d.]+) minutes/)) < 0.25 && Math.abs(skyAt(first![0]) / num(/at ([\d.]+) lux/) - 1) < 0.06, 'other numbers');
    case 'It comes on at the wrong time': return no(!first && !second && t.on.some(([f]) => whenIs(f) === /came on (at dawn|in the daytime)/.exec(body)?.[1]), 'but not then');
    case 'The timer keeps restarting': return t.stopped === 'starts' && new RegExp(`restarting ${whenIs(t.at).replace('in the daytime', 'by day')}:`).test(body) ? null : `it says ${body.slice(0, 60)}, and ${JSON.stringify(t)}`; case 'It keeps coming on and going off': case "The timer won't settle": return t.stopped ? null : `"${title}", and ${JSON.stringify(t)}`;
    case 'Something gives out': return t.gone.some(kind => body.toLowerCase().includes(kind === 'pack' ? 'fuse' : kind)) ? null : `it says ${body.slice(0, 80)}, and what gave out was ${t.gone.join()}`;
    default: return null;
  }
}
/** The four bars, each against the same two days. */
function porchBars(s: Seen): string | null {
  const b = mat(s), bars = s.g.gadget.bars!(s.g); if (bars.some(x => x.quiet)) return null; // still being worked out
  const [dusk, minutes, dark, winter] = bars as [Bar, Bar, Bar, Bar], t = two(b), idle = b.fuse === 'popped' || !b.placed.some(p => p.part.kind === 'pack') || !b.placed.some(p => p.part.kind === 'led' || p.part.kind === 'bulb');
  if (idle) return bars.every(x => x.is === 'waiting') ? null : 'a bar judges with nothing to judge'; if (!t.whole || close('porch-light', b)) return null;
  const own = [evening(t, 0), evening(t, 1)], here = own.flatMap(e => (e ? [e] : [])), late = (e: [number, number]) => e[1] > Math.floor(e[0] / 86400) * 86400 + 40_800, long = here.map(e => (e[1] - e[0]) / 60), num = (x: Bar) => parseFloat(x.says), wrong = (x: Bar) => `the bar "${x.is}: ${x.says} | ${x.full}", and ${JSON.stringify(t)}`;
  const both = here.length === 2, others = t.on.filter(e => !here.includes(e)), so: [Bar, boolean, boolean][] = [ // whether it passes, and whether what it says is so
    [dusk, both && here.every(e => skyAt(e[0]) <= 100 && skyAt(e[0]) >= 10), / lux$/.test(dusk.says) ? here.some(e => Math.abs(skyAt(e[0]) - num(dusk)) < 0.06 + 0.06 * num(dusk)) : ({ never: !here.length, 'all day': own[0]?.[0] === 0, 'one evening': here.length === 1 } as Record<string, boolean>)[dusk.says] ?? false],
    [minutes, both && long.every(m => m >= 4 && m <= 6), minutes.is === 'waiting' ? !here.length : /^more than 60 min$/.test(minutes.says) ? long.some(m => m > 60) : / min$/.test(minutes.says) ? long.some(m => Math.abs(m - num(minutes)) < 0.1 + 0.05 * m) : minutes.says === 'stays on' && long.includes(Infinity)],
    [dark, both && t.on.length === 2 && !here.some(late), ({ yes: true, 'always on': t.on[0]?.[0] === 0 && t.on[0][1] === Infinity, 'dawn too': !!here.length && others.some(e => whenIs(e[0]) === 'at dawn'), dawn: !here.length && others.some(e => whenIs(e[0]) === 'at dawn'), 'daytime too': !!here.length && others.some(e => whenIs(e[0]) === 'in the daytime'), daytime: !here.length && others.some(e => whenIs(e[0]) === 'in the daytime'), twice: others.some(e => e[0] % 86400 < 40_800), 'stays on': here.some(late), 'one evening': here.length === 1 } as Record<string, boolean>)[dark.says] ?? false],
    [winter, t.nights >= 150, Math.abs(num(winter) - Math.min(9999, t.nights)) < 1 + 0.03 * t.nights || long.some(m => m > 60)],
  ];
  const bad = so.find(([x, passes, true_]) => (x.is === 'waiting' ? !!here.length : (x.is === 'pass') !== passes || !true_) || (/never went out|never off/.test(x.full) && !t.on.some(e => e[1] === Infinity)));
  return bad ? wrong(bad[0]) : null;
}
/** What it sees for itself as time goes by, to judge what's said of the past by. */
function note(s: Seen, clock: number) {
  const { notes } = s, id = s.g.gadget.id, volts = id === 'porch-light' ? 0 : at(s), quiet = boxOff(s) || mat(s).fuse === 'popped';
  if (id === 'night-light') { if (lux(s) >= 199 && volts < 0.55) notes.set('low', clock); if (lux(s) <= 5.1 && volts > 0.6) notes.set('high', clock); }
  if (id === 'doorbell') { if (volts > 3) notes.set('full', clock); else if (volts < 1.1 && !quiet && clock - (notes.get('full') ?? -Infinity) < 2.5) notes.set('cliff', clock); }
  if (id === 'stair-light' && volts > 2.85 && Math.abs(s.live.now.amps('bulb')) > 0.045 && mat(s).placed.some(p => p.part.kind === 'capacitor' && p.part.leak)) notes.set('stalled', clock);
  if (id === 'door-alarm') { // held: sounding with its door shut. cut: that was so until the very moment the power went. forgot: and then it stayed quiet
    if (quiet) { if (notes.delete('held')) notes.set('cut', clock); } else if (loud(s) > 0.014) { notes.delete('cut'); if (isOpen(s)) notes.delete('held'); else notes.set('held', clock); } else if (loud(s) < 0.006) { notes.delete('held'); if (!isOpen(s) && notes.delete('cut')) notes.set('forgot', clock); }
  }
  if (id === 'door-alarm') { if (quiet) notes.delete('sounding'); else if (isOpen(s) && loud(s) > 0.014) notes.set('sounding', clock); else if (!isOpen(s) && loud(s) < 0.006 && notes.delete('sounding')) notes.set('gave up', clock); if (loud(s) > 0.014 && volts > 5.4) notes.set('never told', clock); }
}
const unknown = new Set<string>();
const split = (text: string) => text.replaceAll('**', '').split(/(?<=[.?!])\s+(?=[A-Z"\d])/).filter(Boolean);
/** Every sentence on the card and in its hints. */
function card(s: Seen): string | null {
  const { g } = s, step = stepOf(g), title = read(step.title, g), body = read(step.body, g), hints = step.hints.map(h => read(h, g));
  for (const said of [title, ...split(body), ...hints.flatMap(split)]) {
    const claim = CLAIMS.flatMap(([re, fits]) => { const m = re.exec(said); return m ? [{ m, fits }] : []; })[0];
    if (claim) { const ok = claim.fits(claim.m, s); if (ok !== true) return `untrue on the card "${title}": ${said}`; } else if (!ALWAYS.some(re => re.test(said))) unknown.add(`${g.gadget.id}: ${said}`);
  }
  return g.gadget.id === 'porch-light' ? porchCard(title, body, s) ?? porchBars(s) : null;
}
const REMARKS: Sentence[] = [...CLAIMS.map(([re, fits]): Sentence => [new RegExp(re.source.replaceAll('$', '(?=\\s|$)')), fits]), ...ALWAYS.map((re): Sentence => [new RegExp(re.source.replaceAll('$', '(?=\\s|$)')), () => true])];

// ---- someone following the card
const tapOn = (red: string, black: string) => (b: Bench): Action => ({ type: 'measure', post: b.game.leads.red && !b.game.leads.black ? (b.game.leads.red === red ? black : b.game.leads.red) : red }), pick = (label: RegExp) => (b: Bench): Action | null => { const index = stepOf(b.game).choices?.findIndex(c => label.test(c.label)) ?? -1; return index < 0 ? null : { type: 'choose', index }; };
const lit = (level: number) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === 'sensor'); return p ? { type: 'sense', id: p.part.id, level } : null; }, button = (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === 'button')?.part; return p?.kind === 'button' ? { type: 'hold', id: p.id, down: !p.down } : null; }, works = (id: string) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.id === id || p.part.kind === id); return p ? { type: 'press', id: p.part.id } : null; };
const swap = (kind: Part['kind'], spare: string) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === kind); return p ? { type: 'swap', id: p.part.id, part: b.game.gadget.spares.find(x => x.id === spare)!.make() } : null; }, testOld = (id: string) => (b: Bench): Action | null => { const part = b.game.aside.find(p => p.id === id); return part ? { type: 'test', part } : b.game.board.placed.some(p => p.part.id === id) ? { type: 'lift', id } : null; }, lay = (spare: string, a: string, z: string) => (b: Bench): Action | null => (b.game.board.placed.some(p => [p.a, p.b].includes(a) && [p.a, p.b].includes(z)) ? null : { type: 'place', part: b.game.gadget.spares.find(x => x.id === spare)!.make(), a, b: z });
type Way = (b: Bench) => Move | null;
const again = (d: Dice, ...ways: Way[]) => d.pick(ways), WAYS: Record<string, Record<string, Way[]>> = {
  'night-light': { try: [lit(0.1)], middle: [tapOn('r3c1', '-'), tapOn('r3c1', '-'), lit(0.1), lit(700)], blame: [pick(/isn't opening/)], across: [tapOn('r2c2', '-'), tapOn('r2c2', '-'), lit(700), testOld('transistor')], mend: [swap('transistor', 'transistor')], works: [pick(/What if/)], early: [pick(/Carry on/)], guess: [pick(/night|same/)], swap: [pick(/Swap/)], answer: [pick(/Put/)] },
  doorbell: { try: [button], paper: [tapOn('r3c1', '-'), tapOn('r3c1', '-'), button, button], blame: [pick(/capacitor/)], test: [testOld('capacitor')], mend: [swap('capacitor', 'c220'), lay('c220', 'r3c1', '-'), lay('c47', 'r3c1', '-')], works: [pick(/What if/)], early: [pick(/Carry on/)], guess: [pick(/twice/)], swap: [swap('capacitor', 'c470'), button, button], answer: [pick(/Finish/)] },
  'stair-light': { try: [button], paper: [tapOn('r1c2', '-'), tapOn('r1c2', '-'), button], blame: [pick(/leaks/)], test: [testOld('capacitor')], mend: [swap('capacitor', 'c100'), lay('c100', 'r3c2', '-'), lay('c10', 'r3c2', '-')], works: [pick(/What if/), button, button, () => '60', () => '1'], early: [pick(/Carry on/)], guess: [pick(/long/)], tired: [swap('pack', 'tired'), button, button, () => '60', () => '1'], answer: [pick(/Finish/)] },
  'door-alarm': { try: [works('door')], measure: [works('door'), tapOn('r1c2', '-'), tapOn('r1c2', '-')], blame: [pick(/To B/)], mend: [b => (b.game.board.placed.some(p => p.part.id === 'wire-4') ? { type: 'lift', id: 'wire-4' } : null), lay('wire', 'r1c2', 'r2c1')], works: [pick(/What if/), works('door'), button, button], early: [pick(/Carry on/)], guess: [pick(/quiet/)], power: [works('door'), works('door'), button, works('pack'), works('pack')], answer: [pick(/Finish/)] },
};
/** Half the walks begin with the thing mended, or few would get as far as playing with one that works. */
const MENDING: Record<string, Way[]> = { 'night-light': [swap('transistor', 'transistor'), pick(/Carry on/)], doorbell: [swap('capacitor', 'c220'), pick(/Carry on/)], 'stair-light': [swap('capacitor', 'c100'), pick(/Carry on/)], 'door-alarm': [b => (b.game.board.placed.some(p => p.part.id === 'wire-4') ? { type: 'lift', id: 'wire-4' } : null), lay('wire', 'r1c2', 'r2c1'), pick(/Carry on/)] };
const follow = (b: Bench, d: Dice): Move | null => { const ways = WAYS[b.game.gadget.id]?.[stepOf(b.game).id]; return ways ? again(d, ...ways)(b) : null; };

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, FROM = Number(env.HUNT_FROM ?? 1), WALKS = Number(env.HUNT ?? 40), ONLY = env.HUNT_ON;
/** Where walks on the porch light begin: whole designs, or nothing would ever light. Half are the good one, and the rest are what someone could well build first. */
const good_ = circuits.porchLight, put = (id: string, a: string, b: string, from = good_) => from.map(p => (p.part.id === id ? { ...p, a, b } : p)), bare = porchLight.start, part = (more: object, a: string, b: string): Placed => ({ part: { id: `${a}${b}`, ...more } as Part, a, b });
const PORCHES: Placed[][] = [good_, put('top', 'r3c3', '-', put('sensor', 'r2c3', 'r3c3')), good_, [...bare, part({ name: '150 ohm resistor', kind: 'resistor', ohms: 150 }, '+', 'r0c4'), part({ name: 'LED', kind: 'led' }, 'r0c4', 'r1c4'), part({ name: 'Wire', kind: 'wire' }, 'r1c4', '-')],
  good_, [...good_.filter(p => !['led', 'for-led'].includes(p.part.id)), part({ name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }, '+', 'r0c4'), part({ name: 'Wire', kind: 'wire' }, 'r0c4', 'r1c4')], good_, circuits.nightLight, good_, circuits.nightLight.map(p => (p.part.id === 'top' ? { ...p, a: 'r3c1', b: '-' } : p.part.id === 'sensor' ? { ...p, a: '+', b: 'r0c1' } : p)), bare, put('led', 'r1c4', 'r0c4')];
const GROUNDS: [Gadget, number][] = [[nightLight, 1], [doorbell, 1], [stairLight, 1], [doorAlarm, 1], [porchLight, 0.4]]; // two days take a while to work out twice, so the last gets fewer
for (const [gadget, share] of GROUNDS) (ONLY && ONLY !== gadget.id ? test.skip : test)(`nothing the ${gadget.name} says is ever untrue`, () => {
  let said = 0, unsure = 0;
  const wrong: string[] = [], many = Math.ceil(WALKS * share);
  for (let seed = FROM; seed < FROM + many; seed++) { const w = walk({ gadget: gadget === porchLight ? { ...gadget, start: PORCHES[seed % PORCHES.length]! } : gadget, card, sentences: REMARKS, next: follow, first: seed % 2 ? MENDING[gadget.id] : [], note }, seed * 6271 + 29, gadget.id === 'porch-light' ? 14 : 30); said += w.said; unsure += +w.unsure; if (w.wrong) wrong.push(w.wrong); }
  if (env.HUNT) console.log(`${gadget.id}: ${many} walks, ${said} remarks, ${unsure} cut short, ${wrong.length} wrong`);
  expect(wrong.slice(0, 6).join('\n'), `${wrong.length} wrong`).toBe('');
}, 600_000);
test('every sentence on a card is known to the judge, and so is every fixed one, whether a walk got to it or not', () => {
  for (const [{ id, steps }] of GROUNDS) for (const { title, body, hints, choices = [] } of steps) for (const words of [title, body, ...hints, ...choices.map(c => c.reply ?? '')]) if (typeof words === 'string') for (const said of split(words)) if (![...CLAIMS.map(([re]) => re), ...ALWAYS].some(re => re.test(said))) unknown.add(`${id}: ${said}`);
  expect([...unknown]).toEqual([]);
});
