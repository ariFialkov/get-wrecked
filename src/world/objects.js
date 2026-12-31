// Builders for everything wreckable. Each builder draws into the block's lit
// geometry `g` (and unlit `glow` geometry for neon/emissive bits) in a local
// frame whose origin is the object's footprint centre at ground level.
// Buildings return { hy, colors, glowY? }, props return { hx, hy, hz, colors }.
import { hsl, shade, mix } from './geo.js';

const GLASS = 0x9bdcff, GLASS_D = 0x5c93c9, LIT = 0xffe9a3, WHITE = 0xf8f9fc, DARK = 0x39404f, METAL = 0xa3adbd;
const WOOD = 0xb9814f, TRUNK = 0x8b5e3c, TERRACOTTA = 0xdc6b43, CREAM = 0xfbf1dc, GOLD = 0xffc531, GOLD_D = 0xe09a12;
const LEAVES = [0x4fc46a, 0x3fb35c, 0x62d47a, 0x58c98a];
const HUE = { green: 145, blue: 211, purple: 271 };
export const TIER_GLOW = { green: 0x6dffa8, blue: 0x66c7ff, purple: 0xd08bff, gold: 0xffe066, pocket: 0xffffff };
const SL = { downtown: [0.72, 0.58], suburbia: [0.66, 0.66], parkside: [0.62, 0.64], italy: [0.6, 0.67], industrial: [0.48, 0.52], neon: [0.55, 0.3] };

export function wallColor(tier, dk, rng) {
  const [s, l] = SL[dk] || SL.downtown;
  return hsl(HUE[tier] + rng.range(-7, 7), s, l + rng.range(-0.035, 0.035));
}

function windows(g, w, d, y0, floors, fh, sp, ww, wh, colFn, skipGround = false) {
  for (let face = 0; face < 4; face++) {
    const span = face % 2 === 0 ? w : d, out = (face % 2 === 0 ? d : w) / 2 + 0.05;
    const n = Math.max(1, Math.floor((span - 0.8) / sp));
    for (let f = skipGround ? 1 : 0; f < floors; f++) for (let i = 0; i < n; i++) {
      g.panel(face, (i - (n - 1) / 2) * sp, y0 + f * fh + fh * 0.55, ww, wh, out, colFn(face, f, i));
    }
  }
}

function ribbons(g, w, d, y0, floors, fh, col, colAlt) {
  for (let face = 0; face < 4; face++) {
    const span = face % 2 === 0 ? w : d, out = (face % 2 === 0 ? d : w) / 2 + 0.05;
    for (let f = 0; f < floors; f++) g.panel(face, 0, y0 + f * fh + fh * 0.55, span - 1, fh * 0.5, out, f % 2 ? colAlt : col);
  }
}

function crown(glow, w, d, y, col, t = 0.22) {
  glow.box(0, y, d / 2 + 0.06, w + 0.3, t, t, col);
  glow.box(0, y, -d / 2 - 0.06, w + 0.3, t, t, col);
  glow.box(w / 2 + 0.06, y, 0, t, t, d + 0.3, col);
  glow.box(-w / 2 - 0.06, y, 0, t, t, d + 0.3, col);
}

function roofClutter(g, rng, w, d, y) {
  const n = rng.int(1, 3);
  for (let i = 0; i < n; i++) {
    const x = rng.range(-w / 3.2, w / 3.2), z = rng.range(-d / 3.2, d / 3.2), k = rng();
    if (k < 0.45) g.slab(x, y, z, rng.range(1.2, 2.2), rng.range(0.7, 1.2), rng.range(1.2, 2), METAL, 0, shade(METAL, 0.2));
    else if (k < 0.7) { g.prism(x, y, z, 0.12, 0.8, 4, DARK); g.prism(x, y + 0.8, z, 0.85, 1.5, 7, WOOD, 0.85, shade(WOOD, -0.2)); g.prism(x, y + 2.3, z, 0.95, 0.5, 7, shade(WOOD, -0.25), 0); }
    else g.prism(x, y, z, 0.09, rng.range(2.5, 4.5), 4, DARK);
  }
}

// ---------------------------------------------------------------- buildings

