// The bet engine. This is the ONLY place a game result is decided.
// A result is drawn the instant the ball connects, before any physics or
// visuals play out — the presentation layer just dramatises the result.
//
// In a real-money deployment this module is the seam to replace with a call to
// a certified server-side RNG; the game only needs `settle()`'s return shape.

import { TIERS, SCALE_PPM, compile } from './paytables.js';

const compiled = Object.fromEntries(Object.values(TIERS).map((t) => [t.key, compile(t)]));

/** Uniform integer in [0, n) from the platform CSPRNG, rejection sampled. */
export function secureInt(n) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / n) * n;
  let v;
  do {
    crypto.getRandomValues(buf);
    v = buf[0];
  } while (v >= limit);
  return v % n;
}

export function drawMultiplier(tierKey, randInt = secureInt) {
  const roll = randInt(SCALE_PPM);
  for (const row of compiled[tierKey]) if (roll < row.upTo) return row.mult;
  return 0;
}

/**
 * Settle one wreck.
 * @param {number} baseBet  base bet in cents
 * @param {number} stakeMult object size multiplier
 * @param {string} tierKey  risk tier
 * @returns {{stake:number, mult:number, payout:number}} amounts in cents
 */
export function settle(baseBet, stakeMult, tierKey, randInt = secureInt) {
  const stake = Math.round(baseBet * stakeMult);
  const mult = drawMultiplier(tierKey, randInt);
  const payout = Math.round(stake * mult);
  return { stake, mult, payout };
}

export function stakeFor(baseBet, stakeMult) {
  return Math.round(baseBet * stakeMult);
}
