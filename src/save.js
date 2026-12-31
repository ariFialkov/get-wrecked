// Local persistence. Credits are demo play-money: there is no real-money value anywhere in this build.
const KEY = 'getwrecked.save.v1';
export const START_BALANCE = 100000; // cents

const defaults = () => ({
  balance: START_BALANCE, scrap: 0, bet: 3,
  owned: { classic: 1, yellow: 1, none: 1 }, equip: { ball: 'classic', paint: 'yellow', trail: 'none' },
  areas: {}, ach: {}, done: {}, visited: {},
  stats: { wrecks: 0, wagered: 0, won: 0, distance: 0, best: 0, bestMult: 0 },
  muted: false,
});

function load() {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') for (const k of Object.keys(d)) if (raw[k] !== undefined) d[k] = typeof d[k] === 'object' ? { ...d[k], ...raw[k] } : raw[k];
  } catch { /* corrupt or unavailable storage: start fresh */ }
  if (!Number.isFinite(d.balance)) d.balance = START_BALANCE;
  return d;
}

export const save = load();
let timer = 0;
export function persist() {
  if (timer) return;
  timer = setTimeout(() => { timer = 0; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full/blocked */ } }, 400);
}
addEventListener('pagehide', () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } });

export const fmt = (cents) => (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
