// The fridge alarm: one resistor with a wrong stripe. It should pull the line out of reach once the alarm sounds, and hardly moves it.
import { inVolts, isFixed, type Gadget, type Game } from '../game/game';
import { MINUS, post, type Part } from '../mat/board';
import { found, fridgeAlarm as good, but } from '../mat/circuits';
import { blocked, changed, counted, early, ending, fitting, guess, honest, named, or, railed, saw, story, untouched, usual } from './hall';
import { HEARD, SILENT } from './jobs';
import { asHints, both, guided, jot, noted, notebook, open, reads, taking, type Hints, type Note } from './kitchen';
import { BY, fridgeJob, WARMEST, wobble, type FridgeJob } from './kitchenjobs';
import { remarks } from './parts';
import { onMat, PICK, spare, type Card } from './shared';

const A = post(2, 1), B = post(2, 2); // the chip's leg 2, which follows the sensor, and leg 3, the line to cross
const OLD = 'back', LATE = 22_000, EDGE = [8.1, 8.6]; // LATE: ohms for the what-if. EDGE: where the slider has to be for the wobble to cross the line
const MENDED = but(good, OLD, { id: 'r220000-new' });

const level = (g: Game) => g.board.placed.flatMap(p => (p.part.kind === 'sensor' ? [p.part.level] : []))[0] ?? NaN, near = (g: Game) => level(g) > EDGE[0]! - 0.05 && level(g) < EDGE[1]! + 0.05;
const buzz = (g: Game) => Math.max(0, ...g.board.placed.filter(p => p.part.kind === 'sounder').map(p => Math.abs(g.reading?.amps(p.part.id) ?? 0)));
const plain = (g: Game) => untouched(g) && !blocked(g), line = (g: Game) => { const { text, unit } = inVolts(g.reading?.volts(B, MINUS) ?? 0, true); return `${text} ${unit}`; };
/** Not in the instant that the battery goes on, or the chip changes its mind. */
const settled = (g: Game) => Math.abs((g.reading?.volts(B, MINUS) ?? 0) - 3) < 0.05;
const started = (g: Game) => g.happened.some(h => h.id === 'sounds' && h.what === 'rose');
/** The resistor that runs from the output back to the line, whichever it is. */
const back = (g: Game) => g.board.placed.find(p => p.part.kind === 'resistor' && [p.a, p.b].includes(post(0, 2)) && [p.a, p.b].includes(post(0, 3)));
const backOhms = (g: Game) => { const p = back(g)?.part; return p?.kind === 'resistor' ? p.ohms : undefined; };
/** How often it has begun to sound with the slider where it is, and with nothing on the mat changed. */
const count = (g: Game): { at: number; times: number } => { const [, at, times] = [...g.did].map(f => /^beeps:([\d.]+):(\d+)$/.exec(f)).find(m => m) ?? []; return { at: Number(at ?? NaN), times: Number(times ?? 0) }; };

/** The same, of those that both pens were on for. */
const crossed = (g: Game): number => Number([...g.did].map(f => /^crossed:(\d+)$/.exec(f)?.[1]).find(Boolean) ?? 0);

const NOTES: Note[] = [
  { id: 'chatter', sees: g => plain(g) && count(g).times >= 3 && count(g).at.toFixed(1), says: at => `At about ${at} \u00b0C, it kept on starting and stopping.` },
  { id: 'quiet', sees: g => plain(g) && reads(g, B) && buzz(g) <= SILENT && settled(g) && line(g), says: v => `With the alarm quiet, the line at B read ${v}.` },
  { id: 'loud', sees: g => plain(g) && reads(g, B) && buzz(g) >= HEARD && settled(g) && line(g), says: v => `While it sounded, the line at B read ${v}.` },
  { id: 'both', sees: g => plain(g) && both(g, A, B) && crossed(g) >= 2 && started(g), says: 'On the paper, the line from A wobbled back and forth across the one from B.' },
  { id: 'back', sees: g => g.tested?.id === OLD, says: 'The resistor from the output back to the line was 2,200,000 ohms.' },
];
const knows = (g: Game) => g.did.has('found');

