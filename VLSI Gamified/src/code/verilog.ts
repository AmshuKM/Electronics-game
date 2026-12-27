// A small Verilog: reads one module, and runs it a beat at a time. It knows nothing about lessons.

export interface Signal { name: string; wide: number; is: 'input' | 'output' | 'inside'; reg: boolean; many: number } // many: how many words, for an array
export interface Trouble { line: number; says: string }
export interface Module { signals: Signal[]; latches: { name: string; line: number }[]; run(steps: Step[], start?: { fill?: 0 | 1 }): Beat[] }
/** What goes in on one beat. A knock sets every register to 1s just before it. */
export interface Step { in: Record<string, number>; knock?: true }
export type Beat = Record<string, number | null>; // what every signal was, just before the beat that ended it. null: nothing drives it

type State = Map<string, (number | null)[]>;
type Value = (s: State) => number | null;
interface Expr { of: Value; wide: number }
interface Queue { put(name: string, at: number, change: (old: number | null) => number | null): void }
interface Act { run(s: State, later: Queue): void; surely: Set<string>; maybe: Set<string> }
class Wrong extends Error { constructor(readonly line: number, readonly says: string) { super(says); } }

const WIDEST = 16, WORDS = new Set(['module', 'endmodule', 'input', 'output', 'reg', 'wire', 'assign', 'always', 'posedge', 'negedge', 'begin', 'end', 'if', 'else', 'case', 'endcase', 'default', 'localparam', 'parameter', 'or']);
interface Token { text: string; line: number; kind: 'word' | 'name' | 'number' | 'mark' | 'end' }
function tokens(text: string): Token[] {
  const all: Token[] = [];
  text.split('\n').forEach((row, i) => {
    let rest = row.replace(/\/\/.*/, '');
    while ((rest = rest.trimStart())) {
      const m = /^(?:(\d*\s*'\s*[bdhBDH]\s*[0-9a-fA-F_]+|\d+)|([A-Za-z_]\w*)|(<=|>=|==|!=|&&|\|\||<<|>>|[-+&|^~!<>?:;,.()[\]{}=@*#]))/.exec(rest);
      if (!m) throw new Wrong(i + 1, `I can't read "${rest[0]}" here.`);
      all.push({ text: m[0], line: i + 1, kind: m[1] ? 'number' : m[2] ? (WORDS.has(m[2]) ? 'word' : 'name') : 'mark' });
      rest = rest.slice(m[0].length);
    }
  });
  return [...all, { text: 'the end', line: Math.max(1, text.split('\n').length), kind: 'end' }];
}
const mask = (wide: number) => 2 ** wide - 1, cut = (v: number | null, wide: number) => (v === null ? null : v & mask(wide));

/** Reads a module, or says what's wrong with the first thing that can't be read. */
export function compile(text: string): Module | Trouble {
  try { return build(tokens(text)); } catch (e) { if (e instanceof Wrong) return { line: e.line, says: e.says }; throw e; }
}
function build(all: Token[]): Module {
  let at = 0;
  const now = () => all[at]!, fail = (says: string, t = now()): never => { throw new Wrong(t.line, says); };
  const is = (text: string) => now().text === text && now().kind !== 'end', next = () => all[at++]!;
  const eat = (text: string) => (is(text) ? (at++, true) : false);
  /** A missing mark is noticed at the next word, but it's the line before that needs it. */
  const need = (text: string) => { if (!eat(text)) throw new Wrong(text === ';' && at ? all[at - 1]!.line : now().line, `I expected "${text}" ${now().kind === 'end' ? 'before the end' : `before "${now().text}"`}.`); };
  const name = () => (now().kind === 'name' ? next().text : fail(`I expected a name, and found "${now().text}".`));
  const signals = new Map<string, Signal>(), fixed = new Map<string, Expr>(), latches: Module['latches'] = [], clocked: Act[] = [], loose: Act[] = [];
  const find = (t: Token) => signals.get(t.text) ?? fail(`Nothing here is called "${t.text}".`, t);
  const fixedNumber = () => { const t = now(), v = expression().of(new Map()); return v ?? fail('This has to be a fixed number.', t); };
  function range(): number { // [3:0]
    if (!eat('[')) return 1;
    const high = fixedNumber(); need(':'); const low = fixedNumber(); need(']');
    const wide = high - low + 1;
    return wide >= 1 && wide <= WIDEST ? wide : fail(`I can only go up to ${WIDEST} bits.`);
  }

  // ---- expressions, from the loosest to the tightest
  const LEVELS: string[][] = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-']];
  const DOES: Record<string, (a: number, b: number) => number> = {
    '|': (a, b) => a | b, '^': (a, b) => a ^ b, '&': (a, b) => a & b, '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '<<': (a, b) => a << b, '>>': (a, b) => a >>> b, '+': (a, b) => a + b, '-': (a, b) => a - b,
  };
  function expression(): Expr {
    const test = level(0);
    if (!eat('?')) return test;
    const yes = expression(); need(':'); const no = expression();
    return { wide: Math.max(yes.wide, no.wide), of: s => (test.of(s) ? yes.of(s) : no.of(s)) };
  }
  function level(n: number): Expr {
    if (n === LEVELS.length) return tight();
    let left = level(n + 1);
    while (now().kind === 'mark' && LEVELS[n]!.includes(now().text)) {
      const op = next().text, a = left, b = level(n + 1), one = n < 2 || n === 5 || n === 6;
      if (op === '&&') left = { wide: 1, of: s => +!!(a.of(s) && b.of(s)) };
      else if (op === '||') left = { wide: 1, of: s => +!!(a.of(s) || b.of(s)) };
      else { const wide = one ? 1 : n > 7 ? WIDEST : Math.max(a.wide, b.wide) , does = DOES[op]!; left = { wide, of: s => { const x = a.of(s), y = b.of(s); return x === null || y === null ? null : cut(does(x, y), op === '<<' || n > 7 ? WIDEST : wide); } }; }
    }
    return left;
  }
  function tight(): Expr {
    const t = next();
    if (t.text === '(') { const e = expression(); need(')'); return e; }
    if (t.text === '!') { const e = tight(); return { wide: 1, of: s => { const v = e.of(s); return v === null ? null : +!v; } }; }
    if (t.text === '~') { const e = tight(); return { wide: e.wide, of: s => { const v = e.of(s); return v === null ? null : ~v & mask(e.wide); } }; }
    if (t.text === '|' || t.text === '&') { const e = tight(); return { wide: 1, of: s => { const v = e.of(s); return v === null ? null : t.text === '|' ? +(v !== 0) : +(v === mask(e.wide)); } }; }
    if (t.text === '-') { const e = tight(); return { wide: WIDEST, of: s => { const v = e.of(s); return v === null ? null : -v & mask(WIDEST); } }; }
    if (t.text === '{') { const parts = [expression()]; while (eat(',')) parts.push(expression()); need('}'); return { wide: parts.reduce((n, p) => n + p.wide, 0), of: s => parts.reduce<number | null>((v, p) => { const x = p.of(s); return v === null || x === null ? null : v * 2 ** p.wide + (x & mask(p.wide)); }, 0) }; }
    if (t.kind === 'number') {
      const [size, digits] = t.text.replace(/[\s_]/g, '').split("'");
      if (digits === undefined) return { wide: WIDEST, of: () => Number(size) & mask(WIDEST) };
      const base = { b: 2, d: 10, h: 16 }[digits[0]!.toLowerCase()]!, v = parseInt(digits.slice(1), base), wide = size ? Number(size) : WIDEST;
      if (Number.isNaN(v) || [...digits.slice(1)].some(d => parseInt(d, 16) >= base)) fail(`"${t.text}" isn't a number I know.`, t);
      if (wide < 1 || wide > WIDEST) fail(`I can only go up to ${WIDEST} bits.`, t);
      return { wide, of: () => v & mask(wide) };
    }
    if (t.kind !== 'name') return fail(`I expected a value, and found "${t.text}".`, t);
    if (fixed.has(t.text)) return fixed.get(t.text)!;
    const signal = find(t);
    if (!eat('[')) return signal.many > 1 ? fail(`"${t.text}" is a row of values. Say which one, as in ${t.text}[0].`, t) : { wide: signal.wide, of: s => s.get(signal.name)![0]! };
    const index = expression();
    if (signal.many > 1) { need(']'); return { wide: signal.wide, of: s => { const i = index.of(s); return i === null ? null : s.get(signal.name)![i] ?? null; } }; }
    if (eat(':')) { const low = fixedNumber(), high = index.of(new Map()) ?? 0; need(']'); return { wide: high - low + 1, of: s => { const v = s.get(signal.name)![0]!; return v === null ? null : (v >>> low) & mask(high - low + 1); } }; }
    need(']');
    return { wide: 1, of: s => { const v = s.get(signal.name)![0]!, i = index.of(s); return v === null || i === null ? null : (v >>> i) & 1; } };
  }

  // ---- statements
  const nothing: Act = { run() {}, surely: new Set(), maybe: new Set() };
  /** What's on the left of an assignment. */
  function target(byAssign: boolean) {
    const t = now(), signal = find((name(), t));
    if (signal.is === 'input') fail(`"${t.text}" is an input, so nothing in here can set it.`, t);
    if (byAssign === signal.reg) fail(byAssign ? `"${t.text}" is a reg, so it's set inside an always block, not with assign.` : `"${t.text}" has to be a reg before an always block can set it.`, t);
    if (!eat('[')) return { signal, whole: true, set: (s: State, q: Queue, v: number | null) => { q.put(signal.name, 0, () => cut(v, signal.wide)); } };
    const index = expression(); need(']');
    return { signal, whole: false, set: (s: State, q: Queue, v: number | null) => {
      const i = index.of(s);
      if (i === null) return;
      if (signal.many > 1) { if (i < signal.many) q.put(signal.name, i, () => cut(v, signal.wide)); } else if (i < signal.wide) q.put(signal.name, 0, old => (v === null || old === null ? null : (old & ~(1 << i)) | ((v & 1) << i)));
    } };
  }
  const soon = (s: State): Queue => ({ put(n, i, change) { const word = s.get(n)!; word[i] = change(word[i] ?? null); } });
  function statement(): Act {
    if (eat(';')) return nothing;
    if (eat('begin')) {
      const acts: Act[] = [];
      while (!is('end')) { if (now().kind === 'end' || is('endmodule')) fail('A "begin" has no "end".'); acts.push(statement()); }
      next();
      return { run: (s, q) => { for (const a of acts) a.run(s, q); }, surely: new Set(acts.flatMap(a => [...a.surely])), maybe: new Set(acts.flatMap(a => [...a.maybe])) };
    }
    if (eat('if')) {
      need('('); const test = expression(); need(')');
      const yes = statement(), no = eat('else') ? statement() : nothing;
      return { run: (s, q) => (test.of(s) ? yes : no).run(s, q), surely: new Set([...yes.surely].filter(n => no.surely.has(n))), maybe: new Set([...yes.maybe, ...no.maybe]) };
    }
    if (eat('case')) {
      need('('); const on = expression(); need(')');
      const arms: { match: Expr[]; act: Act }[] = [], seen = new Set<number>(); let other: Act | null = null;
      while (!eat('endcase')) {
        if (now().kind === 'end') fail('A "case" has no "endcase".');
        if (eat('default')) { eat(':'); other = statement(); continue; }
        const match = [expression()]; while (eat(',')) match.push(expression());
        need(':');
        for (const m of match) { try { const v = m.of(new Map()); if (v !== null) seen.add(v); } catch { /* it isn't a fixed number, so it can't be counted on */ } }
        arms.push({ match, act: statement() });
      }
      const all = other ? [...arms.map(a => a.act), other] : arms.map(a => a.act), full = !!other || seen.size >= 2 ** on.wide;
      return { run: (s, q) => { const v = on.of(s); (arms.find(a => v !== null && a.match.some(m => m.of(s) === v))?.act ?? other ?? nothing).run(s, q); }, surely: new Set(full && all.length ? [...all[0]!.surely].filter(n => all.every(a => a.surely.has(n))) : []), maybe: new Set(all.flatMap(a => [...a.maybe])) };
    }
    const to = target(false), wait = eat('<=');
    if (!wait) { if (!eat('=')) fail(`I expected "=" or "<=", and found "${now().text}".`); }
    const from = expression(); need(';');
    return { run: (s, q) => to.set(s, wait ? q : soon(s), from.of(s)), surely: new Set(to.whole ? [to.signal.name] : []), maybe: new Set([to.signal.name]) };
  }

  // ---- the module
  const declare = (n: string, wide: number, kind: Signal['is'], reg: boolean, many = 1) => { if (signals.has(n) || fixed.has(n)) fail(`There are two things called "${n}".`, all[at - 1]!); signals.set(n, { name: n, wide, is: kind, reg, many }); };
  need('module'); name();
  if (eat('(') && !eat(')')) {
    let kind: 'input' | 'output' | null = null, reg = false, wide = 1;
    do {
      if (is('input') || is('output')) { kind = next().text as 'input' | 'output'; reg = eat('reg'); eat('wire'); wide = range(); }
      if (!kind) fail('Say whether each of these is an input or an output.');
      declare(name(), wide, kind!, reg);
    } while (eat(','));
    need(')');
  }
  need(';');
  while (!eat('endmodule')) {
    const t = now();
    if (eat('reg') || eat('wire')) {
      const reg = t.text === 'reg', wide = range();
      do {
        const n = name();
        let many = 1;
        if (reg && eat('[')) { const low = fixedNumber(); need(':'); many = Math.abs(fixedNumber() - low) + 1; need(']'); if (many < 2 || many > 64) fail('A row can hold from 2 to 64 values.', t); }
        declare(n, wide, 'inside', reg, many);
        if (!reg && eat('=')) { const from = expression(); loose.push({ run: s => soon(s).put(n, 0, () => cut(from.of(s), wide)), surely: new Set([n]), maybe: new Set([n]) }); }
      } while (eat(','));
      need(';');
    } else if (eat('localparam') || eat('parameter')) {
      const wide = range();
      do { const n = name(); need('='); const from = expression(), v = from.of(new Map()); fixed.set(n, { wide: wide > 1 ? wide : from.wide, of: () => v }); } while (eat(','));
      need(';');
    } else if (eat('assign')) {
      const to = target(true); need('='); const from = expression(); need(';');
      loose.push({ run: s => to.set(s, soon(s), from.of(s)), surely: new Set([to.signal.name]), maybe: new Set([to.signal.name]) });
    } else if (eat('always')) {
      need('@');
      let edge = false;
      if (!eat('*')) { need('('); if (!eat('*')) do { edge = eat('posedge') || edge; if (is('negedge')) fail('Only "posedge" works here.'); find((name(), all[at - 1]!)); } while (eat(',') || eat('or')); need(')'); }
      const act = statement();
      (edge ? clocked : loose).push(act);
      if (!edge) for (const n of act.maybe) if (!act.surely.has(n)) latches.push({ name: n, line: t.line });
    } else fail(t.kind === 'end' ? 'The module has no "endmodule".' : `I didn't expect "${t.text}" here.`);
  }

  /** Lets everything that doesn't wait for a beat come to rest. */
  function settle(s: State) {
    for (let n = 0; n < 60; n++) {
      const was = JSON.stringify([...s]);
      for (const a of loose) a.run(s, soon(s));
      if (JSON.stringify([...s]) === was) return;
    }
  }
  return {
    signals: [...signals.values()], latches,
    run(steps, { fill = 0 } = {}) {
      const driven = new Set(loose.flatMap(a => [...a.maybe])), fresh = (g: Signal) => (g.reg ? (fill ? mask(g.wide) : 0) : null), s: State = new Map([...signals.values()].map(g => [g.name, Array.from({ length: g.many }, () => (driven.has(g.name) && g.reg ? 0 : fresh(g)))]));
      return steps.map(step => {
        for (const g of signals.values()) if (g.is === 'input') s.set(g.name, [cut(step.in[g.name] ?? 0, g.wide)]);
        if (step.knock) for (const g of signals.values()) if (g.reg && !driven.has(g.name)) s.set(g.name, s.get(g.name)!.map(() => mask(g.wide)));
        settle(s);
        const seen: Beat = Object.fromEntries([...signals.values()].filter(g => g.many === 1).map(g => [g.name, s.get(g.name)![0]!]));
        const later: [string, number, (old: number | null) => number | null][] = [];
        for (const a of clocked) a.run(s, { put: (n, i, change) => { later.push([n, i, change]); } });
        for (const [n, i, change] of later) soon(s).put(n, i, change);
        return seen;
      });
    },
  };
}
export const isTrouble = (m: Module | Trouble): m is Trouble => 'says' in m;
