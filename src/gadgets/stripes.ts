// A resistor's coloured stripes, which spell out how many ohms it is.

export type Stripe = 'black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'grey' | 'white' | 'gold';
const DIGITS: Stripe[] = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];

/** Two digits, how many zeros, and gold for within 5%. Good for whole ohms from 10 up. */
export function stripes(ohms: number): [Stripe, Stripe, Stripe, Stripe] {
  const zeros = Math.floor(Math.log10(ohms)) - 1, digits = Math.round(ohms / 10 ** zeros), of = (n: number) => DIGITS[n] ?? 'black';
  return [of(Math.floor(digits / 10)), of(digits % 10), of(zeros), 'gold'];
}
