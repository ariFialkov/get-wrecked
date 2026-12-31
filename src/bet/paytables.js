// Paytables for every risk tier. Each row is [multiplier, probability].
// Whatever probability is left over is the losing (0x) outcome.
// EVERY table returns exactly TARGET_RTP — the tiers only differ in volatility.
// `npm test` verifies this analytically and by simulation.

export const TARGET_RTP = 0.96;

export const TIERS = {
  pocket: {
    key: 'pocket', name: 'Street', label: 'Street stuff', color: '#9fb3c8', risk: 1,
    table: [[0.5, 0.2], [1, 0.3], [2, 0.2], [4, 0.03], [10, 0.004]],
  },
  green: {
    key: 'green', name: 'Green', label: 'Steady', color: '#3ed47c', risk: 1,
    table: [[0.5, 0.3], [1, 0.25], [1.5, 0.16], [2, 0.1], [3, 0.03], [5, 0.006]],
  },
  blue: {
    key: 'blue', name: 'Blue', label: 'Bold', color: '#3fa7ff', risk: 2,
    table: [[1, 0.15], [2, 0.12], [3, 0.06], [5, 0.03], [10, 0.012], [25, 0.004], [50, 0.0004]],
  },
  purple: {
    key: 'purple', name: 'Purple', label: 'Wild', color: '#b46bff', risk: 3,
    table: [[2, 0.08], [5, 0.04], [10, 0.02], [25, 0.008], [50, 0.002], [100, 0.0008], [250, 0.00008]],
  },
  gold: {
    key: 'gold', name: 'Gold', label: 'Jackpot', color: '#ffc531', risk: 4,
    table: [[5, 0.04], [10, 0.02], [25, 0.008], [100, 0.002], [500, 0.0002], [1000, 0.00006]],
  },
};

// Stake multipliers (x base bet) by object size. Size changes how much is
// wagered, never the RTP.
export const STAKE = { propS: 0.2, propL: 0.4, S: 1, M: 2, L: 5, landmark: 10 };

export const BET_STEPS = [10, 20, 50, 100, 200, 500, 1000, 2500]; // base bet, in cents

const SCALE = 1e6;

/** Integer-weight cumulative table so draws are exact. */
export function compile(tier) {
  let acc = 0;
  const rows = tier.table.map(([mult, p]) => {
    acc += Math.round(p * SCALE);
    return { mult, upTo: acc };
  });
  if (acc > SCALE) throw new Error(`tier ${tier.key}: probabilities exceed 1`);
  return rows;
}

export function tierRtp(tier) {
  // integer maths (ppm weights x half-multipliers) to avoid float drift
  let sum = 0;
  for (const [mult, p] of tier.table) sum += Math.round(p * SCALE) * Math.round(mult * 2);
  return sum / (2 * SCALE);
}

export function hitRate(tier) {
  return tier.table.reduce((s, [, p]) => s + Math.round(p * SCALE), 0) / SCALE;
}

export function maxMult(tier) {
  return Math.max(...tier.table.map((r) => r[0]));
}

export const SCALE_PPM = SCALE;
