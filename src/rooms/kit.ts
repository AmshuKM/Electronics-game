// Everything a mat with rails needs that the living room's mats don't, in one download.
import { createBench } from '../bench/bench';
import { imagine } from '../bench/trial';
import { handMixer, stairLight } from '../mat/circuits';
import { createHum } from '../ui/hum';
import { remind } from '../ui/remind';
import { createStrip } from '../ui/strip';
import { symbols } from '../ui/symbols';
import type { Kit } from './rooms';

const SLICE = 0.02; // seconds of the mat's time worked out at a go
/** What that says about this device. Its first second is the mixer's hardest, and the mat only gets part of each frame to work in. */
export const verdict = (spent: number): string => (spent <= 0.25 ? 'Under 0.25 is the aim, so this device keeps up.'
  : `The aim is under 0.25, so here the mixer's clock ${spent < 1 ? 'may run slow as it starts up, or while its dial is turned' : 'will often run slow'}. The speed button says so when it does.`);
/** The hand mixer's first second, which is the most work in either room, and twenty seconds of the stair light. */
function timing(): () => string | null {
  const mixer = imagine({ placed: handMixer, fuse: 'ok' }), stair = imagine({ placed: stairLight, fuse: 'ok' });
  let spent = 0, light = 0;
  const time = (what: () => void) => { const from = performance.now(); what(); return (performance.now() - from) / 1000; };
  return () => {
    if (mixer.seconds < 1 - 1e-9) { spent += time(() => mixer.go(SLICE)); return null; }
    light = time(() => { stair.go(1); stair.hold('button', true); stair.go(0.1); stair.hold('button', false); stair.go(18.9); });
    const shown = (s: number) => (s < 0.0095 ? s.toFixed(4) : s.toFixed(2));
    return `The hand mixer is the hardest circuit in the next two rooms: one second of it took ${shown(spent)} seconds to work out here. Twenty seconds of the stair light took ${shown(light)}. ${verdict(spent)}`;
  };
}

export const kit: Kit = { bench: createBench, symbols, strip: createStrip, remind, hum: createHum, timing };
