# The Foundry (district 3): design

Status: written 27 December 2026, and built the same day. The owner asked for this district from the [lesson plan](../../lesson-plan.md), so the calls below are the builder's.

It builds on [Lantern Street](2026-12-27-lantern-street-design.md) and the [Drawing Office](2026-12-27-drawing-office-design.md). Look, tone, access and saving stay as they are there.

## What this is and why

Four jobs and a commission about how a drawing becomes a thing: **a chip is printed with light, one layer on another, and the order matters.** The Drawing Office's rules got in the way. Here the learner sees why there are rules at all.

**It has failed when** the learner is putting names in order from memory. So every card shows what it did to the wafer, and a card that did nothing says so.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| A quiz: put these steps in order | Least code | Only one order is right, and nobody sees why |
| Every machine as a small scene to work by hand | Vivid | Weeks of work, and the slice through the wafer gets lost |
| **A list of steps, run on a wafer that's seen in slices (chosen)** | Any recipe can be tried, and the wafer says what came of it | Needs a simulator of growing, printing, etching and polishing |

## The bench

- **The recipe** is a row of cards under the mat. Pressing one shows the wafer as it was just after that step. The first card is the wafer as it arrived.
- **The picked card** can go earlier or later, or be taken out. Some have a time, which can be shorter or longer. New cards go in after it.
- **The slice** shows the layers from the side. Tapping it says what's there. Beside it, a key names each stuff on show.
- Every change runs the whole recipe again at once.
- It's all buttons, so keyboard and screen reader get the same bench. The slice is also described in words.

## The wafer

It's a row of columns, each with a pile of layers on it.

| Step | What it does here |
|---|---|
| Grow glass, thin glass | Only on bare silicon |
| Resist, light, develop, wash off | Light reaches the resist where the mask is clear. Developing takes the lit resist away. Too long in the light spreads it a column each side, and too short leaves it a column narrow |
| Etch | Eats one stuff from the top, wherever nothing else covers it |
| Print red, holes, blue | All five of those as one card, once 3.1 has been done by hand |
| Dope | Turns silicon green or yellow, unless red, resist or thick glass is in the way. Yellow is the heavier dose, so it wins |
| Insulate, lay blue | Follow every bump below. Blue breaks at a step as high as it is thick, and fills narrow holes |
| Polish | Takes everything above one level off |

A switch is found, not declared: two doped ends of one colour, with nothing between them but silicon that lies wholly under red on thin glass. Wires are joined where metal touches metal, red or a doped end.

**Simplified, and said on the About page:** heating, cleaning and most of a real recipe's hundreds of steps are left out, and heights are drawn far too tall.

## The four jobs and the commission

| Job | It works when | The fault |
|---|---|---|
| First wafer | Three grooves in the glass, just as wide as the mask's, and no resist left | Etched before it was developed |
| Watchmaker's switch | It's a switch, wherever the red's mask lands: left, true or right | The ends are doped first, through a mask of their own |
| Rooftop wires | The wire is whole, reaches the strip below, and keeps off the red | Nothing is polished flat |
| Bargain bin | More than half the chips are good, over many wafers | One enormous chip |
| Inverter | Both switches, all four ends joined up rightly, nothing else touching, wherever the red lands | A bare wafer |

**What if?** Light left on too long: the grooves come out wide. No thin glass: the red touches the silicon, and there's no switch. Polished too long: the wire touches the red. The chip cut very small: hardly any are thrown away, yet the wafer makes fewer calculators, because the saw takes the rest.

**The bargain bin** has a wafer seen from above. Specks fall at random, any chip with a speck is bad, and a calculator needs the same amount of circuit however it's cut. Its numbers are an average over many wafers, and the learner can look at as many as they like.

**The commission** counts masks. Seven is the plain way and six can be done, in more than one way.

## In the code

A job is a second kind of chip, with a recipe where the first kind has a drawing. Both are text, so saving needs no new version. Steps, hints and moving the story on are shared.

## Not in this release

- Districts 4 to 7
- Drawing masks, or more than one floor of wire
- FinFETs and other modern switches, beyond a mention
