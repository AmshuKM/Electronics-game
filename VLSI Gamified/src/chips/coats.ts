// The cloakroom: it's told something once, and nothing holds it after that, so it fades away.
import type { ClockJob, Turn } from '../clock/turn';
import { AS_IT_WAS, CHART, GO_ON, mendTurn, seen } from './clock';
import { early, ending, whatIf } from './shared';

export const coats: ClockJob = {
  bench: 'clock',
  id: 'coats',
  district: 5,
  name: 'cloakroom',
  note: "I hang it up, I turn round, and I couldn't tell you if there was ever a coat there at all.",
  drawing: 'none',
  works: { kind: 'keep' },
  heads: ['Is there a coat?', 'Should be', 'Is'],
  judge({ kept }) {
    const { reads } = kept!, right = reads.every(r => r.is === r.should), stuck = reads.every(r => r.is === 0);
    return { word: right ? 'works' : stuck ? 'stubborn' : 'forgets', rows: reads.map((r, i) => ({ name: ['Asked the first time', 'Asked the second time', 'Asked the third time'][i]!, want: String(r.should), is: r.is === null ? 'who knows' : String(r.is), right: r.is === r.should })) };
  },
  instead: word => (word === 'stubborn' ? 'Now it never learns anything new. It was holding a 0 to begin with, and it still is.' : 'It still forgets before anybody asks.'),
  whatIf: ['stubborn'],
  notice: seen,
  steps: [
    {
      id: 'forget',
      title: 'Is there a coat on the peg?',
      body: "This is the smallest thing that a chip can remember: one **bit**. A 1 means there's a coat, and a 0 means there isn't. When the door opens, the wire is filled or emptied. Then the door shuts, and somebody asks later. Press Run it, and watch the wire.",
      hints: ["What happens once the door has shut?", 'Press Run it.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'It just fades away',
      body: "The wire was filled, and then the door shut, with nothing to pull it either way. You met that in the night alarm: a charge that's **left over**. There it stayed as long as you liked. In a real chip it leaks away, in well under a second. What would keep it?",
      hints: ['Something has to go on pulling after the door has shut.', 'What if the wire could fill itself?'],
      choices: [
        { label: 'A bigger wire', reply: 'It would take longer to fade, and it would still fade.' },
        { label: 'A door that shuts tighter', reply: 'Every switch leaks a little, however well it shuts.' },
        { label: 'Something to top it up', did: 'blamed' },
      ],
      done: g => g.did.has('blamed'),
    },
    mendTurn(
      'Who holds it?',
      "Put two inverters in a **ring**, and each one fills the wire of the other. A 1 keeps itself a 1, and a 0 keeps itself a 0. Or somebody can come round, look, and write it back before it has faded. Choose what holds the bit.",
      'A ring of two gates has two ways to rest. It stays in whichever it was put.',
      'Press Small loop.',
      'Watch the wire just after the door shuts, and then the next time the door opens.',
    ),
    {
      id: 'works',
      title: 'It remembers',
      body: g => (g.drawing === 'again' ? "Somebody comes round every five ticks and writes it back, so it never fades past telling. It's how most of a computer's memory works: one switch and one tiny bucket for each bit, all topped up about sixteen times a second. Try the small loop as well." : "The loop goes on pulling after the door has shut, so the bit can wait as long as it likes. When the door opens again, whoever writes pushes harder than the loop does, and it tips over to the new bit."),
      hints: ['Two of the four choices work. Compare their charts.', GO_ON],
      choices: [{ label: 'What if the loop is stronger?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf<Turn>({
      body: 'If a loop is good, a strong one should be better. Say it pushes harder than whoever writes to it. What does the cloakroom do?',
      hint: 'When the door opens, two things pull on the same wire.',
      right: 'It never learns anything new', wrong: ['It remembers even longer', 'It works just the same'],
      how: 'Pick the big loop.',
      howHints: ["It's the last of the four.", 'Press Big loop, and look at the table.'],
      seen: g => g.word === 'stubborn',
      because: "It was holding a 0 at the start, and nobody can change its mind. So a memory loop is made **weak on purpose**, just strong enough to beat the leak. A loop with two ways to rest is **bistable**, and with a door on it it's a **latch**. The kind in a computer's fastest memory is an **SRAM cell**. One bucket that has to be topped up is a **DRAM cell**, and topping it up is **refresh**.",
    }),
    ending('The cloakroom has your coat', "You watched what happened after the door shut, when it looked as if nothing was going on.", CHART, 'choice'),
  ],
  early: early('It remembers all three', AS_IT_WAS),
};
