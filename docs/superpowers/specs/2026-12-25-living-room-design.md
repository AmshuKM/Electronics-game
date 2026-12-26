# Living room (release 1): design

Status: approved by the owner on 25 December 2026. Stages 1 to 5 of the order of work are built; the rest isn't started.

Companions: the [course map](../../course-map.md) for where this fits, and the [mockup](../../../mockups/living-house.html) for the agreed look and feel. Build plans so far: [stage 1](../plans/2026-12-25-stage-1-reading-lamp.md), [stage 2](../plans/2026-12-25-stage-2-living-room.md), [stage 3](../plans/2026-12-25-stage-3-torch.md) and [stage 4](../plans/2026-12-25-stage-4-toy-train.md) and [stage 5](../plans/2026-12-25-stage-5-book-light.md), all built.

## What this is and why

The first room of the living house: four broken gadgets and one design brief. It teaches someone who has never touched a circuit to find a fault by measuring, and then to design something small that works.

It's for strangers, not just for us. So it needs to explain itself, run from a web link, and remember where people got to, on whichever device they pick up next.

It comes first because it answers the biggest open question cheaply: do strangers finish this, and do they understand it afterwards? The other 25 gadgets wait for that answer.

## What success looks like

Watch at least five people with no electronics experience use it, without helping them.

- At least four of five fix the reading lamp.
- At least three of five finish the room.
- A day later, at least three of five can find the fault in a circuit they haven't seen before.

These targets are proposals. Expect the room to take 45 to 60 minutes, which is a guess until people try it.

**It has failed, even if it all works, when:**

- it feels like a quiz with nice pictures
- people finish by tapping everything until something happens
- a meter shows a number a real one wouldn't
- someone tries something sensible and the game just says no

## Not in this release

- Rooms 2 to 7. The hallway door is visible but shut.
- Signing in with anything besides email or Google, profiles, sharing or leaderboards
- Circuits that change over time, such as anything with a capacitor
- Old gadgets breaking again with new faults
- Languages other than English

## Ways we considered building it

| Way | Good | Bad |
|---|---|---|
| Scripted puzzles | Quickest to four polished gadgets | Only planned moves work, and a design brief can't be judged fairly |
| **Our own small simulator (chosen)** | Learners can try anything, and any working design passes | Slower first gadget. Handles steady circuits only |
| CircuitJS from day one | Already handles circuits that change over time | Translating to another app's format, GPL terms, and power this room doesn't use |

Chosen by the project owner on 25 December 2026. Room 2 will need a bigger engine, so the simulator is kept behind a small doorway (see "How it works inside").

## What the learner experiences

**The first minute.** The link opens straight into the dark room, with no landing page and no sign-up needed. A card says the reading lamp won't turn on. The lamp glows gently as the thing to tap. A small "About and privacy" link sits in a corner of the room and says what the game is, who runs it and what it stores.

**The room.** Four things are broken: the reading lamp, the fairy lights round the window, a torch on the cabinet, and a toy train on a track round the rug. All four can be opened from the start. The suggested next one glows, and the others say what's best to do first. Nothing is locked.

The radio and clock from the mockup stay as scenery, without labels. They belong to later rooms.

**Notes.** Each broken gadget carries a short handwritten note from whoever lives here. They're never named.

**The mat.** Opening a gadget lays its parts out on the mat, on a grid of brass posts. This is the one big change from the mockup, where the layout was fixed.

- Most parts sit between two neighbouring posts. A wire can join any two posts.
- Any part can be lifted off, put back, turned round or swapped for a spare.
- The spares tray holds the right part and some believable wrong ones, and never runs out.
- The grid has room for the book light with at least three LEDs, each with its own resistor.

**The card.** It sits beside the mat and gives the story one small step at a time. A "Stuck?" button is always there. The first press gives a nudge and the second says what to do. Nobody counts them.

