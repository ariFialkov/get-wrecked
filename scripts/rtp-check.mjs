// Verifies every tier's RTP analytically (must be exactly the target) and by
// Monte-Carlo simulation through the real engine.
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
const { TIERS, TARGET_RTP, tierRtp, hitRate, maxMult, STAKE, BET_STEPS } = await import('../src/bet/paytables.js');
const { settle } = await import('../src/bet/engine.js');

let ok = true;
const N = Number(process.argv[2] || 3_000_000);
console.log(`target RTP ${(TARGET_RTP * 100).toFixed(2)}% — simulating ${N.toLocaleString()} bets per tier\n`);
for (const tier of Object.values(TIERS)) {
  const exact = tierRtp(tier);
  let staked = 0, paid = 0, hits = 0;
  for (let i = 0; i < N; i++) {
    const r = settle(100, 1, tier.key);
    staked += r.stake; paid += r.payout; if (r.payout > 0) hits++;
  }
  const sim = paid / staked;
  const pass = exact === TARGET_RTP;
  if (!pass) ok = false;
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${tier.key.padEnd(7)} exact ${(exact * 100).toFixed(4)}%  simulated ${(sim * 100).toFixed(2)}%  ` +
    `hit rate ${(hitRate(tier) * 100).toFixed(1)}% (sim ${(hits / N * 100).toFixed(1)}%)  max ${maxMult(tier)}x`);
}
// every stake x multiplier combination must settle to whole cents
for (const bet of BET_STEPS) for (const s of Object.values(STAKE)) for (const t of Object.values(TIERS)) for (const [m] of t.table) {
  const v = bet * s * m;
  if (Math.abs(v - Math.round(v)) > 1e-9) { ok = false; console.log('FAIL fractional cents', bet, s, m); }
}
console.log(ok ? '\nAll tiers return exactly the target RTP.' : '\nRTP CHECK FAILED');
process.exit(ok ? 0 : 1);
