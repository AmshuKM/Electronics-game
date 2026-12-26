// Nothing on the screen may flash more than three times a second, at any speed setting. Faster flashing can harm some people.

const MOST = 3, WITHIN = 0.95; // flashes, and the seconds they'd have to fit in
const SWING = 0.1; // how much brighter counts as a flash, where 1 is as bright as it's made to be
const SLOW = 1; // seconds to settle to an average

/** Give it how bright a light is, and how long that was for. It gives back how bright to show it: just as it is, until it's flashing too often, and then its steady average. */
export function steady(): (level: number, passed: number) => number {
  let now = 0, low = 0, high = 0, rising = false, average = 0, calmSince = 0, blurred = false;
  let flashes: number[] = []; // when each began
  return (level, passed) => {
    now += passed;
    average += (level - average) * (1 - Math.exp(-passed / SLOW));
    if (rising) { high = Math.max(high, level); if (high - level >= SWING) { rising = false; low = level; calmSince = now; } }
    else { low = Math.min(low, level); if (level - low >= SWING) { rising = true; high = level; flashes.push(now); calmSince = now; } }
    flashes = flashes.filter(at => now - at < WITHIN);
    if (flashes.length >= MOST) { if (!blurred) average = level; blurred = true; } // from where it is now, so that settling isn't one flash more
    else if (now - calmSince > 1) blurred = false;
    return blurred ? average : level;
  };
}