**Nothing sensible is refused.** The card watches the circuit, not the clicks. If someone fixes the lamp before measuring anything, the lamp lights and counts as fixed. The card then says so, and invites them to put the old wire back and see how they could have known. The same goes for trying a "what if" before guessing. The only gentle nags are safety habits, such as switching off before swapping a part, and they never block.

**Mistakes have real consequences, and then a fresh start.**

- Too much current from the battery pops the mat's fuse. Press it to reset.
- Too much current through an LED kills it with a small pop. Take another.

**Seeing it as a schematic.** From the fairy lights on, a "Flip" button turns the mat over. The back shows the same circuit, in the same positions, drawn in standard symbols. Live parts are highlighted on both sides. The back is for looking; changes and measurements happen on the front.

**The readouts fade away.** The lamp shows battery voltage, current and bulb power at the top, as in the mockup. The fairy lights show only voltage and current. From the torch on there are none, so the meter is the only way to know.

**The payoff.** Each repair changes the room for good, and fixed things can be switched on and off from the room. Reopening a fixed gadget gives free play with all its spares, plus a "Break it again" button that resets only that gadget. Taking a fixed gadget apart again never undoes its place in the room.

| Fixed | What changes in the room |
|---|---|
| Reading lamp | The room and the page turn warm, and the cat wakes |
| Fairy lights | They twinkle round the window |
| Torch | Its beam throws the plant's shadow across the wall |
| Toy train | It runs round the rug, and the cat watches it go by |
| Book light | It clips to an open book on the armchair |

When all five are done, in any order, the room is finished and the hallway door opens a crack.

**Coming back.** Progress saves by itself. Returning opens the room as it was left, including a half-finished mat. With an account, that's true on any device (see "Accounts").

## The meter

One meter, three uses, introduced one at a time.

| Use | How | Arrives with |
|---|---|---|
| Voltage | Touch the red lead to a post. In the lamp the black lead is already clipped to the battery's minus side. From the fairy lights on, both leads are free | Lamp, fairy lights |
| Resistance | Lift a part off the mat and drop it on the meter. It shows ohms, or "no path" | Fairy lights |
| Current | Tap a wire and the meter takes its place in the loop | Torch |

Resistance is only ever measured on a part that's been lifted off. That's good practice, and it avoids a real trap: a blown fairy light tested in place reads 105 ohms, because the meter sees round it through the other bulbs.

## The gadgets

All readings below were calculated for this design and are also the simulator's test values. Meters show voltage to one decimal place and current to the nearest milliamp (mA). Tests allow 0.05 V and 1 mA either way.

### 1. Reading lamp: won't turn on

- **Circuit:** 6 V pack, switch, wire, 60 ohm bulb, and back. Posts A to D as in the mockup.
- **Fault:** the wire from B to C is snapped inside its plastic. It looks perfect.
- **Steps:** try the switch, measure four posts, name the bad part, switch off, fit a new wire, switch on.
- **What if:** a 3 V pack. Same, half, or much dimmer than half?

| | A | B | C | D | Current | Bulb power |
|---|---|---|---|---|---|---|
| As found, switch on | 6.0 | 6.0 | 0.0 | 0.0 | 0 mA | 0 W |
| Fixed | 6.0 | 6.0 | 6.0 | 0.0 | 100 mA | 0.60 W |
| Fixed, 3 V pack | 3.0 | 3.0 | 3.0 | 0.0 | 50 mA | 0.15 W |

### 2. Fairy lights: half the string is dark

- **Circuit:** 6 V pack and switch feeding two strings side by side. Each string is four 15 ohm bulbs in a row.
- **Fault:** the second bulb in one string has blown. It looks the same as its three dark neighbours.
- **Steps:** notice that one string works and the other doesn't, measure across each dark bulb, find the odd one out, lift it off and test it, fit a new one.
- **The surprise:** the three good dark bulbs have 0 V across them. The blown one has the whole 6 V.
- **What if:** add a third string. Do the others dim? They don't, but the battery works harder.

