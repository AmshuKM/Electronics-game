// Everything a mat with rails needs that the living room's mats don't, in one download.
import { createBench } from '../bench/bench';
import { imagine } from '../bench/trial';
import { handMixer, stairLight } from '../mat/circuits';
import { createHum } from '../ui/hum';
import { createStrip } from '../ui/strip';
import { symbols } from '../ui/symbols';
import type { Kit } from './rooms';

const SLICE = 0.02; // seconds of the mat's time worked out at a go
/** The hand mixer's first second, which is the most work in either room, and twenty seconds of the stair light. */
function timing(): () => string | null {
  const mixer = imagine({ placed: handMixer, fuse: 'ok' }), stair = imagine({ placed: stairLight, fuse: 'ok' });
  let spent = 0, light = 0;
  const time = (what: () => void) => { const from = performance.now(); what(); return (performance.now() - from) / 1000; };
  return () => {
    if (mixer.seconds < 1 - 1e-9) { spent += time(() => mixer.go(SLICE)); return null; }
    light = time(() => { stair.go(1); stair.hold('button', true); stair.go(0.1); stair.hold('button', false); stair.go(18.9); });
    const shown = (s: number) => (s < 0.0095 ? s.toFixed(4) : s.toFixed(2));
    return `The hand mixer is the hardest circuit in the next two rooms: one second of it took ${shown(spent)} seconds to work out here. Twenty seconds of the stair light took ${shown(light)}. ${spent < 0.6 ? 'Well under 1 means this device keeps up.' : spent < 1 ? 'That\'s just under 1, so this device can only just keep up.' : 'That\'s over 1, so the mixer\'s clock will run slow here, and say so.'}`;
  };
}

export const kit: Kit = { bench: createBench, symbols, strip: createStrip, hum: createHum, timing };
