# Hallway and kitchen (rooms 2 and 3): design

Status: approved by the owner on 26 December 2026 ("Go for it. And merge it as well."). The lighthouse has been joined into `main`, at cbf488c. Steps 1 and 2 are built and merged. Step 3, the kitchen, was built on 27 December 2026.

Companions: the [course map](../../course-map.md), the [living room design](2026-12-25-living-room-design.md) for everything these rooms inherit, and three pictures from throwaway mockups: the [hallway](../../../mockups/hallway.jpg), the [kitchen](../../../mockups/kitchen.jpg) and the [new mat on a phone](../../../mockups/timer-mat.jpg).

## What this is and why

The next two rooms of the living house, and the bigger simulator they share. The living room taught someone to find a fault in a circuit that holds still. These rooms are about circuits that notice, wait, remember, move and measure.

The owner asked to cover more at once: "Everything looks good. Let's move forward with the making of the game. Now let's cover more topics at once." So this is one design for ten projects, approved once and built in three big steps.

By the end of room 3, a learner can take a gadget with a chip in it, work out which half is lying, prove it with a meter or a graph, and design something that reacts to the world.

## What success looks like

- The owner can play each room from start to finish on their phone, without help and without zooming to hit something.
- Someone who has only done the living room can finish the hallway.
- In the kitchen, someone who is lost can always get back to being shown what to do, without feeling told off.
- Nothing on a card is ever untrue of the circuit on the mat, including while it's changing.

**It has failed, even if it all works, when:**

- the graph feels like a science lesson, and not like finding something out
- the learner waits for the simulator more than they think
- a chip is a black box that they rewire until it works
- the kitchen feels like the hallway with the help taken away

## Not in these rooms

- Accounts and sign-in, which the owner has set aside. Progress stays on each device.
- The oscilloscope, which belongs to the music room. These rooms get one simple paper graph.
- More than one kind of transistor, or how a transistor works inside.
- Languages other than English.
- Any circuit that needs a second chip or a bigger mat.

## Ways we considered building the simulator

Room 1's simulator solves circuits that hold steady, where every part has two ends. These rooms need things that change over time, and parts with three and eight legs.

