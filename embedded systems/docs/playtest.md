# Watching a beginner play

A guide to one playtest of the lighthouse: one beginner, one laptop, about 45 minutes. You sit beside them and take notes.

**You're testing the game, not the person.** If they get stuck, the game has a fault, and you've just found it.

## What you want to find out

1. Do they know what to do next without being told?
2. Do they see why a fix works, or only copy the hint?
3. Does the game ever turn down something sensible?
4. Do they want to open the next machine?

## Who to ask

- **A curious adult who has never written code.** That's who it's made for. An engineer won't show you what you need to see.
- **Not somebody who has watched you make it.** They already know too much.
- **One person first.** Mend whatever stopped them, then ask two or three more, one at a time.

## Before they come

1. In `F:\Learn Electronics`, run `npm run lighthouse`. It prints an address. If it says it has found another one running, use the address in that message.
2. Open the address in a **private window**, at full size. The game then starts from the beginning, and your own progress is left alone. Closing the window forgets theirs.
3. Check that the card says "The lighthouse is asleep". Turn the sound on, and plug in a mouse.
4. Rule a sheet of paper into the four columns under "What to write down", and have a clock in sight.

## What to say at the start

> "I'm testing this game, not you, so you can't do anything wrong. Please say what you're thinking as you go, even if it's 'I have no idea'. I'll mostly stay quiet, because I need to see what happens when I'm not there. You can stop whenever you like."

Ask before you record anything. Write their initials, not their name.

## While they play

Give them about 30 minutes, and stop wherever they are.

- **Don't explain, point or nod.** This is the hard part. Count to sixty before you say anything.
- **If they go quiet,** ask "What are you thinking?" or "What do you expect will happen?"
- **If they ask you something,** ask "What would you do if I weren't here?"
- **If they're still stuck after both hints from "Stuck?",** give the smallest help you can, and write down exactly what you said.

## Where to look closely

| Machine | Moment | A sign of trouble |
|---|---|---|
| Door lantern | "One line" | They press it without looking at the marked line or the note |
| | "Which line is wrong?" | They try the answers in turn. Ask "Why that one?" |
| | Changing line 12 | They don't see that the sheet can be typed on, or press Run and not Load |
| Doorbell | A pressed button reads 0 | They mend it, but can't say why it was backwards |
| | Going one line at a time | They don't see that the button stays down while the chip is paused |
| Slipway light | "It never wrote it down" | They can't tell where the new line goes. It's the first one they write themselves |
| Foghorn | "0, 1, 2, 3" | They don't see that it makes four |
| Mooring light | An empty loop | They freeze. Note what they do in the first two minutes |

Nobody has timed a beginner yet, so don't worry if they only finish one or two. How far they get is one of the things to find out.

## What to write down

Write what you **see and hear**, not what you think it means. "Read the card twice, then sighed" is more use than "confused".

| Time | Where | What they did or said | Mark |
|---|---|---|---|
| 10:04 | Lantern, "The note says off" | Changed the 1 to a 0, pressed Run. "Nothing's happened" | ! |
| 10:06 | the same | Read the line under the program, pressed Load. "Oh, I have to give it to the chip" | ☺ |

Those two rows are made up, to show the idea. The marks:

- **!** stuck, or did something the game didn't expect
- **1** or **2** used the first or second hint
- **H** you helped
- **X** the game turned down something sensible. Copy down exactly what they typed
- **☺** pleased, or got it

Write down the time each machine is opened and finished, too.

## The last ten minutes

**First, a small test.** Skip it if they never mended the lantern. Open the door lantern again and ask: "Can you make it stay on for two seconds, then dark for one?" Don't help. The card won't react, but when it's right the strip reads "on 2.0 s, off 1.0 s". If they went on to try taking out a wait, there's a trap: that wait still has `//` in front of it. If they do it without help, they've learned something, not just followed along.

**Then ask, in this order:**

1. "What was wrong with the lantern? Tell me as if I'd never seen it."
2. "What does Load do?"
3. "Where were you most lost?"
4. "Was there a moment you enjoyed?"
5. "If I weren't here, when would you have stopped?"

Don't ask whether they liked it. People are kind, and they'll say yes.

## Straight afterwards

Do this the same day, while you remember it.

1. Write the three things that surprised you most.
2. Sort the rest:
   - **Mend before anybody else plays:** every **H**, every **X**, and anything that made them want to stop.
   - **Watch for next time:** a single **!** that they got out of by themselves.
   - **Mend if it happens twice:** the same trouble with two different people.
3. Answer the four questions at the top, in a sentence each.

**It's going well if** they mend the lantern and the doorbell without your help, can say what was wrong with each, and pass the small test. If they need your help with the lantern, mend that first: everybody has to get through it.