export function tower(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), trim = shade(wall, 0.22), dark = shade(wall, -0.28);
  const fh = 3;
  const floors = size === 'S' ? rng.int(2, 3) : size === 'M' ? rng.int(3, 5) : rng.int(5, 7);
  const h = floors * fh + 0.6;
  g.slab(0, 0, 0, w + 0.4, 0.6, d + 0.4, dark);
  g.slab(0, 0.6, 0, w, h - 0.6, d, wall, 0, trim);
  const lit = () => (rng() < 0.16 ? LIT : rng() < 0.5 ? GLASS : GLASS_D);
  if (rng() < 0.45) ribbons(g, w, d, 0.6, floors, fh, GLASS, GLASS_D);
  else windows(g, w, d, 0.6, floors, fh, 2.3, 1.35, 1.7, lit);
  g.panel(0, 0, 1.5, 2, 2.4, d / 2 + 0.08, dark); g.panel(1, 0, 1.5, 2, 2.4, w / 2 + 0.08, dark);
  g.slab(0, h, 0, w + 0.5, 0.45, d + 0.5, trim);
  let top = h + 0.45;
  if (size === 'L' && rng() < 0.75) {
    const w2 = w * 0.62, d2 = d * 0.62, f2 = rng.int(2, 3), h2 = f2 * fh;
    g.slab(0, top, 0, w2, h2, d2, shade(wall, 0.1), 0, trim);
    windows(g, w2, d2, top, f2, fh, 2.3, 1.35, 1.7, lit);
    top += h2;
    g.slab(0, top, 0, w2 + 0.4, 0.35, d2 + 0.4, trim); top += 0.35;
    roofClutter(g, rng, w2, d2, top);
  } else roofClutter(g, rng, w, d, top);
  let glowY;
  if (tier === 'purple') { crown(glow, w, d, h + 0.2, TIER_GLOW.purple); glowY = top + 2; }
  return { hy: h / 2, colors: [wall, GLASS, trim], glowY, top };
}

export function shop(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), trim = shade(wall, 0.25), h = rng.range(4.6, 5.6);
  const awn = rng.pick([0xff6b6b, 0xffb347, 0x4dd0e1, 0xff8fb1, 0xfff27a]);
  g.slab(0, 0, 0, w, h, d, wall, 0, trim);
  g.slab(0, h, 0, w + 0.4, 0.4, d + 0.4, trim);
  for (const face of [0, 1]) {
    const span = face ? d : w, out = (face ? w : d) / 2;
    g.panel(face, 0, 1.6, span - 1.4, 2.3, out + 0.05, GLASS);
    g.panel(face, 0, 3.9, span - 1.6, 0.8, out + 0.05, WHITE);
  }
  g.box(0, 3.05, d / 2 + 0.7, w - 0.6, 0.25, 1.4, awn, 0, shade(awn, 0.25));
  g.box(w / 2 + 0.7, 3.05, 0, 1.4, 0.25, d - 0.6, awn, 0, shade(awn, 0.25));
  g.slab(rng.range(-1, 1), h + 0.4, rng.range(-1, 1), 1.4, 0.8, 1.4, METAL);
  let glowY;
  if (tier === 'purple' || dk === 'neon') { crown(glow, w, d, h + 0.2, TIER_GLOW[tier]); if (tier === 'purple') glowY = h + 2.5; }
  return { hy: h / 2, colors: [wall, awn, trim], glowY, top: h };
}

export function house(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), roof = hsl(HUE[tier] + rng.range(-8, 8), 0.5, rng.range(0.38, 0.46)), two = rng() < 0.4;
  const h = two ? 6.2 : 3.8, rh = rng.range(2.2, 3);
  g.slab(0, 0, 0, w, h, d, wall);
  const alongZ = rng() < 0.5;
  if (alongZ) g.gable(0, h, 0, w + 0.9, rh, d + 0.9, roof, shade(wall, 0.12));
  else { // ridge along x: emit rotated by drawing a hip with a ridge
    g.hip(0, h, 0, w + 0.9, rh, d + 0.9, roof, 0.01);
  }
  g.slab(0, h - 0.05, 0, w + 0.9, 0.18, d + 0.9, WHITE);
  const frame = (face, u, y, ww, wh, out) => { g.panel(face, u, y, ww + 0.36, wh + 0.36, out + 0.04, WHITE); g.panel(face, u, y, ww, wh, out + 0.08, rng() < 0.25 ? LIT : GLASS); };
  for (let face = 0; face < 4; face++) {
    const span = face % 2 ? d : w, out = (face % 2 ? w : d) / 2;
    for (let f = 0; f < (two ? 2 : 1); f++) {
      const y = 2 + f * 2.7;
      if (face === 0 && f === 0) {
        g.panel(0, 0, 1.15, 1.2, 2.3, out + 0.06, shade(roof, -0.2));
        g.slab(0, 0, out + 0.6, 2, 0.25, 1.2, 0xd9d4cc);
        if (span > 5) { frame(0, -span / 2 + 1.5, y, 1.1, 1.2, out); frame(0, span / 2 - 1.5, y, 1.1, 1.2, out); }
      } else { frame(face, -span / 4, y, 1.1, 1.2, out); frame(face, span / 4, y, 1.1, 1.2, out); }
    }
  }
  g.slab(w / 4, h + rh * 0.3, -d / 5, 0.8, rh * 0.95, 0.8, 0xb5533c, 0, DARK);
  let glowY;
  if (tier === 'purple') { crown(glow, w + 0.9, d + 0.9, h + 0.2, TIER_GLOW.purple, 0.16); glowY = h + rh + 1.5; }
  return { hy: h / 2 + 0.4, colors: [wall, roof, WHITE], glowY, top: h + rh };
}

