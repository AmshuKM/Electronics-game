// The Town Hall's jobs. Each is some Verilog with one fault that beginners really make, and the tests that show it.
import type { CodeJob, Exam, Page } from '../code/page';
import type { Beat, Step as Clock } from '../code/verilog';
import type { Step } from '../game/story';
import { early, ending, whatIf } from './shared';

const KEEP = 'Try anything you like. Your keyboard\'s own undo works in the code, and Reset brings back what you started with.', UNFOUND = 'pick the test that fails, and find the first beat that goes wrong', BACK = 'put the old code back, and pick the test that fails';
const isUnchanged = (g: Page) => g.drawing === g.chip.drawing;
/** Once the test that fails has been looked at. */
const looked = (g: Page) => (isUnchanged(g) && g.faults[g.at] ? ['found'] : []);
const mendCode = (title: string, body: string, nudge: string, exact: string): Step<Page> => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : g.trouble ? "It can't be read yet" : 'Not quite'),
  body: g => (isUnchanged(g) ? body : g.trouble ? `Line ${g.trouble.line}: ${g.trouble.says} If you're in the middle of typing, carry on.` : `${g.chip.instead(g.word)} If you're part of the way there, carry on.`),
  hints: [g => (isUnchanged(g) ? nudge : 'Pick a test that fails, and find the first beat on its chart that goes wrong.'), g => (isUnchanged(g) ? exact : `Press Reset to bring the old code back. ${exact}`)],
  done: g => g.word === 'works',
});
/** Compares what came out with a list of what should have, beat by beat. A gap in the list is a beat that doesn't matter. */
const wants = (want: Record<string, (number | undefined)[]>) => (beats: Beat[]) => {
  for (let beat = 0; beat < beats.length; beat++) for (const [name, all] of Object.entries(want)) if (all[beat] !== undefined && beats[beat]![name] !== all[beat]) return { beat, says: `${name} is ${beats[beat]![name] ?? 'nothing at all'}, and should be ${all[beat]}` };
  return null;
};
const beats = (...all: Record<string, number>[]): Clock[] => all.map(i => ({ in: i })), idle = (n: number) => Array.from({ length: n }, () => ({}));

