/** Does all of something that comes in slices. */
export function finish<T>(slices: Generator<void, T>): T { for (;;) { const { done, value } = slices.next(); if (done) return value; } }