export function italian(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), fh = 3;
  const floors = size === 'S' ? rng.int(2, 3) : size === 'M' ? rng.int(3, 4) : rng.int(4, 5);
  const h = floors * fh + 0.4, shut = rng.pick([0x3f8f6b, 0x8a4b3a, 0x3d6fa3, 0x6a7d3a]);
  const awn = rng.pick([0xe8553d, 0x2e9e6b, 0xf2b134]);
  g.slab(0, 0, 0, w, h, d, wall);
  g.slab(0, fh, 0, w + 0.25, 0.22, d + 0.25, CREAM);
  g.slab(0, h - 0.1, 0, w + 0.7, 0.35, d + 0.7, CREAM);
  g.hip(0, h + 0.25, 0, w + 1.3, rng.range(2, 2.8), d + 1.3, TERRACOTTA, 0.18);
  windows(g, w, d, 0.3, floors, fh, 2.6, 1.9, 1.75, () => shut, true);
  windows(g, w, d, 0.32, floors, fh, 2.6, 0.95, 1.6, () => (rng() < 0.2 ? LIT : 0x5a6f8a), true);
  for (const face of [0, 1]) {
    const span = face ? d : w, out = (face ? w : d) / 2;
    g.panel(face, 0, 1.45, span - 1.6, 2.2, out + 0.05, 0x5a4636);
    const n = Math.max(3, Math.round((span - 1) / 1.1));
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * ((span - 1) / n), c = i % 2 ? WHITE : awn;
      if (face) g.box(out + 0.65, 2.95, u, 1.3, 0.2, (span - 1) / n, c); else g.box(u, 2.95, out + 0.65, (span - 1) / n, 0.2, 1.3, c);
    }
  }
  if (floors > 2) g.box(0, fh * 2 + 0.5, d / 2 + 0.45, Math.min(w - 2, 4), 0.9, 0.8, DARK, 0, shade(DARK, 0.3));
  let glowY;
  if (tier === 'purple') { crown(glow, w + 0.7, d + 0.7, h + 0.1, TIER_GLOW.purple, 0.18); glowY = h + 4; }
  return { hy: h / 2, colors: [wall, TERRACOTTA, CREAM], glowY, top: h + 2.5 };
}

export function warehouse(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), roof = shade(wall, -0.3), h = size === 'L' ? rng.range(8, 10) : rng.range(6, 7.5);
  g.slab(0, 0, 0, w, h, d, wall);
  g.slab(0, 0, 0, w + 0.3, 1, d + 0.3, 0x8d8a84);
  const n = Math.max(2, Math.round(w / 6)), gw = w / n;
  for (let i = 0; i < n; i++) g.gable((i - (n - 1) / 2) * gw, h, 0, gw, 1.8, d + 0.4, roof, shade(wall, 0.1));
  for (const face of [0, 1]) {
    const span = face ? d : w, out = (face ? w : d) / 2, k = Math.max(1, Math.floor(span / 6));
    for (let i = 0; i < k; i++) {
      const u = (i - (k - 1) / 2) * (span / k);
      g.panel(face, u, 2.1, 3.2, 3.6, out + 0.05, i % 2 ? 0xd9dde3 : 0xf2a33a);
      g.panel(face, u, h - 1.3, 3.2, 0.9, out + 0.05, GLASS_D);
    }
  }
  let top = h + 1.8;
  if (size !== 'S' && rng() < 0.7) {
    const x = rng.range(-w / 4, w / 4), z = rng.range(-d / 4, d / 4), ch = rng.range(6, 10);
    g.prism(x, h, z, 0.9, ch, 8, 0xb8503c, 0.7, DARK);
    g.prism(x, h + ch - 1.4, z, 0.78, 0.6, 8, WHITE, 0.75);
    top = h + ch;
  }
  g.prism(-w / 4, h + 0.9, d / 4, 0.5, 1.1, 6, METAL, 0.5, DARK);
  let glowY;
  if (tier === 'purple') { crown(glow, w, d, h - 0.3, TIER_GLOW.purple); glowY = top + 1.5; }
  return { hy: h / 2, colors: [wall, roof, 0xd9dde3], glowY, top };
}

export function tank(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), r = Math.min(w, d) / 2 - 0.3, h = rng.range(7, 11);
  g.prism(0, 0, 0, r + 0.3, 0.8, 12, 0x8d8a84);
  g.prism(0, 0.8, 0, r, h, 12, wall, r, shade(wall, 0.2));
  g.prism(0, 0.8 + h * 0.45, 0, r + 0.08, 0.5, 12, WHITE, r + 0.08);
  g.prism(0, h + 0.8, 0, r, 1.4, 12, shade(wall, 0.25), r * 0.25, METAL);
  g.box(r + 0.15, h / 2 + 0.8, 0, 0.2, h, 0.7, DARK);
  g.box(0, 1.6, r + 0.6, 0.5, 0.5, 1.6, 0xf2a33a);
  let glowY;
  if (tier === 'purple') { for (const y of [2.5, h - 0.5]) glow.prism(0, y, 0, r + 0.1, 0.22, 12, TIER_GLOW.purple, r + 0.1); glowY = h + 4; }
  return { hy: (h + 0.8) / 2, colors: [wall, WHITE, METAL], glowY, top: h + 2.2, round: true };
}