const BALLOTS = (one: string, two: string) => `module ballots(
  input clk, input load, input swap,
  input [3:0] a, input [3:0] b,
  output reg [3:0] left,
  output reg [3:0] right
);
  always @(posedge clk)
    if (load) begin
      left <= a;
      right <= b;
    end else if (swap) begin
      ${one}
      ${two}
    end
endmodule`;
export const ballots: CodeJob = {
  bench: 'code', id: 'ballots', district: 6, name: 'ballot counter',
  note: "We moved the two boxes to the other table, and now both candidates have the same number of votes. Exactly the same!",
  drawing: BALLOTS('left = right;', 'right = left;'), shows: ['load', 'swap', 'left', 'right'], heads: ['The tests', 'Should', 'Do they?'],
  exams: [
    { name: 'Counts are kept', says: 'load 5 and 9, then wait', steps: beats({ load: 1, a: 5, b: 9 }, ...idle(4)), check: wants({ left: [, 5, 5, 5, 5], right: [, 9, 9, 9, 9] }) },
    { name: 'They change places', says: 'load 5 and 9, then swap', steps: beats({ load: 1, a: 5, b: 9 }, {}, { swap: 1 }, ...idle(3)), check: wants({ left: [, 5, 5, 9, 9, 9], right: [, 9, 9, 5, 5, 5] }) },
    { name: 'And back again', says: 'swap twice', steps: beats({ load: 1, a: 3, b: 7 }, { swap: 1 }, { swap: 1 }, ...idle(2)), check: wants({ left: [, 3, 7, 3, 3], right: [, 7, 3, 7, 7] }) },
  ],
  instead: () => "The two totals still don't change places.", whatIf: [], notice: looked,
  steps: [
    {
      id: 'watch', title: 'Two boxes, one number', body: "This is **Verilog**: words that say what a chip should do. A program turns them into gates. **always @(posedge clk)** means \"on every beat\". When **swap** is 1, the two totals should change places. The tests are under the code. Pick one that fails, and read its chart.",
      hints: ["A cross marks the tests that fail.", 'Press They change places.'], done: g => g.did.has('found'),
    },
    {
      id: 'blame', title: 'Where did the 5 go?', body: '5 and 9 went in, and after the swap there were two 9s. Look at the two lines after **else if (swap)**. They use **=**, where the lines above them use **<=**. What does = do?',
      hints: ['What is in left by the time that the second line reads it?', 'If you pour one glass into another, the first drink is gone.'],
      choices: [{ label: 'It checks if they are equal', reply: "That's **==**, with two marks." }, { label: 'It changes left there and then', did: 'blamed' }, { label: 'It does nothing', reply: 'left did change: it became 9.' }], done: g => g.did.has('blamed'),
    },
    mendCode('All at the same moment', "In a real chip, every flip-flop catches its new value on the **same** beat. **<=** says just that: work out every right-hand side first, then change everything together. Change the two marks.", 'The lines for load have it right.', 'In the two lines after else if (swap), type <= in place of =.'),
    { id: 'works', title: 'They change places', body: "Neither line waits for the other. This isn't a list of things to do, one after another. It's a description of **hardware**, and hardware all happens at once.", hints: ['Look at the beat where swap is 1, and the one after it.', KEEP], choices: [{ label: 'What if I swap the two lines?', did: 'carry-on' }], done: g => g.did.has('carry-on') },
    ...whatIf<Page>({
      body: 'Say you put **right <= left** first, and **left <= right** after it. What changes?', hint: 'When does each line read its right-hand side?', right: 'Nothing at all', wrong: ['Both totals become 5', 'It takes two beats'],
      how: 'Move the lines, or let the button do it.', howHints: ['All the tests should still tell you what you need to know.', 'Press Draw it for me.'], draws: BALLOTS('right <= left;', 'left <= right;'), seen: g => g.word === 'works' && /right\s*<=\s*left\s*;\s*left\s*<=\s*right/.test(g.drawing),
      because: "Both are read before either is changed, so their order can't matter. **<=** is a **non-blocking assignment** and **=** is a **blocking** one. The rule everybody learns is: on a beat, use <=. Describing what each register catches on each beat is called **RTL**, and turning it into gates is **synthesis**.",
    }),
    ending('The votes are counted', 'You read the code as things that happen together, and that is the hardest step there is.', UNFOUND, 'code'),
  ],
  early: early('The totals change places', BACK),
};

