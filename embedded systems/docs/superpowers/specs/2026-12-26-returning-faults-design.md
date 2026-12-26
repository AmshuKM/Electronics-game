# Returning faults: design

Status: approved and built on 26 December 2026. It comes from the [course map](../../course-map.md): "Later on, an earlier machine returns with a different fault. This is how learners revise: no streaks and no nagging." The calls most worth checking by playing are at the end.

## What this is for

Someone who mended the slipway light a week ago knows what they typed. This finds out whether they know why. An old machine goes wrong in a new way, just before a machine that needs the same idea, and there's no walkthrough this time.

It also teaches something the first visit can't. A program doesn't wear out. If it worked yesterday and it doesn't today, something has changed. Finding out what is most of the job in real life.

**It has failed, even if it all works, when:**

- it can be mended by remembering what was typed last time, without looking
- somebody feels told off, or behind, or that their work was taken away
- it stands between the learner and the next machine

## Who broke it

**The relief keeper**, who looks after the lighthouse while the usual one is away. They're kind, they mean well, and they like to improve things. Every returning fault is a sensible-looking improvement that went wrong, because that's how working programs often get broken. They're never the butt of the joke.

## What the learner meets

They come back from the mat after mending the striking clock. The clock room's card says what it always does, and one thing more:

> **Three machines are awake**
>
> Next, the visitor counter. The relief keeper has been, too, and the slipway light has gone wrong again.
>
> [ Open the visitor counter ]  [ See the slipway light ]

Down in the boathouse, the slipway light really is running the relief keeper's program. Its label has a mark on it. Picking it gives:

> **The slipway light has gone wrong again**
>
> *"The relief keeper's been, and wanted to help. Now the light's on for as long as I lean on the button, and not a moment longer."*
>
> A program doesn't wear out. If it worked yesterday and it doesn't today, something has changed.
>
> [ Open it ]  [ Put my program back ]  [ Press its button ]

On the mat there's the complaint, the program, and Stuck? for two hints. Any program that works counts, as ever. Then one last card says what it was, and where the idea is needed next.

## The rules

1. **Nothing is taken away.** The learner's own program is always kept. "Put my program back" gets the machine going again with one press, and that settles the matter. It's often what a real engineer would do first.
2. **Nothing waits for it.** The machine still counts as awake, the room stays lit, and the next new machine is still the main button.
3. **One at a time.** The next one doesn't turn up until this one has been mended or put back.
4. **It goes by what they've mended, never by the calendar.** Nobody comes back from a holiday to a pile of broken things.
5. **It's said once, in the same place, and quietly.** One sentence on the card and a mark on the label. No counts, no sounds, no pop-ups.
6. **Less help than the first time.** No walkthrough and no prediction. The two hints are still there when asked for.

## The twelve

Each comes back just before a machine that builds on it in the course map, and between four and fourteen machines after it was first met.

| | Machine | The complaint | What the relief keeper changed | After | In time for |
|---|---|---|---|---|---|
| 1 | Slipway light | "Now the light's on for as long as I lean on the button, and not a moment longer." | `pressed && !was` became `pressed != was`, so letting go counts as well | Striking clock | Visitor counter |
| 2 | Tide board | "They've written the sum a cleverer way. It was one foot at breakfast, nothing at ten, and one again by lunch." | It shifts the height the wrong way before picking out a bit | Reading light | Thermometer |
| 3 | Harbour signal | "They thought it rude to switch off every pin on the chip, so now it only puts out its own three. Except that it doesn't." | It clears `RED \| WHITE \| GREEN`, which are the numbers of pins, not bits | Weather log | Wind gauge |
| 4 | Visitor counter | "One visitor used to be one. Now it says two. Nobody came with them. I looked." | It only notes the time when it counts somebody, so the bounce as the door closes looks like another visitor | Boat winch | Lamp motor |
| 5 | Foghorn | "Three blasts, lovely. That was at six o'clock. It hasn't made a sound since." | `i` was moved above the function to be tidy, so it never goes back to 0 | Oil pump | Supply crane |
| 6 | Weather log | "It says there was more rain in the last hour than in the whole of the day." | Two numbers in the `printf` changed places | Lifeboat hoist | Ship's radio |
| 7 | Thermometer | "It's steady now, I'll say that. But it goes from sixteen to nineteen in one go, as if there were nothing in between." | A simpler fraction, but it divides before it multiplies | Ship's radio | Chart recorder |
| 8 | Supply crane | "They've cut the long function into two short ones, so that it's easier to read. It is. And it drops dead at the twelfth crate again." | The two functions call each other, so neither ever finishes | Buoy link | Logbook |
| 9 | Boat winch | "One state fewer, the relief keeper said, and who'd miss it? Lean on the button when the boat's already up, and the rope jumps like a fish." | It has no `HOME` state any more, so it goes straight from hauling to waiting, and forgets that the boat is there | Pair of buoys | Watch desk |
| 10 | Buoy link | "It stops at the first bad message now, to be on the safe side. That was at ten past nine, and I've had no waves since." | One bad message ends the loop | Harbour alarm | Storm beacon |
| 11 | Oil pump | "The dog kept biting, so they feed it more often. Good-hearted, that one. I'm up to my ankles again." | It feeds the watchdog inside the very loop that gets stuck | Winter buoy | Lens controller |
| 12 | Harbour alarm | "Fog hands the horn over sooner now, so that nobody's kept waiting. A ship asked for help last night, and only got two of its three short ones." | It gives the lock back while the horn is still sounding | Remote switch | Fog detector |

