# The Boathouse Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone who has never coded opens a dark lighthouse, mends four machines by changing their programs, and sees their own programs running in it.

**Architecture:** A compiler turns the sheet's C into simple instructions, and a chip runs them on its own clock. Machines are data: a program, a trial that says what a program does, and a story. The house's stage, paint, card, sound and storage are shared, with small changes to let them take a second game.

**Tech Stack:** As the living house: TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, three.js 0.188.0, happy-dom 21.0.4. No new packages, and one install.

**Spec:** [The boathouse](../specs/2026-12-25-boathouse-design.md)

## Global Constraints

- Everything new lives in `embedded systems/`. Changes to the house's files stay small, and its tests keep passing.
- A card, remark or readout may only state something that is true of the program on the chip, or that has just been checked.
- Any program that behaves as the spec's table says counts as mended. Nothing looks at which characters changed.
- A program that can't be read is never loaded, and nothing a learner types can hang or break the page.
- Pins follow the Pico: no output until `gpio_init` and `gpio_set_dir`, and a weak pull towards 0 to start with.
- Each line takes 20 microseconds. Whole numbers are 32 bits and wrap.
- Taking a mended machine apart never undoes its place in the lighthouse.
- Plain words throughout. Keyboard, touch, screen reader, reduced motion, 360 pixels wide upwards.
- Nothing is committed until the owner asks.

## Review Focus

1. **A program that never waits, or calls itself for ever:** the page stays quick, and the chip stops with a reason. (Tasks 1 and 2)
2. **A sheet that's empty, half-typed or full of pasted code:** a plain message with a line number, never a crash. (Task 1)
3. **Editing while the chip runs, then leaving without loading:** the words are still there on return, and the sheet says the chip has the old program. (Tasks 3 and 5)
4. **A repair nobody planned,** such as swapping the branches or counting down: it passes. (Task 3)
5. **A finger that slides off a held button, or a tab that goes into the background:** the button comes back up, and time doesn't leap ahead. (Task 6)

## Files

| File | Holds |
|---|---|
| `src/chip/compile.ts` | C text in; instructions or a plain-words mistake out |
| `src/chip/chip.ts` | Runs a program: pins, clock, memory, record of every change |
| `src/game/game.ts` | One game state and the function that changes it |
| `src/machines/*.ts` | The four machines, the trials they share, and the lighthouse's card |
| `src/save/record.ts` | The saved record: checking and combining |
| `src/scene/models.ts`, `benchView.ts`, `towerView.ts` | The parts, the mat and the lighthouse in 3D |
| `src/ui/sheet.ts`, `strip.ts`, `panel.ts`, `tags.ts`, `app.ts` | The program, the pin record, the card, the labels, and what joins them |
| House: `stage.ts`, `store.ts`, `sound.ts` | Take their views, record and notes from whoever is asking |

---

### Task 1: Reading C

**Files:** `src/chip/compile.ts`, `src/chip/compile.test.ts`

**Interfaces, produces:**

```ts
export interface Mistake { line: number; says: string }
export interface Program { code: Op[]; start: number; globals: Name[]; functions: Fn[]; notes: Mistake[] } // notes: legal but suspicious
export function compile(source: string): { program: Program } | { mistake: Mistake };
```

- [x] Tests: each operator, precedence, 32-bit wrap, short-circuiting, scoping, functions, `break` and `continue`; every mistake below names its line.

| Typed | Says |
|---|---|
| no `;` | "Line 8 needs a ; at the end." |
| `LATNERN` | "Nothing here is called LATNERN. Did you mean LANTERN?" |
| `gpio_put(15)` | "gpio_put needs 2 things in its brackets: a pin and a value. This has 1." |
| `switch`, `float`, `uint` and others | "switch is real C, but this chip hasn't learned it yet." plus what to use |
| `{` never closed | names the line it was opened on |
| no `main` | "Every program needs a main. That's where the chip starts." |
| `if (x = 1)` | runs, with a note: "One = puts a value in. To compare two things, use ==." |

- [x] Implement as a hand-written lexer, a precedence-climbing parser and direct code generation. Each statement starts with a `line` instruction.

### Task 2: The chip

**Files:** `src/chip/chip.ts`, `src/chip/chip.test.ts`

**Interfaces, produces:**

```ts
export interface Chip {
  readonly now: number;                 // microseconds since it started
  readonly line: number | null;         // about to run, or being waited on
  readonly lines: number;               // how many it has run
  readonly stopped: { says: string; crashed: boolean } | null;
  readonly edges: Edge[];               // { at, pin, level }, every change on a pin
  level(pin: number): 0 | 1;
  hold(pin: number, down: boolean): void; // a button joining the pin to ground
  memory(): { name: string; value: number; type: 'int' | 'bool' }[];
  run(micros: number): void;
  step(): void;                         // one line, skipping any wait
}
export function createChip(program: Program): Chip;
```

- [x] Tests: the lantern's sheet leaves pin 15 high; an output needs setting up; unheld reads 0, pulled up reads 1, held reads 0; `step` stops on the next line and jumps waits; dividing by zero, pin 99 and endless recursion stop it with a reason; ten seconds of `while (true) {}` run in under a second.

### Task 3: The game and the four machines

**Files:** `src/game/game.ts`, `src/machines/{shared,lantern,bell,slipway,foghorn,lighthouse}.ts`, tests beside them

**Interfaces, produces:**

```ts
export interface Machine {
  id: MachineId; name: string; note: string; program: string;
  parts: Part[];                        // what's on the mat, and its pin
  seconds: number;                      // how much time the strip shows
  trial(program: Program): string;      // 'works', or a word for what it does instead
  instead(trial: string): string;       // what the card says for each of those words
  steps: Step[]; early: Step;
  notice(g: Game): string[];
}
export function play(g: Game, action: Action): Game;
export function pass(g: Game, micros: number): Game; // time going by; the same object back if the story hasn't moved
```

- [x] Tests per machine: as found, the trial gives the fault; three different repairs give `works`; two near misses each give their own word; the story runs from first card to last; mending it before finding the fault shows the early card.
- [x] Before `works` the card follows the program on the chip. From `works` on it only moves forwards.

### Task 4: Saving

**Files:** `src/save/record.ts`, its test; house `src/save/store.ts`

- [x] `openStore(storage, key, { empty, parse, merge })`, with the house's own as defaults. Same rules as the house: damaged entries reset only that machine, mended anywhere is mended, newest sheet wins, and a newer version's record is left alone. A sheet is at most 20,000 characters.

### Task 5: The page

**Files:** `index.html`, `src/style.css`, `src/main.ts`, `src/ui/*.ts`, `src/ui/app.test.ts`; house `src/ui/sound.ts`

- [x] Tests in happy-dom, by pressing real buttons and typing on the sheet: mending each machine; a mistake is shown and not loaded; unsaved typing survives a reload; "Reset" touches one machine; keyboard focus is never lost.

### Task 6: The mat and the lighthouse in 3D

**Files:** `src/scene/*.ts`; house `src/scene/stage.ts`

- [x] `stageFor(canvas, calm, mat, room)` takes its two views. The house's `createStage` calls it, and keeps its own shape.
- [x] The lighthouse runs each mended program on its own chip. A frame never passes more than a tenth of a second.

### Task 7: Joining up and checking

**Files:** `package.json`, `tsconfig.json`, `.claude/launch.json`, `README.md`, `embedded systems/README.md`

- [x] `npm test` and `npm run build` cover both games.
- [x] Play all four machines through in a browser, at desktop and phone size. Fix what's wrong.