const LIFT = (body: string) => `module lift(
  input [2:0] call,
  output reg [1:0] floor
);
  always @(*) begin
${body}
  end
endmodule`, CALLS = '    if (call[2]) floor = 2;\n    else if (call[1]) floor = 1;\n    else if (call[0]) floor = 0;';
export const lift: CodeJob = {
  bench: 'code', id: 'lift', district: 6, name: 'lift',
  note: "When nobody's calling, it should wait on the ground floor. It sits upstairs instead, looking down at us.",
  drawing: LIFT(CALLS), shows: ['call', 'floor'], heads: ['The tests', 'Should', 'Do they?'],
  exams: [
    { name: 'It comes when called', says: 'one floor at a time', steps: beats({ call: 1 }, { call: 2 }, { call: 4 }, { call: 1 }), check: wants({ floor: [0, 1, 2, 0] }) },
    { name: 'It goes home', says: 'nobody calls after floor 2', steps: beats({ call: 4 }, { call: 0 }, { call: 2 }, { call: 0 }, { call: 0 }), check: wants({ floor: [2, 0, 1, 0, 0] }) },
    { name: 'The highest goes first', says: 'two call at once', steps: beats({ call: 6 }, { call: 3 }, { call: 7 }), check: wants({ floor: [2, 1, 2] }) },
  ],
  word: ({ runs }) => (runs.every(r => r.every(b => b.floor === 0)) ? 'home' : undefined),
  instead: word => (word === 'home' ? 'Now it never leaves the ground floor.' : "It still doesn't do as it should in every test."), whatIf: ['home'], notice: looked,
  steps: [
    { id: 'watch', title: 'It remembers too much', body: "**always @(*)** means \"whenever anything changes\". There's no clock here, so this ought to be plain logic, with no memory at all. **call** has a bit for each floor: 1, 2 and 4. Pick the test that fails.", hints: ['What does call say on the beat that goes wrong?', 'Press It goes home.'], done: g => g.did.has('found') },
    {
      id: 'blame', title: "Nobody said what then", body: "When call is 0, none of the three lines is for it. So nothing says what floor should be, and it **keeps** what it had. But only a loop can keep something, as in the cloakroom. So what does this code really ask for?", hints: ['You never wrote "remember", and yet it does.', 'What did the Clock Tower call a loop with a door on it?'],
      choices: [{ label: 'Three gates', reply: "Gates always give an answer from what goes in now. They couldn't keep the last floor." }, { label: 'A memory nobody wanted', did: 'blamed' }, { label: 'Nothing, it will be left out', reply: 'The program does just what it was told, and it was told to keep the old value.' }], done: g => g.did.has('blamed'),
    },
    mendCode('Say what happens otherwise', 'Every way through the block has to say what **floor** is. Add a last **else**, or give floor its usual value on the first line, before any of the ifs.', "What's missing after the third line?", 'After the line for call[0], add a line: else floor = 0;'),
    { id: 'works', title: 'Ground floor, please', body: "With an answer for every case, it's plain logic again, and the memory is gone. Real tools print a warning when a memory like that sneaks in, and careful people treat it as a mistake every time.", hints: ['There are two good ways to do it. Try the other one.', KEEP], choices: [{ label: 'What if the usual value comes last?', did: 'carry-on' }], done: g => g.did.has('carry-on') },
    ...whatIf<Page>({
      body: 'Putting **floor = 0;** on the first line works. Say you put that same line **last**, after all the ifs. What does the lift do?', hint: 'Here the marks are =, so the lines do take effect one after another.', right: 'It never leaves the ground', wrong: ['Just the same', 'It remembers again'],
      how: 'Type it, or let the button do it.', howHints: ['It goes just before the end.', 'Press Draw it for me.'], draws: LIFT(`${CALLS}\n    floor = 0;`), seen: g => g.word === 'home',
      because: "Inside **always @(*)**, each = takes effect at once, so the last one to run wins. That's why the usual value goes first. Logic with no memory is **combinational**, and a memory that sneaks in is an **inferred latch**. With **case**, a **default** does the job of the last else, and lines tried in turn like these make **priority logic**.",
    }),
    ending('The lift comes home', 'You looked for what the code left out, which is far harder than seeing what it says.', UNFOUND, 'code'),
  ],
  early: early('It waits on the ground floor', BACK),
};

