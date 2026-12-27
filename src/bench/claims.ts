// What a truth hunt's judge knows of any repair on a mat with rails: a mat of its own to try things on, what's there to be seen, and what has to be so for the words that every repair shares.
// It takes nothing from the gadgets. Only tests use this.
import { read, stepOf, type Action, type Gadget } from '../game/game';
import { fail, type Board, type Part, type Placed } from '../mat/board';
import { circuitOf } from '../mat/rails';
import { createLive } from '../sim/live';
import { ALWAYS } from './always';
import type { Bench } from './bench';
import { round, legs, path, plainWire, shut, type Move, type Seen, type Sentence } from './judge';


// ---- a mat of our own
const without = (board: Board): Board => ({ ...board, placed: board.placed.map(p => (p.part.kind === 'button' ? { ...p, part: { ...p.part, down: false } } : p.part.kind === 'pack' ? { ...p, part: { id: p.part.id, name: p.part.name, kind: 'pack', volts: p.part.volts } } : p.part.kind === 'door' ? { ...p, part: { ...p.part, open: false } } : p)) }); // nobody pressing, the box on, the door shut
export function own(from: Board, slow = false, patience = 800) { // patience: how many flips of a chip it sits through
  let board = without(from), high = 0;
  const live = createLive(circuitOf(board), { finer: slow ? 1 : 2 }), gone: string[] = [], why: string[] = [], started: number[] = [];
  const to = (kind: Part['kind'], more: object) => { board = { ...board, placed: board.placed.map(p => (p.part.kind === kind ? { ...p, part: { ...p.part, ...more } as Part } : p)) }; live.change(circuitOf(board)); };
  return {
    live, gone, why, started, to, get high() { return high; }, get tired() { return high >= patience; }, get board() { return board; }, turns: () => Math.max(0, ...board.placed.filter(p => p.part.kind === 'motor').map(p => Math.abs(live.now.speed(p.part.id)))), has: (...kinds: Part['kind'][]) => board.placed.some(p => kinds.includes(p.part.kind)),
    most: (...kinds: Part['kind'][]) => Math.max(0, ...board.placed.filter(p => kinds.includes(p.part.kind)).map(p => Math.abs(live.now.amps(p.part.id)))),
    /** A chip that flips all the time is given up on, since two days of it would take for ever. No time passes from then on, so whoever waits for something has to ask tired as well. */
    run(t: number, each?: (h: number) => void) { for (let left = t, busy = high > 0; left > 1e-9 && !this.tired;) { const now = Math.min(left, busy ? 0.5 : left), was = high; left -= this.some(now, each); busy = high > was + 3; } },
    some(t: number, each?: (h: number) => void) { const from = live.seconds; let steps = 0; for (const h of live.go(t, each, () => ++steps > 5000)) { if (h.what === 'high') high++; else if (h.what === 'started') started.push(h.at); else if (['blew', 'burst', 'overvolts', 'overheated'].includes(h.what)) { gone.push(h.id); why.push(h.what); board = fail(board, h.id, h.what as 'blew'); } } return live.failed ? t : Math.max(live.seconds - from, t * 1e-9); },
    press(t = 0.1, each?: (h: number) => void) { this.to('button', { down: true }); this.run(t, each); this.to('button', { down: false }); },
  };
}
const known = new Map<string, unknown>();
export const once = <T>(what: string, board: Board, work: () => T): T => { const key = what + JSON.stringify(without(board)); if (!known.has(key)) known.set(key, work()); return known.get(key) as T; };