| Way | Good | Bad |
|---|---|---|
| **A bigger one of our own (recommended)** | Small, about as big as one gadget's story. Answers while the learner is still pressing. Uses the same simple parts as room 1, so its answers match what the cards already teach | We have to prove it right ourselves |
| [CircuitJS](https://github.com/sharpie7/circuitjs1) | Live, well known, has every part we need | Its GPL licence would cover our game too. It's a whole app with its own drawing, so every reading would have to be fished out of it |
| ngspice, the professionals' engine, [packed for browsers](https://www.npmjs.com/package/eecircuit-engine) | The most trusted answers there are | 43 MB unpacked, when our whole download target is 1 MB. It runs a finished script and reports back, so nobody can press a button halfway through |

The living room keeps its own simulator, untouched. All of its cards were checked against it, and it's faster for circuits that hold still. The two are tested against each other instead (see "How the simulator is checked").

ngspice is still useful as a second opinion on the builder's own computer. It would never be part of the game or its installation.

## The simulator

**What it does.** It takes the parts and which posts their legs touch, then steps forward through time in steps it chooses itself: tiny when something is happening fast, long when nothing is.

**What the rest of the game may ask it.** The doorway from room 1 stays, and gains time:

```ts
type SimPart = { id: string; legs: PostId[] } & (...)   // two legs, three, or eight
interface Live {
  readonly seconds: number;
  readonly now: Reading;                 // volts(post, from) and amps(id, leg), as before
  go(seconds: number): Happening[];      // runs on, and says what happened on the way
  change(parts: SimPart[]): void;        // a part was moved or pressed. Capacitors and motors keep what they had
}
```

A `Happening` is a plain fact with a time: a chip's output went low, a transistor died, a voltage crossed a line that a card had asked about.

**How each part behaves.** The aim is a real part's behaviour in the fewest rules, so a card can explain any reading.

| Part | How it behaves |
|---|---|
| Battery, wire, bulb, resistor, LED | Exactly as in room 1 |
| Capacitor | Holds its charge. A leaky one also has a resistor across it. One over 1 µF pops if it's backwards by more than 1 V for a second |
| Transistor (NPN) | Lets through up to 200 times the current into its middle leg, and drops about 0.1 V when fully on. The middle leg sits at 0.7 to 0.8 V when it's working. It doesn't switch off sharply below that: every 0.06 V less means ten times less current. So it already passes 1 mA at 0.66 V, and a trickle of 0.04 mA at 0.57 V. It dies, stuck on, above 45 V or if it averages more than 0.6 W for about a second |
| Diode | One way only, and drops about 0.7 V |
| Motor | A coil with resistance, plus a wheel with weight and drag. Turning, it pushes back against the battery |
| Timer chip (555, the low-power kind) | Its real three resistors, two comparators and one memory. Its output drops a little under load, as a real one does. If it loses power, it waits a tenth of a second before starting again |
| Comparator, op-amp | Two in a chip. The comparator can only pull its output down. The op-amp's output stops at the battery's own limits |
| Light and temperature sensors | Resistors whose value follows the light or the warmth |
| Fuse | Pops when more than 2 A lasts for a hundredth of a second, so filling a capacitor doesn't set it off |

**How accurate it must be.** Voltage within 0.05 V and current within 1 mA, as in room 1. Times and motor speeds within 2% of the engine run at a much finer step. A real build won't match that closely, because real parts vary far more. "What a teacher must check" says where that shows.

**How the simulator is checked:**

1. Against sums with known answers: a charging capacitor, a coil, a timer's one shot, a timer that repeats, a transistor's gain, and its middle leg's voltage from a millionth of an amp to 20 mA.
2. Against room 1's simulator, on every reading in the living room design and thousands of random mats of room 1 parts.
3. Against the tables below, which become automatic tests.
4. Against itself at a much finer step, on random mats of all the new parts.

This was tried for this design. A throwaway simulator outside the repository matched the known sums to 0.003 V, 0.6 mA and 0.3% on time. The five trickiest results were worked out again from hand-written equations in another language. They agreed to within 4% on motor speed, 3% on the scale and 0.1 °C on the fridge.

A separate check then ran nine of the ten circuits through another program, and found two faults in the throwaway simulator. Its transistor turned on about 0.17 V too early, and it added a stray 2 mV to the scale. Both are corrected, every table here was run again, and the transistor now follows the standard law to within 0.002 V. The repairs all still work with transistor gains from 100 to 400. Hand-written equations have since checked the hand mixer and the cooker fan too, to within 1% of full speed and 4 mA. They found one more fault, now corrected: the throwaway simulator stopped any wheel that was turning very slowly.

**The mixer and the cooker fan, the two circuits that check left out,** were worked out again on 26 December 2026 from hand-written equations, with no circuit engine at all. Speeds, pulse lengths and pass lines agree to within 2%, but for one row. One column was wrong and is corrected below: the mixer's battery current had been 73, 46 and 18 mA. The throwaway simulator had counted each step's current at the step's end, and a motor's current is always rising while a pulse is on. Two separate sums, one of them without any steps, give 69, 44 and 17.

**The real simulator then ran every table here,** and three more numbers were corrected, each checked by hand as well. None of them changes what passes, or what a learner does:

- The doorbell's 220 µF and 470 µF times were up to 5% too long, because the throwaway noticed the volume dropping one step late. 220 µF is 2.2 s x ln(5.2 / 1.35), which is 3.0 s, and not 3.1.
- The cooker fan with 1000 ohms creeps round at 11% when it's cold. The throwaway stopped any wheel turning slower than half a radian a second. It still fails, for not being strong enough when it's hot.
- With nothing to bring its answer back, the scale isn't slammed to full by any weight at all: 0.1 kg reads about a sixth of full. Half a kilogram does it.

**How it stays fast on a phone.** The throwaway version was timed in Chrome on this computer, then with the computer slowed 4 and 6 times to stand in for phones.

| What | Here | Slowed 4 times | Slowed 6 times |
|---|---|---|---|
| Hand mixer, the hardest circuit, each second of its life | 0.16 s | 0.62 s | 0.90 s |
| Stair light, 20 seconds | under 0.01 s | under 0.01 s | under 0.01 s |
| Porch light, two whole evenings and nights | 0.02 s | 0.04 s | 0.07 s |

Only fast pulses cost anything. Three rules keep them in hand:

- The real version must do the mixer in a quarter of the time slowed 4 times. The throwaway one was never tidied for speed, so this should be within reach.
- Once a motor's pulses repeat, the engine reuses the last one until something changes. That spares the battery too.
- If a phone still can't keep up, the mat's clock runs slower and **says so**. It never skips ahead or guesses.

Imagined trials run in small slices between frames, so the mat never freezes while a card is being worked out.

If a circuit can't be worked out, the mat goes quiet and offers to undo the last change, as now.

## The mat

**The grid stays 4 rows of 5 posts, and gains two rails.** A long brass bar runs along the top, joined to the battery's plus side, and another along the bottom, joined to minus. A real breadboard has the same rails, and schematics are drawn the same way up. All ten circuits were laid out on this grid and run from those layouts:

| Project | Parts | Wires |
|---|---|---|
| Night light | 6 | 3 |
| Doorbell | 7 | 3 |
| Stair light | 9 | 11 |
| Door alarm | 8 | 7 |
| Porch light (one passing design) | 12 | 10 |
| Desk fan | 6 | 3 |
| Hand mixer | 10 | 10 |
| Fridge alarm | 11 | 10 |
| Kitchen scale | 9 | 6 |
| Cooker fan (one passing design) | 10 | 10 |

For comparison, the toy train has 7 parts and 12 wires. Without rails, every connection to the battery would need a wire of its own.

**Where the room comes from.** A phone held upright has about 200 unused pixels above and below today's mat. The rails and the graph go there. The meter moves off the right-hand side to the top edge, where its screen becomes the graph.

**How it fits at 360 pixels wide.** The mockup holds the stair light, the busiest repair in the hallway, on a 360 by 740 screen. Its posts are 49 pixels apart across and 44 down. On today's train mat they're about 45 and 38. When a card needs more height, the graph folds down to a single line before the mat gets any smaller. Pinch-to-zoom works as it does now.

**Parts with several legs are still placed with two taps, or one.**

- **A transistor** has three legs in a line. Tap the post for its middle leg, then the post beside it for the leg that faces the lamp or motor. The third leg goes on the opposite side by itself. "Turn round" swaps the two outer legs.
- **A chip** lies across the two middle rows, as on a real breadboard, with its notch to the left. It fits in two places, and both light up when it's in hand. One tap puts it down. It only goes in that way round, and the card says that a real one can be ruined by going in backwards.
- **Leg numbers and jobs are the real ones.** All three chips have eight legs, and the comparator and the op-amp share the same leg jobs. Tapping a leg says what it does: "Leg 6: waits for 4 V." The dotted line on the graph is that same number.
- **A capacitor over 1 µF** has a plus side. A diode has a direction, like an LED.

Inside the game, every part still has just two placed ends, and the other legs are worked out from those. So moving, turning, swapping, undoing and saving all keep working as they do now.

**The battery box has its own switch.** Real ones often do. Switching it off empties every capacitor and forgets everything, which is both a safe habit and the honest way to start again.

**Things that sense have a slider,** the one the trimmer already uses: shade the light sensor, warm the fridge, put flour on the scale, turn up the hob. The doors and push buttons are tapped.

**Holding a button down matters now.** Press and hold works with a finger, a mouse or the space bar. A plain tap counts as a short press.

## Seeing change over time

**The paper.** The meter's screen gains a strip of graph paper. With both leads on, it draws the voltage between them as it happens. It fills from the left, then rolls. The lighthouse course has a paper strip too, so the two should look related.

- **One line in the hallway, two in the kitchen,** where the question is often "what goes in, and what comes out?" The second line has a blue lead of its own, and both share the black one. It's dashed as well as blue, so colour isn't the only clue.
- **Drag a finger along it** to read any moment: "3.0 V at 7 seconds". With a keyboard, the arrow keys do the same, and each reading is announced.
- **A dotted line** marks the level a chip is waiting for, once the learner has met that level.

**The clock.** Two buttons sit beside the paper.

- **Pause** stops everything. Measuring still works, and changing a part while paused is fine.
- **Speed** steps through real time, 10 times slower, 1000 times slower, and 60 times faster. Each gadget offers only the ones it needs. The desk fan's kick lasts about 30 millionths of a second, so it can only be seen at 1000 times slower.
- The speed is always written on the button. The numbers along the bottom of the paper are the mat's own seconds, whatever the speed.

**The meter gets finer in the kitchen,** showing two decimal places, and thousandths of a volt below 0.1 V. The fridge and the scale both turn on differences that one decimal place would hide. When a voltage is pulsing too fast to follow, the meter shows its average and says "average", as a real one would.

**With reduced motion on,** the line is drawn in steps once a second, and nothing rolls.

**Nothing flashes more than three times a second,** at any speed setting. That includes the fridge's chatter and the alarm's light, because faster flashing can harm some people.

**Lasting sounds are new:** the chime, the buzzers and the motors. Each one also shows (the tubes sway, the buzzer shakes, the wheel turns), because nothing may depend on hearing it.

## Keeping every word true while things change

All five earlier reviews found the same kind of fault: a sentence that was true when it was written and wasn't any more. A changing circuit makes that far easier to do. These rules are part of the design, not advice.

1. **Words never carry a live number.** Live numbers appear only on the meter, the paper and the labels. A card may quote a reading, but only as something that happened: "It got to 2.8 V, then stopped climbing."
2. **A card is asked again whenever something happens,** not only when someone taps. Each card names the facts it relies on, and those facts are what the simulator watches for.
3. **"Always", "never", "stopped" and "mended" need a trial.** The game runs an imagined copy of the mat through the whole event (press, wait, dark, light) and only then says so. Until the answer is in, the card uses words that are true either way.
4. **Nothing is blamed until swapping it would help.** That's how the torch and train cards already work. A trial costs more than a room 1 sum, so each card may run eight at most. If that isn't enough, it says something plainer.
5. **What was seen is kept as what was seen.** The notebook in the kitchen (below) writes in the past tense, with the conditions: "In daylight, the middle point read 0.2 V."
6. **A lifted capacitor is empty.** The hand empties it on the way off the mat, and the first time, the card says so.
7. **A number that fails is never rounded to look like a pass.** That's from stage 5, and it now covers seconds, degrees and speeds.
8. **No card assumes another gadget has been mended.** Nothing is locked, so "as in the night light" only appears for someone who has done the night light. Everyone else gets the idea in a sentence.

**How that's tested.** Room 1's random hunt gains time: random taps, at random moments, at random speeds. After each one, a separate checker works out from scratch whether the words are true. Each room gets its own fresh reviewer before the owner plays it.

## Help: from step by step to asking

**The hallway is step by step,** like the living room. It has the same card, the same two-step "Stuck?", and the same rule that nothing sensible is refused.

**The kitchen starts with a complaint and an open mat.** Its card has three parts:

- **The complaint,** in the words of whoever wrote the note.
- **The notebook.** Each useful thing the learner measures is written down for them: "The bridge gives 4.5 mV with the flour on it." It holds what they've found out, never what they haven't.
- **"Stuck?",** which gives three hints, one at a time: which half to look at, what to measure, then what to do.

**Nobody gets lost.** After the third hint, the card offers "Walk me through the rest", which turns the same gadget into step-by-step. It can be turned off again, and nothing counts how often it's used.

**The bridge between the two is the reading lamp coming back** (see "Something comes back broken"). The first time someone is given only a complaint, it's on the simplest circuit they know.

## The hallway: sensing and switching

It's night. There are stairs with a cupboard under them, a front door, and the kitchen door on the right. The cat has followed you, and has noticed a mouse.

All readings below come from the throwaway simulation, run from the layouts above. They'll be the simulator's test values.

### 2.1 Night light: stays on all day

- **The note:** "The toadstool by the stairs never goes off. I've stopped noticing whether it's day or night."
- **Circuit:** 4.5 V pack. A 10,000 ohm resistor above a light sensor makes a middle point, as in the train. The middle point works a transistor, and the transistor works the torch's LED and 68 ohm resistor.
- **Fault:** the transistor is stuck on. That's how they often fail.
- **Finding it:** shade the sensor and nothing changes. Measure the middle point, and it moves from 0.2 V to 0.8 V, so the sensor is doing its job. Measure across the transistor in daylight, and it's 0.0 V. A switch with no push across it is a closed switch, and nobody is telling this one to close.
- **Fix:** a new transistor. Off the mat, the meter calls the old one "stuck on".
- **What if** the sensor and the resistor swap places? It comes on in daylight and goes off at night: 20 mA by day, 0 at night.
- **In the room:** the toadstool glows on the bottom stair when it's dark, and the mouse comes out.

| | Sensor | Middle point | Across the transistor | LED |
|---|---|---|---|---|
| As found, daylight | 500 ohms | 0.2 V | 0.0 V | 20 mA |
| Mended, daylight | 500 ohms | 0.2 V | About 2 V | 0 mA |
| Mended, dark | 200,000 ohms | 0.7 V | 0.1 V | 19 mA |

It comes on as the sensor passes 1700 to 2600 ohms, which is a dim room. The "about 2 V" depends on almost nothing flowing, so no card quotes it. The cards only say that there's some push there now.

### 2.2 Doorbell: the chime cuts off instantly

- **The note:** "It goes 'd'. It's meant to go 'dinnnng'. By the time I've looked up, whoever it was has gone."
- **Circuit:** 6 V pack and push button. The button fills a 220 µF capacitor through 100 ohms. The capacitor then feeds a transistor through 10,000 ohms, and the transistor works the chime.
- **Fault:** the capacitor has dried out with age. It says 220 µF and holds 1.
- **Finding it:** this is where the paper arrives. Press, let go, and the line falls off a cliff. A good one slides down a curve. Off the mat, the meter reads "1 µF".
- **Fix:** a new 220 µF capacitor.
- **What if** you fit 470 µF, about twice as big? It holds about twice as long.
- **In the room:** the chime rings out, and a postcard drops through the letterbox.

| Capacitor | Chime at full volume for | Down to half by |
|---|---|---|
| Dried out, as found | 0.01 s | 0.02 s |
| 47 µF | 0.6 s | 0.9 s |
| **220 µF** | 3.0 s | 4.3 s |
| 470 µF | 6.3 s | 9.1 s |

### 2.3 Stair light: never turns itself off

- **The note:** "You press the button at the bottom and it lights you up to bed. Then it lights the stairs all night, for nobody."
- **Circuit:** 6 V pack, a timer chip, a push button, a 100,000 ohm resistor filling a 100 µF capacitor, and a transistor working the lamp's bulb.
- **Fault:** the capacitor leaks. It fills as far as 3 V and stalls, because it loses charge as fast as it gains it.
- **Finding it:** put the paper on leg 6. The chip is waiting for 4 V. The line climbs, bends and flattens out below the dotted line. That picture is the lesson.
- **Fix:** a new 100 µF capacitor. The light goes out after 11.0 seconds.
- **What if** the battery is tired? Shorter, longer, or the same? It's the same, 11.0 seconds, because the chip measures in thirds of whatever battery it has. That's the surprise in this one.
- **In the room:** the lamp over the stairs lights when you tap it, and looks after itself. In the room it waits longer than on the mat.

| | Leg 6 settles at | The chip is waiting for | Light stays on |
|---|---|---|---|
| As found | 3.0 V | 4.0 V | For ever |
| Mended | | 4.0 V | 11.0 s |
| Mended, tired battery (4.4 V) | | 2.9 V | 11.0 s |
| Mended, 200,000 ohms | | 4.0 V | 22.0 s |

Pressing again halfway through doesn't restart it, and the card says so if someone tries.

### 2.4 Door alarm: goes quiet when the door shuts again

- **The note:** "It's for the biscuit cupboard. Whoever it is just shuts the door again and it stops. I put a new wire in it myself last spring, and it's been like that ever since."
- **Circuit:** 6 V pack, a buzzer, a magnetic switch on the cupboard door, a "quiet" button, and two transistors that each hold the other off. When the buzzer sounds, its transistor tells the other one to stay out of the way.
- **Fault: nothing is broken.** One wire goes to the battery when it should go to the buzzer. So the second transistor is never told that the alarm is sounding, and shutting the door resets it.
- **Finding it:** every part tests fine. With the alarm sounding, the wire's end still reads 6.0 V. Nothing about the alarm ever reaches it. The note is a clue too.
- **Fix:** move one end of one wire.
- **What if** you switch the battery off and on while it's sounding, with the door shut? It has forgotten. This kind of memory needs power.
- **In the room:** the cupboard door swings, the alarm keeps going, and the cat leaves in a hurry.

| | Door shut | Door open | Door shut again |
|---|---|---|---|
| As found, buzzer | 0 mA | 29 mA | 0 mA |
| Mended, buzzer | 0.5 mA, silent | 29 mA | **29 mA** |

A door open for a hundredth of a second is enough. If "quiet" is pressed while the door is still open, it sounds again when the button is let go.

### Commission: a porch light

The note reads, roughly: "I'd like a light over the front door that comes on by itself at dusk, for about five minutes, while people are coming home. I don't want to change its batteries all winter."

**It doesn't start from an empty mat.** The timer chip and its three power wires are already there, because joining those teaches nothing new. A "Remind me" button shows the night light's and stair light's schematics.

Parts on offer: 6 V and 4.5 V packs of AA cells, the light sensor, transistors, LEDs, the bulb, capacitors of 100, 470 and 1000 µF, and resistors from 68 ohms to 2,700,000.

Four bars show how it does. They come from a trial of two whole evenings, with a dusk that takes as long as a real one:

- **On at dusk:** comes on somewhere between a gloomy afternoon and nearly dark (100 to 10 lux).
- **About five minutes:** between 4 and 6.
- **Dark the rest of the time,** including at dawn and all day, and ready again the next evening.
- **Lasts the winter:** 150 nights on one set of batteries.

"Run an evening" plays the same thing in the room in 20 seconds, with the sky going dark in the window beside the door.

| Known designs | On at | For | Nights |
|---|---|---|---|
| 33,000 ohms with the sensor, 270,000 ohms and 1000 µF | 44 lux | 4.6 min | 182 |
| 47,000 ohms with the sensor, the same timing | 26 lux | 4.6 min | 206 |
| 68,000 ohms with the sensor, the same timing | 16 lux | 4.6 min | 227 |
| 47,000 ohms, 560,000 ohms and 470 µF | 27 lux | 4.5 min | 206 |
| 47,000 ohms, 2,700,000 ohms and 100 µF | 27 lux | 4.6 min | 205 |
| 47,000 ohms, 4.5 V pack, 68 ohms for the LED | 17 lux | 4.6 min | 259 |
| **Fails:** 10,000 ohms with the sensor | 240 lux, too early | 4.6 min | 99 |
| **Fails:** 100,000 ohms with the sensor | 9 lux, too late | 4.6 min | 245 |
| **Fails:** 10,000 ohms holding up the first transistor | 22 lux | 4.6 min | 125 |

The minutes, and two of the light levels by 1 lux, were corrected on 26 December 2026. They first came from a sky that changed every 15 seconds, which made some lights last up to 0.2 of a minute too long. These come from a sky smooth enough not to matter, and hand-written balances give 4.5 to 4.6 for the three designs tried that way. No design passes or fails differently.

**The two obvious ways to join the circuits both let you down,** because a real dusk is slow and gives the chip no clear moment to start.

- **The sensor goes straight to the timer's legs.** The light stays on for 9 minutes at dusk, and comes on again at dawn.
- **The night light's transistor powers the timer.** The chip gets its power so gradually that it restarts again and again while the dusk makes up its mind. In the trials the light then stayed on for only 1 to 3 minutes. The makers don't promise what a real chip does there, so it might do anything.

**Both have been worked out a second time,** on 26 December 2026, from hand-written balances of current with no circuit engine. The first is on for 8.8 minutes at dusk and comes on again at dawn. The second starts about 340 times with 33,000 ohms above the sensor, and 360 with 47,000, before its power holds. Its light then lasts 2.6 minutes or 1.1. They agree with what's said here.

The design that works joins them with the timing capacitor itself, which passes on the change and not the level. The second hint says exactly that.

So a trial stops early if the chip keeps restarting, and the bar says so: "The timer keeps restarting at dusk." That's a fail even if the minutes come out right. It also keeps the game quick: a chip that restarted without its tenth of a second's wait did so 21,000 times in one dusk, which took 11 seconds to work out here.

Waiting costs more than lighting: about 8 mAh a day to wait, and 1.6 to light. The card says so once it passes.

**In the room:** the lantern outside comes on each evening and throws the window's shape across the floor. The kitchen door opens a crack.

## The kitchen: moving and measuring

The kitchen starts just before dawn. Each repair brings the morning a little closer, until the sun comes through the window. The cat sits where the food is.

### 3.1 Desk fan: destroys a transistor every time it stops

- **The complaint:** "It works once. I switch it off, and it won't stay off. I've put three new transistors in it."
- **Circuit:** 6 V pack, a switch, 1000 ohms, a transistor and a motor, with a diode across the motor.
- **Fault:** the diode is cracked and lets nothing through. The transistor is dead as well, but that's the result and not the cause, as with the torch.
- **Finding it:** the old transistor is stuck on, which they've met in the night light. A new one works, once. Slow the clock down 1000 times, switch off, and the paper shows a spike past 45 V, from a 6 V battery. A coil's current won't stop dead, so it shoves until something gives.
- **Fix:** a new diode. The spike becomes a step of 0.7 V.
- **What if** the lamp's bulb takes the motor's place, with no diode? No spike at all: 6.0 V. It's the coil that kicks.
- **In the room:** the fan turns, the curtain lifts, and the sky goes from black to blue.

| | Most across the transistor as it switches off | What happens |
|---|---|---|
| As found | Over 45 V | It dies, stuck on. The fan runs with the switch off |
| New diode | 6.7 V | It stops. The motor's current dies away in a quarter of a thousandth of a second |
| Diode backwards | | Current goes round the motor. The transistor overheats in a seventh of a second |

Running, the motor takes 139 mA. Starting, it takes 450 mA for a moment.

### 3.2 Hand mixer: only runs flat out

- **The complaint:** "It has a dial. The dial does nothing. There is batter on the ceiling."
- **Circuit:** 6 V pack, a timer chip that switches itself on and off, a dial, a 0.22 µF capacitor, two diodes, a transistor and the fan's motor.
- **Fault:** the small capacitor has cracked and become a plain wire. Leg 2 sits at 0.0 V, so the chip is always being told to go.
- **Finding it:** the paper on leg 3 is a flat line at 4.4 V, wherever the dial is. Leg 2 is flat at 0. Off the mat, the capacitor reads "0 ohms".
- **Fix:** a new 0.22 µF capacitor. Now the paper shows pulses, and the dial changes how long the gaps are.
- **What if** you slowed it with a resistor instead? At 1150 turns a minute, pulses take 44 mA from the battery. With a 47 ohm resistor it goes nearly as fast, at 1180, and takes 68 mA. The difference turns into heat. (This said 64 mA for the same speed, which would take a resistor that the tray doesn't have.)
- **In the room:** the whisk slows down, the batter behaves, and there's a cake.

| Dial set to | On for | Pulses a second | Turns a minute | From the battery |
|---|---|---|---|---|
| Anywhere, as found | Always | None | 1990 | 149 mA |
| 2500 ohms | 69% | 800 | 1470 | 69 mA |
| 10,000 ohms | 36% | 420 | 1150 | 44 mA |
| 50,000 ohms | 10% | 120 | 600 | 17 mA |

That makes three ways a capacitor can let you down: dried out, leaking, and shorted. The card says so.

### 3.3 Fridge alarm: chatters on and off

- **The complaint:** "It's supposed to beep if someone leaves the door open. It doesn't beep. It gibbers."
- **Circuit:** 6 V pack. A temperature sensor makes one middle point. Two equal resistors make another, which is the line to cross. A comparator chip watches both, and works a buzzer through a transistor. One big resistor runs from the output back to the line.
- **Fault:** that big resistor is 2,200,000 ohms and should be 220,000. One stripe is the wrong colour.
- **Finding it:** put both pens on the paper. The sensor's line wobbles, as the air in a fridge does, and crosses the other line again and again. The line is at 2.99 V when quiet and 3.00 V when sounding, so it hardly moves. The door alarm taught that an output can hold itself on. This one is meant to hold itself on a little.
- **Fix:** 220,000 ohms. The line now jumps by 0.07 V each time, and the wobble can't reach back over it.
- **What if** that resistor were ten times smaller again? The alarm waits until 16 °C, which is no use to the milk.
- **Where it gibbers:** as found, it keeps starting and stopping while the sensor is kept anywhere from about 8.1 to 8.6 °C. So the card asks for a little over 8 degrees, and the slider moves by a fifth of a degree.
- **In the room:** one clean beep, the door gets shut, and the cat gives up.

| Resistor back to the line | Starts at | Stops at | Switches while the fridge warms |
|---|---|---|---|
| 2,200,000, as found | 8.3 °C | 8.2 °C | About 10 |
| **220,000** | 9.1 °C | 8.1 °C | 1 |
| 100,000, also counts | 10.2 °C | 8.0 °C | 1 |
| 22,000 | 15.9 °C | 7.4 °C | Far too late |

### 3.4 Kitchen scale: the reading barely moves

- **The complaint:** "A bag of flour and a feather weigh the same."
- **Circuit:** 4.5 V pack. Four 350 ohm resistors make two middle points side by side, which is a bridge. One of the four is glued to a metal beam, and changes a little as the beam bends. An op-amp chip makes the difference bigger. Two resistors set how much bigger. A gauge like the train's shows it, but this one is full at 2.0 V, which means 5 kg.
- **Fault:** one of those two resistors, 1800 ohms, has cracked. Without it, the chip passes the signal on without making it any bigger.
- **Finding it:** with 5 kg on the pan, the bridge gives 4.5 mV. That's tiny, but it's there, so the sensing half works. What comes out is the same 4.5 mV, on a dial that needs 2 V. The fault is in the half that's meant to multiply.
- **Fix:** work out how many times bigger it has to be, and pick from the tray. It's 450 times what the bridge gave by itself. With a good resistor in, the bridge gives only 3.8 mV, since the resistor and the gauge both draw a little through it. So the chip has to multiply by about 550, and that's why 2200 ohms, at 455, reads light.
- **What if** you take the other resistor away, the one that brings the answer back to the chip? Half a kilogram is enough to slam the needle to full. Without it, an op-amp is just the fridge's comparator.
- **In the room:** the needle swings, and the recipe on the fridge can finally be followed.

| Resistor | 1 kg reads | 5 kg reads |
|---|---|---|
| Cracked, as found | 0.00 V | 0.00 V |
| 22,000 | 0.04 V | 0.20 V |
| 2200, reads light | 0.34 V | 1.75 V |
| **1800** | 0.41 V | 2.07 V |
| 220 | 1.51 V | 2.23 V, pinned |

### Commission: a cooker fan

The note reads, roughly: "Could the fan over the hob look after itself? Barely there when I'm making toast, and going for it when I'm frying."

It's a little battery fan in a pretend hood. The card says that a real cooker hood runs on mains, and stays shut.

The mat starts with a chip already powered, and the learner picks which: the timer or the comparator. The motor is a bigger one: 364 mA flat out. Four bars, from a trial that warms the hob from 20 to 80 °C:

- **Quiet when it's cold:** 55% of full speed or less at 20 °C.
- **Strong when it's hot:** 70% or more at 80 °C.
- **Follows along:** somewhere clearly in between at 50 °C.
- **Nothing cooking:** the transistor never takes more than 0.4 W. It sits in warm air, where it can shed less heat than usual.

| Known designs | 20 °C | 50 °C | 80 °C | Hottest |
|---|---|---|---|---|
| The mixer, with the sensor in the dial's place and 2200 ohms | 31% | 48% | 71% | 0.03 W |
| The same with 4700 ohms | 50% | 66% | 84% | 0.06 W |
| Two comparators, one making a ramp and one comparing it | 0% | 61% | 100% | 0.13 W |
| **Fails:** the mixer with 10,000 ohms | 68% | 80% | 92% | 0.09 W |
| **Fails:** the mixer with 1000 ohms | 10% | 29% | 51% | 0.01 W |
| **Fails:** sensor straight onto a transistor | 0% | 55% | 100% | **0.47 W** |

The last one is what most people would try first. It nearly works, and it cooks the transistor whenever the fan is neither off nor flat out. That's why pulses exist. These are the numbers as built. Five rows moved by a point or so, and nothing passes or fails differently. The two-comparator design has been laid out since. It fits the grid with 14 parts and 13 wires, and passes. Its exact circuit is below.

**In the room:** the steam from the pan leans towards the hood, faster as the ring glows brighter. The sun is up, and there's a robin on the sill.

## What counts as mended

As in the living room, anything that works counts, however it's wired.

| Project | It counts when |
|---|---|
| Night light | Off in daylight, and at least 15 mA through the LED in the dark |
| Doorbell | The chime carries on for at least 2 seconds after a short press, and is silent until then |
| Stair light | A press lights it, and it goes out by itself after 5 to 60 seconds |
| Door alarm | It still sounds after the door shuts, "quiet" stops it, and it's silent before the door opens |
| Desk fan | It starts and stops three times, it has nearly stopped 3 seconds after each switching off, and the transistor is still alive |
| Hand mixer | The dial's two ends differ by at least half of full speed |
| Fridge alarm | One clean start as the fridge warms, by 11 °C |
| Kitchen scale | 5 kg reads within 5%, half that reads about half, and an empty pan reads nothing |
| Cooker fan | All four of its bars pass. "Clearly in between" is at least a tenth of full speed from either end |
| Reading lamp | As bright as it was when it was first mended |

## Something comes back broken

**The reading lamp goes dim.** Its switch has corroded inside. The note says: "The lamp by the armchair again. It works, but I can hardly read by it."

- It happens once the hallway is finished, or once anything in the kitchen is mended, whichever comes first. It waits in the living room, and a small note on that room's label says so. Nothing else is held up.
- Only the complaint is given, with hints when asked. There are no steps.
- **Finding it:** with the switch on, there are 2.4 V across the switch. A closed switch should have none, which is what the night light taught.
- **Fix:** a new switch.

| Switch on | Across the switch | Across the bulb | Current | Bulb |
|---|---|---|---|---|
| Good switch | 0.0 V | 6.0 V | 100 mA | 0.60 W |
| Corroded switch, 40 ohms | 2.4 V | 3.6 V | 60 mA | 0.22 W |

The first repair stays mended. Its story can still be opened: the lamp then offers "The snapped wire" and "The corroded switch".

## Moving between rooms

- **Through the door.** Tapping the living room's hallway door shows a card with "Go through". The view moves up to the door, it swings open, its light fills the screen, and the next room is there. The door on is always on the right.
- **Back again.** A "Rooms" button along the top opens a small floor plan of the house, with what's mended in each room. It works from anywhere, including by keyboard.
- **Nothing is locked.** Before the living room is finished, the hallway door is shut but still opens: "This one's easier after the living room." That's how the gadgets already behave.
- **The house remembers** which room you were in.
- **The house has a time of day:** dusk in the living room, night in the hallway, and dawn in the kitchen.

**How it stays quick on a phone:**

- Each room's scene and stories are their own download, fetched when its door first glows. The living room's own download doesn't grow. Neither does its start-up time, because the bigger simulator comes with the hallway.
- Only one room exists at a time. Leaving one frees its shapes and pictures.
- Building the living room today takes 0.13 s here, 0.46 s slowed 4 times and 0.8 s slowed 6 times. So the next room is built in small slices, behind the door as it swings.
- Limits for each room: 250 separate shapes, 100,000 triangles and 40 KB compressed. The living room has 209 and 75,000. The whole game is 328 KB now, and should stay under 600 KB with both rooms.
- The hallway mockup draws its stairs and floor carelessly. The real one has to join them up to meet these limits.

## Older progress

- **The record goes from version 4 to 5.** Versions 1 to 4 are read exactly as now. Living room mats keep their old grid without rails, so every saved mat still opens as it was left.
- **An older tab** sees a newer record, says so, and leaves it alone, as now.
- **New in the record:** the new parts, the two rails, five hallway and five kitchen projects, the returned lamp, and which room you were in.
- **Not in the record:** how full a capacitor was, or where the clock had got to. A reopened mat starts with the battery just switched on. The notebook is kept, because it's in the past tense.
- **Anything unreadable** resets only its own gadget.
- "Start over" clears every room, and asks first.

## Safety

**On screen:**

- Ordinary AA and AAA batteries only, 4.5 V or 6 V. Nothing plugs in, nothing charges, and no lithium cells.
- **A capacitor in backwards** warms up, and pops after a second. The card says why, and that a real one can burst.
- **The desk fan** shows over 45 V. The card says it lasts millionths of a second, and that bigger motors and coils can give a nasty jolt.
- **The door alarm** guards biscuits. It's never called security.
- **The fridge alarm** never says what temperature is safe for food.
- **The cooker hood** is a pretend one, and its card says that real ones are mains and stay shut.
- **The desk fan, the hand mixer and the fridge alarm** are things that most people have a mains version of. Each one's last card says never to open up one that plugs into the wall, and so does "About".

**Building for real.** As in room 1, only the commissions get a printed page, and it's always optional.

- **The porch light** is built on a breadboard and used indoors, or somewhere dry. Its page offers only a timing pair that someone has built and timed. That includes 2,700,000 ohms with 100 µF, which must not be offered otherwise. A passing design with another pair gets one that has been built, and the page says so.
- **The cooker fan's page is for a desk fan that speeds up as you warm its sensor with your fingers.** Batteries, wires and a breadboard don't belong over a hob. Fingers warm it far less than a hob does, so the page needs values of its own, which aren't worked out yet.
- **Soldering starts here, but only as an extra:** two wires onto a motor. Clips do the same job. The page covers burns, fumes and washing hands.
- **Neither page is shown until someone has built that project from it.** These circuits depend on real parts far more than a book light does.

## Simplifications we admit to

"What's simplified" gains these, in plain words:

- Every transistor here has the same gain. Real ones vary by four times or more.
- The op-amp is perfect. A real one needs its zero set.
- Each chip has a small capacitor across its power legs built in. On a breadboard you add your own.
- The comparator and op-amp have a second half that these gadgets don't use.
- The porch light's sensor can't see the porch light. A real one has to be pointed away from it.
- Motors have no stiction, sparks or gears.

## What a teacher must check

Every word, as before. These are the claims about the real world that a simulation can't settle:

1. A tired or overloaded transistor often fails stuck on.
2. A small motor's kick is about a ten-thousandth of a joule. A real transistor might survive many of them. In the game it always dies at 45 V, which is what a common one is [rated for](https://www.farnell.com/datasheets/1789499.pdf).
3. The doorbell's 3 seconds depends on the transistor. Real ones vary: the same circuit gave 2.8 to 6.0 seconds across a normal range.
4. Capacitors do dry out with age. Leaking is [mostly a problem for ones left unused](https://www.navsea.navy.mil/Portals/103/Documents/NSWC_Crane/SD-18/PDFs/Products/Capacitors/CapacitorsFailureRevA.pdf) for a long time, so the stair light needs a story that fits.
5. How a big capacitor behaves backwards at 6 V, and how strong the warning should be.
6. A real capacitor may leak enough to stretch five minutes, or never finish. That goes for all three timing pairs in the porch light's table, not only the 1000 µF one, because the usual limit on leakage grows with the size. With a tenth of that limit, every pair ran for 6.2 to 6.4 minutes, which is outside the 4 to 6 it needs.
7. The usual light sensor contains cadmium. [Sources disagree](https://www.adafruit.com/products/161) about where it can still be sold, so the porch light's page may need a different one.
8. A real op-amp can be out by [up to 4.5 mV](https://www.digikey.com/en/products/detail/microchip-technology/MCP6002-E-P/683196), which is as much as the scale's whole signal. In the game it's perfect. "What's simplified" says so, and the scale has no printed page.
9. The leg jobs of all three chips, against their makers' data sheets.
10. The sensors' values in daylight, at dusk and at each temperature.
11. That the 0.4 W limit for a transistor in warm air is right. It comes from the usual [0.625 W rating](https://www.farnell.com/datasheets/1789499.pdf), less 5 mW for each degree above 25.
12. The soldering advice.

## Where the course map didn't hold up

- **The doorbell needs the night light first.** The map builds it only on the train, but it uses a transistor.
- **The graph has to arrive in the hallway,** not in room 3. The doorbell makes no sense without it. The oscilloscope stays in the music room.
- **The porch light is harder than it sounds.** Joining the two circuits in either obvious way can't be relied on at a real dusk, so it gets a head start and a pointed hint.
- **The kitchen scale can't be built as drawn.** It works on screen, and is honest about why it wouldn't on a table.
- **The cooker fan can't be built over a cooker.**
- **"Destroys a transistor every time" is stronger than real life.** It stays, with a line saying so.

The map also overlaps the lighthouse course in a few places. Each keeps its own side:

| Idea | The house teaches | The lighthouse teaches |
|---|---|---|
| Doorbells and buttons | Holding on after you let go | Reading a button in code |
| Pulses (PWM) | Why pulses waste less than a resistor, and why a motor smooths them | Making pulses in code, to dim an LED |
| Temperature | Crossing a line without chattering | Turning a voltage into a number |
| Timing | Filling a capacitor | Counting clock ticks |
| Motors | The kick when they stop | Keeping a steady speed |

A single line on the card can point from one to the other. Neither course needs the other.

## How it works inside

**What stays as it is:** the living room's simulator, its five gadgets, its mats, and the idea that a gadget is a description and not a program.

**What's new:**

- **The bench** runs the simulator, keeps the clock and holds the paper. It tells the game's story only when something *happens*, not on every frame. So the story stays a plain function that can be tested without a browser, and cards don't flicker.
- **A gadget can describe trials:** what to do to an imagined copy, and what to look for. "Mended", the bars and the "what if" answers all come from trials.
- **A gadget says which mat it uses:** the old one, or the one with rails.
- **A room is a description too:** its things, their order, its scene, its doors and its words.

**Things in today's code that will trip a builder up:**

- Six places read a row and a column out of a post's name: `board.ts`, `matView.ts`, `schematic.ts`, `tags.ts`, `guide.ts` and `book.ts`. `record.ts` checks names against a fixed list. The rails have neither a row nor a column, so all seven need to know.
- `Reading.amps(id)` assumes one current for each part. A transistor has three.
- `settle` decides from one steady reading what has blown. In the new rooms, things blow at a moment.
- `solve.ts` lets a trickle out of every post, so that a loose one reads 0 V. Behind the scale's 1,000,000 ohms, that trickle adds 2 mV, which is half the signal. The new simulator's has to be a thousand times smaller.
- Wires can be left out of the sums and their currents worked out only for drawing. That's most of the speed.
- `ThingId`, the room card and the "four things work again" words all assume one room.

## Joining up with the lighthouse course

**Join it into `main` first, before any of this is built.** Today the two branches join with no conflicts. The lighthouse has already changed `src/scene/stage.ts` so that it can show any two views, which is just what moving between rooms needs. It has also changed `src/ui/sound.ts`, `src/save/store.ts`, `package.json`, `tsconfig.json`, `README.md` and `.claude/launch.json`. Building first would mean doing the first of those twice, and then untangling it.

Its radio room is finished and its next floor isn't started, so now is a good moment. The owner has to say yes, because it changes `main`. After that, the lighthouse takes `main` in at the end of each floor, and we join at the end of each step below.

It also borrows the paints, the camera, the mat's board, the glow and the button from this game. We add to those, and don't change what's there.

## The order of building

**Step 1: the shared simulator and the new mat.** The join above, then the simulator, the rails, parts with several legs, the paper and clock, the bench, the truth hunt with time in it, the new record, and rooms that load one at a time.

*What the owner gets:* a mat to play with on their phone, with every new part, the stair light laid out on it, and a small readout of how fast their phone runs it. That replaces the biggest guess in this design with a number.

**Step 2: the hallway, all of it.** Five projects, the room, the door, the floor plan, and the lamp coming back. Then its own review.

*What the owner gets:* a second room, finished.

**Step 3: the kitchen, all of it.** Five projects, the room, the notebook, the finer meter and the second pen. Then its own review, and the two printed pages once they've been built for real.

*What the owner gets:* a third room, finished.

**What can be built side by side, in separate copies:**

| Side by side | Why it's safe |
|---|---|
| In step 1: the simulator, and the look of the new parts and rails | The simulator is new files that import nothing. The other touches only drawing |
| In step 2: the hallway's scene, and its five stories | They meet only in a list of names, agreed first |
| During step 2: the kitchen's scene | New files only |
| In step 3: the kitchen's stories, two at a time | One new file each |

**What can't:** the kitchen's stories shouldn't start until the owner has played the hallway. What they find out about the new mat will change how the kitchen is written.

**Files that would clash.** One copy at a time may change these. Step 1 should make all its changes to them before anything splits off: `src/mat/board.ts`, `src/game/game.ts`, `src/gadgets/shared.ts`, `src/gadgets/house.ts`, `src/save/record.ts`, `src/scene/matView.ts`, `src/scene/models.ts`, `src/scene/stage.ts`, `src/ui/app.ts`, `src/ui/panel.ts`, `src/ui/tags.ts`, `src/ui/schematic.ts`, `src/style.css` and `index.html`. The lighthouse also uses `stage.ts`, `models.ts`, `panel.ts` and `style.css`.

## How we'll check it

- **Simulator:** as described above, with every table here as a test.
- **Gadgets:** the fault causes the complaint, the repair cures it, and every card can be reached. The kitchen's are also played with every hint, and with "Walk me through the rest".
- **Commissions:** the designs in the tables pass or fail as shown, for the right reason.
- **Truth:** the random hunt with time in it, then a fresh reviewer for each room.
- **Older progress:** records from versions 1 to 4 open with everything mended, and today's game leaves a version 5 record alone.
- **Phones:** 360 by 740 with real touch events, every post and leg reachable without zooming, and speed on the owner's own phone from step 1.
- **Everyone:** by keyboard alone, with a screen reader's announcements, and with reduced motion.
- **People:** no beginner has played any of this game yet. Watching two or three try the hallway would be worth more than any test here.

## Who decided what

**Decided by the owner:** both rooms at once, approved once. The course map. A bigger simulator from room 2. The painted dollhouse look, and nothing like generic electronics games. Accounts set aside.

**Decided here, please check:**

1. The simulator is our own, and the living room keeps its old one.
2. The mat gains two rails, and the meter moves to the top with the graph.
3. The house has a time of day: dusk, night, dawn.
4. The cupboard under the stairs holds the biscuits, and that's the door the alarm is for.
5. Doors are never locked, only easier in order.
6. The kitchen has a notebook, and "Walk me through the rest" for anyone lost.
7. The lamp comes back after the hallway, as the first repair with no steps.
8. The porch light starts with the timer already on the mat.
9. The cooker fan's real version is a desk fan.
10. No printed page is shown until someone has built from it.
11. The lighthouse is joined into `main` before this starts.

**Given by the owner:** a yes to this design, and a yes to joining the two branches, which is done. **Still needed before the public sees it:** a teacher, and someone willing to build the porch light.

## The exact circuits

These are the circuits that every reading above came from, mended. `r0c0` is the top left post, `+` and `-` are the rails, and each pair is the two posts a part joins. A transistor's third leg goes opposite its load side. A chip's leg 1 is given, legs 2 to 4 follow to the right, and legs 5 to 8 come back along the row above. The places can change, but the joins and values shouldn't.

**Night light.** 4.5 V. top 10,000 ohms: + r0c1; light sensor: r3c1 -; transistor: middle r3c2, load side r2c2; for the LED 68 ohms: + r0c2; LED: r0c2 r1c2. Wires: r0c1 r3c1; r3c1 r3c2; r1c2 r2c2.

**Doorbell.** 6 V. button: + r0c1; filling 100 ohms: r0c1 r1c1; capacitor 220 µF: r3c1 -; base 10,000 ohms: r3c2 r3c3; transistor: middle r3c3, load side r2c3; chime 200 ohms: + r0c3. Wires: r1c1 r3c1; r3c1 r3c2; r0c3 r2c3.

**Stair light.** 6 V. timer: leg 1 at r2c0; timing 100,000 ohms: + r0c1; timing 100 µF: r3c2 -; pull-up 10,000 ohms: + r0c2; button: r3c1 -; base 1000 ohms: r3c3 r3c4; transistor: middle r1c4, load side r0c4; bulb 60 ohms, 6 V: + r0c4. Wires: r1c0 +; r2c3 +; r2c0 -; r1c1 r1c2; r0c1 r1c1; r1c2 r3c2; r0c2 r2c1; r2c1 r3c1; r2c2 r3c3; r3c4 r1c4; r2c4 -.

**Door alarm.** 6 V. buzzer 200 ohms: + r0c1; transistor 1: middle r3c1, load side r2c1; top 15,000 ohms: + r0c2; transistor 2: middle r3c4, load side r2c4; base 10,000 ohms: r1c2 r2c2; door switch: r2c3 r3c3; quiet button: r3c2 -. Wires: r0c1 r2c1; r0c2 r3c1; r0c2 r2c4; r1c2 r2c1; r2c2 r2c3; r3c3 r3c4; r3c2 r3c1.

**Porch light.** 6 V. timer: leg 1 at r2c0; pull-up 100,000 ohms: r1c0 r0c0; timing 1000 µF: r2c1 r3c1; transistor 1: middle r3c3, load side r3c2; top 47,000 ohms: r2c3 r3c3; light sensor: r3c3 -; timing 270,000 ohms: + r0c1; base 4700 ohms: r0c2 r0c3; transistor 2: middle r2c4, load side r1c4; for the LED 150 ohms: + r0c4; LED: r0c4 r1c4. Wires: r1c0 +; r2c3 +; r2c0 -; r0c0 r3c1; r3c1 r3c2; r3c4 -; r0c1 r1c2; r1c2 r2c1; r2c2 r0c2; r0c3 r2c4.

**Desk fan.** 6 V. switch: + r0c1; base 1000 ohms: r0c1 r1c1; transistor: middle r3c2, load side r2c2; motor: + r0c2; diode: r0c3 +. Wires: r1c1 r3c2; r0c2 r2c2; r0c3 r0c2.

**Hand mixer.** 6 V. timer: leg 1 at r2c0; charging 4700 ohms: + r0c1; steering diode: r1c1 r1c2; dial 0 to 50,000 ohms: r0c1 r0c2; capacitor 0.22 µF: r3c1 -; base 470 ohms: r2c2 r3c2; transistor: middle r3c4, load side r2c4; motor: + r0c4; diode across the motor: r0c3 +. Wires: r1c0 +; r2c3 +; r2c0 -; r2c1 r1c2; r0c1 r1c1; r0c2 r1c2; r2c1 r3c1; r3c2 r3c4; r0c4 r2c4; r0c3 r0c4.

**Fridge alarm.** 6 V. comparator: leg 1 at r2c0; top 22,000 ohms: + r0c1; warmth sensor: r3c1 -; line, upper 10,000 ohms: + r0c2; line, lower 10,000 ohms: r3c2 -; pull-up 10,000 ohms: + r0c0; back to the line 220,000 ohms: r0c2 r0c3; base 10,000 ohms: r3c3 r3c4; transistor: middle r3c4, load side r2c4; buzzer 200 ohms: + r0c4. Wires: r1c0 +; r2c3 -; r0c1 r2c1; r2c1 r3c1; r0c2 r2c2; r2c2 r3c2; r0c0 r2c0; r0c3 r0c0; r2c0 r3c3; r0c4 r2c4.

**Kitchen scale.** 4.5 V. op-amp: leg 1 at r2c0; bridge 350 ohms: + r0c1; bridge 350 ohms: r3c1 -; bridge 350 ohms: + r0c2; bridge, on the beam 350 ohms, 351.4 at 5 kg: r3c2 -; feedback 1,000,000 ohms: r2c0 r2c1; the cracked one 1800 ohms: r2c1 r3c1; gauge: r3c0 r3c1. Wires: r1c0 +; r2c3 -; r0c1 r3c1; r0c2 r2c2; r2c2 r3c2; r2c0 r3c0.

**Cooker fan.** 6 V. timer: leg 1 at r2c0; charging 2200 ohms: + r0c1; steering diode: r1c1 r1c2; warmth sensor: r0c1 r0c2; capacitor 0.22 µF: r3c1 -; base 470 ohms: r2c2 r3c2; transistor: middle r3c4, load side r2c4; motor: + r0c4; diode across the motor: r0c3 +. Wires: r1c0 +; r2c3 +; r2c0 -; r2c1 r1c2; r0c1 r1c1; r0c2 r1c2; r2c1 r3c1; r3c2 r3c4; r0c4 r2c4; r0c3 r0c4.

**Cooker fan, with two comparators.** 6 V. comparator: leg 1 at r2c0; pull-up 1000 ohms: + r0c0; line, upper 10,000 ohms: + r0c1; back to the line 10,000 ohms: r0c0 r0c1; line, lower 10,000 ohms: r3c2 -; ramp 22,000 ohms: r2c0 r2c1; capacitor 0.1 µF: r3c1 -; warmth sensor: + r0c3; under the sensor 3300 ohms: r3c3 -; second pull-up 1000 ohms: + r0c2; transistor: middle r3c4, load side r2c4; motor: + r0c4; diode: r0c4 r1c4. Wires: r1c0 +; r2c3 -; r0c0 r2c0; r0c1 r2c2; r2c2 r3c2; r2c1 r3c1; r1c2 r3c1; r0c2 r1c1; r0c3 r1c3; r1c3 r3c3; r1c1 r3c4; r0c4 r2c4; r1c4 +.

**As found, these differ:** the night light's transistor joins its two outer legs. The doorbell's capacitor is 1 µF. The stair light's has 100,000 ohms across it. The door alarm's wire from `r1c2` goes to `+` and not `r2c1`. The desk fan's diode is open, and so is the scale's 1800 ohm resistor. The mixer's capacitor is a plain wire. The fridge's resistor back to the line is 2,200,000 ohms.

**What the parts were given:**

| Part | Values |
|---|---|
| Transistor | Each junction takes (0.026 / 20) x ln(1 + e^((V - 0.80) / 0.026)) amps. That's the standard curve at small currents, and 20 ohms at large ones. Gain 200, or 5 the wrong way round. 0.7 ohms in the load leg |
| Diode | The same shape, with 0.65 V, 0.5 ohms and 0.03 |
| Timer | Three 100,000 ohm resistors. Output 200 ohms up and 25 down. Leg 7 is 15 ohms when on. Takes 0.17 mA. Starts above 2 V, stops below 1.5 V. Leg 4 resets below 1 V. 0.1 µF across its power legs |
| Comparator | Output 60 ohms when pulling down. Takes 0.5 mA |
| Op-amp | Gain 100,000, 1 MHz, 100 ohms, and reaches within 0.02 V of each rail |
| Fan and mixer motor | 12 ohms, 10 mH, 0.02 V for each radian a second, inertia 4e-6 kg m², drag 2e-4 + 1e-6 w + 5.5e-8 w² N m |
| Cooker fan motor | 6 ohms, 6 mH, 0.018 V for each radian a second, inertia 5e-6 kg m², drag 4e-4 + 2e-6 w + 1.6e-7 w² N m |
| Light sensor | 10,000 ohms at 10 lux, times (10 / lux) to the power 0.7, up to 1,000,000 |
| Warmth sensor | 10,000 ohms at 25 °C, B value 3950 |
| Dial | 0 to 50,000 ohms. The train's trimmer stops at 5000, which is fixed in `board.ts` today |
| Fridge's wobble | 0.25 °C every 2.3 seconds, plus 0.12 °C every 0.7 seconds |
| The porch's evening | From 1000 lux to 300 in twenty minutes, to 3.4 in half an hour, then to 0.05 in another half hour. Dawn climbs back to 3.4 in half an hour, then to 1000 in an hour and a half |

The door alarm needs a transistor that takes a moment to respond (1 nF across its middle leg is enough), or its memory would depend on the order of the sums and not on the circuit. Its 15,000 ohm resistor matters too. As the battery goes on, the two transistors race, and with 10,000 there it's nearly a tie: one unlike pair in fifteen made it sound at once. With 15,000, none did. The simulator must take small enough steps to follow that race, or it picks the wrong winner.

## Left to the builder

- Exact words, within the tone of the living room
- Where each mat's parts sit, as long as it fits the grid at 360 pixels
- Which wrong spares each tray offers, beyond those named
- How the simulator is written, as long as it meets "How accurate it must be"
- What the rails are called in the code and in the record
- File names and folders