const LIGHTS = (reset: boolean, other: boolean) => `module lights(
  input clk, input reset,
  output north, output east
);
  reg [1:0] state;
  assign north = state != 2'd1;
  assign east = state != 2'd0;

  always @(posedge clk)
    ${reset ? "if (reset) state <= 2'd0;\n    else " : ''}case (state)
      2'd0: state <= 2'd1;
      2'd1: state <= 2'd0;${other ? "\n      default: state <= 2'd0;" : ''}
    endcase
endmodule`;
/** From some beat on, one road is green and the other isn't, and they take turns. */
const turns = (from: number) => (all: Beat[]) => {
  for (let beat = from; beat < all.length; beat++) {
    const { north, east } = all[beat]!;
    if (north && east) return { beat, says: 'both roads are green' };
    if (!north && !east) return { beat, says: 'neither road is green' };
    if (beat > from && north === all[beat - 1]!.north) return { beat, says: "the lights haven't changed" };
  }
  return null;
};
export const crossroads: CodeJob = {
  bench: 'code', id: 'crossroads', district: 6, name: 'crossroads',
  note: 'The power went off for a second last night. When it came back, both roads were green. BOTH of them.',
  drawing: LIGHTS(false, false), shows: ['reset', 'north', 'east'], heads: ['The tests', 'Should', 'Do they?'],
  exams: [
    { name: 'An ordinary day', says: 'wakes up holding 0s', steps: beats({ reset: 1 }, ...idle(7)), check: turns(1) },
    { name: 'After a power cut', says: 'wakes up holding 1s', steps: beats({ reset: 1 }, ...idle(7)), fill: 1, check: turns(1) },
    { name: 'After a knock', says: 'jolted on beat 5', steps: [...beats({ reset: 1 }, ...idle(3)), { in: {}, knock: true }, ...beats(...idle(4))], check: all => turns(1)(all.slice(0, 4)) ?? turns(5)(all) },
  ],
  word: ({ faults }) => (!faults[0] && !faults[1] && faults[2] ? 'knocked' : undefined),
  instead: word => (word === 'knocked' ? "It's right after a power cut, but one good knock and both roads are green." : 'There is still a way for both roads to be green.'), whatIf: ['knocked'], notice: looked,
  steps: [
    { id: 'watch', title: 'Both roads are green', body: "This chip is always in some **state**, and on every beat it goes on to the next. 0 means north is green, and 1 means east is. A register can wake up holding **anything**, so the tests start it in different ways. Pick one that fails.", hints: ['What does state hold when it wakes up full of 1s?', 'Press After a power cut.'], done: g => g.did.has('found') },
    {
      id: 'blame', title: 'A state that nobody planned', body: "**state** has two bits, so it can be 0, 1, **2 or 3**. The code says what to do in 0 and in 1. It woke up in 3. What happens then?", hints: ['Look at the lines between case and endcase.', 'Is there a line for 3?'],
      choices: [{ label: 'It counts down to 0', reply: 'Nothing tells it to. Look at the chart: it never changes.' }, { label: 'It stays there for ever', did: 'blamed' }, { label: 'It goes to 1', reply: 'Only state 0 goes on to 1.' }], done: g => g.did.has('blamed'),
    },
    mendCode('A way back from anywhere', 'There are two cures, and a careful designer uses both. A **reset** puts the chip in a known state when the power comes on. And a **default** in the case says where to go from any state that nobody planned.', 'The input called reset is there already, but nothing uses it.', "Before endcase, add a line: default: state <= 2'd0;"),
    { id: 'works', title: 'One road at a time', body: "Wherever it wakes up, and whatever jolts it, it's back in step by the next beat. A thing that goes from state to state like this is a **state machine**, and nearly everything that has to do things in order is one.", hints: ['Did you use the reset, the default, or both?', KEEP], choices: [{ label: 'Would a reset have been enough?', did: 'carry-on' }], done: g => g.did.has('carry-on') },
    ...whatIf<Page>({
      body: 'Say you use the reset, and leave the default out. The reset is only pressed when the power comes on. Then somebody **knocks** the box in the middle of the day. What happens?', hint: 'Who presses reset in the middle of the day?', right: 'Both stay green', wrong: ['It rights itself on the next beat', 'The knock does nothing'],
      how: 'Change the code, or let the button do it.', howHints: ['Look at the third test.', 'Press Draw it for me.'], draws: LIGHTS(true, false), seen: g => g.word === 'knocked',
      because: "The reset saw it safely through the power cut, but nobody was there to press it after the knock. In real chips a stray particle from space can flip a bit, so this isn't as silly as it sounds. This is an **FSM**, a finite state machine, and going home from 2 or 3 is **illegal state recovery**. Giving each state a flip-flop of its own is **one-hot**. If what comes out depends only on the state it's a **Moore** machine, and if the inputs have a say too it's a **Mealy** one.",
    }),
    ending('The crossroads is safe', "You asked about the states that weren't meant to happen. Those are where the accidents are.", UNFOUND, 'code'),
  ],
  early: early('There is never a green light on both roads', BACK),
};

