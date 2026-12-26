// The door alarm: nothing in it is broken. One wire goes to the wrong place, so nothing ever tells it that it's sounding.
import { isFixed, showVolts, type Action, type Gadget, type Game } from '../game/game';
import { MINUS, PLUS, post, type Part, type Placed } from '../mat/board';
import { but, found } from '../mat/circuits';
import { blocked, changed, early, ending, guess, on, or, railed, story, untouched } from './hall';
import { alarmJob, HEARD, SILENT } from './jobs';
import { remarks, wired } from './parts';
import { onMat, PICK, spare, type Card } from './shared';

const A = post(1, 2), B = post(2, 1); // the far end of the resistor that works the second transistor, and the bottom of the buzzer
const WIRE = 'wire-4';
const START = but(but(found.doorAlarm, 'transistor-1', { name: 'Transistor 1' }), 'transistor-2', { name: 'Transistor 2' });

const buzz = (g: Game) => Math.max(0, ...g.board.placed.filter(p => p.part.kind === 'sounder').map(p => Math.abs(g.reading?.amps(p.part.id) ?? 0))), sounds = (g: Game) => buzz(g) >= HEARD, silent = (g: Game) => buzz(g) <= SILENT;
const isOpen = (g: Game) => g.board.placed.some(p => p.part.kind === 'door' && p.part.open), isOff = (g: Game) => g.board.placed.some(p => p.part.kind === 'pack' && !!p.part.off);
const push = (g: Game) => Math.abs(g.reading?.volts(A, MINUS) ?? 0);
/** Laid out as it was found, but for the one wire, which joins A to B. */
const mended = (g: Game) => { const same = wired(g.board); return !changed({ ...g, board: { ...g.board, placed: g.board.placed.filter(p => !isLink(p)) } }, [WIRE]) && same(A) === same(B) && same(A) !== same(PLUS); };
const isLink = (p: Placed) => p.part.kind === 'wire' && [p.a, p.b].includes(A) && !START.some(s => s.part.id !== WIRE && s.a === p.a && s.b === p.b);
const usual = (g: Game) => untouched(g) || mended(g);

function known(g: Game): string | null {
  if (!untouched(g) || !on(g, A, MINUS) || push(g) < 5.5) return null;
  return sounds(g) ? `A read ${showVolts(push(g))} V while it was sounding, just as it does when it's quiet. Whatever the alarm does, A never hears of it.` : silent(g) ? `A read ${showVolts(push(g))} V, with the alarm quiet. Now see what it reads while it sounds.` : null;
}

function moving(g: Game): Card {
  const title = 'Move one end of one wire', nudge = 'Only the end on the plus rail has to move.', links = g.board.placed.filter(isLink), old = links.find(p => p.part.id === WIRE), other = changed({ ...g, board: { ...g.board, placed: g.board.placed.filter(p => !links.includes(p)) } }, [WIRE]);
  if (other) return other;
  if (old && links.length === 1) return { title, nudge, body: 'Lift off the wire that goes from A to the plus rail. Then use it, or a new one, to join A to B.', hint: 'Tap the wire that goes up from A, then Lift off. Then tap A, then B.' };
  if (links.length) return { title, nudge: "There's a wire on A that wasn't there before.", body: 'The only new wire it needs is the one from A to B. Lift off any other wire that you put on A.', hint: 'Tap the wire that goes from A, then Lift off. Then tap Wire, then A, then B.' };
  return { title, nudge: 'B is at the bottom of the buzzer.', body: 'Now join A to B with a wire.', hint: "If the wire isn't in your hand, tap Wire in the tray. Then tap A, then B." };
}
function forgetting(g: Game): Card {
  const title = 'Now find out', nudge = 'It has to be sounding first, with the door shut.';
  if (isOff(g)) return { title, nudge: 'The battery box has a switch of its own.', body: 'The battery is off. Switch it back on, and listen.', hint: 'Tap Battery: off.' };
  const other = blocked(g) ?? (g.board.placed.some(p => p.part.kind === 'door') ? null : changed(g, [WIRE]));
  if (other) return other;
  if (isOpen(g)) return { title, nudge, body: 'The door is open. Shut it, and check that it goes on sounding.', hint: 'Tap Door: open.' };
  return sounds(g) ? { title, nudge: 'The battery box has a switch of its own.', body: "It's sounding, and the door is shut. Now switch the battery box off, wait a moment, and switch it on again.", hint: 'Tap Battery: on. Then tap it again.' }
    : { title, nudge, body: 'Open the door to set it off, then shut it again.', hint: 'Tap Door: shut. Then tap it again.' };
}

