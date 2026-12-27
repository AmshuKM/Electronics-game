# The Town Hall (district 6): design

Status: written 27 December 2026, and built the same day. The owner asked for this district from the [lesson plan](../../lesson-plan.md), so the calls below are the builder's. Look, tone, access and saving stay as they are in the five before it.

## What this is and why

Four jobs and a commission about one idea: **nobody draws a billion switches. They write down what should happen, and test it.** Every fault is one that real beginners make, in the language that real designers use.

**It has failed when** the learner reads the code as things done one after another, or trusts it because it ran once.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| Blocks to drag together | No typing mistakes | Hides the very marks that the lessons are about, such as `=` and `<=` |
| A real Verilog tool, compiled for the browser | All of the language | Many megabytes, and messages that nobody new could read |
| **A small Verilog of our own, with an editor (chosen)** | Plain messages, and any code that behaves counts | A subset. The About page says so |

## The Verilog

One module of up to 16-bit signals, with `reg`, `wire`, `localparam`, small arrays, `assign`, `always @(posedge clk)`, `always @(*)`, `if`, `case`, both kinds of assignment, and the usual operators.

- On a beat, `=` takes effect at once and `<=` waits for the end, as in the real thing. Between beats, everything else settles.
- An `always @(*)` that leaves something out keeps the old value, and is named as a latch.
- A register may wake up holding anything, so tests can start it with all 0s or all 1s.
- A mistake in the writing gives a line number and a plain sentence.

## The bench

- **The code** is an ordinary text box, so the keyboard, undo and screen readers work as they do anywhere. Every change runs all the tests.
- **The tests** are cards that pass or fail. Picking one shows its chart, and plays it on the mat, where the chip has a plate for everything that goes in and comes out.

## The four jobs and the commission

| Job | It works when | The fault | The surprise |
|---|---|---|---|
| Ballot counter | Two totals change places | `=` where `<=` is needed | With `<=`, the order of the two lines makes no difference |
| Lift | It goes home when nobody calls | An `if` with no last `else` | A default put last wins over everything before it |
| Crossroads | Never both green for long, after a power cut or a knock | A state that nobody planned for | A reset alone doesn't save it from a knock |
| Post office | No parcel is lost on a busy day | It says it's full one parcel too late | One too early loses nothing, and wastes a shelf |
| Town hall door | Open for three beats after a knock | An empty module | Only the tests say what's wanted |

## Not in this release

District 7. Several modules, delays, `initial`, and tests that the learner writes: here the tests are given, and the cards say what makes them good ones.