const POST = (full: string) => `module post(
  input clk, input put, input take,
  input [7:0] parcel,
  output [7:0] next,
  output full, output empty
);
  reg [7:0] shelf [0:3];
  reg [1:0] in, out;
  reg [2:0] count;

  assign full = ${full};
  assign empty = count == 0;
  assign next = shelf[out];
  wire puts = put && !full;
  wire takes = take && !empty;

  always @(posedge clk) begin
    if (puts) begin
      shelf[in] <= parcel;
      in <= in + 1;
    end
    if (takes) out <= out + 1;
    count <= count + puts - takes;
  end
endmodule`;
/** Follows every parcel that was taken in, and sees that each comes out in its turn. */
const follows = (steps: Clock[], shelves = false) => (all: Beat[]) => {
  const queue: number[] = [];
  let most = 0;
  for (let beat = 0; beat < all.length; beat++) {
    const { full, empty, next } = all[beat]!, { put, take, parcel } = steps[beat]!.in;
    if (take && !empty) { const due = queue.shift(); if (next !== due) return { beat, says: due === undefined ? 'it hands out a parcel that nobody sent' : `it hands out parcel ${next}, and it's the turn of ${due}` }; } else if (take && queue.length) return { beat, says: `it says there's nothing there, and parcel ${queue[0]} is waiting` };
    if (put && !full) queue.push(parcel!);
    most = Math.max(most, queue.length);
  }
  return shelves && most < 4 ? { beat: all.length - 1, says: `it only ever used ${most} of its 4 shelves` } : null;
};
const QUIET = beats({ put: 1, parcel: 11 }, {}, { take: 1 }, { put: 1, parcel: 12 }, { put: 1, parcel: 13 }, { take: 1 }, { take: 1 }, {}), BUSY = beats(...[21, 22, 23, 24, 25, 26].map(parcel => ({ put: 1, parcel })), ...Array.from({ length: 6 }, () => ({ take: 1 })));
export const post: CodeJob = {
  bench: 'code', id: 'post', district: 6, name: 'post office',
  note: "It's fine all year. Then it's the week before the holidays, and somebody's parcel just isn't there any more.",
  drawing: POST('count > 4'), shows: ['put', 'parcel', 'take', 'next', 'full'], heads: ['The tests', 'Should', 'Do they?'],
  exams: [
    { name: 'A quiet day', says: 'one or two at a time', steps: QUIET, check: follows(QUIET) }, { name: 'A busy day', says: 'six arrive in a row', steps: BUSY, check: follows(BUSY) }, { name: 'Every shelf is used', says: 'four fit, so four go in', steps: BUSY, check: all => (follows(BUSY)(all) ? null : follows(BUSY, true)(all)) },
  ],
  word: ({ faults }) => (!faults[0] && !faults[1] && faults[2] ? 'early' : undefined),
  instead: word => (word === 'early' ? 'No parcel is lost now, but one of the shelves always stays empty.' : 'There is still a day when a parcel goes missing.'), whatIf: ['early'], notice: looked,
  steps: [
    { id: 'watch', title: 'Fine on a quiet day', body: "Parcels wait here in a queue: the first in is the first out. There are **four shelves**, and when all of them are taken it should say it's **full**, so that nobody brings another. Pick the test that fails.", hints: ['How many parcels arrive in each test?', 'Press A busy day.'], done: g => g.did.has('found') },
    {
      id: 'blame', title: 'The fifth parcel', body: "Six parcels came. Five were let in, though there are only four shelves, so the fifth went on top of the first. Find the line that decides whether it's full. When is **count > 4**?", hints: ['Count the parcels: when four are in, is 4 greater than 4?', 'It says "full" when there are already too many.'],
      choices: [{ label: 'With four on the shelves', reply: "4 isn't greater than 4, so it still says there's room." }, { label: 'Only once five are in', did: 'blamed' }, { label: 'Never', reply: 'It does say it in the end. Look at the chart.' }], done: g => g.did.has('blamed'),
    },
    mendCode('Full means full', "It has to say it's full as soon as the fourth parcel is in, and not one later. Change that one line.", 'What does count hold when every shelf is taken?', 'Change count > 4 to count == 4.'),
    { id: 'works', title: 'Nothing goes missing', body: "One mark out, and it passed every quiet day of the year. A test that never fills the shelves can't tell you what happens when they're full. So a tester's first question is always: **what's the worst that could turn up?**", hints: ['Compare the first two tests.', KEEP], choices: [{ label: 'What if it says so one early?', did: 'carry-on' }], done: g => g.did.has('carry-on') },
    ...whatIf<Page>({
      body: 'To be on the safe side, say it calls itself full at **three**. What happens on a busy day?', hint: 'Would anything be lost? Would anything be wasted?', right: 'Nothing lost, one shelf wasted', wrong: ['The third parcel is lost', 'Just the same as at four'],
      how: 'Change the 4 to a 3, or let the button do it.', howHints: ['Look at the third test.', 'Press Draw it for me.'], draws: POST('count == 3'), seen: g => g.word === 'early',
      because: "It's safe, and it's a shelf that somebody paid for. The first two tests would never have told you: it took a third one to ask. A queue like this is a **FIFO**. Saying \"I'm full\" is **back-pressure**, and passing something on only when both sides agree is a **handshake**. The tests are a **testbench**, each thing they insist on is an **assertion**, and how much of the design they've stirred up is their **coverage**. **Formal checking** goes further, and tries to prove that no day at all could break it.",
    }),
    ending('Every parcel arrives', "You didn't trust the quiet days.", UNFOUND, 'code'),
  ],
  early: early('No parcel goes missing', BACK),
};

