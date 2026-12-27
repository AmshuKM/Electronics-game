// The shop sign: an inverter whose red strip stops one square short, so its green strip is a road to ground that never shuts.
import { GREEN, read, at } from '../chip/drawing';
import { outputOf, type Chip } from '../game/game';
import { early, ending, instead, mend, PICK, whatIf } from './shared';

const isNight = (inputs: boolean[]) => !inputs[0];

export const sign: Chip = {
  id: 'sign',
  district: 1,
  name: 'shop sign',
  note: 'The sign never comes on now. And after dark you could fry an egg on that chip.',
  drawing: `
bbbbbbbbbbb
...b.r.....
...2yzyy...
...yyzy2...
.....r.b...
bb3rrr.bbbb
.....r.b...
...ggxg1...
...1gggg...
...b.......
bbbbbbbbbbb`.trim(),
  pads: [
    { name: 'Power', is: 'power', at: [0, 0] },
    { name: 'Daylight', is: 'input', at: [0, 5] },
    { name: 'Sign', is: 'output', at: [10, 5] },
    { name: 'Ground', is: 'ground', at: [0, 10] },
  ],
  inputs: [{ name: 'Daylight', says: ['night', 'day'] }],
  starts: [true],
  output: { name: 'Sign', says: ['dark', 'lit'] },
  want: isNight,
  instead: instead({
    'always on': 'Now the sign is lit all day as well.',
    'never on': 'Now the sign never comes on.',
    backwards: 'Now the sign is lit by day and dark at night.',
  }),
  whatIf: ['adrift'],
  notice(g) {
    if (g.drawing !== g.chip.drawing || !isNight(g.inputs)) return [];
    const spot = g.looked?.spot;
    return ['night', ...(spot && at(read(g.drawing)!, spot) & GREEN ? ['found'] : [])];
  },
  steps: [
    {
      id: 'night',
      title: 'Dark, and hot',
      body: "The sign should do just what the street lamp does. But its chip has a second strip, a **green** one, that leads to the rail along the bottom. That's **ground**, which always carries a 0. Make it night, and watch the chip's temperature at the top of the screen.",
      hints: ['Press Daylight, so that it says 0.', "It's the button at the left of the chip."],
      done: g => g.did.has('night') || g.did.has('found'),
    },
    {
      id: 'look',
      title: 'Something is pulling it down',
      body: 'The yellow switch is letting a 1 through, just as it should. But something drags the wire straight back down to 0, and current pours from power to ground through the chip. Green works the other way round from yellow: a 0 on its red should **shut** it. Look at the green strip.',
      hints: ['Everything joined to what you tap lights up.', 'Tap the green strip near the bottom, on either side of the red.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: "Why doesn't it shut?",
      body: "It lights up as one piece, from ground right through to the sign's wire. At night the red strip carries a 0, so that road ought to be cut. Why isn't it?",
      hints: ['Compare it with the yellow strip, higher up.', 'Look closely at where the red strip ends.'],
      choices: [
        { label: "It's the wrong colour", reply: "Yellow opens when its red is 0, and that's just when this one has to be shut. Green is right for it." },
        { label: "It shouldn't go to ground", reply: "It has to. By day, something must pull the wire down to 0, and that's what ground is for." },
        { label: "Red doesn't go all the way across", did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'A way round the gate',
      'The green strip is two squares deep, and the red one only crosses the first. So the current walks round the end of it. Red has to go **all the way across** to make a switch. Carry it on down.',
      'Look how far the red strip goes past the yellow one at the top.',
      'Pick Red strip, then drag down the sixth column, over the second row of green and one square past it.',
    ),
    {
      id: 'works',
      title: 'One pulls, the other lets go',
      body: 'By night the yellow switch is open and the green one is shut, so the wire is pulled up to 1. By day they change places, and it\'s pulled down to 0. One of them always pulls, and never both, so the chip stays cool. This pair is an **inverter**: what comes out is the opposite of what goes in.',
      hints: ['Press Daylight, and watch where the bright line goes.', PICK],
      choices: [{ label: 'What if I cut it off from ground?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you cut the green strip off from the ground rail. The sign is lit, and then the sun comes up. What does the sign do?',
      hint: 'By day the yellow switch shuts. So what pulls the wire down?',
      right: 'It stays lit', wrong: ['It goes dark', 'It gets hot again'],
      how: 'Rub out the brass joint at the left-hand end of the green strip. Make it night, so the sign is lit. Then make it day.',
      howHints: ["The joint you want is the lowest one, just above the ground rail.", "It's the fourth square of the ninth row. Then press Daylight until it goes from 0 to 1."],
      seen: g => g.word === 'adrift' && !isNight(g.inputs) && outputOf(g) === 'kept 1',
      because: "Nothing pulled the wire up, but nothing pulled it down either, so it kept the charge it had. On a real chip that leaks away in the end, and nobody can say quite when. **Not being pulled isn't the same as 0.** The green switch is an **nMOS transistor**. The two kinds working as a pair are called **CMOS**, and nearly every chip is made that way.",
    }),
    ending('The shop sign is lit', 'You saw the heat, and found the road that the current was taking. A chip that\'s hot while it sits still nearly always has one.'),
  ],
  early: early('The sign comes on at night, and the chip stays cool'),
  usually: [false],
  visit: { inputs: [true], does: 'Let the sun up', undoes: 'Make it night' },
};
