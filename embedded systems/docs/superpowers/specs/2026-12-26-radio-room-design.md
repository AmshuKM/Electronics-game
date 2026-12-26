# The radio room (floor 5): design

Status: the owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for it to be started on 26 December 2026. Built. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companions: the designs of the [boathouse](2026-12-25-boathouse-design.md), [clock room](2026-12-25-clock-room-design.md), [weather room](2026-12-25-weather-room-design.md) and [engine room](2026-12-25-engine-room-design.md). Their rules for the sheet, the card, the manual, the look and access hold here too.

## What this floor is for

So far a program has gone and fetched what it wanted, when it wanted it. Up here the data comes whether the chip is ready or not, some of it is wrong, and it has to be there after the power has gone. So this floor is about what happens in between: between a letter arriving and being used, between two halves of a list, between a message and the truth, and between rubbing something out and writing it again.

**It has failed, even if it all works, when:**

- a letter, a reading or a saved number goes missing for a reason that isn't the real one
- noise is a dice roll that the learner can't look at afterwards
- the setting-up code, which is long and right, hides the few lines that are wrong

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Ship's radio | "It misses the beginning of nearly every message." | An interrupt puts each letter in the same one place, and the next lands on top of it | Every letter of several messages in a row gets to the paper, in order, and the lamp still flashes for each |
| Chart recorder | "The waves have steps in them." | It stops reading the sea while it draws | No reading is missed or drawn twice |
| Buoy link | "It said the waves were a hundred and sixty metres. Then it stopped altogether." | It ignores the check at the end of each message, and trusts the length at the beginning | A garbled message changes nothing, whichever part was hit, and the next good one is believed |
| Logbook | "The storm took the lot." | It rubs out its only copy before it writes the new one | A power cut at any moment, even halfway through a save, costs at most the last visitor |

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Ship's radio | There's only room for 16 letters | It loses letters again |
| Chart recorder | The program does something else for 100 ms each time round | The steps come back |
| Buoy link | The noise adds 1 to one byte and takes 1 from another | The check still adds up, and it's believed |
| Logbook | It writes without rubbing out first | The number comes back wrong |

**The commission: two buoys** that agree on the time over a bad connection. The same program runs on both. Each lamp flashes every two seconds by its own clock. The clocks start at different moments, one runs fast, and what they say to each other is often garbled. The learner decides what to send, what to believe and when to change their mind. The other buoy is a second pretend chip, really running the learner's program.

## How much help

As on floor 4: the complaint and the bench, with hints for anyone who asks. The programs are longer, because real ones are. A line on the card says which part is only setting up, and that it's right.

## What's new on the sheet

- **A list drawn as letters,** with a mark wherever one of the program's variables points into it
- **The chart,** as the recorder drew it
- **The last few messages,** byte by byte as they were heard, with what they add up to
- **The flash:** what's saved in each place, and how often it's been rubbed out

## What the pretend chip learned

- **To listen.** Its serial ports take real bits off a pin, at their own speed, and hold 32 letters, or just one with the queue switched off. A letter that finds no room is lost. A letter can interrupt.
- **To wait for a letter,** for ever or for so long
- **To let the ADC run by itself, and to copy without the program (DMA),** from the ADC to a list
- **To keep things in flash:** rubbing out sets a whole sector to 1s and takes far longer than writing, and writing can only turn 1s into 0s
- **To lose its power,** halfway through a save if need be

Names, limits and defaults were checked against the Pico's own software kit.

## Where it is

The tower's fourth floor, above the engine room.

## Not in this release

- DMA from a list to a serial port, or from one list to another
- Pointers, apart from a window onto the flash, written the way real programs write it
- Checks stronger than adding up. The buoy link's last card says that they exist, and why

## How we'll check it

As for the engine room: tests for each new part of the chip, for the fault, several repairs and near misses of each machine, and for every story from first card to last. Then the whole floor is played in a browser at desktop and phone size, and the four floors below are checked again.

## Calls made while writing this up

1. The noise follows a fixed pattern, so a trial always comes out the same, and a learner can go back and look.
2. The logbook's `load` already spots a half-written page. Otherwise its cure would need a second idea at the same time.
3. One buoy's clock gains one second in a hundred. Real ones differ by far less, but nobody wants to wait a week to see it.
4. Loading a program leaves the flash blank here. On a real chip, what was saved would still be there.
5. The far buoy sends the same news again and again, so "try again" is just waiting for the next message. Asking for a message again is left for later.
6. The two buoys get one second chance in their trial, with other noise. A one-byte check lets about one bad message in 256 through, and nobody should fail for that.
7. The erase time, 45 ms, is a typical one for this kind of flash. The cards only say "a few hundredths of a second".
8. Loading a different program now clears the lines it was told to stop at, on every floor, because its lines aren't the same ones.
