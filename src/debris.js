// Physically simulated rubble, drawn as one instanced mesh.
import * as THREE from 'three';
import { RAPIER, GRP, groups, yawQuat } from './physics.js';
import { shade } from './world/geo.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Debris {
  constructor(scene, physics, max = 420, chunkCap = 72) {
    this.world = physics.world; this.max = max; this.chunkCap = chunkCap; this.items = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), max);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.set(0xffffff));
    scene.add(this.mesh);
  }

  add(x, y, z, sx, sy, sz, rot, hex, vx, vy, vz, spin, life) {
    if (this.items.length >= this.max) this.remove(0);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(yawQuat(rot))
      .setLinvel(vx, vy, vz).setAngvel({ x: (Math.random() - 0.5) * spin, y: (Math.random() - 0.5) * spin, z: (Math.random() - 0.5) * spin }).setLinearDamping(0.15).setAngularDamping(0.3));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2).setDensity(0.5).setFriction(0.85).setRestitution(0.12)
      .setCollisionGroups(groups(GRP.DEBRIS, GRP.GROUND | GRP.STATIC | GRP.BALL | GRP.DEBRIS)), body);
    this.items.push({ body, sx, sy, sz, life, color: hex });
  }

  remove(i) {
    const it = this.items[i]; this.world.removeRigidBody(it.body);
    this.items.splice(i, 1);
  }

  /** Shatter a building-sized object into a hollow shell of chunks. */
  building(o, ix, iy, iz, bvx, bvz, power) {
    const W = o.hx * 2, D = o.hz * 2, H = Math.max(o.hy * 2, (o.top || 0) * 0.85);
    let c = 2.7, nx, ny, nz, count;
    do {
      nx = Math.max(1, Math.round(W / c)); ny = Math.max(1, Math.round(H / c)); nz = Math.max(1, Math.round(D / c));
      count = nx * ny * nz - Math.max(0, nx - 2) * Math.max(0, ny - 1) * Math.max(0, nz - 2); c *= 1.12;
    } while (count > this.chunkCap);
    const sx = W / nx, sy = H / ny, sz = D / nz, cs = Math.cos(o.rot), sn = Math.sin(o.rot);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      if (i > 0 && i < nx - 1 && k > 0 && k < nz - 1 && j < ny - 1) continue;
      const lx = (i + 0.5) * sx - W / 2, lz = (k + 0.5) * sz - D / 2, y = o.y0 + (j + 0.5) * sy;
      if (o.round && (lx / o.hx) ** 2 + (lz / o.hz) ** 2 > 1.25) continue;
      const x = o.x + lx * cs + lz * sn, z = o.z - lx * sn + lz * cs;
      let dx = x - ix, dy = y - iy, dz = z - iz; const dist = Math.hypot(dx, dy, dz) || 1, fall = 1 / (1 + dist / 7);
      dx /= dist; dy /= dist; dz /= dist;
      const r = Math.random(), col = j === ny - 1 ? o.colors[2] : r < 0.22 ? o.colors[1] : shade(o.colors[0], (Math.random() - 0.5) * 0.16);
      this.add(x, y, z, sx * 0.94, sy * 0.94, sz * 0.94, o.rot, col,
        dx * power * fall + bvx * 0.4 * fall + (Math.random() - 0.5) * 2, dy * power * fall * 0.6 + 2 + Math.random() * power * 0.3, dz * power * fall + bvz * 0.4 * fall + (Math.random() - 0.5) * 2,
        5, 4.2 + Math.random() * 2.4);
    }
  }

  /** Smash a small prop into a handful of bits. */
  prop(o, bvx, bvz) {
    const n = o.size === 'propL' ? 7 : 5, tall = o.visH > 2.2 ? o.visH * 1.6 : 1.5;
    for (let i = 0; i < n; i++) {
      const s = 0.3 + Math.random() * 0.45 * Math.max(o.hx, o.hz);
      this.add(o.x + (Math.random() - 0.5) * o.hx * 1.6, o.y0 + 0.3 + Math.random() * tall, o.z + (Math.random() - 0.5) * o.hz * 1.6,
        s, s * (0.5 + Math.random() * 0.8), s * (0.6 + Math.random() * 0.6), Math.random() * 6, o.colors[i % 3],
        bvx * (0.45 + Math.random() * 0.4) + (Math.random() - 0.5) * 5, 5 + Math.random() * 7, bvz * (0.45 + Math.random() * 0.4) + (Math.random() - 0.5) * 5, 14, 2.4 + Math.random() * 1.6);
    }
  }

  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) { items[i].life -= dt; if (items[i].life <= 0) this.remove(i); }
    for (let i = 0; i < items.length; i++) {
      const it = items[i], t = it.body.translation(), r = it.body.rotation(), k = Math.min(1, it.life / 0.6);
      _p.set(t.x, t.y - (1 - k) * it.sy * 0.5, t.z); _q.set(r.x, r.y, r.z, r.w); _s.set(it.sx * k, it.sy * k, it.sz * k);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s)); this.mesh.setColorAt(i, _c.setHex(it.color));
    }
    this.mesh.count = items.length;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