/** What the trial saw of another resistor that won't do. */
function unfit(g: Game): Partial<Card> | null {
  const { starts, times, cold, ends } = saw<FridgeJob>(g), it = back(g);
  if (!it || !cold || ends || times === undefined) return null;
  const same = { nudge: 'Bigger moves the line less, and smaller moves it more.', hint: counted(`Tap 220,000 ohms, then tap ${named(g, it)}.`) };
  if (starts == null) return { ...same, title: 'It never sounds', body: `On an imagined copy it kept quiet all the way to ${WARMEST} \u00b0C. This resistor holds the line too far out of reach. A bigger one moves it less.` };
  return times > 1 ? { ...same, title: 'It still chatters', body: 'On an imagined copy it started, stopped and started again as the fridge warmed. The line has to move further than the air can wobble. Try a smaller resistor.' }
    : starts > BY ? { ...same, title: 'It waits too long', body: `On an imagined copy it kept quiet until the fridge was at ${honest(Math.floor(starts * 10) / 10, 1, 0, BY)} \u00b0C, and it ought to have sounded by ${BY}. A bigger resistor moves the line less, so it sounds sooner.` } : null;
}
const fit = (g: Game) => fitting(g, OLD, { name: 'resistor', tray: '220,000 ohms', why: 'The one from the output back to the line is 2,200,000 ohms, and the bigger it is, the less it moves the line. It should be ten times smaller.', fails: unfit });
function hints(g: Game): Hints {
  if (!onMat(g, OLD)) return asHints(fit(g));
  if (knows(g)) return ['How far does the line move when the alarm sounds? And how far does the air wobble?', 'The big resistor should pull the line well out of reach as soon as it sounds. This one hardly moves it.', fit(g).hint];
  return ["It can't make up its mind. What is it comparing with what?", "The chip compares A, which follows the sensor, with B, which is the line to cross. Put the red lead on A, the black lead on the minus rail, and the blue lead from the tray on B. Then set the sensor to a little over 8 degrees.",
    'Once it sounds, the big resistor from the output should move the line out of reach. This one is too big to move it far. Swap it for one that\'s ten times smaller: 220,000 ohms.'];
}
const WARM = 'Tap Warmth sensor, and slide it to 8.4 \u00b0C. Then wait a few seconds.';

