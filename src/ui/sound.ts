// Short, physical sounds made on the spot. Nothing in the game depends on hearing them.
import type { GameEvent } from '../game/game';

export type Note = [hertz: number, seconds: number, loudness: number, wave?: OscillatorType, delay?: number];

export const NOTES: Record<GameEvent, Note[]> = {
  press: [[190, 0.04, 0.05, 'square'], [90, 0.07, 0.12]],
  place: [[240, 0.05, 0.09], [130, 0.08, 0.1]],
  lift: [[210, 0.04, 0.07], [330, 0.06, 0.06, 'triangle', 0.03]],
  probe: [[1250, 0.05, 0.05, 'sine']],
  fuse: [[320, 0.03, 0.12, 'sawtooth'], [70, 0.28, 0.2]],
  blown: [[900, 0.02, 0.14, 'square'], [240, 0.06, 0.12, 'sawtooth'], [110, 0.12, 0.1]],
  lit: [[262, 1.6, 0.06, 'sine'], [330, 1.6, 0.06, 'sine', 0.09], [392, 1.6, 0.06, 'sine', 0.18], [523, 1.6, 0.06, 'sine', 0.27]],
  wrong: [[150, 0.14, 0.07]],
};

/** The lighthouse brings notes of its own. */
export function createSound<E extends string>(notes: Record<E, Note[]>): { play(e: E): void; on: boolean };
export function createSound(): { play(e: GameEvent): void; on: boolean };
export function createSound(notes: Record<string, Note[]> = NOTES): { play(e: string): void; on: boolean } {
  let audio: AudioContext | undefined;
  const sound = {
    on: true,
    /** Only call this from something the player did: browsers refuse sound otherwise. */
    play(e: string) {
      if (!sound.on) return;
      try {
        audio ??= new AudioContext();
        for (const [hertz, seconds, loudness, wave = 'triangle', delay = 0] of notes[e] ?? []) {
          const at = audio.currentTime + delay, tone = audio.createOscillator(), fade = audio.createGain();
          tone.type = wave;
          tone.frequency.value = hertz;
          fade.gain.setValueAtTime(loudness, at);
          fade.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
          tone.connect(fade).connect(audio.destination);
          tone.start(at);
          tone.stop(at + seconds);
        }
      } catch {
        // no audio here, and the game doesn't need it
      }
    },
  };
  return sound;
}