export function neonTower(g, glow, rng, w, d, size, tier, dk) {
  const wall = wallColor(tier, dk, rng), neon = TIER_GLOW[tier], alt = rng.pick([0xff4fd8, 0x4ff3ff, 0xfff04f, 0xff7a4f]);
  const fh = 3, floors = size === 'S' ? rng.int(2, 3) : size === 'M' ? rng.int(3, 5) : rng.int(5, 8), h = floors * fh + 0.5;
  g.slab(0, 0, 0, w, h, d, wall, 0, shade(wall, 0.15));
  windows(g, w, d, 0.5, floors, fh, 2.3, 1.3, 1.6, () => { const k = rng(); return k < 0.18 ? alt : k < 0.32 ? neon : k < 0.4 ? LIT : shade(wall, -0.35); });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) glow.box(sx * (w / 2 + 0.05), h / 2, sz * (d / 2 + 0.05), 0.2, h, 0.2, neon);
  crown(glow, w, d, h + 0.1, neon);
  if (floors > 3) crown(glow, w, d, fh + 0.4, alt, 0.16);
  let top = h;
  if (rng() < 0.6) { // rooftop sign
    const sw = Math.min(w - 1, 6);
    g.box(-sw / 3, h + 0.6, 0, 0.2, 1.2, 0.2, DARK); g.box(sw / 3, h + 0.6, 0, 0.2, 1.2, 0.2, DARK);
    g.box(0, h + 2.5, 0, sw + 0.3, 2.9, 0.35, DARK);
    glow.box(0, h + 2.5, 0.2, sw, 2.5, 0.06, alt); glow.box(0, h + 2.5, 0.25, sw - 1, 1.2, 0.06, WHITE);
    glow.box(0.2, h + 2.5, 0, 0.06, 2.5, 0.01, alt);
    top = h + 4;
  }
  return { hy: h / 2, colors: [wall, neon, alt], glowY: tier === 'purple' ? top + 2 : undefined, top };
}

// ---------------------------------------------------------------- landmarks (gold tier)

