// Nothing on the screen may flash more than three times a second, at any speed setting. Faster flashing can harm some people.

const MOST = 3; // flashes in a second
const SWING = 0.1; // how much brighter counts as a flash, where 1 is as bright as it's made to be
const SLOW = 1; // seconds to settle to an average

/** Whether that's too many, going by when each flash began. Three that come faster than three a second are enough to tell. */
const tooMany = (began: number[], now: number) => began.length > MOST || began.filter(at => now - at < (MOST - 1) / MOST).length >= MOST;

/** Give it how bright a light is, and how long that was for. It gives back how bright to show it: just as it is, until it's flashing too often, and then its steady average. */
export function steady(): (level: number, passed: number) => number {
  let now = 0, low = 0, high = 0, rising = false, average = 0, shown = 0, movedAt = 0, fastAt = 0, blurred = false;
  let flashes: number[] = []; // when each began
  return (level, passed) => {
    now += passed;
    average += (level - average) * (1 - Math.exp(-passed / SLOW));
    if (rising) { high = Math.max(high, level); if (high - level >= SWING) { rising = false; low = level; movedAt = now; } }
    else { low = Math.min(low, level); if (level - low >= SWING) { rising = true; high = level; flashes.push(now); movedAt = now; } }
    flashes = flashes.filter(at => now - at < 1);
    if (tooMany(flashes, now)) { if (!blurred) average = shown; blurred = true; fastAt = now; } // from what's shown now, so that settling isn't one flash more
    else if (now - fastAt > 1 && (!rising || now - movedAt > 1)) blurred = false; // while it's dark, for the same reason
    return (shown = blurred ? average : level);
  };
}
