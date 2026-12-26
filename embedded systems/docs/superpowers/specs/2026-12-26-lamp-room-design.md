# The lamp room (floor 7): design

Status: built. The owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for it to be designed and built on 26 December 2026. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companions: the designs of the six floors below. Their rules for the sheet, the card, the manual, the look and access hold here too.

## What this floor is for

Every machine so far was mended with the learner standing next to it. Up here it's about what happens afterwards, when nobody is: it has to take a new program, tell its keeper from a stranger, and be checked by something better than hope. Then the great lamp, where several people's work has to fit together. And last, a machine that nobody but the learner has thought of.

**It has failed, even if it all works, when:**

- security is a magic word on the sheet, and the learner couldn't say what the stranger can still do
- a test is something the card talks about, and not something that caught a mistake
- the last machine has a right answer

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Lens controller | "We sent it a new program, and the storm took the power halfway." | It rubs out the only program it has, before it has the new one | Whenever the power goes, it comes back with a whole program. An update that arrives lasts, and a damaged one is turned away |
| Remote switch | "I can turn it on from my bed. So can somebody else." | It does whatever anybody says. The seal on each message is never looked at | It does what the keeper says, and nothing a stranger can make up or record, even after some messages have been lost |
| Fog detector | "Fine on the desk. On the rocks it blows at nothing." | One splash of spray looks like fog | It sounds within two seconds of real fog, and never for spray |
| The great lamp | "Four of us made a part each. Every part works." | The lamp and the motor share a counter, and the two sensors share an ADC | It's bright at night and out by day, the lens turns at its proper speed, and the lamp goes out if it gets too hot |

Three of them end with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Lens controller | The new program is whole, but wrong | The lens stops, and starting again doesn't help |
| Remote switch | The power goes for a moment | The stranger's old recordings work again |
| Fog detector | Somebody makes it "safer" by waiting for twelve readings | The test says so in a second, and no ship has to |

The great lamp has a list of what works, like a commission, because its faults have to be found one part at a time. One part alone can be put on the chip, to see that each really does work, and the learner's sheet stays as it is.

**The last commission: a machine of the learner's own.** There's a light sensor, a button, a bell and a lamp on the bench, and nothing else is given. The list only asks what any machine should do: something, in answer to something, without falling over. Then there's a page for building it for real: how to wire it, and the program saved as a file.

When every machine is awake, the great lamp shines over the sea, at the speed the learner's own program turns it.

## How much help

Just the brief, as the course map says. Hints are still there for anyone who asks.

## What's new on the sheet

- **What's in the flash,** as programs: which version, and whether all of it is there
- **Tests,** written in C on the sheet, that run on the chip and print how many answers were wrong
- **A page for a real board**

## What the pretend chip learned

- **To hand over to another program in its flash,** and to crash if half of that is missing. The other programs aren't C. They're a few bytes that say what they'd do
- **To seal and check a message** with HMAC and SHA-256, by the real names from Mbed TLS, which comes with the Pico's software kit
- **To start with something already in its flash**

## Where it is

The gallery round the great lamp. There's no wall to slide away: it's all glass up here.

## Not in this release

- Signatures with two keys, one to sign and one to check. The remote switch's last card says why anybody would want them
- An update that has to prove itself before it's kept. The lens controller's last card says how, and the Pico's newer sibling does it by itself
- Writing the tests, rather than using and trusting some. The fog detector gives them ready-made
- Reading what a real board does

## How we'll check it

As for the watch room. The page for a real board can only be checked by building something with it, and nobody has.

## Calls made while writing this up

1. Handing over uses a made-up name, `start_program`, because the real way is a few lines of the chip's own machine code. The manual says so.
2. An update is one kilobyte here, and takes about a second. A real one is a few hundred times that.
3. The seal on a message is cut down to four bytes. That's one guess in four billion, and enough for a lamp.
4. The key is on the sheet for all to see. The manual says that a real one is different for every box, and never goes anywhere that a stranger might read it.
5. The stranger tries something every three seconds, once the keeper has used the remote. The first try is made up, and later ones are sometimes recordings, so that both can be told apart by reading the messages.
6. It's always evening in the lighthouse itself, so the great lamp always shines there. On the mat, a day takes 20 seconds.
7. With reduced motion, the beams stand still. When a beam points straight at whoever is looking, it fades and the lamp grows a little brighter instead, twice in every eight seconds.
8. The learner's own machine passes if something changes when the button is pressed or it gets dark, and it's still going 25 seconds later. Nothing judges whether it's a good idea.
