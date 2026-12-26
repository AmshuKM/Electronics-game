# The watch room (floor 6): design

Status: built. The owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for the next thing to be built on 26 December 2026. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companions: the designs of the five floors below. Their rules for the sheet, the card, the manual, the look and access hold here too.

## What this floor is for

Until now a chip has done one thing at a time, and somebody had to decide the order. Up here it does several, and nobody can say what order they'll happen in. That makes a new kind of fault: one that isn't on any line. Each job is right by itself, and it's only now and then, on a busy night, that two of them meet. The last machine is about the opposite: a chip that has nearly nothing to do, and should do nothing nearly all the time.

**It has failed, even if it all works, when:**

- a fault turns up because a dice was rolled, and not because two jobs really did meet
- the learner can't see which job was running when
- "it uses less battery" is something the card says, and not something on a meter

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Watch desk | "The alarm is late whenever the screen redraws." | One loop does both, and the screen takes 300 ms | The bell rings within 60 ms of the button, whatever the screen is doing, and the screen still gets drawn |
| Ship counter | "Thirteen and twelve make twenty-four, it says." | Two cores add to the same number, and sometimes both read it before either has written it | North and south add up to the total, after hundreds of ships |
| Harbour alarm | "It locks up, but only on busy nights." | Two tasks each take two locks, in opposite orders | Fog signals and ship alarms all get done, whenever they meet, and none is cut short |
| Storm beacon | "It eats a battery a week." | It counts out the time wide awake | It flashes just as it did, on less than a sixth of the current |

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Watch desk | The two tasks' priorities are swapped | The bell is late again |
| Ship counter | One core forgets to give the lock back | The other one waits for ever |
| Harbour alarm | The fog signal takes three seconds | The ship alarm can be three seconds late, however important it is |
| Storm beacon | It uses the deepest sleep there is | It never wakes, because the clock has stopped too |

**The commission: a winter buoy** that lasts from November to March on one battery. It should flash all night, stay dark by day, and call home once a day. A meter shows what every moment costs.

## How much help

Just the complaint and the bench, as the course map says. Hints are still there for anyone who asks.

## What's new on the sheet

- **A timeline of every task,** or of each core: who had the chip, moment by moment, over the same few seconds as the strip. Beside each one it says what it has and what it's waiting for. When nobody can go on, One line says who is waiting for whom
- **A current meter** on the strip, and how long the battery would last at this rate

## What the pretend chip learned

- **Tasks,** from FreeRTOS, the scheduler most used on small chips: `xTaskCreate`, `vTaskDelay`, mutexes and queues. The most important task that's ready is the one that runs, equals take turns a thousandth of a second at a time, and whoever holds a lock is as important as whoever is waiting for it
- **Its second core,** with the Pico kit's own locks, and the queue between the two
- **To be interrupted in the middle of a line.** `total++` is really three steps: read, add, write. With tasks or a second core, something else can happen in between
- **To sleep:** lightly, until an alarm, or so deeply that only a pin can wake it. And what each of those costs

Names, limits and defaults were checked against the source of FreeRTOS, the Pico's software kit, and its extras.

## Where it is

The tower's top room, right under the great lamp.

## Not in this release

- FreeRTOS on both cores at once
- Task notifications, event groups, timers, and semaphores that count
- Changing the speed of the chip's clock to save power
- Putting the chip to sleep while it has several jobs. The pretend one says that it can't

## How we'll check it

As for the radio room.

## Calls made while writing this up

1. The currents are round numbers: 20 mA awake, 15 mA in `sleep_ms`, 1.3 mA asleep and 0.8 mA in the deepest sleep. The last two are what's reported from the Pico's datasheet for the whole board. The first is close to what people measure. The one for `sleep_ms` is a guess, because I couldn't find a measured figure.
2. Ships come far more often than they would, and often in pairs, so that a fault that's rare can be seen in seconds.
3. A line of C takes about as long as before, but with tasks or a second core its steps each take their own part of that time. A line's length varies by a few millionths of a second, in a fixed pattern, so that the two cores don't keep exactly in step.
4. The harbour's horn and lamp each take 300 ms to get going, so that a quick press on hearing the horn is enough to lock it up. With 200 ms, most people would have been too slow.
5. A day at the winter buoy takes 20 seconds, and one call home is made in each. So calls cost far more of its battery than they would in real life. They're still a small part of it.
6. This floor's trials do more work than the others. In the finished game the slowest takes about a third of a second for a program as found.
