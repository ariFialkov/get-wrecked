// District definitions + deterministic district map (jittered Voronoi over blocks).
import { hash2, rand2 } from './rng.js';

export const BLOCK = 48;      // block pitch in metres (road centre to road centre)
export const LOT = 30;        // buildable lot edge
export const WALK = 36;       // sidewalk outer edge
const COARSE = 4;             // blocks per district site cell

export const DISTRICTS = {
  downtown: {
    key: 'downtown', name: 'Downtown', tagline: 'Glass, steel & big stakes', price: 0, weight: 3,
    sidewalk: 0xd9e0ea, ground: 0xc3ccda, accent: 0x5b8def,
    tiers: [['green', 45], ['blue', 38], ['purple', 17]],
    blocks: [['towers', 5], ['duo', 2], ['mono', 1.5], ['plaza', 1.5], ['shops', 2]],
    props: [['bench', 2], ['hydrant', 2], ['mailbox', 2], ['trash', 2], ['sign', 2], ['busstop', 1.5], ['booth', 1], ['tree', 2], ['vending', 1], ['car', 1.5], ['planter', 2]],
    landmark: 'spire',
  },
  suburbia: {
    key: 'suburbia', name: 'Maple Heights', tagline: 'Quiet streets. For now.', price: 0, weight: 3,
    sidewalk: 0xe9e4d8, ground: 0x9be07a, accent: 0xff9f43,
    tiers: [['green', 62], ['blue', 30], ['purple', 8]],
    blocks: [['houses', 6], ['houses4', 3], ['park', 1.5]],
    props: [['mailbox', 3], ['tree', 5], ['hydrant', 2], ['sign', 1.5], ['bench', 1], ['trash', 1.5], ['car', 2], ['planter', 1]],
    landmark: 'watertower',
  },
  parkside: {
    key: 'parkside', name: 'Parkside', tagline: 'Leafy, lovely, wreckable', price: 0, weight: 2,
    sidewalk: 0xe6ead9, ground: 0x86d86c, accent: 0x2ecc71,
    tiers: [['green', 58], ['blue', 32], ['purple', 10]],
    blocks: [['park', 5], ['plaza', 1.5], ['shops', 2], ['houses4', 2]],
    props: [['bench', 4], ['tree', 6], ['trash', 2], ['planter', 2], ['cart', 1.5], ['statue', 1], ['hydrant', 1]],
    landmark: 'fountain',
  },
  italy: {
    key: 'italy', name: 'Little Italy', tagline: 'Terracotta roofs & espresso', price: 150, weight: 2.5,
    sidewalk: 0xf0dfc4, ground: 0xe6cfa6, accent: 0xe8553d,
    tiers: [['green', 45], ['blue', 38], ['purple', 17]],
    blocks: [['italian', 5], ['italianduo', 2.5], ['piazza', 2]],
    props: [['cafe', 5], ['planter', 3], ['bench', 2], ['tree', 3], ['cart', 1.5], ['sign', 1], ['statue', 1], ['trash', 1]],
    landmark: 'paisan',
  },
  industrial: {
    key: 'industrial', name: 'Ironworks', tagline: 'Heavy metal, heavier payouts', price: 300, weight: 2,
    sidewalk: 0xcfc9bd, ground: 0xb5ad9f, accent: 0xf39c12,
    tiers: [['green', 38], ['blue', 40], ['purple', 22]],
    blocks: [['warehouses', 5], ['tanks', 2.5], ['yard', 2]],
    props: [['barrel', 4], ['crate', 4], ['sign', 2], ['hydrant', 1.5], ['trash', 1.5], ['car', 1.5], ['vending', 1]],
    landmark: 'bigstack',
  },
  neon: {
    key: 'neon', name: 'Neon Strip', tagline: 'Where the wild bets live', price: 600, weight: 2,
    sidewalk: 0x6d6790, ground: 0x4c466e, accent: 0xff4fd8,
    tiers: [['green', 20], ['blue', 40], ['purple', 40]],
    blocks: [['neontowers', 5], ['neonduo', 2.5], ['shops', 1.5], ['plaza', 1]],
    props: [['billboard', 3], ['vending', 3], ['booth', 2], ['tree', 3], ['bench', 1.5], ['car', 2], ['sign', 1.5], ['trash', 1]],
    landmark: 'lucky',
  },
};

export const DISTRICT_KEYS = Object.keys(DISTRICTS);

const siteCache = new Map();
function site(cx, cz) {
  const k = cx + ',' + cz;
  let s = siteCache.get(k);
  if (s) return s;
  if (cx === 0 && cz === 0) s = { bx: 0, bz: 0, type: 'downtown' };
  else {
    const bx = cx * COARSE + (hash2(cx, cz, 11) % COARSE);
    const bz = cz * COARSE + (hash2(cx, cz, 12) % COARSE);
    let total = 0;
    for (const key of DISTRICT_KEYS) total += DISTRICTS[key].weight;
    let r = rand2(cx, cz, 13) * total, type = 'downtown';
    for (const key of DISTRICT_KEYS) { r -= DISTRICTS[key].weight; if (r <= 0) { type = key; break; } }
    // guarantee the free districts hug the starting area
    if (Math.abs(cx) <= 1 && Math.abs(cz) <= 1) {
      const ring = ['suburbia', 'parkside', 'italy', 'suburbia', 'downtown', 'industrial', 'parkside', 'neon'];
      type = ring[((cx + 1) * 3 + (cz + 1) + 8) % 8];
    }
    s = { bx, bz, type };
  }
  siteCache.set(k, s);
  return s;
}

const blockCache = new Map();
/** @returns {{type:string, landmark:boolean}} */
export function districtOfBlock(bx, bz) {
  const k = bx + ',' + bz;
  let r = blockCache.get(k);
  if (r) return r;
  const cx = Math.floor(bx / COARSE), cz = Math.floor(bz / COARSE);
  let best = null, bd = Infinity;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const s = site(cx + i, cz + j);
    const d = (s.bx - bx) ** 2 + (s.bz - bz) ** 2 + rand2(bx, bz, 5) * 1.5;
    if (d < bd) { bd = d; best = s; }
  }
  r = { type: best.type, landmark: best.bx === bx && best.bz === bz && !(bx === 0 && bz === 0) };
  if (blockCache.size > 5000) blockCache.clear();
  blockCache.set(k, r);
  return r;
}

export function blockOf(x, z) {
  return [Math.round(x / BLOCK), Math.round(z / BLOCK)];
}

export function districtAt(x, z) {
  const [bx, bz] = blockOf(x, z);
  return districtOfBlock(bx, bz).type;
}
