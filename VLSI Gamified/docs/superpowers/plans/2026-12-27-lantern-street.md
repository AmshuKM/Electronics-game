# Lantern Street Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone who has never seen inside a chip opens a dark city, mends four chips by drawing on them, designs a fifth, and sees their own drawings light the street.

**Architecture:** A drawing is text, one character a square. One module edits it, and another reads a circuit out of it and settles its levels. Chips are data: a drawing, its pads, what it should do, and a story. The house's stage, paint, styles, storage and sound are shared as they are.

**Tech Stack:** As the living house: TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, three.js 0.188.0, happy-dom 21.0.4. No new packages, and one install.

**Spec:** [Lantern Street](../specs/2026-12-27-lantern-street-design.md)

## Global Constraints

- Everything new lives in `VLSI Gamified/`. The house's and lighthouse's code isn't changed, and their tests keep passing.
- A card, remark or readout may only state something that is true of the drawing on the mat.
- Any drawing that behaves as the spec's table says counts as mended. Nothing looks at which squares changed.
- Taking a mended chip apart never undoes its place in the city.
- Plain words throughout. Keyboard, touch, screen reader, reduced motion, 360 pixels wide upwards.
- Nothing is committed until the owner asks.

## Review Focus

1. **A drag that leaves the tile, or a second finger:** the stroke ends, and nothing is drawn outside. (Task 5)
2. **Power joined straight to ground:** the chip says so. It never hangs or claims to work. (Task 1)
3. **A loop of gates that never settles:** settling stops, and the wire counts as fighting. (Task 1)
4. **A stored drawing that's the wrong size, or has a rail rubbed out:** that chip starts afresh, and the others are kept. (Task 3)
5. **A repair nobody planned,** such as an alarm made of a NOR and inverters: it passes. (Task 2)

## Files

| File | Holds |
|---|---|
| `src/chip/drawing.ts` | The drawing as text: reading, changing |
| `src/chip/circuit.ts` | Reads a circuit out of a drawing, settles it, and tries every case |
| `src/game/game.ts` | One game state and the function that changes it |
| `src/chips/*.ts` | The five chips, the cards they share, and the city's card |
| `src/save/record.ts` | The saved record: checking and combining |
| `src/scene/models.ts`, `tileView.ts`, `cityView.ts` | What the chips work, the mat and the city in 3D |
| `src/ui/panel.ts`, `tray.ts`, `tags.ts`, `app.ts` | The card, the tools, the labels and keyboard, and what joins them |

---

### Task 1: Drawings and circuits

**Files:** `src/chip/drawing.ts`, `src/chip/circuit.ts`, `src/chip/chip.test.ts`

**Interfaces, produces:**

```ts
// drawing.ts
export const GREEN = 1, YELLOW = 2, RED = 4, BLUE = 8, JOINT = 16;
export type Tool = 'green' | 'yellow' | 'red' | 'blue' | 'joint' | 'rub' | 'look';
export function read(text: string): number[][] | null;            // null if it isn't a drawing
export function draw(text: string, layer: number, spots: Spot[], fixed: (s: Spot) => boolean): { text: string; refused: string };
export function rub(text: string, layer: number, spots: Spot[], fixed: (s: Spot) => boolean): string;
export const topOf: (squares: number) => number;                  // the top layer, or 0

// circuit.ts
export interface Pad { name: string; is: 'power' | 'ground' | 'input' | 'output'; at: Spot; drains?: true }
export type Level = '1' | '0' | 'weak 1' | 'weak 0' | 'fight' | 'kept 1' | 'kept 0' | 'adrift';
export function circuitOf(text: string, pads: Pad[]): Circuit;     // nets, switches, net(x, y, layer)
export function settle(c: Circuit, inputs: boolean[], was?: Settled): Settled; // { levels, hot }
export function tryAll(c: Circuit, want: (inputs: boolean[]) => boolean): Trial; // { word, rows }
```