export const fridgeAlarm: Gadget = {
  ...railed,
  id: 'fridge-alarm',
  name: 'fridge alarm',
  note: "It's supposed to beep if someone leaves the door open. It doesn't beep. It gibbers.",
  fine: true,
  walks: true,
  air: wobble,
  slider: { least: 0, most: 20, step: 0.2 },
  labels: { [A]: 'A', [B]: 'B' },
  start: found.fridgeAlarm,
  spares: [
    ...[2_200_000, 220_000, 100_000, 22_000, 10_000].map(ohms => { const said = ohms.toLocaleString('en'); return spare(`r${ohms}`, `${said} ohms`, { name: `${said} ohm resistor`, kind: 'resistor', ohms } as Omit<Part & { kind: 'resistor' }, 'id'>); }),
    spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }), spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
  ],
  warmth: () => 0,
  trials: () => ({ mended: fridgeJob }), sets: ['sensor'],
  watch: g => g.board.placed.flatMap(p => (p.part.kind === 'sounder' ? [{ id: 'sounds', post: p.a, from: p.b, volts: HEARD * p.part.ohms }] : [])),
  notebook: notebook(NOTES),
  notice: g => {
    const { at, times } = count(g), was = [...g.did].filter(f => f.startsWith('beeps:')), rose = started(g), same = plain(g) && at === level(g);
    const facts = rose || !same ? was.map(f => `!${f}`) : [];
    if (rose && plain(g)) facts.push(`beeps:${level(g)}:${same ? times + 1 : 1}`);
    const penned = same && both(g, A, B), before = crossed(g); // the paper only shows what happened since they went on
    if (before && (rose || !penned)) facts.push(`!crossed:${before}`);
    if (rose && penned) facts.push(`crossed:${before + 1}`);
    facts.push(...jot(NOTES, taking(g, facts)));
    const now = taking(g, facts);
    if (noted(now, 'both') || noted(now, 'quiet', 'loud')) facts.push('found');
    if (rose && level(g) >= 14 && usual(g, OLD) && backOhms(g) === LATE) facts.push('late');
    return facts;
  },
  steps: [
    open({ besides: [OLD], hints }),
    ...guided(
      { id: 'try', ...story(or([OLD], g => ({ title: "It can't make up its mind", nudge: 'It happens between 8 degrees and 8.6.', body: `This should sound once the fridge has got too warm, and then go on. ${near(g) ? 'The sensor is warm enough now. Wait, and watch the buzzer.' : 'Tap the warmth sensor, and set it to a little over 8 degrees. Then watch the buzzer.'}`, hint: WARM }), OLD, unfit)), done: g => noted(g, 'chatter') || knows(g) },
      { id: 'pens', ...story(or([OLD], g => ({ title: 'What is it comparing?', nudge: 'The blue lead is the first thing in the tray.', body: `The chip is a **comparator**. It compares A, which follows the sensor, with B, which is the line to cross. Put the red lead on A, the black lead on the minus rail, and the blue lead on B.${near(g) ? ' Then watch the paper.' : ' Then keep the sensor a little over 8 degrees, and watch the paper.'}`, hint: 'Tap A, then the minus rail. Then tap Blue lead in the tray, and B.' }), OLD, unfit)), done: knows },
      {
        id: 'blame', title: 'The line hardly moves', body: "The air in a fridge never holds still, so A wobbles. Each time it crosses B, the chip changes its mind. The big resistor runs from the output back to the line, so that sounding moves the line a little. What does this alarm need?",
        hints: ['What would stop the wobble from crossing the line twice?', 'The line should jump out of reach as soon as the alarm sounds.'],
        choices: [{ label: 'A steadier sensor', reply: "Not that. The sensor only follows the air, and that's its job." }, { label: 'A line that moves further', did: 'blamed' }, { label: 'A louder buzzer', reply: 'Not the buzzer. It does as it\'s told, and it\'s being told to stop.' }],
        done: g => g.did.has('blamed') || !onMat(g, OLD),
      },
      { id: 'mend', ...story(or([OLD], fit)), done: isFixed },
    ),
    {
      id: 'works', title: 'One clean beep', hints: ['Warm the sensor a little at a time, and then cool it again.', PICK], choices: [{ label: 'What if that resistor was smaller still?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => (usual(g, OLD) ? "As soon as it sounds, the line jumps further than the air can wobble. Now the fridge has to get about a degree colder than that, or more, before it stops. That gap is called **hysteresis**. It's what keeps anything that switches from dithering." : 'On an imagined copy, it started once as the fridge warmed, and then it went on.'),
    },
    guess('Guess before you look', 'What if that resistor was only 22,000 ohms?', ['It chatters again', 'It sounds sooner'], 'It sounds much later', 'It moves the line while the alarm is quiet, too. Which way?', [0, 2, 1], g => g.did.has('late')),
    {
      id: 'swap', ...story(g => blocked(g) ?? changed(g, [OLD]) ?? (usual(g, OLD) && backOhms(g) === LATE ? { title: 'Now find out', nudge: 'Go on warming it until something happens.', body: "It's in. Cool the sensor until the alarm is quiet, and then warm it, a little at a time, until it sounds.", hint: 'Tap Warmth sensor, and slide it all the way down, then all the way up.' }
        : { title: 'Now find out', nudge: "It's in the tray.", body: 'Swap the 22,000 ohm resistor in for the one from the output back to the line. Then warm the sensor until it sounds.', hint: counted(`Tap 22,000 ohms, then tap ${back(g) ? named(g, back(g)!) : 'row 1, column 3, then row 1, column 4'}.`) })), done: g => g.did.has('late'),
    },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'It waits too long. You called it.' : 'It waits too long'), body: "With 22,000 ohms it keeps quiet until the fridge is at about 16 \u00b0C, and that's no use to the milk. If the line moves too little, the alarm chatters. If it moves too far, the alarm is late.", hints: ['Try them both, and compare.', PICK], choices: [{ label: 'Put the other one back', lays: MENDED, did: 'finish' }], done: g => g.did.has('finish') },
    ending('The fridge alarm works again', "Nothing was broken. One resistor had one stripe of the wrong colour, and was ten times too big. When something can't make up its mind, look for what should hold it to its choice. How cold a real fridge ought to be is for its maker to say, and not for this one. Never open up anything that plugs into the wall."),
  ],
  early: early(() => "To see what was wrong, press Reset. Then put the red lead on A, the blue one on B and the black one on the minus rail, and warm the sensor to a little over 8 degrees."),
  remark: (g, action) => remarks(g, action),
};
