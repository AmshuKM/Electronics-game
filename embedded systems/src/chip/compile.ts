// Reads a program written in C, and turns it into simple instructions for the chip. If it can't, it says why in plain words.

export interface Mistake { line: number; says: string }
export type Type = 'int' | 'bool';
export type Sum = '+' | '-' | '*' | '/' | '%' | '<<' | '>>' | '&' | '|' | '^' | '<' | '>' | '<=' | '>=' | '==' | '!=';
/** The chip works things out on a stack: values go on top, and each instruction uses what's there. */
export type Op =
  | { op: 'line'; n: number } // a new line of the program starts here
  | { op: 'push'; v: number } | { op: 'pop' | 'dup' | 'bool' | 'not' | 'flip' | 'minus' | 'return' }
  | { op: 'get' | 'set'; at: number; global: boolean }
  | { op: 'sum'; does: Sum }
  | { op: 'jump' | 'unless'; to: number }
  | { op: 'call'; fn: number } | { op: 'pico'; does: Pico };
/** A variable, and the stretch of instructions where it can be seen. */
export interface Name { name: string; type: Type; fixed: boolean; at: number; global: boolean; from: number; to: number }
export interface Fn { name: string; start: number; takes: Type[]; gives: Type | 'void'; slots: number; names: Name[] }
export interface Program { code: Op[]; start: number; globals: Name[]; functions: Fn[]; notes: Mistake[] }

/** What each of the Pico's own functions wants in its brackets. */
const PICO = {
  gpio_init: ['a pin'], gpio_set_dir: ['a pin', 'GPIO_OUT or GPIO_IN'], gpio_put: ['a pin', 'a value'], gpio_get: ['a pin'],
  gpio_pull_up: ['a pin'], gpio_pull_down: ['a pin'], sleep_ms: ['a number of milliseconds'], sleep_us: ['a number of microseconds'],
} as const;
export type Pico = keyof typeof PICO;
const isPico = (name: string): name is Pico => Object.hasOwn(PICO, name);

const WORDS = ['int', 'bool', 'void', 'const', 'if', 'else', 'while', 'for', 'break', 'continue', 'return', 'true', 'false'];
const VALUES: Record<string, number> = { true: 1, false: 0, GPIO_OUT: 1, GPIO_IN: 0 };
const INT = 'Use int instead.', NOTHING = '';
const LATER: Record<string, string> = {
  switch: 'Use if and else instead.', case: 'Use if and else instead.', default: 'Use if and else instead.', do: 'Use while instead.', goto: 'Use a loop instead.',
  float: 'Use int instead, for whole numbers.', double: 'Use int instead, for whole numbers.', char: INT, long: INT, short: INT, unsigned: INT, signed: INT, uint: INT,
  uint8_t: INT, uint16_t: INT, uint32_t: INT, uint64_t: INT, int8_t: INT, int16_t: INT, int32_t: INT, int64_t: INT, size_t: INT,
  struct: NOTHING, enum: NOTHING, union: NOTHING, typedef: NOTHING, static: NOTHING, extern: NOTHING, volatile: NOTHING, sizeof: NOTHING, inline: NOTHING,
  printf: 'Watch the memory boxes instead.',
};
const LEFT_IN_MEMORY = 537001712; // what a variable holds before anything is put in it: whatever was there last

class Stop extends Error { constructor(readonly mistake: Mistake) { super(mistake.says); } }
const stop = (line: number, says: string): never => { throw new Stop({ line, says }); };

export function compile(source: string): { program: Program } | { mistake: Mistake } {
  try {
    return { program: parse(read(source)) };
  } catch (e) {
    if (e instanceof Stop) return { mistake: e.mistake };
    if (e instanceof RangeError) return { mistake: { line: 1, says: 'There are too many brackets inside brackets in this program.' } };
    throw e;
  }
}

// ---- from text to words and signs

interface Token { kind: 'name' | 'number' | 'sign' | 'end'; text: string; line: number; value: number }
interface Words { tokens: Token[]; hasPico: boolean; defined: string[] }

const PIECE = /[ \t\r\f\v]+|\n|\/\/[^\n]*|\/\*[^]*?\*\/|#[^\n]*|[A-Za-z_]\w*|\d[\w.]*|<<=|>>=|\+\+|--|&&|\|\||<<|>>|[-+*/%&|^<>=!]=|[-+*/%&|^<>=!~?:;,(){}[\].]/y;