| | Across each good bulb | Across the blown bulb | Current from the pack |
|---|---|---|---|
| As found | 1.5 V in the lit string, 0 V in the dark one | 6.0 V | 100 mA |
| Fixed | 1.5 V | | 199 mA |
| Third string added | 1.5 V | | 299 mA |
| Blown bulb replaced by a plain wire | 1.5 V in the good string, 2.0 V in the other | | 232 mA |

The last row matters. It lights up, so it looks fixed, but three bulbs are running too hard. The card points that out, and it doesn't count as fixed.

### 3. Torch: its new LED died in a flash

- **Circuit:** 4.5 V pack, switch, 68 ohm resistor, white LED.
- **Fault:** a stray blob of solder bridges the resistor, so nothing limits the current. The LED is dead as well, but that's the result and not the cause.
- **Steps:** find that the LED is dead, fit a new one, watch it die too, ask why, test the resistor (its stripes say 68 ohms, the meter says 0), choose a replacement.
- **The lesson:** the part that died isn't always the part that's broken.
- **What if:** turn the LED round. Nothing lights and nothing is harmed.

| Resistor | Current through the LED | Result |
|---|---|---|
| Bridged, as found | 158 mA | LED dies |
| 10 ohm | 80 mA | LED dies |
| 68 ohm | 20 mA, with 1.4 V across the resistor and 3.1 V across the LED | Right |
| 100 ohm | 15 mA | A bit dimmer, also counts as fixed |
| 1000 ohm | 2 mA | Barely lit, so not fixed yet |

### 4. Toy train: its battery gauge always says full

- **Circuit:** 6 V pack and switch. The motor (30 ohm) is one loop. Beside it, a 10,000 ohm resistor sits above a 6,800 ohm resistor and a 5,000 ohm trimmer, and the gauge reads the point between them. The gauge says full at 3.0 V.
- **Fault:** the 6,800 ohm resistor is cracked, so the gauge sees nearly the whole battery.
- **Steps:** swap in a tired pack (the train crawls, the gauge still says full), measure the middle point, test the lower resistor, replace it, turn the trimmer until a fresh pack reads exactly full.
- **What if:** measure the middle point again with Grandad's old needle meter. It reads 2.0 V where the modern one reads 3.0 V, because the old meter draws enough current to change the answer.

| | Fresh pack (6.0 V) | Tired pack (4.4 V) |
|---|---|---|
| Middle point, as found | 5.9 V, needle pinned at full | 4.3 V, needle pinned at full |
| Middle point, fixed and trimmed | 3.0 V, full | 2.2 V, about three quarters |

The trimmer covers 2.4 V to 3.2 V on a fresh pack, so there's something real to set. Within 0.1 V of 3.0 V counts as set.

## The commission: a book light

The note reads, roughly: "I read for 45 minutes every night. I'd love a light that lasts a month on one set of batteries."

The mat starts empty. Parts on offer: a small pack (4.5 V, three AAA, 1000 mAh), a bigger pack (4.5 V, three AA, 2000 mAh), a switch, white LEDs, the lamp's bulb, wires, and resistors of 10, 47, 68, 100, 220 and 1000 ohms. One pack at a time.

Three bars show how the current design measures up:

- **Light on the page:** passes at 40 mA or more in total through the LEDs. The old bulb counts for a tenth of its current, because it mostly makes heat.
- **Nights it lasts:** passes at 30 nights, which is 22.5 hours. Hours are the pack's mAh divided by the current it supplies in mA.
- **Nothing cooking:** passes when every LED is at 30 mA or less.

It also needs a working switch: with the switch off, no current flows from the pack. Anything that meets all four passes, however it's wired. These five simple designs are known to pass, which shows there's a real choice to make:

| LEDs | Resistor for each | Pack | Hours |
|---|---|---|---|
| 2 | 68 ohm | Small | 24 |
| 3 | 100 ohm | Small | 23 |
| 2 | 47 ohm | Bigger | 36 |
| 3 | 47 ohm | Bigger | 24 |
| 3 | 68 ohm | Bigger | 33 |

(The first two also pass with the bigger pack.)

Two teaching moments to handle well:

