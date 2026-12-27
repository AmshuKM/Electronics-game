import { expect, test } from 'vitest';
import { compile, isTrouble, type Module, type Step } from './verilog';

const make = (body: string, ports = 'input clk, input [3:0] a, input [3:0] b, output [7:0] y') => { const m = compile(`module t(${ports});\n${body}\nendmodule`); if (isTrouble(m)) throw new Error(`${m.line}: ${m.says}`); return m as Module; };
const value = (expr: string, a = 0, b = 0) => make(`assign y = ${expr};`).run([{ in: { a, b } }])[0]!.y;
const steps = (n: number, more: Record<string, number> = {}): Step[] => Array.from({ length: n }, () => ({ in: more }));

test('expressions come out as they do in Verilog', () => {
  expect(value('a + b * 0'.replace(' * 0', ''), 9, 8)).toBe(17); expect(value('a - b', 1, 2)).toBe(255); expect(value('~a', 5)).toBe(10); expect(value('{a, b}', 10, 3)).toBe(0xa3); expect(value('a == b ? 7 : 9', 2, 2)).toBe(7);
  expect(value('a[2] + a[3:1]', 0b1110)).toBe(8); expect(value("8'hF0 | 4'b0101")).toBe(0xf5); expect(value('a < b && !(a > b) || 0', 1, 2)).toBe(1); expect(value('a << 2', 15)).toBe(60); expect(value('|a + &b', 4, 15)).toBe(2); expect(value('a & b | 1', 6, 3)).toBe(3);
});
test('= takes effect at once, and <= waits for the end of the beat', () => {
  const swap = (mark: string) => make(`reg [3:0] p, q; reg go; always @(posedge clk) if (!go) begin p <= 3; q <= 5; go <= 1; end else begin p ${mark} q; q ${mark} p; end assign y = {p, q};`).run(steps(3)).map(b => b.y);
  expect(swap('<=')).toEqual([0, 0x35, 0x53]); expect(swap('=')).toEqual([0, 0x35, 0x55]);
});
test('something left out of always @(*) is remembered, and is named as a latch', () => {
  const lift = make('reg [7:0] r; always @(*) if (a) r = a; assign y = r;'); expect(lift.latches).toEqual([{ name: 'r', line: 2 }]); expect(lift.run([{ in: { a: 3 } }, { in: { a: 0 } }]).map(b => b.y)).toEqual([3, 3]);
  for (const whole of ['r = 0; if (a) r = a;', 'if (a) r = a; else r = 0;', 'case (a[0]) 0: r = 1; 1: r = 2; endcase', 'case (a) 1: r = 1; default: r = 0; endcase']) expect(make(`reg [7:0] r; always @(*) begin ${whole} end assign y = r;`).latches).toEqual([]);
});
test('registers can wake up full of 1s, and a knock sets them so', () => {
  const m = make('reg [1:0] s; always @(posedge clk) s <= 0; assign y = s;'); expect(m.run(steps(2), { fill: 1 }).map(b => b.y)).toEqual([3, 0]); expect(m.run([...steps(2), { in: {}, knock: true }, ...steps(1)]).map(b => b.y)).toEqual([0, 0, 3, 0]);
});
test('a row of values can be written to and read from', () => {
  const m = make('reg [3:0] m [0:3]; always @(posedge clk) m[a] <= b; assign y = m[a];'); expect(m.run([{ in: { a: 2, b: 7 } }, { in: { a: 2, b: 1 } }, { in: { a: 1, b: 0 } }]).map(b => b.y)).toEqual([0, 7, 0]);
});
test('names can stand for numbers, and one block can feed another', () => {
  const m = make("localparam TOP = 4'd2; reg [3:0] n; wire last = n == TOP; always @(posedge clk) if (last) n <= 0; else n <= n + 1; assign y = n;"); expect(m.run(steps(5)).map(b => b.y)).toEqual([0, 1, 2, 0, 1]);
});
test('a mistake gives the line, and says it plainly', () => {
  const says = (body: string) => { const m = compile(`module t(input clk, input a, output y, output reg r);\n${body}\nendmodule`); return isTrouble(m) ? `${m.line}: ${m.says}` : 'fine'; };
  expect(says('assign y = a\nassign y = a;')).toBe('2: I expected ";" before "assign".'); expect(says('assign y = c;')).toBe('2: Nothing here is called "c".'); expect(says('\nassign a = 1;')).toContain('3: "a" is an input'); expect(says('assign r = 1;')).toContain('is a reg'); expect(says('always @(posedge clk) y <= 1;')).toContain('has to be a reg');
  expect(says('always @(posedge clk) begin r <= 1;')).toContain('no "end"'); expect(says('assign y = $;')).toContain('can\'t read "$"'); expect(says("assign y = 2'b12;")).toContain("isn't a number"); expect(says('reg a;')).toContain('two things called'); expect(says('assign y = a;')).toBe('fine');
});
test('nothing that can be typed breaks it, and a loop that never rests is let go', () => {
  const whole = 'module t(input clk, input [1:0] a, output reg [1:0] y);\n always @(posedge clk) begin if (a[0]) y <= y + 1; else case (a) 2: y <= 0; default: y <= {a[0], 1\'b1}; endcase end\nendmodule';
  for (let i = 0; i <= whole.length; i++) for (const text of [whole.slice(0, i), whole.slice(0, i) + whole.slice(i + 1), `${whole.slice(0, i)}=${whole.slice(i)}`]) { const m = compile(text); if (!isTrouble(m)) m.run(steps(4, { a: 2 })); }
  expect(make('wire w; assign w = !w; assign y = w;').run(steps(1))).toHaveLength(1); expect(compile('')).toMatchObject({ line: 1 });
});