function read(source: string): Words {
  const tokens: Token[] = [], defines = new Map<string, Token[]>();
  let line = 1, hasPico = false;

  /** Cuts one stretch of text into tokens. `into` is the program, or what a #define stands for. */
  function cut(text: string, into: Token[]) {
    PIECE.lastIndex = 0;
    while (PIECE.lastIndex < text.length) {
      const at = PIECE.lastIndex, piece = PIECE.exec(text)?.[0];
      if (piece === undefined) {
        if (text.startsWith('/*', at)) stop(line, 'This /* comment never ends. It needs a */ to close it.');
        const c = String.fromCodePoint(text.codePointAt(at)!);
        stop(line, c === '"' || c === "'" ? "This chip hasn't learned about text yet, so it can't use quotes." : `C doesn't use this character: ${c}`);
        return;
      }
      if (piece[0] === '#') {
        const next = PIECE.lastIndex;
        directive(piece);
        PIECE.lastIndex = next;
      } else if (/^\d/.test(piece)) into.push({ kind: 'number', text: piece, line, value: number(piece) });
      else if (/^[A-Za-z_]/.test(piece)) name(piece, into, []);
      else if (/^\S/.test(piece) && !/^\/[/*]/.test(piece)) into.push({ kind: 'sign', text: piece, line, value: 0 });
      line += piece.split('\n').length - 1;
    }
  }

  function name(text: string, into: Token[], inside: string[]) {
    const stands = inside.includes(text) ? undefined : defines.get(text);
    if (stands) {
      for (const t of stands) if (t.kind === 'name') name(t.text, into, [...inside, text]); else into.push({ ...t, line });
      return;
    }
    if (Object.hasOwn(LATER, text)) stop(line, `${text} is real C, but this chip hasn't learned it yet. ${LATER[text]}`.trim());
    into.push({ kind: 'name', text, line, value: 0 });
  }

  function number(text: string): number {
    const plain = text.replace(/[uUlL]+$/, '');
    if (plain.includes('.')) stop(line, `This chip only does whole numbers, so it can't use ${text}.`);
    const value = /^0[0-7]+$/.test(plain) ? parseInt(plain, 8) : /^(0[xX][\da-fA-F]+|0[bB][01]+|0|[1-9]\d*)$/.test(plain) ? Number(plain) : NaN;
    if (Number.isNaN(value)) stop(line, `${text} isn't a number the chip can read.`);
    if (value > 0xffffffff) stop(line, `${text} is too big. The most an int can hold is 2147483647.`);
    return value | 0;
  }

  function directive(text: string) {
    const [, word = '', rest = ''] = /^#\s*(\w*)\s*(.*?)\s*(?:\/[/*].*)?$/.exec(text.trimEnd()) ?? [];
    if (word === 'include') {
      if (/^"pico\/stdlib\.h"$/.test(rest)) hasPico = true;
      else if (!/^<std(io|int|bool|lib)\.h>$/.test(rest)) stop(line, 'The only thing to #include here is "pico/stdlib.h".');
      return;
    }
    if (word !== 'define') stop(line, `This chip only knows #include and #define, not ${text.split(/\s/)[0]}.`);
    const [, called = '', stands = ''] = /^([A-Za-z_]\w*)(.*)$/.exec(rest) ?? [];
    if (!called) stop(line, 'A #define needs a name, then a value.');
    if (/^\(/.test(stands)) stop(line, "This chip hasn't learned a #define with brackets yet. Write a function instead.");
    if (/^\s*=[^=]|;\s*$/.test(stands)) stop(line, 'A #define is just a name and a value, with no = or ; in it.');
    const body: Token[] = [];
    defines.delete(called);
    cut(stands, body);
    defines.set(called, body);
  }

  cut(source, tokens);
  tokens.push({ kind: 'end', text: 'the end', line, value: 0 });
  return { tokens, hasPico, defined: [...defines.keys()] };
}

// ---- from words and signs to instructions

/** What a piece of a sum turned out to be. */
interface Got { type: Type | 'void'; variable?: Name; does?: boolean; puts?: boolean; from?: string }

const LEVELS: Sum[][] = [['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const CHANGES = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];

function parse({ tokens, hasPico, defined }: Words): Program {
  let code: Op[] = [], at = 0, slots = 0, fn: Fn | null = null;
  const boot: Op[] = [], globals: Name[] = [], functions: Fn[] = [], notes: Mistake[] = [];
  const promised = new Map<Fn, number>(); // functions named but not written yet, and where
  const scopes: Map<string, Name>[] = [new Map()];
  const loops: { breaks: number[]; continues: number[] }[] = [];

  const next = () => tokens[at]!, last = () => tokens[at - 1] ?? tokens[0]!;
  const is = (text: string) => next().text === text && next().kind !== 'end';
  const take = () => tokens[at < tokens.length - 1 ? at++ : at]!;
  const maybe = (text: string) => is(text) && !!take();
  const emit = (op: Op) => code.push(op) - 1;
  const land = (jumps: number[], to = code.length) => { for (const j of jumps) (code[j] as { to: number }).to = to; };

  function need(sign: string) {
    if (maybe(sign)) return;
    const { line } = last(), t = next();
    if (sign === ';' && (t.line > line || t.kind === 'end')) stop(line, 'There should be a ; at the end of this line.');
    stop(line, t.kind === 'end' ? `There should be a ${sign} here, but the program ends.` : `There should be a ${sign} before ${t.text}.`);
  }
  function newName(what: string): Token {
    const t = next();
    if (t.text === '*') stop(t.line, "This chip hasn't learned about pointers yet, so there can't be a * here.");
    if (t.kind !== 'name' || WORDS.includes(t.text)) stop(t.line, t.kind === 'number' ? `${what} needs a name here. If ${t.text} came from a #define, that name is taken.` : `${what} needs a name before ${t.text}.`);
    return take();
  }

  // -- names

  const find = (name: string) => [...scopes].reverse().find(s => s.has(name))?.get(name); // the nearest one
  function unknown({ text, line }: Token): never {
    const later = tokens.some((t, i) => i > at && t.text === text && tokens[i + 1]?.text === '(' && ['void', 'int', 'bool'].includes(tokens[i - 1]?.text ?? ''));
    if (later) stop(line, `${text} is used here before the program says what it does. Move ${text} above this.`);
    const known = [...scopes.flatMap(s => [...s.keys()]), ...functions.map(f => f.name), ...defined, ...Object.keys(PICO), ...Object.keys(VALUES), ...WORDS];
    const best = known.map(k => ({ k, d: distance(k.toLowerCase(), text.toLowerCase()) })).reduce((a, b) => (b.d < a.d ? b : a));
    return stop(line, `Nothing here is called ${text}.${best.d <= Math.min(2, text.length / 2 - 0.5) ? ` Did you mean ${best.k}?` : ''}`);
  }
  function declare({ text: name, line }: Token, type: Type, fixed: boolean): Name {
    const scope = scopes.at(-1)!;
    if (scope.has(name) || (!fn && functions.some(f => f.name === name))) stop(line, `There's already something called ${name} here. Give this one another name.`);
    const made: Name = { name, type, fixed, at: fn ? slots++ : globals.length, global: !fn, from: code.length, to: Infinity };
    scope.set(name, made);
    (fn ? fn.names : globals).push(made);
    if (fn) fn.slots = Math.max(fn.slots, slots);
    return made;
  }
  function inScope(work: () => void) {
    const was = slots;
    scopes.push(new Map());
    work();
    for (const n of scopes.pop()!.values()) n.to = code.length;
    slots = was;
  }

  // -- sums. Each of these leaves exactly one value on the stack.

  function value(): Got {
    const got = change();
    if (got.type === 'void') stop(last().line, `${got.from} doesn't give anything back, so it can't be used as a value.`);
    return got;
  }
  const into = (type: Type) => { if (type === 'bool') emit({ op: 'bool' }); };
  function store(v: Name) {
    if (v.fixed) stop(last().line, `${v.name} is marked const, so it can't change.`);
    into(v.type);
    emit({ op: 'dup' });
    emit({ op: 'set', at: v.at, global: v.global });
  }

  function change(): Got {
    const left = choice(), sign = next();
    if (sign.kind !== 'sign' || !CHANGES.includes(sign.text)) return left;
    const v = left.variable;
    if (!v) return stop(sign.line, `Only a variable can go on the left of ${sign.text}.`);
    take();
    if (v.fixed) stop(sign.line, `${v.name} is marked const, so it can't change.`);
    if (sign.text === '=') code.pop(); // its old value isn't needed
    value();
    if (sign.text !== '=') emit({ op: 'sum', does: sign.text.slice(0, -1) as Sum });
    store(v);
    return { type: v.type, does: true, puts: sign.text === '=' };
  }

  function choice(): Got {
    const got = either();
    if (!maybe('?')) return got;
    const no = emit({ op: 'unless', to: 0 }), a = value();
    need(':');
    const done = emit({ op: 'jump', to: 0 });
    land([no]);
    const b = choice();
    land([done]);
    return { type: a.type === 'bool' && b.type === 'bool' ? 'bool' : 'int' };
  }
  const either = () => shortcut('||', () => shortcut('&&', () => sum(0)));
  /** && and || only work out their second half if the first hasn't settled it. */
  function shortcut(sign: '&&' | '||', part: () => Got): Got {
    let got = part();
    const settled: number[] = [];
    while (is(sign)) {
      take();
      emit({ op: 'bool' });
      emit({ op: 'dup' });
      if (sign === '||') emit({ op: 'not' });
      settled.push(emit({ op: 'unless', to: 0 }));
      emit({ op: 'pop' });
      part();
      emit({ op: 'bool' });
      got = { type: 'bool' };
    }
    land(settled);
    return got;
  }
  function sum(level: number): Got {
    const signs = LEVELS[level];
    if (!signs) return single();
    let got = sum(level + 1);
    while (next().kind === 'sign' && signs.includes(next().text as Sum)) {
      const does = take().text as Sum;
      sum(level + 1);
      emit({ op: 'sum', does });
      got = { type: level >= 3 && level <= 4 ? 'bool' : 'int' };
    }
    return got;
  }

  function single(): Got {
    const t = next();
    if (t.kind === 'sign') {
      if (t.text === '!' || t.text === '~' || t.text === '-' || t.text === '+') {
        take();
        single();
        if (t.text !== '+') emit({ op: ({ '!': 'not', '~': 'flip', '-': 'minus' } as const)[t.text] });
        return { type: t.text === '!' ? 'bool' : 'int' };
      }
      if (t.text === '++' || t.text === '--') {
        take();
        const v = single().variable ?? stop(t.line, `${t.text} needs a variable after it.`);
        emit({ op: 'push', v: 1 });
        emit({ op: 'sum', does: t.text === '++' ? '+' : '-' });
        store(v);
        return { type: v.type, does: true };
      }
      if (t.text === '&' || t.text === '*') stop(t.line, `This chip hasn't learned about pointers yet, so ${t.text} can't go here.`);
    }
    return after(basic());
  }
  function after(got: Got): Got {
    const t = next();
    if (is('[')) stop(t.line, "This chip hasn't learned about lists yet, so there can't be a [ here.");
    if (!is('++') && !is('--')) return got;
    const v = got.variable ?? stop(t.line, `${t.text} needs a variable in front of it.`);
    take();
    emit({ op: 'dup' }); // the answer is the value from before
    emit({ op: 'push', v: 1 });
    emit({ op: 'sum', does: t.text === '++' ? '+' : '-' });
    store(v);
    emit({ op: 'pop' });
    return { type: v.type, does: true };
  }
  function basic(): Got {
    const t = take();
    if (t.kind === 'number') { emit({ op: 'push', v: t.value }); return { type: 'int' }; }
    if (t.text === '(' && t.kind === 'sign') {
      const got = change();
      need(')');
      return { ...got, puts: false }; // extra brackets say they meant it
    }
    if (t.kind !== 'name' || (WORDS.includes(t.text) && !(t.text in VALUES))) {
      return stop(t.kind === 'end' ? last().line : t.line, t.kind === 'end' ? 'The program stops in the middle of something here.' : `${t.text} doesn't fit here.`);
    }
    if (Object.hasOwn(VALUES, t.text)) { emit({ op: 'push', v: VALUES[t.text]! }); return { type: t.text.startsWith('GPIO') ? 'int' : 'bool' }; }
    const v = find(t.text);
    if (v) {
      emit({ op: 'get', at: v.at, global: v.global });
      return { type: v.type, variable: v };
    }
    return call(t);
  }
  function call(t: Token): Got {
    const f = functions.find(g => g.name === t.text), pico = isPico(t.text) ? t.text : null;
    if (!f && !pico) return unknown(t);
    if (!f && !hasPico) stop(t.line, `${t.text} comes from pico/stdlib.h. Put #include "pico/stdlib.h" back at the top.`);
    if (!maybe('(')) stop(t.line, `${t.text} needs brackets after it.`);
    if (!fn) stop(t.line, `${t.text} can only be used inside a function.`);
    const wants: readonly string[] = f ? f.takes : PICO[pico!];
    let has = 0;
    while (!is(')') && next().kind !== 'end') {
      if (has) need(',');
      value();
      if (f?.takes[has]) into(f.takes[has]!);
      has++;
      if (!is(',') && !is(')')) need(')');
    }
    need(')');
    if (has !== wants.length) {
      const list = f ? '' : `: ${wants.join(' and ')}`;
      stop(t.line, `${t.text} needs ${wants.length || 'no'} thing${wants.length === 1 ? '' : 's'} in its brackets${list}. This has ${has}.`);
    }
    if (f) emit({ op: 'call', fn: functions.indexOf(f) });
    else emit({ op: 'pico', does: pico! });
    return { type: f ? f.gives : pico === 'gpio_get' ? 'bool' : 'void', does: true, from: t.text };
  }

  // -- statements

  function test() {
    const { line } = next(), got = value();
    if (got.puts) notes.push({ line, says: 'One = puts a value in. To compare two things, use ==.' });
  }
  /** Points out a ; that cuts a loop or an if off from its { }. */
  function cutOff(word: string) {
    if (is(';') && tokens[at + 1]?.text === '{') notes.push({ line: next().line, says: `This ; ends the ${word} here, so what's in the { } ${word === 'if' ? 'always runs' : "isn't part of it"}.` });
  }
  function block() {
    const open = last();
    while (!maybe('}')) {
      if (next().kind === 'end') stop(open.line, 'This { is still open when the program ends. A } is missing somewhere below it.');
      statement();
    }
  }
  function loop(work: () => { again: number }) {
    const mine = { breaks: [], continues: [] };
    loops.push(mine);
    const { again } = work();
    loops.pop();
    land(mine.breaks);
    land(mine.continues, again);
  }

  function statement() {
    const t = next(), { line } = t;
    if (maybe('{')) return inScope(block);
    if (maybe(';')) return;
    if (is('}')) stop(line, 'There is one } too many by here.');
    if (is('int') || is('bool') || is('const') || is('void')) return variables();
    emit({ op: 'line', n: line });
    if (maybe('if')) {
      need('(');
      test();
      need(')');
      cutOff('if');
      const no = emit({ op: 'unless', to: 0 });
      inScope(statement);
      if (!maybe('else')) return land([no]);
      const done = emit({ op: 'jump', to: 0 });
      land([no]);
      inScope(statement);
      return land([done]);
    }
    if (is('else')) stop(line, 'This else has no if in front of it.');
    if (maybe('while')) {
      return loop(() => {
        const again = code.length - 1; // back to this line, so each time round shows up
        need('(');
        test();
        need(')');
        cutOff('while');
        const out = emit({ op: 'unless', to: 0 });
        inScope(statement);
        emit({ op: 'jump', to: again });
        land([out]);
        return { again };
      });
    }
    if (maybe('for')) return inScope(() => forLoop(line));
    if (is('break') || is('continue')) {
      const word = take().text as 'break' | 'continue', mine = loops.at(-1);
      if (!mine) stop(line, `${word} only makes sense inside a loop.`);
      mine![`${word}s`].push(emit({ op: 'jump', to: 0 }));
      return need(';');
    }
    if (maybe('return')) {
      const { name, gives } = fn!;
      if (is(';')) {
        if (gives !== 'void') stop(line, `${name} is marked ${gives}, so return needs a value after it.`);
        emit({ op: 'push', v: 0 });
      } else {
        if (gives === 'void') stop(line, `${name} is marked void, so it has nothing to give back.`);
        value();
        into(gives as Type);
      }
      need(';');
      emit({ op: 'return' });
      return;
    }
    const got = change();
    need(';');
    if (!got.does) notes.push({ line, says: 'This line works something out, then does nothing with it. To put a value in, use a single =.' });
    emit({ op: 'pop' });
  }

  function forLoop(line: number) {
    need('(');
    if (is('int') || is('bool') || is('const')) variables(true);
    else if (!maybe(';')) { change(); emit({ op: 'pop' }); need(';'); }
    loop(() => {
      const check = code.length;
      let out: number[] = [];
      if (!is(';')) { test(); out = [emit({ op: 'unless', to: 0 })]; }
      need(';');
      // the step is written before the body but happens after it, so its instructions are set aside
      const main = code, step: Op[] = [];
      code = step;
      if (!is(')')) { change(); emit({ op: 'pop' }); }
      code = main;
      need(')');
      cutOff('for');
      inScope(statement);
      const again = emit({ op: 'line', n: line }), moved = code.length;
      code.push(...step.map(o => ('to' in o ? { ...o, to: o.to + moved } : o)));
      emit({ op: 'jump', to: check });
      land(out);
      return { again };
    });
  }

  function variables(started = false) {
    const { line } = next(), fixed = maybe('const'), word = take();
    if (word.text === 'void') stop(line, 'A variable needs a kind, such as int or bool. void means nothing at all.');
    if (word.text !== 'int' && word.text !== 'bool') stop(line, `const needs a kind after it, such as int or bool, not ${word.text}.`);
    const type = word.text as Type;
    if (!started) emit({ op: 'line', n: line });
    do variable(newName(type), type, fixed); while (maybe(','));
    need(';');
  }
  function variable(called: Token, type: Type, fixed: boolean) {
    if (is('[')) stop(called.line, "This chip hasn't learned about lists yet, so there can't be a [ here.");
    const has = maybe('=');
    if (has) value();
    else emit({ op: 'push', v: !fn ? 0 : type === 'bool' ? 1 : LEFT_IN_MEMORY });
    into(type);
    const v = declare(called, type, fixed);
    emit({ op: 'set', at: v.at, global: v.global });
  }

  // -- the program as a whole

  function outside() {
    const { line } = next(), fixed = maybe('const'), word = take();
    if (word.text === '}') stop(line, 'There is one } too many by here.');
    if (!['int', 'bool', 'void'].includes(word.text)) {
      if (word.kind === 'name' && !WORDS.includes(word.text) && !isPico(word.text)) unknown(word);
      stop(line, `${word.text} can only be used inside a function.`);
    }
    const called = newName(word.text);
    if (maybe('(')) return written(called, word.text as Type | 'void');
    if (word.text === 'void') stop(line, 'A variable needs a kind, such as int or bool. void means nothing at all.');
    const main = code;
    code = boot; // globals are filled in before main starts
    variable(called, word.text as Type, fixed);
    while (maybe(',')) variable(newName(word.text), word.text as Type, fixed);
    code = main;
    need(';');
  }

  function written(called: Token, gives: Type | 'void') {
    const { text: name, line } = called, takes: { type: Type; called: Token | null }[] = [];
    if (is('void') && tokens[at + 1]?.text === ')') take();
    while (!is(')')) {
      if (takes.length) need(',');
      const kind = take();
      if (kind.text !== 'int' && kind.text !== 'bool') stop(kind.line, `${name} needs int or bool before each thing in its brackets.`);
      takes.push({ type: kind.text as Type, called: is(',') || is(')') ? null : newName(kind.text) });
      if (!is(',') && !is(')')) need(')');
    }
    need(')');
    if (name === 'main' && takes.length) stop(line, 'main has nothing in its brackets on this chip.');

    const before = functions.find(f => f.name === name);
    if (globals.some(g => g.name === name) || (before && !promised.has(before))) stop(line, `There's already something called ${name} here. Give this one another name.`);
    const f: Fn = before ?? { name, start: 0, takes: takes.map(p => p.type), gives, slots: 0, names: [] };
    if (before && (before.gives !== gives || before.takes.join() !== takes.map(p => p.type).join())) stop(line, `This doesn't match the ${name} promised earlier.`);
    if (!before) functions.push(f);
    if (maybe(';')) { promised.set(f, line); return; }
    promised.delete(f);

    need('{');
    f.start = code.length;
    fn = f;
    slots = 0;
    inScope(() => {
      for (const p of takes) declare(p.called ?? stop(line, `Each thing in ${name}'s brackets needs a name.`), p.type, false);
      block();
      emit({ op: 'push', v: 0 });
      emit({ op: 'return' });
    });
    fn = null;
  }

  while (next().kind !== 'end') outside();
  for (const [f, line] of promised) stop(line, `${f.name} is promised here, but never written.`);
  const main = functions.findIndex(f => f.name === 'main');
  if (main < 0) stop(1, "Every program needs a main. That's where the chip starts.");
  const start = code.length;
  code.push(...boot.map(o => ('to' in o ? { ...o, to: o.to + start } : o)));
  emit({ op: 'call', fn: main });
  for (const g of globals) { g.from = 0; }
  return { code, start, globals, functions, notes };
}

/** How many letters would have to change to turn one word into the other. Two swapped neighbours count as one. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + +(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}