/** What the door should do: open for the three beats after a knock, and shut on a reset. */
function doorShould(steps: Clock[], from = 0): (number | undefined)[] {
  let left = 0;
  return steps.map((s, i) => { const open = i < from ? undefined : +(left > 0); left = s.in.reset ? 0 : s.in.knock ? 3 : Math.max(0, left - 1); return open; });
}
const exam = (name: string, says: string, steps: Clock[], more: Partial<Exam> = {}): Exam => ({ name, says, steps, check: wants({ open: doorShould(steps, 1) }), ...more });
export const door: CodeJob = {
  bench: 'code', id: 'door', district: 6, name: 'town hall door',
  note: "Nobody's ever written this one down. It should open when somebody knocks, and not stay open all winter.",
  drawing: `module door(
  input clk, input reset, input knock,
  output open
);
  // Yours to write. This door never opens.
  assign open = 0;
endmodule`, shows: ['reset', 'knock', 'open'], heads: ['The tests', 'Should', 'Do they?'],
  exams: [
    exam('It stays shut', 'nobody knocks', beats({ reset: 1 }, ...idle(4))), exam('Open for three beats', 'one knock', beats({ reset: 1 }, { knock: 1 }, ...idle(6))),
    exam('Three more', 'a knock while it\'s open', beats({ reset: 1 }, { knock: 1 }, {}, { knock: 1 }, ...idle(5))), exam('Reset shuts it', 'even while it\'s open', beats({ reset: 1 }, { knock: 1 }, {}, { reset: 1 }, ...idle(4))),
    exam('After a power cut', 'wakes up holding 1s', beats({ reset: 1 }, ...idle(4)), { fill: 1 }),
  ],
  instead: () => '', whatIf: [], notice: () => [],
  brief: { step: g => (isUnchanged(g) ? 'blank' : 'build'), checks: () => [] },
  steps: [
    {
      id: 'blank', title: 'A blank page', body: 'The door should open on the beat after a **knock**, stay open for **three beats**, and shut again. Another knock while it\'s open gives three more. **reset** shuts it. The code is nearly empty, and the five tests say the rest.',
      hints: ['Count down. Keep how many beats are left in a register, and let the door be open while that isn\'t 0.', 'Press Start me off. It has the register and the reset, and the knock is up to you.'],
      choices: [{ label: 'Start me off', draws: `module door(
  input clk, input reset, input knock,
  output open
);
  reg [1:0] left;   // beats still to go
  assign open = left != 0;

  always @(posedge clk)
    if (reset) left <= 0;
endmodule` }], done: () => false,
    },
    {
      id: 'build', title: g => (g.trouble ? "It can't be read yet" : 'Coming along'), body: g => (g.trouble ? `Line ${g.trouble.line}: ${g.trouble.says} If you're in the middle of typing, carry on.` : `${g.faults.filter(f => !f).length} of the ${g.faults.length} tests pass. Pick one that doesn't, and read its chart from left to right.`),
      hints: ['On each beat, one of four things happens: it\'s reset, it\'s knocked on, it counts down, or it stays at 0.', 'After if (reset) left <= 0; add two lines. First: else if (knock) left <= 3; Then: else if (left != 0) left <= left - 1;'], done: () => false,
    },
    { id: 'works', title: 'Come in', body: "Five tests, and your own words pass all of them. Somebody else could have written it quite differently, and the tests wouldn't mind. That's what they're for: they say **what** is wanted, and leave **how** to you.", hints: ['Could you do it with a case, and a state for each beat?', KEEP], choices: [{ label: 'Back to the city', leave: true }, { label: 'Start again', again: true }], done: () => false },
  ],
};