export const LANDMARKS = {
  spire(g, glow) {
    let y = 0, s = 12;
    g.slab(0, 0, 0, 14, 1, 14, 0xd9dde6); y = 1;
    for (let i = 0; i < 5; i++) {
      const h = i === 0 ? 14 : 8 - i * 0.6;
      g.slab(0, y, 0, s, h, s, i % 2 ? 0xe8f4ff : 0xbfe3ff, 0, GOLD);
      windows(g, s, s, y, Math.floor(h / 2.6), 2.6, 1.6, 0.9, 1.9, () => 0x6aa9e0);
      y += h; g.slab(0, y, 0, s + 0.5, 0.4, s + 0.5, GOLD); crown(glow, s + 0.5, s + 0.5, y + 0.2, TIER_GLOW.gold, 0.2); y += 0.4; s *= 0.74;
    }
    g.prism(0, y, 0, 1.4, 5, 6, GOLD, 0.2, GOLD_D); glow.prism(0, y + 5, 0, 0.5, 1, 6, TIER_GLOW.gold, 0.5);
    return { hx: 6.2, hz: 6.2, hy: 16, colors: [0xbfe3ff, GOLD, 0xe8f4ff], glowY: y + 7, top: y + 6 };
  },
  paisan(g, glow) {
    const marble = 0xfbf3e4; let y = 0;
    g.prism(0, 0, 0, 6.4, 0.8, 14, 0xe2d3b8); y = 0.8;
    for (let i = 0; i < 7; i++) { // each tier leans a little further — a cartoon lean
      const x = i * 0.42, r = 4.6 - i * 0.12, h = 3.4;
      g.prism(x, y, 0, r, h, 12, i % 2 ? marble : shade(marble, -0.07), r);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.box(x + Math.sin(a) * (r + 0.05), y + h * 0.5, Math.cos(a) * (r + 0.05), 0.9, h * 0.62, 0.25, 0x6b5a4a, a); }
      y += h; g.prism(x, y, 0, r + 0.4, 0.35, 12, GOLD, r + 0.4); y += 0.35;
    }
    g.prism(3.1, y, 0, 3, 3, 10, marble, 2.8); g.prism(3.1, y + 3, 0, 3.2, 1.6, 10, TERRACOTTA, 0.2);
    glow.prism(3.1, y + 4.6, 0, 0.35, 0.8, 6, TIER_GLOW.gold, 0.35);
    return { hx: 5.6, hz: 5, hy: 14, colors: [marble, GOLD, TERRACOTTA], glowY: y + 7, top: y + 5 };
  },
  watertower(g, glow) {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.box(sx * 3.4, 6, sz * 3.4, 0.6, 12, 0.6, 0x7b8798); g.box(sx * 3.4, 5, 0, 0.3, 0.3, 6.8, 0x7b8798); g.box(0, 9, sz * 3.4, 6.8, 0.3, 0.3, 0x7b8798); }
    g.prism(0, 11.5, 0, 5.6, 0.6, 12, GOLD_D, 5.6);
    g.prism(0, 12.1, 0, 5.2, 6.5, 12, 0xfff4d6, 5.2); g.prism(0, 14.6, 0, 5.3, 1.4, 12, 0xff7b6b, 5.3);
    g.prism(0, 18.6, 0, 5.6, 3.2, 12, GOLD, 0.3, GOLD_D); g.prism(0, 0, 0, 0.7, 12, 6, 0x9aa5b5);
    glow.prism(0, 21.8, 0, 0.4, 0.8, 6, TIER_GLOW.gold, 0.4);
    return { hx: 4.6, hz: 4.6, hy: 10, colors: [0xfff4d6, GOLD, 0x7b8798], glowY: 24, top: 22 };
  },
  fountain(g, glow) {
    const stone = 0xeef0f4, water = 0x6fd6ff;
    g.prism(0, 0, 0, 8.5, 1.2, 16, stone, 8.5, water); g.prism(0, 1.2, 0, 8.7, 0.3, 16, GOLD, 8.7, water);
    glow.prism(0, 1.3, 0, 7.8, 0.12, 16, water, 7.8);
    g.prism(0, 0, 0, 1.6, 4.4, 8, stone, 1.2); g.prism(0, 4.4, 0, 4.4, 0.7, 12, stone, 4.8, water); glow.prism(0, 4.9, 0, 4.2, 0.25, 12, water, 4.2);
    g.prism(0, 5, 0, 0.9, 3, 8, stone, 0.7); g.prism(0, 8, 0, 2.3, 0.5, 10, GOLD, 2.6, water); glow.prism(0, 8.4, 0, 2.1, 0.2, 10, water, 2.1);
    g.prism(0, 8.5, 0, 0.5, 1.6, 6, GOLD); g.blob(0, 10.9, 0, 1, GOLD, 1, 6);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; glow.prism(Math.sin(a) * 6, 1.3, Math.cos(a) * 6, 0.18, 2.4, 4, 0xd6f4ff, 0.05); }
    return { hx: 7.6, hz: 7.6, hy: 4.5, colors: [stone, GOLD, water], glowY: 14, top: 12, round: true };
  },
  bigstack(g, glow) {
    g.slab(0, 0, 0, 13, 6, 11, 0xc9a26b, 0, 0x8a7a66); g.gable(-3.25, 6, 0, 6.5, 1.8, 11.4, 0x8a5a44); g.gable(3.25, 6, 0, 6.5, 1.8, 11.4, 0x8a5a44);
    g.panel(0, 0, 2.2, 4, 3.8, 5.55, GOLD); g.panel(1, 0, 2.2, 4, 3.8, 6.55, GOLD);
    let y = 6;
    for (let i = 0; i < 8; i++) { const r = 2.6 - i * 0.14; g.prism(0, y, 0, r, 3.4, 10, i % 2 ? WHITE : 0xe5533d, r - 0.14); y += 3.4; }
    g.prism(0, y, 0, 1.75, 0.7, 10, GOLD, 1.75, DARK); glow.prism(0, y - 0.9, 0, 1.62, 0.25, 10, TIER_GLOW.gold, 1.62);
    return { hx: 6.5, hz: 5.5, hy: 12, colors: [0xe5533d, GOLD, WHITE], glowY: y + 4, top: y + 1 };
  },
  lucky(g, glow) {
    const body = 0x2c2548, pink = 0xff4fd8, cyan = 0x4ff3ff;
    g.slab(0, 0, 0, 12, 4, 12, body, 0, 0x443a6e); crown(glow, 12, 12, 4.1, pink, 0.3);
    g.slab(0, 4, 0, 8, 22, 8, body, 0, 0x443a6e);
    windows(g, 8, 8, 4, 7, 3.1, 2.2, 1.2, 1.6, (f, fl, i) => ((fl + i) % 3 === 0 ? pink : (fl + i) % 3 === 1 ? cyan : 0x1d1832));
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) glow.box(sx * 4.05, 15, sz * 4.05, 0.25, 22, 0.25, cyan);
    crown(glow, 8, 8, 26.1, TIER_GLOW.gold, 0.35);
    // giant glowing "7" on both camera-facing sides
    for (const rot of [0, 1]) {
      const p = (u, y, w, h) => (rot ? glow.box(4.2, y, -u, 0.25, h, w, TIER_GLOW.gold) : glow.box(u, y, 4.2, w, h, 0.25, TIER_GLOW.gold));
      p(0, 22.5, 4.6, 1.1); p(1.5, 20.6, 1.1, 2.8); p(0.8, 18, 1.1, 2.6); p(0.2, 15.4, 1.1, 2.8);
    }
    g.prism(0, 26, 0, 3.4, 1.2, 10, GOLD, 3.8, GOLD_D); g.prism(0, 27.2, 0, 0.3, 4, 5, METAL); glow.blob(0, 32, 0, 1.3, TIER_GLOW.gold, 1, 6);
    return { hx: 5, hz: 5, hy: 13, colors: [body, GOLD, pink], glowY: 34, top: 33 };
  },
};

