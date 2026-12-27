# Lantern Street (district 1): design

Status: written 27 December 2026. The owner asked for a plan and then the building, so the calls here are the builder's. Built the same day.

Companions: the [lesson plan](../../lesson-plan.md) for where this fits, and the [living house](../../../../docs/superpowers/specs/2026-12-25-living-room-design.md) and [boathouse](../../../../embedded%20systems/docs/superpowers/specs/2026-12-25-boathouse-design.md) for the look, tone and rules it borrows.

## What this is and why

The first street of the silent city: four chips that were drawn wrong, and a blank one. It teaches someone who has never seen inside a chip that a chip *is* a drawing, and that a red strip crossing another strip is a switch.

**It has failed, even if it all works, when:**

- it feels like a quiz with nice pictures
- people finish by copying the hint without seeing why
- the simulator says something a real chip wouldn't
- someone draws a sensible gate and the game just says no

## Not in this release

- Districts 2 to 7. Their buildings stand in the city, dark.
- Design rules, sizes, delays, or anything that depends on time
- Accounts, or saving anywhere but this browser

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| Drag switches and wires as symbols | Familiar from circuit diagrams | Hides what's special about chips. Layout has to be taught again in district 2 |
| Describe everything in Verilog | One bench for the whole course | A beginner writes words about switches they've never met |
| **Draw the layers, and work out the circuit from them (chosen)** | The drawing is the chip, so any arrangement that works is right. District 2 needs the same bench | The most new code: a tool that reads a circuit out of a picture |

## What the learner experiences

**The city.** A painted model on a round base at dusk: a tram stop, a street lamp, a shop, a bakery and a bank, with the other districts dark behind. The suggested next one glows, and nothing is locked.

**The mat.** The same green mat as the house. The chip lies on it as a dark tile, with the strips standing on it in painted layers. The thing it works, such as the lamp, is at the back.

**The tray.** Green strip, yellow strip, red strip, blue wire, joint, rub out, look, and undo.

- Dragging draws. Every change is tried at once, so there's nothing to load.
- **Rub out** takes the top layer from the first square, and only that layer for the rest of the stroke.
- **Look** says what's on a square and what it carries, and lights up everything joined to it.
- The rails and pads are fixed.

**The inputs** are labels on the mat that can be pressed, such as "Daylight: 0".

**The table** on the card lists every case, what the output should be and what it is, with the present case marked.

**The card** works as in the other two: one small step at a time, a "Stuck?" button that never counts, and nothing sensible refused. It judges what the drawing does, not which squares changed.

**The payoff.** The city runs the learner's own drawing. The latest one that worked is kept there, even when they break it again on the mat.

## Reading a drawing

- Strips and wires of one colour join where their squares share an edge. Different colours never join by touching.
- A joint joins the blue wire to whatever is under it. It can't sit on a switch.
- Red on green, or red on yellow, is a switch. It cuts the strip in two. Green lets current through while its red is 1, and yellow while its red is 0.
- Green passes a strong 0 and a weak 1. Yellow passes a strong 1 and a weak 0.

| A wire is | When | Works a switch as |
|---|---|---|
| Strong 1 or 0 | Something pulls it one way | Itself |
| Weak 1 or 0 | It's only pulled through the wrong kind | Itself |
| Fighting | It's pulled both ways | Neither, so both kinds may be letting some through |
| Adrift | Nothing pulls it | Whatever it had last, or nobody knows |

An output that works a lamp directly drains to 0 when nothing pulls it. If adrift wires with different charges get joined, the biggest one wins.

**What's simplified** is said in the game: no sizes or delays, one thickness for every strip, no wells, charge that never leaks away, and a stray charge decided by the biggest wire.

## The four chips and the commission

| Chip | Inputs | It works when |
|---|---|---|
| Street lamp | Daylight | Lit at 0, dark at 1 |
| Shop sign | Daylight | The same, always pulled one way and never both |
| Bakery window | Open | Fully lit at 1, fully dark at 0 |
| Night alarm | Front door shut, back door shut | Rings unless both are 1, always pulled |
| Tram stop lamp | Two buttons | Lit when either is 1, or both |

For all of them: power never joins ground, and no output is weak, fighting or adrift in any case. Nothing that works a switch may be adrift either.

The commission's checklist: right in all four cases; always pulled; never fighting; strong. There's no score. After passing, the card says how many switches it took, and that six is the usual number.

## Look, sound and access

Everything carries over: dusk turning to lamplight, tomato, mustard and teal, hand-cut lettering, paper cards, short physical sounds and shapes drawn in code. So do the rules: keyboard, touch, screen reader, reduced motion, 360 pixels wide upwards, and nothing that flashes.

**Never colour alone.** Layers differ in height and texture as well as colour, a wire that carries a 1 has a bright line down it, and Look says it all in words.

**By keyboard**, the tile takes the focus. Arrow keys move, Space or Enter uses the tool, and Shift with an arrow draws. Each square is described as it's reached.

## Calls made while writing this up

1. Changes are tried at once. The lighthouse needs Load because a real chip does. Here the gap between drawing and making is district 3's subject.
2. Progress sits in the browser beside the others', and none can touch another's.
3. It shares the house's packages and drawing code, so there's one install for all three. It doesn't use the lighthouse's code, so either can change without breaking the other.