export const doorAlarm: Gadget = {
  ...railed,
  id: 'door-alarm',
  name: 'door alarm',
  note: "It's for the biscuit cupboard. Whoever it is just shuts the door again and it stops. I put a new wire in it myself last spring, and it's been like that ever since.",
  labels: { [A]: 'A', [B]: 'B' },
  start: START,
  spares: [
    spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }), spare('transistor', 'New transistor', { name: 'Transistor', kind: 'transistor' }),
    spare('r10000', '10,000 ohms', { name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }), spare('r15000', '15,000 ohms', { name: '15,000 ohm resistor', kind: 'resistor', ohms: 15_000 }),
  ],
  warmth: () => 0,
  trials: () => ({ mended: alarmJob }),
  watch: g => g.board.placed.flatMap(p => (p.part.kind === 'sounder' ? [{ id: 'sounds', post: p.a, from: p.b, volts: HEARD * p.part.ohms }] : [])),
  notice: g => {
    const facts: string[] = [], door = isOpen(g), { did } = g;
    if (untouched(g) && !isOff(g) && g.board.fuse === 'ok') {
      if (door && sounds(g)) facts.push('set-off');
      if (!door && silent(g) && did.has('set-off')) facts.push('gave-up');
      if (on(g, A, MINUS) && sounds(g) && push(g) > 5.5) facts.push('found');
    }
    // for the what-if: it was sounding with the door shut, then the battery went off, and then it came back
    if (did.has('guess:right') || did.has('guess:wrong')) {
      if (!door && !isOff(g) && sounds(g)) facts.push('held-on');
      if (did.has('held-on') && isOff(g) && !door) facts.push('cut-off');
      if (did.has('cut-off') && !isOff(g) && !door && silent(g) && mended(g)) facts.push('forgot');
    }
    return facts;
  },
  steps: [
    { id: 'try', ...story(or([], () => ({
      title: 'It gives up too easily', nudge: 'The door switch has a label that says what the door is doing.', hint: 'Tap Door: shut. Then tap it again.',
      body: 'This one guards the biscuits. A magnet on the cupboard door keeps the door switch closed for as long as the door is shut. Open the door to set the alarm off, then shut it again.',
    }))), done: g => g.did.has('gave-up') || g.did.has('found') },
    { id: 'measure', ...story(or([], g => ({
      title: 'It went quiet by itself', nudge: "Does A read the same while it's sounding?", hint: `${isOpen(g) ? 'Tap' : 'Tap Door: shut. Then tap'} A, then the minus rail.`,
      body: `Once it's sounding, shutting the door should make no difference. For that, transistor 2 has to know that the alarm is on, and all it knows comes in at A, through the 10,000 ohm resistor. ${isOpen(g) ? 'The door is open now, so measure A' : 'Open the door so that it sounds, and measure A'}: red lead on A, black lead on the minus rail.`,
    }))), done: g => g.did.has('found') },
    {
      id: 'blame', title: 'Nobody told it',
      body: "Every part here is fine. But while the alarm was sounding, A still had the battery's whole push. The wire on A was put on the plus rail, and nothing about the alarm ever gets there. Where should that end of the wire go?",
      hints: ['Which post changes when the buzzer starts?', "B has the battery's push while the alarm is quiet, and almost none while it sounds."],
      choices: [{ label: 'To the minus rail', reply: 'With that, transistor 2 could never close, and the alarm would sound all the time.' }, { label: 'To B, below the buzzer', did: 'blamed' }, { label: 'Nowhere. Take it off', reply: 'Without it, transistor 2 could never close, and the alarm would sound all the time.' }],
      done: g => g.did.has('blamed') || !onMat(g, WIRE),
    },
    { id: 'mend', ...story(g => blocked(g) ?? moving(g)), done: isFixed },
    {
      id: 'works', title: 'Now it remembers', hints: ['Open the door and shut it again. Then press quiet.', PICK], choices: [{ label: 'What if the battery is switched off and on?', did: 'carry-on' }], done: g => g.did.has('carry-on'),
      body: g => `${mended(g) ? "When the buzzer sounds, B drops to almost nothing, and now A drops with it. That keeps transistor 2 open, so it can't tell transistor 1 to stop, and the door makes no difference any more. " : ''}Whichever transistor is on keeps the other one off. That's a **memory**, and about the smallest there is.`,
    },
    guess('Guess before you look', "Say it's sounding, and the door is shut. You switch the battery box off for a moment, then on again. What happens?", ['It goes on sounding', 'It sounds until the door opens'], 'It stays quiet', "What was holding transistor 2 off?", [0, 2, 1], g => g.did.has('forgot')),
    { id: 'power', ...story(forgetting), done: g => g.did.has('forgot') },
    { id: 'answer', title: g => (g.did.has('guess:right') ? 'It has forgotten. You called it.' : 'It has forgotten'), body: "Only the current was holding this memory in place. Take the battery away, even for a moment, and it starts again from nothing. The memory that a computer works in is like that too: it's empty when you switch it on.",
      hints: ['Try it and compare.', PICK], choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish') },
    ending('The door alarm works again', 'Every part was fine, and it still didn\'t work. The fault was in how they were joined up. When all the parts test well, follow the wires.'),
  ],
  early: early(() => 'To see what was wrong, take a look at where that one wire went, and what it reads while the alarm sounds.'),
  remark(g: Game, action: Action) {
    if (action.type === 'hold' && action.down && isOpen(g) && mended(g) && (g.board.placed.find(p => p.part.id === action.id)?.part as Part | undefined)?.kind === 'button') return "It's quiet for as long as you hold that. With the door open, it will sound again when you let go.";
    return remarks(g, action, known);
  },
};