export const LANDMARK_NAMES = { spire: 'Apex Spire', paisan: 'Paisan Tower', watertower: 'Old Water Tower', fountain: 'Grand Fountain', bigstack: 'The Big Stack', lucky: 'Lucky 7 Tower' };

// ---------------------------------------------------------------- props (pocket tier)

export const PROPS = {
  bench(g) {
    g.box(0, 0.55, 0, 2.2, 0.14, 0.7, WOOD); g.box(0, 1, -0.32, 2.2, 0.6, 0.12, WOOD);
    g.box(-0.9, 0.27, 0, 0.14, 0.55, 0.6, DARK); g.box(0.9, 0.27, 0, 0.14, 0.55, 0.6, DARK);
    return { hx: 1.1, hy: 1.8, hz: 0.45, colors: [WOOD, DARK, WOOD], name: 'Park Bench' };
  },
  lamp(g, glow, rng, dk) {
    const c = dk === 'neon' ? 0x2c2548 : dk === 'italy' ? 0x3d4a3f : 0x4a5568, lightC = dk === 'neon' ? 0xff8fe9 : 0xfff3c4;
    g.prism(0, 0, 0, 0.3, 0.5, 6, c, 0.18); g.prism(0, 0.5, 0, 0.11, 4.6, 5, c, 0.09);
    g.box(0, 5.1, 0.5, 0.14, 0.14, 1.2, c); glow.box(0, 4.95, 1, 0.5, 0.28, 0.7, lightC);
    return { hx: 0.35, hy: 2.6, hz: 0.35, colors: [c, lightC, c], name: 'Lamppost' };
  },
  hydrant(g) {
    const r = 0xff4d4d;
    g.prism(0, 0, 0, 0.34, 0.2, 8, shade(r, -0.2)); g.prism(0, 0.2, 0, 0.26, 0.75, 8, r); g.prism(0, 0.95, 0, 0.3, 0.12, 8, shade(r, -0.15)); g.prism(0, 1.07, 0, 0.22, 0.25, 8, r, 0.06);
    g.box(0.32, 0.65, 0, 0.2, 0.22, 0.22, WHITE); g.box(-0.32, 0.65, 0, 0.2, 0.22, 0.22, WHITE);
    return { hx: 0.4, hy: 1.8, hz: 0.4, colors: [r, WHITE, r], name: 'Fire Hydrant' };
  },
  mailbox(g) {
    const b = 0x3f7fe8;
    g.box(0, 0.25, 0, 0.5, 0.5, 0.5, DARK); g.box(0, 1.05, 0, 0.85, 1.1, 0.75, b, 0, shade(b, 0.3)); g.box(0, 1.2, 0.39, 0.6, 0.12, 0.04, WHITE);
    return { hx: 0.45, hy: 1.8, hz: 0.4, colors: [b, WHITE, DARK], name: 'Mailbox' };
  },
  trash(g) {
    const c = 0x4caf7a;
    g.prism(0, 0, 0, 0.36, 1, 8, c, 0.44, DARK); g.prism(0, 1, 0, 0.48, 0.12, 8, shade(c, -0.25), 0.48, DARK);
    return { hx: 0.45, hy: 1.8, hz: 0.45, colors: [c, DARK, c], name: 'Trash Can' };
  },
  sign(g, glow, rng) {
    g.prism(0, 0, 0, 0.07, 2.9, 4, METAL);
    const k = rng();
    if (k < 0.4) { g.prism(0, 2.5, 0.05, 0.62, 0.08, 8, 0xe8413c, 0.62, 0xe8413c, Math.PI / 8); g.box(0, 2.55, 0.14, 0.7, 0.16, 0.02, WHITE); }
    else if (k < 0.7) { g.box(0, 2.7, 0.06, 0.9, 0.9, 0.06, 0xffcf33, Math.PI / 4); }
    else { g.box(0.5, 2.75, 0, 1.2, 0.32, 0.06, 0x2e9e6b); g.box(0, 2.4, 0.5, 0.06, 0.32, 1.2, 0x2e9e6b); }
    return { hx: 0.4, hy: 1.9, hz: 0.4, colors: [METAL, 0xe8413c, WHITE], name: 'Street Sign' };
  },
  tree(g, glow, rng, dk) {
    const leaf = rng.pick(LEAVES);
    if (dk === 'italy') { // cypress
      g.prism(0, 0, 0, 0.2, 1, 5, TRUNK); g.prism(0, 0.8, 0, 0.85, 2.4, 7, 0x2f8f58, 1); g.prism(0, 3.2, 0, 1, 3.6, 7, 0x379b62, 0.1);
    } else if (dk === 'neon') { // palm
      g.prism(0, 0, 0, 0.26, 5, 6, 0xa67c52, 0.16);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.box(Math.sin(a) * 1.2, 5 - 0.15, Math.cos(a) * 1.2, 0.6, 0.12, 2.4, 0x3fcf8e, a); }
      g.blob(0, 5.1, 0, 0.45, 0x2fa56f, 1, 5);
    } else if (dk === 'suburbia' && rng() < 0.4) { // pine
      g.prism(0, 0, 0, 0.22, 1.2, 5, TRUNK);
      for (let i = 0; i < 3; i++) g.prism(0, 1 + i * 1.3, 0, 1.7 - i * 0.4, 1.9, 7, i % 2 ? 0x2f9a63 : 0x38a86e, 0.1);
    } else {
      const s = rng.range(0.85, 1.25);
      g.prism(0, 0, 0, 0.28 * s, 2.2 * s, 6, TRUNK, 0.2 * s);
      g.blob(0, 3.6 * s, 0, 1.9 * s, leaf, 0.9);
      if (rng() < 0.5) g.blob(0.9 * s, 3 * s, 0.5 * s, 1.1 * s, shade(leaf, -0.08), 0.9, 6);
    }
    return { hx: 0.8, hy: 2.6, hz: 0.8, colors: [leaf, TRUNK, shade(leaf, -0.15)], name: 'Tree', big: true };
  },
  planter(g, glow, rng) {
    const pot = 0xd9c3a5, fl = rng.pick([0xff6b9a, 0xffd166, 0xc084fc, 0xff8a5b]);
    g.slab(0, 0, 0, 1.4, 0.7, 1.4, pot, 0, 0x6b4f3a); g.blob(0, 1.25, 0, 0.75, 0x4fc46a, 0.8, 6);
    g.blob(0.3, 1.5, 0.2, 0.28, fl, 1, 5); g.blob(-0.35, 1.4, -0.1, 0.25, fl, 1, 5); g.blob(0, 1.45, -0.4, 0.22, WHITE, 1, 5);
    return { hx: 0.7, hy: 1.8, hz: 0.7, colors: [pot, 0x4fc46a, fl], name: 'Flower Planter' };
  },
  busstop(g) {
    const f = 0x5a6b82;
    g.box(-1.4, 1.3, -0.5, 0.12, 2.6, 0.12, f); g.box(1.4, 1.3, -0.5, 0.12, 2.6, 0.12, f);
    g.box(0, 1.5, -0.55, 2.8, 2, 0.06, GLASS); g.box(0, 2.7, 0, 3.2, 0.14, 1.5, 0xff7b54, 0, shade(0xff7b54, 0.2));
    g.box(0, 0.5, -0.2, 2, 0.12, 0.5, WOOD); g.box(1.42, 1.5, 0, 0.06, 1.6, 0.9, 0xffd166);
    return { hx: 1.6, hy: 1.9, hz: 0.75, colors: [f, GLASS, 0xff7b54], name: 'Bus Stop', big: true };
  },
  booth(g) {
    const r = 0xe8413c;
    g.slab(0, 0, 0, 1.1, 2.5, 1.1, r); g.slab(0, 2.5, 0, 1.25, 0.25, 1.25, shade(r, -0.2), 0, WHITE);
    for (let f = 0; f < 4; f++) g.panel(f, 0, 1.4, 0.8, 1.7, 0.57, GLASS);
    return { hx: 0.6, hy: 1.9, hz: 0.6, colors: [r, GLASS, WHITE], name: 'Phone Booth', big: true };
  },
  vending(g, glow, rng) {
    const c = rng.pick([0xff5d73, 0x4dabf7, 0x51cf66, 0xffa94d]);
    g.slab(0, 0, 0, 1.2, 2.1, 0.9, c, 0, shade(c, -0.2)); glow.box(-0.15, 1.3, 0.46, 0.7, 1.2, 0.03, 0xdff6ff); g.box(0.4, 1.2, 0.46, 0.2, 0.5, 0.03, DARK); g.box(0, 0.35, 0.46, 0.9, 0.3, 0.03, DARK);
    return { hx: 0.65, hy: 1.8, hz: 0.5, colors: [c, WHITE, DARK], name: 'Vending Machine' };
  },
  cafe(g, glow, rng) {
    const u = rng.pick([0xe8553d, 0x2e9e6b, 0xf2b134, 0xff8fb1]);
    g.prism(0, 0, 0, 0.35, 0.08, 8, DARK); g.prism(0, 0, 0, 0.06, 2.5, 5, WHITE); g.prism(0, 0.8, 0, 0.75, 0.08, 10, WHITE, 0.75);
    for (let i = 0; i < 8; i++) { const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2; g.tri([Math.sin(a0) * 1.7, 2.1, Math.cos(a0) * 1.7], [Math.sin(a1) * 1.7, 2.1, Math.cos(a1) * 1.7], [0, 2.75, 0], i % 2 ? WHITE : u); }
    g.box(1.1, 0.35, 0, 0.5, 0.7, 0.5, WOOD); g.box(-1.1, 0.35, 0, 0.5, 0.7, 0.5, WOOD);
    return { hx: 1.2, hy: 1.9, hz: 1, colors: [u, WHITE, WOOD], name: 'Café Table', big: true };
  },
  cart(g, glow, rng) {
    const c = rng.pick([0xff6b6b, 0xffd166, 0x4dd0e1]);
    g.box(0, 0.95, 0, 1.9, 0.9, 1.1, WHITE, 0, METAL); g.box(0, 0.45, 0, 1.7, 0.12, 0.9, c);
    g.prism(-0.6, 0, 0.6, 0.35, 0.7, 8, DARK, 0.35); g.box(-0.8, 1.9, -0.45, 0.08, 1, 0.08, METAL); g.box(0.8, 1.9, -0.45, 0.08, 1, 0.08, METAL);
    g.box(0, 2.45, 0, 2.2, 0.16, 1.5, c, 0, WHITE);
    return { hx: 1, hy: 1.8, hz: 0.65, colors: [c, WHITE, METAL], name: 'Snack Cart', big: true };
  },
  statue(g) {
    const s = 0xe8ebf0, b = 0x5fb8a3;
    g.slab(0, 0, 0, 1.8, 1.3, 1.8, s, 0, shade(s, -0.1)); g.slab(0, 1.3, 0, 1.3, 0.2, 1.3, GOLD);
    g.prism(0, 1.5, 0, 0.42, 1.5, 6, b, 0.3); g.blob(0, 3.4, 0, 0.42, b, 1, 6); g.box(0.5, 2.7, 0, 0.9, 0.2, 0.2, b, 0.4);
    return { hx: 0.9, hy: 2, hz: 0.9, colors: [s, b, GOLD], name: 'Statue', big: true };
  },
  barrel(g, glow, rng) {
    const cols = [0xf39c12, 0x3498db, 0xe74c3c, 0x2ecc71];
    for (const [x, z] of [[-0.5, -0.3], [0.5, -0.2], [0, 0.55]]) { const c = rng.pick(cols); g.prism(x, 0, z, 0.42, 1.15, 8, c, 0.42, shade(c, -0.3)); g.prism(x, 0.5, z, 0.45, 0.1, 8, DARK, 0.45); }
    return { hx: 0.95, hy: 1.8, hz: 0.9, colors: [0xf39c12, 0x3498db, DARK], name: 'Oil Barrels' };
  },
  crate(g, glow, rng) {
    const c = 0xc79a5b;
    g.slab(0, 0, 0, 1.5, 1.3, 1.5, c, rng.range(-0.2, 0.2), shade(c, 0.15)); g.slab(1.3, 0, 0.3, 1.1, 1, 1.1, shade(c, -0.1), rng.range(-0.4, 0.4));
    g.slab(0.1, 1.3, 0, 1.1, 1, 1.1, shade(c, 0.1), rng.range(-0.5, 0.5), shade(c, 0.25));
    return { hx: 1.3, hy: 1.8, hz: 0.9, colors: [c, shade(c, -0.2), shade(c, 0.2)], name: 'Crate Stack' };
  },
  billboard(g, glow, rng) {
    const c = rng.pick([0xff4fd8, 0x4ff3ff, 0xfff04f]);
    g.box(-1, 2, 0, 0.18, 4, 0.18, DARK); g.box(1, 2, 0, 0.18, 4, 0.18, DARK); g.box(0, 4.6, 0, 3.6, 2, 0.3, DARK);
    glow.box(0, 4.6, 0.17, 3.3, 1.7, 0.04, c); glow.box(0, 4.6, 0.2, 2.2, 0.6, 0.04, WHITE); glow.box(0, 4.6, -0.17, 3.3, 1.7, 0.04, c);
    return { hx: 1.5, hy: 2.8, hz: 0.4, colors: [DARK, c, WHITE], name: 'Neon Billboard', big: true };
  },
  car(g, glow, rng) {
    const c = rng.pick([0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xf8f9fa, 0xda77f2, 0xff922b]);
    g.box(0, 0.75, 0, 1.9, 0.7, 4.2, c, 0, shade(c, 0.15)); g.box(0, 1.4, -0.2, 1.7, 0.65, 2.2, shade(c, 0.25), 0, c);
    for (let f = 0; f < 4; f++) g.panel(f, f % 2 ? -0.2 : 0, 1.42, f % 2 ? 1.9 : 1.4, 0.45, f % 2 ? 0.87 : (f === 0 ? 0.92 : 1.32), 0x3b4a5e);
    for (const [x, z] of [[1, 1.3], [1, -1.3], [-1, 1.3], [-1, -1.3]]) g.box(x * 0.9, 0.38, z, 0.3, 0.76, 0.76, DARK);
    glow.box(0.6, 0.8, 2.11, 0.4, 0.2, 0.03, 0xfff3c4); glow.box(-0.6, 0.8, 2.11, 0.4, 0.2, 0.03, 0xfff3c4);
    return { hx: 1, hy: 1.8, hz: 2.15, colors: [c, DARK, shade(c, 0.25)], name: 'Parked Car', big: true };
  },
};

export const PROP_KEYS = Object.keys(PROPS);
export { mix };