- **Two LEDs in a row won't light.** Together they need more than 4.5 V.
- **LEDs sharing one resistor pass, with a note.** It works here, but real LEDs never match exactly, so one hogs the current.

Found while building it: LEDs that all share a *single* resistor from this tray never pass, because 47 ohms is too much and 10 is too little. Two pairs that each share one do, and get the note. A bulb's tenth counts only from 40 mA, or a dozen bulbs too dim to see would help a design pass. And the printed page never uses less than 68 ohms, since new batteries push harder than 4.5 V.

There's no score. After passing, the card says what's good about this design and offers one different thing to try.

**Build it for real.** A passing design gets a printable page: a shopping list from the parts used, the schematic, a breadboard picture for one LED and its resistor, numbered wiring steps, and what to do if it doesn't light. It says to use ordinary AA or AAA cells, to check the LED's own rating because they vary, and to disconnect anything that gets hot. It's always optional.

## Accounts

**Playing never needs one.** An account does one job: it lets progress follow someone to another phone or computer.

**When it's offered.** Once, on the card, after the first repair. After that it's a quiet "Sign in" button in the corner that never interrupts.

**Signing in.** Two equal choices, side by side:

- **Email me a code.** Type an email address, get a six-digit code, type it in. A code lasts 10 minutes.
- **Continue with Google.** Go to Google's page, choose an account, and come straight back to the same spot in the game. Backing out changes nothing.

New and returning people do exactly the same thing. There are no passwords of ours to choose, forget or leak. People stay signed in on a device until they sign out.

**Using both.** If the code and the Google account share an email address, they open the same account. If the addresses differ, they're two separate accounts, and this release can't join them. The account page always shows which address is signed in, so a mix-up is easy to spot.

**When Google isn't available.** Google refuses to sign people in inside some apps' built-in browsers, such as those that open links in social apps. The emailed code is always there and doesn't depend on Google.

**Keeping devices in step.**

- The game always saves on the device first. When someone is signed in, it also sends a copy soon after each change, and looks for a newer one when the page opens or comes back into view.
- It works offline and catches up later.
- If two devices disagree, a gadget fixed on either one stays fixed. For a half-finished mat or the book light, the most recently changed version wins.
- "Start over" means everywhere. It asks first, and an older device can't bring the old progress back.
- If someone signs in on a device that already has progress, and their account has some too, it asks whether to add this device's progress to the account. Yes combines them by the rules above. No keeps the account's and drops this device's, and says so.
- Signing out clears this device's copy, so shared computers are safe. It waits until everything is saved, and warns if it can't be.

**What's stored.** The email address, the progress record, and the dates the account was made and last used. No age and no password.

Google also passes on the person's name and a link to their picture, and the account service requires that permission. We never show or use either. The accounts stage begins by finding out whether the service can be made to drop them. If it can't, the privacy page and the account page both say they're held, and deleting the account deletes them too.

**The account page** shows what's stored, and lets people download it, sign out, or delete the account. Deleting removes everything we hold straight away, and backups drop it within 7 days. For people who used Google, the page also explains how to remove the link on Google's side.

**Age.** Accounts are for people aged 16 or over, and the sign-in card says so. Anyone younger can play without one.

**Which service.** We use a ready-made one and never write our own login.

| Service | Good | Bad |
|---|---|---|
| **Supabase (proposed)** | Six-digit codes, Google sign-in, the database, and rules about who can see what, all in one place | Needs a separate email-sending service. Free projects pause after a week without use |
| Firebase | Well proven, handles Google sign-in, and sends its own emails: up to 25,000 sign-in emails a day with a payment card on file, but only 5 without | Signs people in with an emailed link, which is awkward when they read email on a different device |
| Our own login server | Full control | We'd be personally responsible for protecting strangers' accounts |

**What it costs to run.** Supabase's free plan is enough for building. For the public launch the paid plan is proposed, because it doesn't pause and it keeps daily backups for 7 days. It was $25 a month when checked on 25 December 2026. The email-sending service hasn't been chosen or priced yet. Google sign-in adds no charge that we found. A custom account address for $10 a month is available but not proposed, because Google's free branding check already puts the game's own name on its sign-in page.