// ---- what's on the mat, from the picture
export const same = (p: Placed, s: Placed) => p.part.kind === s.part.kind && (p.part.kind === 'transistor' ? p.a === s.a && legs(p).slice().sort().join() === legs(s).slice().sort().join() : [p.a, p.b].sort().join() === [s.a, s.b].sort().join());
export const mat = (s: Seen) => s.g.board, start = (s: Seen) => s.g.gadget.start, is = (s: Seen, id: string) => s.g.gadget.id === id, name = (part: Part) => part.name.toLowerCase().replace(/^led/, 'led');
export const off = (s: Seen) => start(s).filter(x => !mat(s).placed.some(p => same(p, x))), pack = (s: Seen) => mat(s).placed.find(p => p.part.kind === 'pack')?.part, boxOff = (s: Seen) => { const p = pack(s); return p?.kind === 'pack' && !!p.off; };
export const lux = (s: Seen) => mat(s).placed.flatMap(p => (p.part.kind === 'sensor' ? [p.part.level] : []))[0] ?? NaN, isOpen = (s: Seen) => mat(s).placed.some(p => p.part.kind === 'door' && p.part.open);
export const loud = (s: Seen) => Math.max(0, ...mat(s).placed.filter(p => p.part.kind === 'sounder').map(p => Math.abs(s.live.now.amps(p.part.id))));
export const olds = (s: Seen) => (is(s, 'fridge-alarm') ? ['back'] : start(s).filter(p => p.part.fault || (p.part.kind === 'capacitor' && (p.part.leak || p.part.holds))).map(p => p.part.id)), old = (s: Seen) => olds(s)[0]!, onMat = (s: Seen, id: string) => mat(s).placed.some(p => p.part.id === id);
export const joins = (s: Seen, a: string, b: string) => path(mat(s), a, b, plainWire);
export const heard = new WeakSet<object>();
/** Only for what's said in the past tense, or in general. It has to be so when it's first said, and after that it stays true. Anything in the present tense is judged again as time goes by, since it's still on show. */
export const past = (fits: Sentence[1]): Sentence[1] => (m, s) => { if (s.action && heard.has(s.action)) return true; const ok = fits(m, s); if (ok === true && s.action) heard.add(s.action); return ok; };
export const all = (work: (s: Seen) => boolean) => (_: RegExpMatchArray, s: Seen) => work(s);

/** Whether these words point at one part and no other: by name if there's nothing like it on the mat, or else by the posts it goes between. */
export function pointed(words: string, s: Seen): boolean {
  const [, what, from, to] = /^(.+?) from (.+) to (.+)$/.exec(words) ?? [, words], alike = mat(s).placed.filter(p => name(p.part) === what!.toLowerCase());
  const at = (spot: string) => (spot === 'the plus rail' ? '+' : spot === 'the minus rail' ? '-' : Object.entries(s.g.gadget.labels).find(([, l]) => l === spot)?.[0] ?? spot.replace(/^row (\d), column (\d)$/, (_, r, c) => `r${r - 1}c${c - 1}`));
  return from ? alike.filter(p => p.a === at(from) && p.b === at(to!)).length === 1 : alike.length === 1;
}
/** What each dead transistor on the mat died of, as this judge saw it. */
export const fell = (s: Seen) => mat(s).placed.filter(p => p.part.kind === 'transistor' && p.part.fault === 'bridged' && p.part.name.startsWith('Dead')).map(p => s.causes.get(p.part.id));

