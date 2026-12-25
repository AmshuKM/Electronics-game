import { expect, test } from 'vitest';
import { createChip } from './chip';
import { compile } from './compile';

const HEAD = '#include "pico/stdlib.h"\n';
/** Runs some lines inside main, and says what the variable x ends up holding. */
function x(body: string, above = ''): number {
  const got = compile(`${HEAD}int x = 0;\n${above}\nint main() {\n${body}\n}`);
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`);
  const chip = createChip(got.program);
  chip.run(1e6);
  if (chip.stopped?.crashed) throw new Error(chip.stopped.says);
  return chip.memory().find(m => m.name === 'x')!.value;
}
/** What's wrong with these lines, counted from the first of them. */
function wrong(lines: string): [number, string] {
  const got = compile(HEAD + lines);
  return 'mistake' in got ? [got.mistake.line - 1, got.mistake.says] : [0, 'nothing'];
}
const inMain = (line: string) => wrong(`#define LANTERN 15\nint main() {\n${line}\n}`);
const notes = (line: string) => { const got = compile(`${HEAD}int main() {\nint a = 1;\n${line}\n}`); return 'program' in got ? got.program.notes.map(n => n.says) : ['mistake']; };

test('sums come out as they do in C', () => {
  for (const [sum, is] of [
    ['1 + 2 * 3', 7], ['(1 + 2) * 3', 9], ['7 / 2', 3], ['-7 / 2', -3], ['-7 % 3', -1], ['10 - 3 - 2', 5], ['0x1F', 31], ['0b101', 5], ['010', 8],
    ['1 << 4 | 1', 17], ['6 & 3', 2], ['6 ^ 3', 5], ['~0', -1], ['-8 >> 1', -4], ['!5', 0], ['!0', 1], ['3 > 2', 1], ['2 >= 3', 0], ['1 == 1', 1], ['1 != 1', 0],
    ['1 + 1 == 2 && 3 < 4', 1], ['0 || 7', 1], ['1 ? 5 : 6', 5], ['0 ? 5 : 1 ? 8 : 9', 8], ['2147483647 + 1', -2147483648], ['65536 * 65536', 0], ['100000 * 100000', 1410065408], ['true + true', 2],
  ] as const) expect(x(`x = ${sum};`), sum).toBe(is);
});

test('variables change, and a bool only holds true or false', () => {
  expect(x('x = 5; x += 3; x -= 1; x *= 4; x /= 2; x %= 9;')).toBe(5);
  expect(x('int a = 4; x = a++ * 10 + a;')).toBe(45);
  expect(x('int a = 4; x = ++a * 10 + a--;')).toBe(55);
  expect(x('bool b = 7; x = b;')).toBe(1);
  expect(x('int a, b = 2; a = b = 3; x = a + b;')).toBe(6);
  expect(x('x = 9; { int x = 4; x++; }')).toBe(9); // the inside one hides the outside one
});

test('the second half of && and || is only worked out when it matters', () => {
  const touch = 'int touch() { x++; return 1; }';
  expect(x('int a = 0 && touch();', touch)).toBe(0);
  expect(x('int a = 1 || touch();', touch)).toBe(0);
  expect(x('int a = 1 && touch();', touch)).toBe(1);
});

test('loops and decisions', () => {
  expect(x('for (int i = 0; i < 5; i++) x += i;')).toBe(10);
  expect(x('for (int i = 0; i < 10; i++) { if (i == 3) continue; if (i == 6) break; x += i; }')).toBe(12);
  expect(x('int n = 3; while (n) { x += n; n--; }')).toBe(6);
  expect(x('for (;;) { x++; if (x == 4) break; }')).toBe(4);
  expect(x('if (0) x = 1; else if (1) x = 2; else x = 3;')).toBe(2);
});

test('functions take things, give things back, and can call themselves', () => {
  expect(x('x = twice(4) + twice(1);', 'int twice(int n) { return n * 2; }')).toBe(10);
  expect(x('x = sum(4);', 'int sum(int n) { if (n == 0) return 0; return n + sum(n - 1); }')).toBe(10);
  expect(x('add(2, 3);', 'void add(int a, int b) { x = a + b; return; x = 99; }')).toBe(5);
  expect(x('x = later();', 'int later(void);\nint later() { return 8; }')).toBe(8);
});

test('names from #define are swapped for what they stand for', () => {
  expect(x('x = B;', '#define A 4\n#define B (A + 1) // five')).toBe(5);
  expect(x('/* x = 1; */ x = 2; // x = 3;')).toBe(2);
});

test('a missing ; is reported on the line that needs it', () => {
  expect(inMain('gpio_init(LANTERN)\ngpio_init(LANTERN);')).toEqual([3, 'There should be a ; at the end of this line.']);
  expect(inMain('gpio_init(LANTERN) gpio_init(LANTERN);')).toEqual([3, 'There should be a ; before gpio_init.']);
});

test('misspelled names come with a suggestion', () => {
  expect(inMain('gpio_init(LATNERN);')).toEqual([3, 'Nothing here is called LATNERN. Did you mean LANTERN?']);
  expect(inMain('gpio_pit(LANTERN);')[1]).toBe('Nothing here is called gpio_pit. Did you mean gpio_put?');
  expect(inMain('bool a = True;')[1]).toContain('Did you mean true?');
  expect(inMain('int a = elephant;')[1]).toBe('Nothing here is called elephant.');
});

test('brackets with the wrong things in them', () => {
  expect(inMain('gpio_put(LANTERN);')[1]).toBe('gpio_put needs 2 things in its brackets: a pin and a value. This has 1.');
  expect(inMain('sleep_ms();')[1]).toBe('sleep_ms needs 1 thing in its brackets: a number of milliseconds. This has 0.');
  expect(inMain('gpio_put(LANTERN, 1;')[1]).toBe('There should be a ) before ;.');
  expect(inMain('gpio_put;')[1]).toBe('gpio_put needs brackets after it.');
  expect(wrong('int main() {\nwhile (true) {\nsleep_ms(1);\n}')).toEqual([1, 'This { is still open when the program ends. A } is missing somewhere below it.']);
  expect(wrong('int main() {\n}\n}')).toEqual([3, 'There is one } too many by here.']);
});

test('real C that comes later is named, with something to use instead', () => {
  expect(inMain('long a = 1;')[1]).toBe("long is real C, but this chip hasn't learned it yet. Use int instead.");
  expect(inMain('uint64_t a = time_us_64();')[1]).toContain('Use uint32_t instead.');
  expect(inMain('static int a = 0;')[1]).toContain('Put the variable above main instead.');
  expect(inMain('float a = 1;')[1]).toContain('Use int instead, for whole numbers.');
  expect(inMain('int a = 1.5;')[1]).toContain('whole numbers');
  expect(inMain('int a[3];')[1]).toContain('lists');
  expect(inMain('int *a;')[1]).toContain('pointers');
  expect(inMain('int a = "hello";')[1]).toContain('text');
});

test('other slips are explained too', () => {
  expect(wrong('')).toEqual([0, "Every program needs a main. That's where the chip starts."]);
  expect(compile('int main() { gpio_init(1); }')).toEqual({ mistake: { line: 1, says: 'gpio_init comes from pico/stdlib.h. Put #include "pico/stdlib.h" back at the top.' } });
  expect(wrong('#define LANTERN = 15;\nint main() {}')).toEqual([1, 'A #define is just a name and a value, with no = or ; in it.']);
  expect(wrong('int main() { blink(); }\nvoid blink() {}')).toEqual([1, 'blink is used here before the program says what it does. Move blink above this.']);
  expect(wrong('void blink();\nint main() { blink(); }')).toEqual([1, 'blink is promised here, but never written.']);
  expect(inMain('const int a = 1; a = 2;')[1]).toBe("a is marked const, so it can't change.");
  expect(inMain('int a; int a;')[1]).toBe("There's already something called a here. Give this one another name.");
  expect(inMain('else { }')[1]).toBe('This else has no if in front of it.');
  expect(inMain('5 = 6;')[1]).toBe('Only a variable can go on the left of =.');
  expect(inMain('LANTERN = 6;')[1]).toBe('Only a variable can go on the left of =.');
  expect(inMain('break;')[1]).toBe('break only makes sense inside a loop.');
  expect(wrong('void f() {}\nint main() { int a = f(); }')[1]).toBe("f doesn't give anything back, so it can't be used as a value.");
  expect(wrong('void f() { return 1; }\nint main() {}')[1]).toBe('f is marked void, so it has nothing to give back.');
  expect(inMain('int a = 99999999999;')[1]).toContain('too big');
  expect(inMain('int a = “1”;')[1]).toContain('“');
});

test('C that runs but looks like a slip gets a note', () => {
  expect(notes('if (a = 2) a = 3;')).toEqual(['One = puts a value in. To compare two things, use ==.']);
  expect(notes('if ((a = 2)) a = 3;')).toEqual([]);
  expect(notes('a == 2;')).toEqual(['This line works something out, then does nothing with it. To put a value in, use a single =.']);
  expect(notes('if (a == 2); { a = 3; }')).toEqual(["This ; ends the if here, so what's in the { } always runs."]);
  expect(notes('a++; if (a == 2) { a = 3; }')).toEqual([]);
});

test('uint32_t divides, compares and wraps as a number with no minus', () => {
  expect(x('uint32_t a = 0; a--; x = a > 5;')).toBe(1);
  expect(x('int a = 0; a--; x = a > 5;')).toBe(0);
  expect(x('uint32_t a = 0xFFFFFFFF; x = a / 2;')).toBe(2147483647);
  expect(x('uint a = 0xF0000000; x = a >> 28;')).toBe(15);
  expect(x('int a = 0xF0000000; x = a >> 28;')).toBe(-1);
  expect(x('uint32_t a = 3000000000; a /= 1000; x = a;')).toBe(3000000);
  expect(x('int a = -1; uint32_t b = 1; x = a < b;')).toBe(0); // a famous trap: the minus is lost
  expect(x('uint32_t now = 5, last = 0xFFFFFFFE; x = now - last;')).toBe(7); // across the wrap
  expect(x('uint32_t a = 7; a %= 4; x = a == 3 && half(9u) == 4;', 'uint32_t half(uint32_t n) { return n / 2; }')).toBe(1);
});

test('registers are read and written by their real names', () => {
  expect(x('sio_hw->gpio_out = 5; sio_hw->gpio_set = 2; x = sio_hw->gpio_out;')).toBe(7);
  expect(x('sio_hw->gpio_out = 7; sio_hw->gpio_clr = 2; sio_hw->gpio_togl = 12; x = sio_hw->gpio_out;')).toBe(9);
  expect(x('sio_hw->gpio_out |= 4; sio_hw->gpio_out |= 1; sio_hw->gpio_out &= ~4; x = sio_hw->gpio_out;')).toBe(1);
  expect(x('gpio_pull_up(3); x = (sio_hw->gpio_in >> 3) & 1;')).toBe(1);
});

test('misused registers are explained', () => {
  expect(inMain('sio_hw->gpio_set |= 1;')[1]).toBe("The manual says gpio_set is write only, so there's nothing to read back from it. Use a plain =.");
  expect(inMain('int a = sio_hw->gpio_clr;')[1]).toContain('write only');
  expect(inMain('sio_hw->gpio_in = 1;')[1]).toBe('The manual says gpio_in is read only. It shows what the pins read, and a program can\'t change it.');
  expect(inMain('sio_hw->gpio_ser = 1;')[1]).toBe('The manual has no register called gpio_ser. Did you mean gpio_set?');
  expect(inMain('sio_hw.gpio_out = 1;')[1]).toBe('sio_hw needs -> after it, then the name of a register.');
  expect(inMain('int a = 1; a->b = 2;')[1]).toContain('pointers');
});

test('an interrupt needs a function of the right shape', () => {
  const ask = (fn: string, above = '') => wrong(`${above}\nint main() {\ngpio_set_irq_enabled_with_callback(1, GPIO_IRQ_EDGE_FALL, true, ${fn});\n}`)[1];
  const good = 'void f(uint pin, uint32_t events) { }';
  expect(ask('&f', good)).toBe('nothing'); expect(ask('f', good)).toBe('nothing');
  expect(ask('&g', good)).toBe('Nothing here is called g.');
  expect(ask('&f', 'void f() { }')).toBe("f has to start void f(uint pin, uint32_t events), or the chip can't run it.");
  expect(ask('7', good)).toBe('gpio_set_irq_enabled_with_callback needs the name of a function here, with a & in front, not 7.');
  expect(inMain('int a = 1; int b = &a;')[1]).toContain('pointers');
});

test('const and volatile go in either order', () => {
  expect(x('x = a + b;', 'volatile int a = 2;\nconst volatile int b = 3;')).toBe(5);
  expect(wrong('volatile a = 2;\nint main() { }')[1]).toBe('volatile needs a kind after it, such as int or bool, not a.');
});

test('nothing typed can break it', () => {
  const sheet = `${HEAD}#define L 15\nvolatile uint n = 0;\nvoid f(uint pin, uint32_t e) { n++; }\nint main() {\n  gpio_set_irq_enabled_with_callback(L, 4, true, &f);\n  for (int i = 0; i < 3; i++) { sio_hw->gpio_set = i % 2 ? 1 : 0; }\n}`;
  for (let i = 0; i <= sheet.length; i++) {
    compile(sheet.slice(0, i));
    compile(sheet.slice(0, i) + sheet.slice(i + 1));
    for (const c of ['{', '(', ';', '#', '"', '/*', '=', '\0', '0x', '-']) compile(sheet.slice(0, i) + c + sheet.slice(i));
  }
  expect('mistake' in compile(`int main() { int a = ${'('.repeat(20000)}1; }`)).toBe(true);
  expect('mistake' in compile(`int main() ${'{'.repeat(20000)}`)).toBe(true);
  expect('mistake' in compile('#define A B\n#define B A\nint main() { int c = A; }')).toBe(true);
});
