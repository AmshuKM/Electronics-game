# The Clock Tower (district 5): design

Status: written 27 December 2026, and built the same day. The owner asked for this district from the [lesson plan](../../lesson-plan.md), so the calls below are the builder's.

It builds on the four before it, most of all the [Power House](2026-12-27-power-house-design.md), whose cards and moving mat it borrows. Look, tone, access and saving stay as they are there.

## What this is and why

Four jobs and a commission about one idea: **a loop that remembers, and a beat that keeps everything in step.** Until now a chip only ever answered what it was asked. Here it has a past, and things have to happen in turn.

**It has failed when** the clock is only a number to turn down. Slowing it is what everybody tries first, so each job shows what that does: it cures one fault, makes another worse, and is no answer to a third.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| One general simulator of gates, loops and clocks | One bench for everything | A beginner would have to wire up a flip-flop before learning why anybody wants one |
| **Four small simulators, one for each idea, behind one bench of cards (chosen)** | Each job shows only what it's about, and each is still worked out, not scripted | Four small sets of rules to keep honest |

## What's worked out

| Job | How |
|---|---|
| **Keeping a bit** | A wire is filled when its door opens. After that it leaks, unless a loop holds it or somebody writes it back in time. A loop that's stronger than whoever writes never changes |
| **A row of doors** | Somebody walks through when the door is open and there's room behind it. That takes 2 ticks |
| **A line of work** | A piece gives a muddle until everything that went into it has settled for as long as it takes. A flip-flop catches whatever is there on the beat, needs it settled 1 tick before, and shows it 1 tick after |
| **Two clocks** | Each flip-flop gives a bit that can't make up its mind another beat to do so. The chance that it still hasn't falls away steeply, and never gets to nothing |

**Simplified:** the turnstile's people never get squashed, where a real latch would lose them. Every flip-flop sees the beat at the same moment, so skew and hold are only talked about, and are left for district 7's clock trees. The About page says so.

## The bench

- **On the mat** the pieces stand in a row with a pendulum beating time, and what they hold is written on a plate between them. A muddle is a question mark on a hatched plate, so nobody has to go by colour.
- **The chart** over the cards has a track for the clock, for what goes into and comes out of the picked piece, and for what comes out at the end. It's how engineers look at time, and it stays put when the mat is moving.
- **The cards** are the pieces. The picked one can be changed, taken out, or have a flip-flop put after it. The clock can go slower or faster.

## The four jobs and the commission

| Job | It works when | The fault | The surprise |
|---|---|---|---|
| Cloakroom | It gives back what it was given, three times | Nothing holds the bit | With too strong a loop, nothing new can be written |
| Turnstile | One push lets one person out | Three doors, all open together | A slower clock lets more through, not fewer |
| Tower clock | Right, on a beat of 8 ticks | 12 ticks of work between two flip-flops | Cutting it into the smallest pieces doesn't double the speed again |
| Station clock | Wrong less than once in 100 years | A signal from another clock, caught by one flip-flop | A third flip-flop makes it a billion years, and still not never |
| Adding machine | Right on a beat of 10, with each sum ready in 4 beats | Right, on a beat of 26 | The pieces are uneven, so where the cuts go matters more than how many there are |

## Not in this release

- Districts 6 and 7
- Skew, hold and clock trees as something to mend
- Memory beyond one bit