/** What a card or a hint claims about any repair's mat. */
export const GENERAL: Sentence[] = [
  // what comes first
  [/^The fuse has popped$|^Tap Press the fuse\.$|^Nothing can work until (?:the fuse is pressed|you press it)\.$/, all(s => mat(s).fuse === 'popped')], [/^It would only pop again as things are\.$|^The battery's push goes straight through .+ and .+, with nothing to slow it down\.$/, all(s => mat(s).fuse === 'popped' && round(mat(s)))], [/^Turn the diode round, then press the fuse\.$/, all(s => mat(s).fuse === 'popped' && round(mat(s)) && mat(s).placed.some(p => p.part.kind === 'diode' && !round(mat(s), p.part.id)))], [/^The (?:extra )?(.+?) lets the battery's push straight round\.$/, (_, s) => mat(s).fuse === 'popped' && path(mat(s), '+', '-', p => p.kind !== 'pack' && (plainWire(p) || p.fault === 'bridged' || (['door', 'button', 'switch'].includes(p.kind) && shut(p)) || (p.kind === 'trimmer' && p.ohms < 1)))],
  [/^Something lets the battery's push straight round\.$/, all(s => mat(s).fuse === 'popped')], [/^The battery box is switched off$|^Nothing will happen until it's switched back on\.$|^The battery is off\.$/, all(s => boxOff(s))], [/^Tap Battery: off\.$/, all(s => boxOff(s))], [/^Tap Battery: on\.$/, all(s => !boxOff(s))],
  [/^An LED has died$|^More than 30 mA went through it, which is more than it can take\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'led' && !!p.part.fault))], [/^Tap a new one in the tray, then tap the dead one\.$/, all(s => mat(s).placed.some(p => p.part.name.startsWith('Dead')))], [/^The capacitor has burst$|^It was in backwards, so it warmed up until it burst\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'capacitor' && p.part.fault === 'open' && p.part.name.startsWith('Burst')))], [/^The transistor has died, stuck on$/, all(s => fell(s).length > 0)], [/^A motor's current was cut off with nowhere to go, and the push across this shot past 45 V\.$/, all(s => fell(s).some(why => why === 'overvolts'))],
  // what's different
  [/^Something has changed$/, all(s => off(s).length > 0 || mat(s).placed.length !== start(s).length || mat(s).placed.some(p => { const x = start(s).find(x => same(p, x)); return !x || x.part.name !== p.part.name || x.a !== p.a || x.b !== p.b; }))],
  [/^(One of the wires|The .+|Transistor \d) is off the mat\.$/, ([, what], s) => off(s).some(p => !onMat(s, p.part.id) && (what === 'One of the wires' ? p.part.kind === 'wire' : [`the ${name(p.part)}`, name(p.part)].includes(what!.toLowerCase())))], [/^(One of the wires|The .+|Transistor \d) isn't where it was\.$/, (_, s) => off(s).some(p => onMat(s, p.part.id))],
  [/^(\d+) parts (?:are off the mat|aren't where they were)\.$/, ([, n], s) => off(s).length >= Number(n)], [/^There's an? (.+) where the (.+) was\.$/, ([, now, was], s) => mat(s).placed.some(p => name(p.part) === now!.toLowerCase() && start(s).some(x => same(p, x) && name(x.part) === was!.toLowerCase()))],
  [/^(?:The |)(.+) lies the other way round from how you found it\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase().replace(/^the /, '') && start(s).some(x => same(p, x) && (x.a !== p.a || x.b !== p.b)))], [/^There's an extra (.+?) on the mat(?:, across .+)?\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase() && !start(s).some(x => same(p, x)))],
  [/^(?:If it isn't in your hand, t|T)ap Old (.+) in the tray(?:, then tap the .+)?\.$/, ([, what], s) => s.g.aside.some(p => name(p) === what!.toLowerCase())], [/^The tray has what came off\.$/, all(s => off(s).some(p => s.g.aside.some(q => q.id === p.part.id)))], [/^Tap the extra (.+), then Lift off\.$/, ([, what], s) => mat(s).placed.some(p => name(p.part) === what!.toLowerCase() && !start(s).some(x => same(p, x)))], [/^It's a different size\.$/, all(s => mat(s).placed.some(p => start(s).some(x => same(p, x) && x.part.name !== p.part.name)))],
  [/^(?:The .+|Transistor \d) is off the mat, and it won't work again\.$|^Swap it for a new one like that, or press Reset\.$/, all(s => s.g.aside.some(p => !!p.fault && /^(?:Burst|Dead|Blown)/.test(p.name)))], [/^Tap [\d,]+ (?:\u00b5F|ohms), then tap the (.+)\.$/, ([, what], s) => pointed(what!, s) || mat(s).placed.some(p => (what === 'capacitor on the mat' && p.part.kind === 'capacitor') || (what === 'old one' && olds(s).includes(p.part.id)))], [/^Look for what has moved\.$/, all(s => off(s).length > 0)], [/^Tap New transistor, then tap the transistor\.$/, all(s => mat(s).placed.some(p => p.part.kind === 'transistor'))],
  // fitting a new one
  [/^It's in your hand, or in the tray\.$|^If it isn't in your hand, tap it in the tray\.$|^It's the tile that says Old\.$/, all(s => s.g.aside.some(p => olds(s).includes(p.id)))],
  [/^Swap it for a new one from the tray\.$|^Tap (?:New )?[^.]+, then tap the old one\.$/, all(s => onMat(s, old(s)) || mat(s).placed.some(p => !!p.part.fault))], [/^Take a new one from the tray, and put it where the old one was\.$/, all(s => olds(s).some(id => !onMat(s, id)))], [/^The (?:capacitor|transistor|diode) is the other way round$|^The old one lay the other way\.$/, all(s => start(s).some(x => olds(s).includes(x.part.id) && mat(s).placed.some(p => same(p, x) && (p.a !== x.a || p.b !== x.b))))],
];

// ---- reading a card
const split = (text: string) => text.replaceAll('**', '').split(/(?<=[.?!])\s+(?=[A-Z"\d])/).filter(Boolean);
/** Checks every sentence on a card, in its hints and in the notebook, against these claims. Sentences that nobody checks end up in unknown. */
export function reader(claims: Sentence[], unknown = new Set<string>()) {
  const judge = (said: string, s: Seen, where: string): string | null => {
    const claim = claims.flatMap(([re, fits]) => { const m = re.exec(said); return m ? [{ m, fits }] : []; })[0];
    if (claim) { const ok = claim.fits(claim.m, s); if (ok !== true) return `untrue ${where}: ${said}`; } else if (!ALWAYS.some(re => re.test(said))) unknown.add(`${s.g.gadget.id}: ${said}`);
    return null;
  };
  const end = (re: RegExp) => new RegExp(re.source.replaceAll('$', '(?=\\s|$)'));
  return {
    unknown,
    /** What can be said of a tap or a test, on top of what's on the card. */
    remarks: [...claims.map(([re, fits]): Sentence => [end(re), fits]), ...ALWAYS.map((re): Sentence => [end(re), () => true])],
    card(s: Seen): string | null {
      const { g } = s, step = stepOf(g), title = read(step.title, g), all = [title, ...split(read(step.body, g)), ...step.hints.flatMap(h => split(read(h, g))), ...(g.gadget.notebook?.(g) ?? []).flatMap(split)];
      for (const said of all) { const wrong = judge(said, s, `on the card "${title}"`); if (wrong) return wrong; }
      return null;
    },
    /** Every sentence that never changes, whether a walk gets to it or not. */
    fixed(gadgets: Gadget[]) { for (const { id, steps } of gadgets) for (const { title, body, hints, choices = [] } of steps) for (const words of [title, body, ...hints, ...choices.map(c => c.reply ?? '')]) if (typeof words === 'string') for (const said of split(words)) if (![...claims.map(([re]) => re), ...ALWAYS].some(re => re.test(said))) unknown.add(`${id}: ${said}`); },
  };
}

// ---- someone following a card
export const tapOn = (red: string, black: string) => (b: Bench): Action => ({ type: 'measure', post: b.game.leads.red && !b.game.leads.black ? (b.game.leads.red === red ? black : b.game.leads.red) : red }), pick = (label: RegExp) => (b: Bench): Action | null => { const index = stepOf(b.game).choices?.findIndex(c => label.test(c.label)) ?? -1; return index < 0 ? null : { type: 'choose', index }; };
export const lit = (level: number) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === 'sensor'); return p ? { type: 'sense', id: p.part.id, level } : null; }, button = (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === 'button')?.part; return p?.kind === 'button' ? { type: 'hold', id: p.id, down: !p.down } : null; }, works = (id: string) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.id === id || p.part.kind === id); return p ? { type: 'press', id: p.part.id } : null; };
export const swap = (kind: Part['kind'], spare: string) => (b: Bench): Action | null => { const p = b.game.board.placed.find(p => p.part.kind === kind); return p ? { type: 'swap', id: p.part.id, part: b.game.gadget.spares.find(x => x.id === spare)!.make() } : null; }, testOld = (id: string) => (b: Bench): Action | null => { const part = b.game.aside.find(p => p.id === id); return part ? { type: 'test', part } : b.game.board.placed.some(p => p.part.id === id) ? { type: 'lift', id } : null; }, lay = (spare: string, a: string, z: string) => (b: Bench): Action | null => (b.game.board.placed.some(p => [p.a, p.b].includes(a) && [p.a, p.b].includes(z)) ? null : { type: 'place', part: b.game.gadget.spares.find(x => x.id === spare)!.make(), a, b: z });
export type Way = (b: Bench) => Move | null;
