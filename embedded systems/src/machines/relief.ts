// The relief keeper means well, and likes to improve things. This makes a machine out of what they did to one that was mended.
import type { Game, Machine, MachineId } from '../game/game';
import type { SavedMachine } from '../save/record';

/** What a machine that has come back is saved as, beside the first one. */
export const keptAs = (id: MachineId) => `${id} again`;
/** How it's saved when it has only just gone wrong, and nobody has looked at it yet. */
export const untouched = ({ back }: Machine, now: number): SavedMachine => ({ changed: now, on: true, sheet: back!.program, loaded: back!.program, did: [], step: 'mend' });

/** The same machine with the relief keeper's program in it, and a story of two cards. */
export function returned(m: Machine): Machine {
  const { note, program, hints: [nudge, exact], was } = m.back!, asLeft = (g: Game) => g.loaded === program;
  return {
    ...m, program, whatIf: [], early: undefined, notice: () => [],
    steps: [
      {
        id: 'mend',
        title: g => (asLeft(g) ? 'What have they changed?' : 'Not quite'),
        body: g => (asLeft(g) ? `"${note}" Somewhere in this program is a change that was meant to help. Any program that works will do.` : g.machine.instead(g.trial)),
        hints: [
          g => (asLeft(g) ? nudge : "Go one line at a time, and look for the first line that does something you didn't expect."),
          g => (asLeft(g) ? exact : `Press Reset to put the relief keeper's program back. ${exact}`),
        ],
        done: g => g.trial === 'works',
      },
      {
        id: 'works', title: `The ${m.name} works again`, body: was,
        hints: ['Is there another way to mend it? Try one, and see.', "Change anything you like and load it. Reset puts the relief keeper's program back."],
        choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Break it again', again: true }],
        done: () => false,
      },
    ],
  };
}