- [x] Tests, circuits: an inverter reads as one green and one yellow switch and gives strong levels; blue over red doesn't join without a joint; a red strip that stops short leaves the strip whole; green passes a weak 1 and yellow a weak 0; a weak level through an inverter comes out strong; an output that nothing pulls keeps what it had, and drains to 0 if its pad says so; pulled both ways is a fight, and hot; power touching ground gives `'short'`; a ring of one inverter stops and counts as fighting.
- [x] Tests, drawing: green on yellow replaces it; a joint lays blue too, and is refused on a switch or over nothing; fixed squares don't change; text of uneven rows or strange letters reads as `null`.
- [x] Trial words, first that applies: `short`, `adrift`, `fights`, `weak`, `backwards`, `always on`, `never on`, `wrong`, `works`.

### Task 2: The game and the five chips

**Files:** `src/game/game.ts`, `src/chips/{shared,lamp,sign,bakery,alarm,tram,city}.ts`, `src/chips/chips.test.ts`

**Interfaces, produces:**

```ts
export type Action = { type: 'draw'; spots: Spot[]; start: boolean } | { type: 'tool'; tool: Tool } | { type: 'input'; index: number }
  | { type: 'undo' } | { type: 'choose'; index: number } | { type: 'stuck' } | { type: 'again' };
export function start(chip: Chip): Game;
export function resume(chip: Chip, saved: { drawing: string; did: string[]; step: string }): Game;
export function play(g: Game, action: Action): Game;
```

- [x] Tests per chip: as found, the trial gives the fault; the planned repair and an unplanned one give `works`; near misses give their own word; the story runs from first card to last; mending it before finding the fault shows the early card.
- [x] Before `works` the card follows the drawing. From `works` on it only moves forwards.

### Task 3: Saving

**Files:** `src/save/record.ts`, `src/save/record.test.ts`

- [x] `{ version: 1, run, sound, chips }`, used through the house's `openStore` with the key `silent-city`. Same rules as the lighthouse: a damaged entry resets only that chip, mended anywhere is mended, the newest drawing wins, and a newer version's record is left alone.

### Task 4: The mat and the city in 3D

**Files:** `src/scene/models.ts`, `src/scene/tileView.ts`, `src/scene/cityView.ts`

- [x] `TileView`: `show(game, cursor)`, `where(pad)`, `spotAt(x, y)`, `frame()`. `CityView`: `show({ next, awake, lit })`, `where(id)`, `pick(x, y)`, `towards`, `approach`.
- [x] Only what changed is rebuilt. With nothing moving on the mat, no frames are drawn. The city keeps moving gently, unless reduced motion is asked for.

### Task 5: The page

**Files:** `index.html`, `vite.config.ts`, `src/style.css`, `src/main.ts`, `src/ui/*.ts`, `src/ui/app.test.ts`

- [x] Tests in happy-dom, by pressing real buttons, drawing with a pointer and drawing by keyboard: mending each chip; the city runs the mended drawing; undo; a reload keeps an unfinished drawing; "Reset" touches one chip; a stroke ends when the finger lifts off the tile; keyboard focus is never lost.

### Task 6: Joining up and checking

**Files:** `package.json`, `tsconfig.json`, `.claude/launch.json`, `README.md`, `VLSI Gamified/README.md`

- [x] `npm run city` plays it. `npm test` and `npm run build` cover all three games.
- [x] Play all five through in a browser, at desktop and phone size, and by keyboard. Fix what's wrong.

## How it came out

- 53 tests, and each of the five played through in a browser: the lamp and sign mended by mouse, the others by keyboard. Sizes tried were 1024 by 768, 375 by 812, 360 by 740 and 740 by 360.
- **The sign goes dark, not half lit.** An uncut strip is as good as a wire, so ground wins, and only the heat gives it away. Its complaint was changed to match.
- **A narrow window looks closer at the tile**, so that squares are big enough for a finger. On the tram stop's tile they're about 17 pixels wide, which is still small. Zooming, as in the house, would mend that.
- The lighthouse's and house's speed tests can fail when both suites run at once on a busy computer. Each passes by itself, and neither game's code was changed.