**Safety rules.**

- The server only ever lets a person read or change their own record.
- No secret keys in the page. Deleting an account runs on the server, which works out who is asking from their sign-in, never from what the page claims.
- Progress sent by a browser is treated as untrusted: its size is limited and its shape is checked.
- Codes can be requested once a minute per address, with an overall limit too. If bots abuse the form, a bot check gets added.
- Signing in never reveals whether an address already has an account.
- The only emails ever sent are sign-in codes.
- From Google we ask only who someone is. The game never gets access to their mail, files or contacts.
- If the account service is down, the game carries on and says progress is safe on this device.

## How it works inside

**The simulator** takes a list of parts, each between two posts, and works out the voltage at every post and the current through every part. It knows nothing about lamps, lessons or drawing.

| Part | How it behaves |
|---|---|
| Battery pack | Its voltage, behind 0.1 ohm |
| Wire, closed switch | 0.01 ohm |
| Bulb, resistor, trimmer, motor | A fixed resistance |
| LED | Blocks until 2.9 V, then acts like 10 ohms. Blocks completely when reversed. Dies above 30 mA |
| Needle gauge | 1 million ohms |
| Modern meter, old needle meter | 10 million ohms, 10,000 ohms |

- A fault is a state of one particular part: broken, bridged, or the wrong value. It goes wherever that part goes.
- A post connected to nothing reads 0 V, not an error.
- More than 2 A from the pack pops the fuse.
- A bulb blows above one and a half times its normal voltage. Normal is 6 V for the lamp and 1.5 V for a fairy light.
- If a circuit can't be solved, the mat goes dead and offers to undo the last change. It never shows an invented number.

**The doorway.** The rest of the game may only ask the simulator three things: here's the circuit, what's the voltage at this post, and what's the current through this part. That's what lets room 2 swap in a bigger engine without rebuilding these gadgets.

**A gadget is a description, not a program:** its parts and where they sit, its fault, its spares, its steps, its hints and its payoff. Each step has words, a condition that ends it (such as "C has been measured" or "the lamp is lit"), and replies to likely wrong moves. Adding a gadget should mean writing one of these, plus any new part's model.

**Saved progress** is one small record in the browser, with a version number: which gadgets are fixed, the current step, the parts on each mat, the book light design, and the sound setting. Each gadget's part of the record notes when it last changed, and the whole record notes which "start over" it belongs to. Those two facts are what let devices agree later, so they're there from the first version. If the browser won't save, the game still works and says so once.

**Accounts sit outside the game.** The game reads and writes the record on the device. A separate piece copies that record to and from the server, and only loads when someone uses an account.

**Simplifications we admit to.** Real bulbs change resistance as they heat, real motors aren't resistors, and real batteries fade as they empty. A short "What's simplified" note says so, in the same plain words.

## Look and sound

Carry over the mockup: the painted dollhouse room, dusk turning to lamplight, tomato, mustard and teal, the hand-cut lettering, the paper card and the chunky illustrated tools. All shapes are drawn in code, as in the mockup, so there are no 3D files to buy or make.

The mockup's code is thrown away. It's there to look at, not to copy from.

Sounds are short and physical: switch, probe, pop, a chord when something comes to life. Nothing depends on hearing them.

## Works for everyone

- Everything can be done by touch, mouse or keyboard. Labels on the mat are real buttons.
- Readings and results are announced to screen readers.
- Colour is never the only signal.
- With reduced motion on, things change without moving. Current is shown with arrows in place of moving dots.
- It works from 360 pixels wide up to a large desktop, in current versions of Chrome, Edge, Firefox and Safari.
- Targets: the room appears within 3 seconds on ordinary broadband, the whole download is under 1 MB compressed, and it runs smoothly (30 frames a second) on a mid-range phone.
- If 3D isn't available, a plain message says so and suggests another browser.

## Privacy and hosting