Three are more than a second go at the same idea:

- **The tide board looks just as it did the first time,** with only one lamp ever lighting, but the cause is on the other side of the sum. Remembering the old fix is no help.
- **The supply crane has the same fault in disguise.** No function calls itself any more, so it has to be found from the stack.
- **The oil pump's watchdog is there, switched on and fed,** and does nothing at all. That's a mistake people make in real machines.

**Why not all 28?** The ideas in the door lantern and the doorbell are used in everything that follows. The lamp room has nothing above it to get ready for. The rest are left out so that revising stays a side dish: about one returning machine for every three new ones.

## Ways to do it that were considered

| | What it's like | Why, or why not |
|---|---|---|
| **The machine really goes wrong (proposed)** | The lighthouse runs the faulty program until somebody deals with it | It's the course map's idea, it shows rather than tells, and one press undoes it |
| A list of practice faults | A page to visit when you feel like revising | Easy to find, and easy to never open. It's homework, and it isn't in the lighthouse |
| Break the learner's own program | The game changes a line of what they wrote | The most personal, but learners write all sorts of things. Nobody could promise one fair fault, or write a hint for it |

For when it happens, a few days later would be the usual way to space out revision. It was turned down because the game would have to watch the calendar, and it would greet people with broken things after a break.

## How it's built

It needs no change to the chip, the way a story moves on, the sheet, or the saved record's format.

- **Each machine file** can say what comes back, under `back`: the machine it comes after, the complaint, the program, two hints, and what it was. About ten lines each.
- **`src/machines/relief.ts`** makes a playable machine from that: the same parts, world, trial and manual, with the new program and two cards. `waiting` in `lighthouse.ts` works out from the saved record which one, if any, has gone wrong.
- **The saved record** already keeps machines by name, so a returning one is kept beside the first, as `slipway again`. It's written down as soon as it turns up, so that no other can take its turn. "Put my program back" writes the learner's old program there as the one that works.
- **The lighthouse** runs the relief keeper's program while it's waiting. A repair becomes the machine's own working program, so afterwards the lighthouse runs whatever worked last, as it always has. A machine that was switched off stays off.
- **The cards and labels** in `lighthouse.ts` and `tags.ts` get the sentence, the buttons and the mark. The mark isn't only a colour, and the label's hidden words say "mended, but it has gone wrong again".
- **"The lighthouse is awake"** says that there's nothing left to mend. It needs other words while something is waiting.

Once one has been dealt with, its card has a button called "Open the relief keeper's version", so that anyone who put their own program back can still find out what was wrong.

**Tests:** every returning program goes wrong in the way the table says, its mend works, and its lines are 40 columns or fewer. The order holds, only one is ever waiting, putting it back loses nothing, and a record from before this still opens.

## When things don't go to plan

- **Someone mends machines in another order.** One comes back once both it and the one it waits for are mended. It may be late for its lesson, and that does no harm.
- **Someone has already finished everything.** The twelve turn up one after another, each when the last is dealt with. That's something to do after the end.
- **Someone never touches it.** It stays as it is, and no others come. The rest of the course goes on.
- **Another tab starts the lighthouse over.** The returning machines go with everything else.
- **They paste in their old program.** It works, so it counts.

## Left out

- A side-by-side comparison of the old program and the new one. Real tools have it, and it would be good here, but it needs a new view of the sheet
- Faults that come back a second time
- Faults in what's outside the chip, such as a worn switch. They'd need new trials

## What has been checked

- **Every program and every last hint.** Each goes wrong as the table says, and doing just what its last hint says mends it. The tests in `relief.test.ts` do this every time.
- **All twelve in the finished game,** one after another in a hidden browser: found from the card, opened, run, mended, and the next one turning up.
- **On the mat,** each showed its fault within about eleven seconds, given a press or two where it has something to press.
- **By keyboard, and on small screens:** one was found and put back by keyboard alone, with reduced motion on. The new cards fit on screens 375 and 320 pixels wide.

No learner has seen any of this, and neither has a teacher. It hasn't been tried with a real screen reader or on a real phone.

## Calls worth checking

1. **The machine really goes wrong in the lighthouse,** rather than only offering an extra job. One press puts it right.
2. **The relief keeper** is a new character, and the only one who ever breaks anything.
3. **Twelve machines, not 28.**
4. **They come by progress, not by date.**
5. **No prediction at the end,** so each is short.
