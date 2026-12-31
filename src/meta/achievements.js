// Achievements pay out Scrap (the no-cash-value cosmetic currency).
import { DISTRICTS } from '../world/districts.js';

const MILE = 1609;
const wreck = (id, icon, name, desc, goal, reward, test) => ({ id, icon, name, desc, goal, reward, on: 'wreck', test });
const landmark = (id, district, lm, name, reward) => wreck(id, '🏛️', name, `Wreck the ${lm} in ${DISTRICTS[district].name}`, 1, reward, (e) => e.kind === 'landmark' && e.district === district);

export const ACHIEVEMENTS = [
  wreck('first', '💥', 'First Swing', 'Wreck anything at all', 1, 10, () => true),
  wreck('bench3', '🪑', 'Bench Press', 'Destroy 3 park benches', 3, 20, (e) => e.type === 'bench'),
  wreck('hydrant3', '🚒', 'Hat-Trick', 'Pop 3 fire hydrants', 3, 20, (e) => e.type === 'hydrant'),
  wreck('lamp10', '💡', 'Lights Out', 'Knock down 10 lampposts', 10, 30, (e) => e.type === 'lamp'),
  wreck('mail5', '📮', 'Return to Sender', 'Flatten 5 mailboxes', 5, 25, (e) => e.type === 'mailbox'),
  wreck('tree15', '🌳', 'Lumberjack', 'Fell 15 trees', 15, 40, (e) => e.type === 'tree'),
  wreck('car8', '🚗', 'Parking Enforcement', 'Total 8 parked cars', 8, 40, (e) => e.type === 'car'),
  wreck('green10', '🟢', 'Going Green', 'Wreck 10 green buildings', 10, 40, (e) => e.kind === 'building' && e.tier === 'green'),
  wreck('blue5', '🔵', 'Feeling Blue', 'Wreck 5 blue buildings', 5, 50, (e) => e.kind === 'building' && e.tier === 'blue'),
  wreck('purple5', '🟣', 'Purple Reign', 'Wreck 5 purple buildings', 5, 80, (e) => e.kind === 'building' && e.tier === 'purple'),
  wreck('house20', '🏠', 'Home Wrecker', 'Level 20 houses in Maple Heights', 20, 60, (e) => e.type === 'house' && e.district === 'suburbia'),
  wreck('large10', '🏢', 'Skyline Editor', 'Bring down 10 large buildings', 10, 80, (e) => e.size === 'L'),
  wreck('cafe10', '☕', 'Espresso Shot', 'Smash 10 café tables in Little Italy', 10, 50, (e) => e.type === 'cafe'),
  wreck('barrel10', '🛢️', 'Barrel Roll', 'Scatter 10 barrel stacks in Ironworks', 10, 50, (e) => e.type === 'barrel'),
  wreck('bill6', '🌃', 'Ad Blocker', 'Destroy 6 neon billboards', 6, 60, (e) => e.type === 'billboard'),
  landmark('lm_downtown', 'downtown', 'Apex Spire', "Sky's the Limit", 150),
  landmark('lm_suburbia', 'suburbia', 'Old Water Tower', 'Water Works', 100),
  landmark('lm_parkside', 'parkside', 'Grand Fountain', 'Make a Splash', 100),
  landmark('lm_italy', 'italy', 'Paisan Tower', 'Mamma Mia!', 150),
  landmark('lm_industrial', 'industrial', 'Big Stack', 'Stack Overflow', 150),
  landmark('lm_neon', 'neon', 'Lucky 7 Tower', 'Luck Runs Out', 200),
  wreck('w100', '🔨', 'Demolition Derby', 'Wreck 100 objects', 100, 100, () => true),
  wreck('w500', '🏗️', 'Wrecking Crew', 'Wreck 500 objects', 500, 300, () => true),
  wreck('w2000', '☄️', "City Planner's Nightmare", 'Wreck 2,000 objects', 2000, 1000, () => true),
  wreck('x25', '🎯', 'High Roller', 'Land a 25× (or better) wreck', 1, 100, (e) => e.mult >= 25),
  wreck('x100', '👑', 'Jackpot!', 'Land a 100× (or better) wreck', 1, 300, (e) => e.mult >= 100),
  { id: 'combo5', icon: '⚡', name: 'Chain Reaction', desc: 'Wreck 5 objects within 3 seconds', goal: 1, reward: 50, on: 'combo', test: (e) => e.count >= 5 },
  { id: 'combo10', icon: '🌪️', name: 'Human Tornado', desc: 'Wreck 10 objects within 3 seconds', goal: 1, reward: 150, on: 'combo', test: (e) => e.count >= 10 },
  { id: 'mile1', icon: '🛣️', name: 'Road Trip', desc: 'Drive 1 mile', goal: MILE, reward: 30, on: 'distance', unit: 'mi' },
  { id: 'mile5', icon: '🚚', name: 'Long Haul', desc: 'Drive 5 miles', goal: MILE * 5, reward: 100, on: 'distance', unit: 'mi' },
  { id: 'mile26', icon: '🏁', name: 'Marathon', desc: 'Drive 26.2 miles', goal: Math.round(MILE * 26.2), reward: 400, on: 'distance', unit: 'mi' },
  { id: 'visit4', icon: '🧭', name: 'Tourist', desc: 'Visit 4 different districts', goal: 4, reward: 50, on: 'visit' },
  { id: 'visit6', icon: '🌍', name: 'Globetrotter', desc: 'Visit all 6 districts', goal: 6, reward: 150, on: 'visit' },
];

export class Achievements {
  constructor(save, onUnlock) { this.save = save; this.onUnlock = onUnlock; }

  progress(a) { return Math.min(a.goal, this.save.ach[a.id] || 0); }

  event(type, e) {
    for (const a of ACHIEVEMENTS) {
      if (a.on !== type || this.save.done[a.id]) continue;
      let v = this.save.ach[a.id] || 0;
      if (type === 'distance') v += e.meters;
      else if (type === 'visit') v = e.count;
      else if (a.test(e)) v += 1; else continue;
      this.save.ach[a.id] = v;
      if (v >= a.goal) { this.save.done[a.id] = 1; this.save.scrap += a.reward; this.onUnlock(a); }
    }
  }
}
