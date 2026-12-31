// Streaming city: generates blocks around the player, owns their meshes,
// static colliders and the registry of wreckable objects.
import * as THREE from 'three';
import { Geo, shade } from './geo.js';
import { mulberry32, hash2 } from './rng.js';
import { BLOCK, LOT, WALK, DISTRICTS, districtOfBlock, blockOf } from './districts.js';
import * as B from './objects.js';
import { TIERS, STAKE } from '../bet/paytables.js';
import { RAPIER, GRP, groups, yawQuat } from '../physics.js';

const ASPHALT = 0x596173, LINE = 0xf3f5f9, RESPAWN_MS = 150000;
const SCRAP = { propS: 1, propL: 1, S: 2, M: 3, L: 6, landmark: 40 };
const TYPE_NAMES = { tower: 'Tower', shop: 'Shop', house: 'House', italian: 'Palazzo', warehouse: 'Warehouse', tank: 'Storage Tank', neon: 'Neon Tower' };

function seeThrough(mat, uniforms) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFocus = uniforms.uFocus; sh.uniforms.uSee = uniforms.uSee;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform vec3 uFocus;\nuniform float uSee;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uSee > 0.0 && vWPos.y > 0.7) {
        vec3 toCam = normalize(cameraPosition - uFocus);
        vec3 rel = vWPos - uFocus;
        float along = dot(rel, toCam);
        if (along > 2.5) {
          float perp = length(rel - toCam * along);
          float k = 1.0 - smoothstep(uSee * 0.82, uSee, perp);
          vec2 p = floor(gl_FragCoord.xy);
          float dth = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
          if (k > dth) discard;
        }
      }`);
  };
  return mat;
}

function glowTexture(beam) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  let gr;
  if (beam) { gr = x.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'destination-in'; gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  } else { gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function sublots(kind, rng) {
  let lots;
  if (kind === 'quad') lots = [[-8.5, -8.5, 13, 13], [8.5, -8.5, 13, 13], [-8.5, 8.5, 13, 13], [8.5, 8.5, 13, 13]];
  else if (kind === 'duo') lots = [[-8.5, 0, 13, 30], [8.5, 0, 13, 30]];
  else if (kind === 'trio') lots = [[-8.5, 0, 13, 30], [8.5, -8.5, 13, 13], [8.5, 8.5, 13, 13]];
  else if (kind === 'mono') lots = [[0, 0, 24, 24]];
  else if (kind === 'six') lots = [-10.2, 0, 10.2].flatMap((x) => [[x, -8.5, 9.6, 13], [x, 8.5, 9.6, 13]]);
  else lots = [-10.2, 0, 10.2].flatMap((x) => [-10.2, 0, 10.2].map((z) => [x, z, 9.6, 9.6]));
  const swap = rng() < 0.5, fx = rng() < 0.5 ? -1 : 1, fz = rng() < 0.5 ? -1 : 1;
  return lots.map(([x, z, w, d]) => (swap ? { x: z * fx, z: x * fz, w: d, d: w } : { x: x * fx, z: z * fz, w, d }));
}

export class City {
  constructor(scene, physics, opts = {}) {
    this.scene = scene; this.world = physics.world;
    this.radius = opts.radius ?? 3;
    this.isUnlocked = opts.isUnlocked ?? (() => true);
    this.cells = new Map(); this.byCollider = new Map(); this.wrecked = new Map();
    this.uniforms = { uFocus: { value: new THREE.Vector3() }, uSee: { value: 7.5 } };
    this.litMat = seeThrough(new THREE.MeshLambertMaterial({ vertexColors: true }), this.uniforms);
    this.glowMat = seeThrough(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), this.uniforms);
    this.orbTex = glowTexture(false); this.beamTex = glowTexture(true);
    this.beacons = new Set(); this.queue = []; this.time = 0; this.lastCell = null;
  }

  // ------------------------------------------------------------ streaming
  update(px, pz, dt, immediate = false) {
    this.time += dt;
    const [cx, cz] = blockOf(px, pz), key = cx + ',' + cz;
    if (key !== this.lastCell) {
      this.lastCell = key;
      const R = this.radius;
      for (const [k, cell] of this.cells) if (Math.abs(cell.bx - cx) > R + 1 || Math.abs(cell.bz - cz) > R + 1) this.unload(k);
      this.queue = [];
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) if (!this.cells.has(cx + i + ',' + (cz + j))) this.queue.push([cx + i, cz + j, i * i + j * j]);
      this.queue.sort((a, b) => a[2] - b[2]);
    }
    let budget = immediate ? 999 : 1;
    while (this.queue.length && budget-- > 0) { const [bx, bz] = this.queue.shift(); if (!this.cells.has(bx + ',' + bz)) this.generate(bx, bz); }
    for (const o of this.beacons) {
      const p = 0.75 + 0.25 * Math.sin(this.time * 3 + o.x);
      o.orb.material.opacity = (o.tier === 'gold' ? 0.95 : 0.7) * p;
      if (o.beam) o.beam.material.opacity = 0.28 + 0.14 * Math.sin(this.time * 2 + o.z);
    }
  }

  refresh() {
    for (const k of [...this.cells.keys()]) this.unload(k);
    this.lastCell = null;
  }

  unload(k) {
    const cell = this.cells.get(k); if (!cell) return;
    for (const o of cell.objs) { if (o.collider) { this.byCollider.delete(o.collider.handle); this.world.removeCollider(o.collider, false); o.collider = null; } this.dropBeacon(o); }
    this.scene.remove(cell.lit); cell.lit.geometry.dispose();
    if (cell.glow) { this.scene.remove(cell.glow); cell.glow.geometry.dispose(); }
    this.cells.delete(k);
  }

  dropBeacon(o) {
    if (!o.orb) return;
    this.scene.remove(o.orb); o.orb.material.dispose(); o.orb = null;
    if (o.beam) { this.scene.remove(o.beam); o.beam.material.dispose(); o.beam = null; }
    this.beacons.delete(o);
  }

  // ------------------------------------------------------------ generation
  generate(bx, bz) {
    const info = districtOfBlock(bx, bz), D = DISTRICTS[info.type], locked = !this.isUnlocked(info.type);
    const rng = mulberry32(hash2(bx, bz, 99));
    const g = new Geo(), glow = new Geo(), X = bx * BLOCK, Z = bz * BLOCK, H = BLOCK / 2;
    const cell = { bx, bz, objs: [], district: info.type, locked };
    const now = performance.now();

    // --- ground: asphalt, markings, sidewalk, lot
    g.origin(X, 0, Z);
    g.floor(0, 0, 0, BLOCK, BLOCK, ASPHALT);
    for (let t = -15.6; t < 16; t += 4.8) { g.floor(H, 0.03, t + 1.2, 0.3, 2.4, LINE); g.floor(t + 1.2, 0.03, H, 2.4, 0.3, LINE); }
    for (let i = 0; i < 6; i++) {
      const u = 19.5 + i * 1.8;
      for (const s of [-1, 1]) { g.floor(u, 0.03, s * 16.2, 0.8, 2.6, LINE); g.floor(s * 16.2, 0.03, u, 2.6, 0.8, LINE); g.floor(-u, 0.03, s * 16.2, 0.8, 2.6, LINE); g.floor(s * 16.2, 0.03, -u, 2.6, 0.8, LINE); }
    }
    g.slab(0, 0, 0, WALK, 0.18, WALK, shade(D.sidewalk, -0.18), 0, D.sidewalk);

    let idx = 0;
    const add = (kind, type, lx, lz, rot, y0, tier, size, build) => {
      const id = bx + ',' + bz + ',' + idx++;
      const litStart = g.count, glowStart = glow.count;
      g.origin(X + lx, y0, Z + lz, rot); glow.origin(X + lx, y0, Z + lz, rot);
      const r = build();
      const dead = now - (this.wrecked.get(id) ?? -1e12) < RESPAWN_MS;
      if (dead) { // recently wrecked: leave a rubble pad instead
        g.pos.length = g.nor.length = g.col.length = litStart * 3; glow.pos.length = glow.nor.length = glow.col.length = glowStart * 3;
        if (kind !== 'prop') { g.origin(X + lx, y0, Z + lz, rot); g.floor(0, 0.03, 0, r.hx * 2, r.hz * 2, 0x8f8a83); }
        return null;
      }
      const stakeKey = kind === 'prop' ? (r.big ? 'propL' : 'propS') : kind === 'landmark' ? 'landmark' : size;
      const o = {
        id, kind, type, tier, size: stakeKey, district: info.type, locked,
        name: kind === 'prop' ? r.name : kind === 'landmark' ? B.LANDMARK_NAMES[type] : `${TIERS[tier].name} ${TYPE_NAMES[type]}`,
        stakeMult: STAKE[stakeKey], scrap: SCRAP[stakeKey],
        x: X + lx, z: Z + lz, y0, rot, hx: r.hx, hy: kind === 'prop' ? Math.max(r.hy, 2.8) : r.hy, hz: r.hz, visH: r.hy, round: !!r.round, colors: r.colors, top: r.top ?? r.hy * 2, glowY: r.glowY,
        lit: [litStart, g.count - litStart], glow: [glowStart, glow.count - glowStart], alive: true, cell, collider: null,
      };
      cell.objs.push(o);
      return o;
    };
    const prop = (type, lx, lz, rot = 0, y0 = 0.18) => add('prop', type, lx, lz, rot, y0, 'pocket', null, () => B.PROPS[type](g, glow, rng, info.type));
    const building = (fn, type, lot, margin, tier) => {
      const k = rng.int(0, 3), odd = k % 2 === 1;
      const w = (odd ? lot.d : lot.w) - margin, d = (odd ? lot.w : lot.d) - margin;
      const area = w * d, size = area < 90 ? 'S' : area < 260 ? 'M' : 'L';
      tier = tier || rng.weighted(D.tiers);
      return add('building', type, lot.x, lot.z, k * Math.PI / 2, 0.19, tier, size, () => ({ ...fn(g, glow, rng, w, d, size, tier, info.type), hx: w / 2, hz: d / 2 }));
    };
    const lotFloor = (col) => { g.origin(X, 0, Z); g.floor(0, 0.19, 0, LOT, LOT, col); };
    const scatter = (types, n, spread = 13, avoid = 0) => {
      for (let i = 0; i < n; i++) {
        let x, z, tries = 0;
        do { x = rng.range(-spread, spread); z = rng.range(-spread, spread); } while (Math.hypot(x, z) < avoid && tries++ < 8);
        prop(rng.pick(types), x, z, rng.range(0, 6.28), 0.19);
      }
    };

    // --- sidewalk furniture
    const sides = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
    for (const [sx, sz, rot] of sides) {
      const at = (t, off) => (sx ? [sx * off, t] : [t, sz * off]);
      const lampT = rng.pick([-9, 9]);
      prop('lamp', ...at(lampT, 17), rot);
      for (const t of [-13, -4.5, 0, 4.5, 13]) {
        if (t === lampT || !rng.chance(0.34)) continue;
        const type = rng.weighted(D.props);
        if (type === 'car') prop('car', ...at(t, 19.6), sx ? 0 : Math.PI / 2, 0);
        else prop(type, ...at(t + rng.range(-1, 1), 16.5), rot);
      }
    }

    // --- the lot itself
    const block = info.landmark ? 'landmark' : rng.weighted(D.blocks);
    cell.block = block;
    const paving = shade(D.ground, 0.06);
    switch (block) {
      case 'landmark': {
        lotFloor(D.ground); g.origin(X, 0, Z); g.floor(0, 0.2, 0, 24, 24, shade(D.sidewalk, 0.05)); g.prism(0, 0.2, 0, 10.5, 0.06, 20, 0xffe7a3, 10.5);
        add('landmark', D.landmark, 0, 0, 0, 0.22, 'gold', 'landmark', () => B.LANDMARKS[D.landmark](g, glow));
        for (const [x, z] of [[-12.5, -12.5], [12.5, -12.5], [-12.5, 12.5], [12.5, 12.5]]) prop('tree', x, z, 0, 0.19);
        for (const [x, z, r] of [[0, 13, 0], [13, 0, Math.PI / 2], [0, -13, Math.PI], [-13, 0, -Math.PI / 2]]) prop('bench', x, z, r + Math.PI, 0.19);
        break;
      }
      case 'towers': case 'neontowers': case 'italian': {
        lotFloor(D.ground);
        const fn = block === 'towers' ? B.tower : block === 'neontowers' ? B.neonTower : B.italian, type = block === 'towers' ? 'tower' : block === 'neontowers' ? 'neon' : 'italian';
        for (const lot of sublots(rng.chance(0.6) ? 'quad' : 'trio', rng)) {
          if (lot.w === lot.d && rng.chance(0.2)) { building(B.shop, 'shop', { ...lot, w: 9.5, d: 9.5 }, 1); prop(rng.pick(['tree', 'planter', 'bench']), lot.x + 5.2 * (lot.x > 0 ? -1 : 1), lot.z + 5.2 * (lot.z > 0 ? -1 : 1), 0, 0.19); }
          else building(fn, type, lot, rng.range(1.2, 2.4));
        }
        break;
      }
      case 'duo': case 'neonduo': case 'italianduo': case 'warehouses': {
        lotFloor(D.ground);
        const fn = block === 'duo' ? B.tower : block === 'neonduo' ? B.neonTower : block === 'italianduo' ? B.italian : B.warehouse;
        const type = block === 'duo' ? 'tower' : block === 'neonduo' ? 'neon' : block === 'italianduo' ? 'italian' : 'warehouse';
        for (const lot of sublots(block === 'warehouses' && rng.chance(0.5) ? 'trio' : 'duo', rng)) building(fn, type, lot, rng.range(1.5, 2.5));
        break;
      }
      case 'mono': case 'yard': {
        lotFloor(D.ground);
        building(block === 'mono' ? B.tower : B.warehouse, block === 'mono' ? 'tower' : 'warehouse', { x: 0, z: 0, w: 22, d: 22 }, rng.range(0, 3));
        const deco = block === 'mono' ? ['tree', 'planter', 'bench'] : ['crate', 'barrel'];
        for (const [x, z] of [[-13, -13], [13, -13], [-13, 13], [13, 13]]) prop(rng.pick(deco), x, z, rng.range(0, 6), 0.19);
        if (block === 'yard') for (const t of [-6, 0, 6]) if (rng.chance(0.6)) prop(rng.pick(deco), t, 13.2, 0, 0.19);
        break;
      }
      case 'shops': {
        lotFloor(paving);
        const lots = sublots('nine', rng);
        lots.forEach((lot) => { if (lot.x === 0 && lot.z === 0) prop(rng.pick(['tree', 'statue', 'planter']), 0, 0, 0, 0.19); else if (rng.chance(0.85)) building(B.shop, 'shop', lot, 1.6); else prop(rng.pick(['tree', 'bench', 'planter']), lot.x, lot.z, 0, 0.19); });
        break;
      }
      case 'houses': case 'houses4': {
        lotFloor(D.ground);
        for (const lot of sublots(block === 'houses' ? 'six' : 'quad', rng)) {
          const hl = block === 'houses' ? lot : { ...lot, w: 10, d: 10 };
          building(B.house, 'house', hl, block === 'houses' ? 2.4 : 1);
          if (rng.chance(0.5)) prop('tree', lot.x + (lot.w / 2 - 0.9) * (rng.chance(0.5) ? 1 : -1), lot.z + (lot.d / 2 - 0.9) * (rng.chance(0.5) ? 1 : -1), 0, 0.19);
        }
        break;
      }
      case 'tanks': {
        lotFloor(D.ground);
        for (const lot of sublots('quad', rng)) {
          if (rng.chance(0.75)) building(B.tank, 'tank', lot, rng.range(1.5, 3));
          else { prop('crate', lot.x - 2, lot.z, rng.range(0, 6), 0.19); prop('barrel', lot.x + 2.5, lot.z + 2, 0, 0.19); prop('crate', lot.x + 1, lot.z - 3, rng.range(0, 6), 0.19); }
        }
        break;
      }
      case 'plaza': case 'piazza': {
        lotFloor(paving); g.origin(X, 0, Z);
        g.floor(0, 0.2, 0, 22, 22, shade(D.sidewalk, 0.08)); g.prism(0, 0.2, 0, 7, 0.05, 16, shade(D.accent, 0.55), 7);
        prop('statue', 0, 0, rng.int(0, 3) * Math.PI / 2, 0.22);
        const ring = block === 'piazza' ? 'cafe' : 'bench';
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; if (rng.chance(0.85)) prop(ring, Math.sin(a) * 8.5, Math.cos(a) * 8.5, a + Math.PI, 0.2); }
        for (const [x, z] of [[-12.5, -12.5], [12.5, -12.5], [-12.5, 12.5], [12.5, 12.5]]) prop(rng.pick(['tree', 'planter']), x, z, 0, 0.19);
        for (const [x, z] of [[0, -13], [0, 13], [-13, 0], [13, 0]]) if (rng.chance(0.5)) prop(rng.pick(['planter', 'trash', 'cart', 'lamp']), x, z, 0, 0.19);
        break;
      }
      default: { // park
        lotFloor(D.ground); g.origin(X, 0, Z);
        const px = rng.range(-6, 6), pz = rng.range(-6, 6), pr = rng.range(3.5, 5.5);
        g.floor(0, 0.2, 0, 2.4, LOT, 0xe9dcc0); g.floor(0, 0.2, 0, LOT, 2.4, 0xe9dcc0);
        g.prism(px, 0.2, pz, pr + 0.5, 0.04, 14, 0xe9dcc0, pr + 0.5); g.prism(px, 0.2, pz, pr, 0.08, 14, 0x6fd0ff, pr);
        for (let i = 0; i < 10; i++) {
          const x = rng.range(-13.5, 13.5), z = rng.range(-13.5, 13.5);
          if (Math.hypot(x - px, z - pz) < pr + 1.6 || Math.abs(x) < 2.4 || Math.abs(z) < 2.4) continue;
          prop('tree', x, z, rng.range(0, 6), 0.19);
        }
        for (const [x, z, r] of [[2.2, 9, -Math.PI / 2], [-2.2, -9, Math.PI / 2], [9, -2.2, 0], [-9, 2.2, Math.PI]]) if (rng.chance(0.7) && Math.hypot(x - px, z - pz) > pr + 1.5) prop('bench', x, z, r, 0.19);
        if (rng.chance(0.4)) scatter(['cart', 'trash', 'planter'], 1, 12, 6);
      }
    }

    // --- locked districts read as a washed-out "coming soon" zone
    if (locked) for (const arr of [g.col, glow.col]) for (let i = 0; i < arr.length; i += 3) {
      const l = arr[i] * 0.3 + arr[i + 1] * 0.5 + arr[i + 2] * 0.2, v = 0.2 + l * 0.42;
      arr[i] = v * 0.95; arr[i + 1] = v; arr[i + 2] = v * 1.12;
    }

    cell.lit = new THREE.Mesh(g.build(), this.litMat); cell.lit.castShadow = cell.lit.receiveShadow = true; cell.lit.matrixAutoUpdate = false;
    this.scene.add(cell.lit);
    if (glow.count) { cell.glow = new THREE.Mesh(glow.build(), this.glowMat); cell.glow.matrixAutoUpdate = false; this.scene.add(cell.glow); }

    for (const o of cell.objs) {
      const isProp = o.kind === 'prop';
      const shape = o.round ? RAPIER.ColliderDesc.cylinder(o.hy, Math.min(o.hx, o.hz)) : RAPIER.ColliderDesc.cuboid(o.hx, o.hy, o.hz);
      o.collider = this.world.createCollider(shape.setTranslation(o.x, o.y0 + o.hy, o.z).setRotation(yawQuat(o.rot)).setFriction(0.4).setRestitution(0.25)
        .setCollisionGroups(isProp ? groups(GRP.PROP, GRP.TRUCK | GRP.BALL) : groups(GRP.STATIC, GRP.TRUCK | GRP.BALL | GRP.DEBRIS)));
      this.byCollider.set(o.collider.handle, o);
      if (o.glowY && !locked) this.addBeacon(o);
    }
    this.cells.set(bx + ',' + bz, cell);
  }

  addBeacon(o) {
    const color = B.TIER_GLOW[o.tier], gold = o.tier === 'gold';
    o.orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.orbTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    o.orb.position.set(o.x, o.glowY, o.z); o.orb.scale.setScalar(gold ? 13 : 6.5); this.scene.add(o.orb);
    if (gold) {
      o.beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.beamTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }));
      o.beam.position.set(o.x, o.glowY + 26, o.z); o.beam.scale.set(7, 56, 1); this.scene.add(o.beam);
    }
    this.beacons.add(o);
  }

  // ------------------------------------------------------------ wrecking
  /** Erase an object from the world (its debris is spawned by the caller). */
  wreck(o) {
    if (!o.alive) return;
    o.alive = false; this.wrecked.set(o.id, performance.now());
    if (o.collider) { this.byCollider.delete(o.collider.handle); this.world.removeCollider(o.collider, false); o.collider = null; }
    this.dropBeacon(o);
    const erase = (mesh, [start, count]) => {
      if (!mesh || !count) return;
      const a = mesh.geometry.attributes.position;
      a.array.fill(0, start * 3, (start + count) * 3);
      a.clearUpdateRanges?.(); a.addUpdateRange?.(start * 3, count * 3); a.needsUpdate = true;
    };
    erase(o.cell.lit, o.lit); erase(o.cell.glow, o.glow);
  }

  objectFor(handle) { return this.byCollider.get(handle); }

  /** Closest live wreckable to a point (for the HUD target chip). */
  nearest(x, z, maxDist) {
    const [cx, cz] = blockOf(x, z);
    let best = null, bd = maxDist;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cell = this.cells.get(cx + i + ',' + (cz + j)); if (!cell) continue;
      for (const o of cell.objs) {
        if (!o.alive) continue;
        const d = Math.max(Math.abs(o.x - x) - Math.max(o.hx, o.hz), 0) + Math.max(Math.abs(o.z - z) - Math.max(o.hx, o.hz), 0) + (o.kind === 'prop' ? 1.5 : 0);
        if (d < bd) { bd = d; best = o; }
      }
    }
    return best;
  }
}
