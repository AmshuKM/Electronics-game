// Sounds that last: a chime, a buzzer, a motor. Each also shows on the mat, so nothing depends on hearing one.
export type Hum = ReturnType<typeof createHum>;
/** How loud, from 0 to 1, and how high, in hertz. */
export interface Voice { kind: 'buzzer' | 'chime' | 'motor'; level: number; hertz: number }

const LOUDEST = { buzzer: 0.028, chime: 0.05, motor: 0.02 }, PARTS = { buzzer: [1, 1.01], chime: [1, 1.26, 1.5], motor: [1, 2.02] }, WAVES: Record<Voice['kind'], OscillatorType> = { buzzer: 'square', chime: 'sine', motor: 'triangle' };

export function createHum() {
  let audio: AudioContext | undefined;
  const on = new Map<string, { gain: GainNode; tones: OscillatorNode[]; kind: Voice['kind'] }>();
  function stop(id: string) {
    const v = on.get(id);
    if (!v || !audio) return;
    v.gain.gain.setTargetAtTime(0, audio.currentTime, 0.03);
    for (const t of v.tones) t.stop(audio.currentTime + 0.3);
    on.delete(id);
  }
  return {
    /** What should be sounding now, by part. Anything else stops. */
    play(voices: ReadonlyMap<string, Voice>) {
      for (const id of [...on.keys()]) if (!voices.has(id) || voices.get(id)!.kind !== on.get(id)!.kind) stop(id);
      if (!voices.size || navigator.userActivation?.hasBeenActive === false) return; // browsers refuse sound until something has been pressed
      try {
        audio ??= new AudioContext();
        for (const [id, { kind, level, hertz }] of voices) {
          let v = on.get(id);
          if (!v) {
            const gain = audio.createGain(), tones = PARTS[kind].map(() => { const t = audio!.createOscillator(); t.type = WAVES[kind]; t.connect(gain); t.start(); return t; });
            gain.gain.value = 0;
            gain.connect(audio.destination);
            on.set(id, (v = { gain, tones, kind }));
          }
          v.gain.gain.setTargetAtTime(LOUDEST[kind] * Math.min(1, level), audio.currentTime, 0.04);
          v.tones.forEach((t, i) => t.frequency.setTargetAtTime(hertz * PARTS[kind][i]!, audio!.currentTime, 0.05));
        }
      } catch {
        // no audio here, and the game doesn't need it
      }
    },
  };
}