- The game is a set of plain files on a web host. The only server is the account service, and people without an account never touch it.
- No tracking, no advertising, no cookies. Signing in keeps a key in the browser, which the account needs to work.
- Fonts and libraries come from our own site, so visitors aren't reported to anyone else. That includes the Google button: it's our own drawing, following Google's rules for it, and nothing from Google loads until someone presses it. Google then knows that person signed in here.
- Because nothing is tracked, we learn how people get on by watching them, not from statistics.
- A plain-words privacy page says what's stored, why, where, how to delete it and who to contact. We're now holding strangers' email addresses, so someone who knows the privacy rules where the owner lives should check it before launch.
- Account data is kept in one region, chosen at setup to suit most learners.
- Putting it online for the public needs the owner's go-ahead at the time.

## How we'll check it

- **Simulator:** every reading in the tables above is an automatic test, along with shorts, loose posts, reversed LEDs and empty mats.
- **Gadgets:** for each one, tests confirm that the fault causes the complaint, the repair cures it, and every step can be reached.
- **Commission:** the five designs above pass, and near misses fail for the right reason.
- **Syncing:** two devices each fix a different gadget, and both end up with both. An offline device catches up. The newer half-finished mat wins. "Start over" on one device isn't undone by the other.
- **Account safety:** signed in as one person, try to read, change and delete another's record, and fail each time. Deleting an account really removes it. Oversized and malformed records are refused.
- **Both ways in:** a code and a Google account with the same address reach the same progress. Backing out of Google's page loses nothing. When Google refuses, the code still works.
- **Whole room:** played start to finish at desktop and phone size, by keyboard alone, with reduced motion, and on at least one real phone.
- **Teacher:** someone who teaches electronics reads every word before the public sees it.
- **People:** the five-person test above.

## Who decided what

**Decided by the owner:** it's for other learners; onboarding, hosting and saved progress from the start; nothing like the generic electronics games; the look; the house; the course map; the small simulator; accounts, so progress follows people; Google sign-in beside the emailed code.

**Proposed here, please check:**

1. All four gadgets are open from the start, with a suggested order and no locks.
2. Parts sit on a grid of posts and can all be moved.
3. The book light must last a month, not the week first planned. At a week, almost any design passes.
4. Accounts are optional, with no passwords. The code and Google are offered as equals, and the same address means the same account.
5. No tracking of any kind.
6. The printable "Build it for real" page is in this release.
7. Supabase runs the accounts, on its paid plan from the public launch.
8. Accounts are for people aged 16 or over.
9. The name and picture Google sends are never used, and are dropped if the service allows it.

**Needed from the owner before the accounts stage (stage 6):** a final name and a web address, because sign-in emails have to come from one, plus accounts with Supabase, an email-sending service and Google Cloud. Only the owner can create these.

**Needed from the owner before going public:** a contact address for feedback and privacy questions, a teacher to review the lessons, someone to check the privacy page, and Google's branding check. Google says that usually takes minutes, or 2 to 3 business days if a person has to look, and it needs the web address and privacy page to be live.

Nothing is needed to start building.

## Left to the builder

- Layout of each mat on the grid, and how labels behave when space is tight
- Exact wording of cards, hints and notes, within the tone of the mockup
- Which wrong spares each tray offers, beyond those named above
- How parts are picked up and placed on each kind of device
- Schematic symbol style
- File structure and libraries. The default is TypeScript, Vite, three.js and Vitest, with no interface framework
- Which web host, and which email-sending service

## Order of work

Each stage ends with something playable.

1. Simulator, the mat with movable parts, and the reading lamp. This also sets up version control.
2. The room, saving, and the fairy lights with the flip side
3. Torch
4. Toy train
5. Book light and its printable page
6. Accounts and syncing: emailed code first, then Google
7. Polish, accessibility and phone checks, teacher and privacy review, then the five-person test

Stage 1 is the largest, because it builds what everything else reuses. Accounts come late on purpose: the game is complete and testable without them, so they can't hold it up.
