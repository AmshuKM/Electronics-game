// How light it is outside, from one afternoon to the next. The porch light's trial and the hallway's short evening both go by it.
export const DAY = [[0, 1000], [1200, 300], [3000, 3.4], [4800, 0.05], [40800, 0.05], [42600, 3.4], [48000, 1000], [86400, 1000]] as const; // seconds, and lux
export const DAY_LONG = 86400;
/** Lux at a moment, however many days on. On the way from one to the next it changes by the same share every second, as it looks to an eye. */
export function luxAt(seconds: number): number {
  const t = seconds % DAY_LONG, i = DAY.findIndex(([at]) => at >= t);
  if (i < 1) return DAY[0][1];
  const [a, x] = DAY[i - 1]!, [b, y] = DAY[i]!;
  return x * (y / x) ** ((t - a) / (b - a));
}
