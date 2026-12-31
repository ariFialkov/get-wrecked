// The star of the show: crane truck + physically swung wrecking ball.
import * as THREE from 'three';
import { RAPIER, GRP, groups, yawQuat } from './physics.js';

const S = 1.35; // overall rig scale
const MAX_SPEED = 19, ACCEL = 26, BRAKE = 32, TURN = 3.5, GRIP = 7;
const BOOM_R = 3.0 * S, BOOM_H = 4.3 * S, CHAIN = 3.65 * S, PIVOT_Z = -0.9 * S;
const SPIN = 3.4, SPIN_ACCEL = 16, BALL_ASSIST = 40, BALL_MAX_T = 27;
export const BALL_R = 1.25 * S;
const LINKS = 13, MAX_BALL = 40;

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function ballTexture(skin) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d'); x.fillStyle = skin.a; x.fillRect(0, 0, 512, 256);
  x.fillStyle = x.strokeStyle = skin.b;
  switch (skin.pattern) {
    case 'band': x.fillRect(0, 108, 512, 40); for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(i * 42.6 + 21, 92, 5, 0, 7); x.arc(i * 42.6 + 21, 164, 5, 0, 7); x.fill(); } break;
    case 'swirl': x.lineWidth = 26; for (let i = -2; i < 8; i++) { x.beginPath(); x.moveTo(i * 90, 0); x.bezierCurveTo(i * 90 + 80, 90, i * 90 - 20, 170, i * 90 + 110, 256); x.stroke(); } break;
    case 'eight': for (const cx of [128, 384]) { x.beginPath(); x.arc(cx, 128, 46, 0, 7); x.fill(); x.fillStyle = skin.a; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('8', cx, 132); x.fillStyle = skin.b; } break;
    case 'stripes': for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(i * 51.2 + 12, 0); x.quadraticCurveTo(i * 51.2 + 40, 128, i * 51.2 + 12, 256); x.lineWidth = 14; x.stroke(); } break;
    case 'cracks': x.lineWidth = 5; x.shadowColor = skin.b; x.shadowBlur = 14; for (let i = 0; i < 26; i++) { let px = (i * 97) % 512, py = (i * 53) % 256; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += Math.sin(i * 3.1 + k * 1.7) * 46; py += Math.cos(i * 2.3 + k * 2.9) * 34; x.lineTo(px, py); } x.stroke(); } break;
    case 'tiles': for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++) { const v = (i * 7 + j * 13) % 5; x.fillStyle = ['#ffffff', '#9fb4ff', '#ff9fe5', '#9ffff0', '#fff59f'][v]; x.fillRect(i * 21.33 + 1.5, j * 21.33 + 1.5, 18.3, 18.3); } break;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Truck {
  constructor(scene, physics) {
    this.scene = scene; this.world = physics.world;
    this.heading = 0; this.speed = 0; this.vel = new THREE.Vector3();
    this.turretYaw = Math.PI; this.turretVel = 0;
    this.pos = new THREE.Vector3(); this.ballPos = new THREE.Vector3(); this.ballVel = new THREE.Vector3(); this.ballPrevVel = new THREE.Vector3();
    this.tip = new THREE.Vector3(); this.tipPrev = new THREE.Vector3(); this.tipVel = new THREE.Vector3();
    this.distance = 0; this.slip = 0; this.accelFeel = 0; this.roll = 0; this.pitch = 0; this.wheelSpin = 0; this.revolutions = 0;
    this.buildVisuals();

    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1.5, 0).setCanSleep(false).setCcdEnabled(true));
    this.body.setEnabledRotations(false, false, false, true); this.body.setEnabledTranslations(true, false, true, true);
    this.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.85 * S, 0.7 * S, 2.1 * S, 0.4 * S).setMass(4000).setFriction(0).setRestitution(0.05)
      .setCollisionGroups(groups(GRP.TRUCK, GRP.STATIC | GRP.PROP)), this.body);

    this.ball = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, BALL_R, -4).setCanSleep(false).setCcdEnabled(true).setLinearDamping(0.12).setAngularDamping(0.4));
    this.ballCollider = this.world.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setMass(900).setFriction(0.7).setRestitution(0.18)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setCollisionGroups(groups(GRP.BALL, GRP.GROUND | GRP.STATIC | GRP.PROP | GRP.DEBRIS)), this.ball);
  }

  buildVisuals() {
    const g = this.group = new THREE.Group(); g.scale.setScalar(S);
    this.paint = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.45, metalness: 0.15 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c313c, roughness: 0.7 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8b95a7, roughness: 0.4, metalness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x7fd4ff, roughness: 0.1, metalness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f8fb, roughness: 0.5 });
    const lightM = new THREE.MeshBasicMaterial({ color: 0xfff6c9 }), tail = new THREE.MeshBasicMaterial({ color: 0xff4747 });
    const mk = (geo, mat, x, y, z, parent = this.chassis) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    this.chassis = new THREE.Group(); g.add(this.chassis);
    mk(box(2.3, 0.5, 5.6), dark, 0, 0.75, 0);                 // frame
    mk(box(2.5, 0.55, 3.5), this.paint, 0, 1.25, -1.05);       // deck
    mk(box(2.4, 1.0, 1.9), this.paint, 0, 1.5, 1.75);          // cab lower
    mk(box(2.2, 0.85, 1.5), this.paint, 0, 2.4, 1.6);          // cab upper
    mk(box(2.24, 0.6, 1.2), glass, 0, 2.42, 1.78);             // side glass
    mk(box(1.9, 0.62, 1.54), glass, 0, 2.42, 1.6);             // windscreen
    mk(box(2.3, 0.12, 1.6), white, 0, 2.88, 1.6);              // roof
    mk(box(2.6, 0.35, 0.3), steel, 0, 0.75, 2.85);             // bumper
    mk(box(2.6, 0.3, 0.25), steel, 0, 0.75, -2.85);
    mk(box(0.5, 0.25, 0.1), lightM, 0.8, 1.35, 2.72); mk(box(0.5, 0.25, 0.1), lightM, -0.8, 1.35, 2.72);
    mk(box(0.4, 0.2, 0.1), tail, 0.9, 1.25, -2.82); mk(box(0.4, 0.2, 0.1), tail, -0.9, 1.25, -2.82);
    for (let i = 0; i < 4; i++) mk(box(0.45, 0.57, 0.06), dark, 1.251, 1.25, -2.4 + i * 0.9).rotation.z = 0; // hazard ticks
    const beacon = mk(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 10), new THREE.MeshBasicMaterial({ color: 0xff9d2e }), 0, 3.05, 1.6);
    this.beacon = beacon;
    const wg = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 16); wg.rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(0.28, 0.28, 0.52, 8); hub.rotateZ(Math.PI / 2);
    this.wheels = [];
    for (const [x, z] of [[1.15, 1.8], [-1.15, 1.8], [1.15, -0.7], [-1.15, -0.7], [1.15, -2], [-1.15, -2]]) {
      const w = new THREE.Group(); w.position.set(x, 0.62, z); w.add(new THREE.Mesh(wg, dark), new THREE.Mesh(hub, steel)); w.children[0].castShadow = true;
      g.add(w); this.wheels.push(w);
    }
    // turret + boom
    this.turret = new THREE.Group(); this.turret.position.set(0, 1.55, PIVOT_Z / S); this.chassis.add(this.turret);
    mk(new THREE.CylinderGeometry(1.05, 1.15, 0.45, 14), steel, 0, 0.2, 0, this.turret);
    mk(box(1.5, 1.2, 1.7), this.paint, 0, 1.0, -0.5, this.turret);
    mk(box(1.3, 0.6, 0.1), glass, 0, 1.2, 0.36, this.turret);
    mk(box(1.7, 0.9, 0.8), dark, 0, 0.85, -1.5, this.turret); // counterweight
    const boomLen = Math.hypot(BOOM_R / S - 0.3, BOOM_H / S - 2.2);
    const boom = this.boom = new THREE.Group(); boom.position.set(0, 0.65, 0.3); this.turret.add(boom);
    boom.rotation.x = -Math.atan2(BOOM_H / S - 2.2, BOOM_R / S - 0.3);
    mk(box(0.42, 0.42, boomLen), this.paint, 0, 0, boomLen / 2, boom);
    for (let i = 1; i < 5; i++) mk(box(0.46, 0.46, 0.16), dark, 0, 0, (boomLen * i) / 5, boom);
    mk(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 10).rotateZ(Math.PI / 2), steel, 0, 0, boomLen, boom);
    this.scene.add(g);

    this.ballMat = new THREE.MeshStandardMaterial({ color: 0x566074, roughness: 0.35, metalness: 0.85 });
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 32, 20), this.ballMat); this.ballMesh.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * S, 0.4 * S, 0.3 * S, 10), steel); cap.position.y = BALL_R; this.ballMesh.add(cap);
    this.scene.add(this.ballMesh);
    const link = new THREE.TorusGeometry(0.2 * S, 0.065 * S, 6, 10);
    this.chain = new THREE.InstancedMesh(link, steel, LINKS); this.chain.castShadow = true; this.chain.frustumCulled = false; this.scene.add(this.chain);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }

  setPaint(hex) { this.paint.color.setHex(hex); }
  setBall(skin) {
    this.skin = skin;
    if (this.ballMat.map) this.ballMat.map.dispose();
    const map = ballTexture(skin);
    this.ballMat.map = map; this.ballMat.color.setHex(skin.pattern === 'band' && skin.id === 'gold' ? 0xffffff : 0xffffff);
    this.ballMat.metalness = skin.metal; this.ballMat.roughness = skin.rough;
    this.ballMat.emissiveMap = skin.emissive ? map : null; this.ballMat.emissive.setHex(skin.emissive ? 0xffffff : 0x000000);
    this.ballMat.emissiveIntensity = skin.emissive ? (skin.id === 'lava' ? 0.9 : 0.35) : 0;
    this.ballMat.needsUpdate = true;
  }

  teleport(x, z, heading) {
    this.heading = heading; this.speed = 0; this.vel.set(0, 0, 0); this.turretYaw = heading + Math.PI; this.turretVel = 0;
    this.body.setTranslation({ x, y: 1.5, z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setRotation(yawQuat(heading), true);
    const bx = x - Math.sin(heading) * 7.5, bz = z - Math.cos(heading) * 7.5;
    this.ball.setTranslation({ x: bx, y: BALL_R, z: bz }, true); this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.pos.set(x, 0, z); this.ballPos.set(bx, BALL_R, bz); this.computeTip(); this.tipPrev.copy(this.tip);
  }

  computeTip() {
    const t = this.body.translation(), sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    this.pivotX = t.x + sh * PIVOT_Z; this.pivotZ = t.z + ch * PIVOT_Z;
    this.tip.set(this.pivotX + Math.sin(this.turretYaw) * BOOM_R, BOOM_H, this.pivotZ + Math.cos(this.turretYaw) * BOOM_R);
  }

  /** Called once per physics step, before world.step(). input: {x,z} world-space stick, swing -1..1 */
  preStep(dt, input) {
    const mag = Math.min(1, Math.hypot(input.x, input.z));
    const fx0 = Math.sin(this.heading), fz0 = Math.cos(this.heading);
    let target = 0;
    if (mag > 0.08) {
      const diff = wrap(Math.atan2(input.x, input.z) - this.heading);
      const rate = TURN * clamp(0.5 + Math.abs(this.speed) / 9, 0.5, 1);
      this.heading = wrap(this.heading + clamp(diff, -rate * dt, rate * dt));
      target = MAX_SPEED * mag * (Math.abs(diff) > 1.7 ? 0.4 : 1);
    }
    const prevSpeed = this.speed;
    this.speed += clamp(target - this.speed, -BRAKE * dt, ACCEL * dt);
    this.accelFeel = (this.speed - prevSpeed) / dt;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), k = 1 - Math.exp(-GRIP * dt);
    this.vel.x += (fx * this.speed - this.vel.x) * k; this.vel.z += (fz * this.speed - this.vel.z) * k;
    this.slip = Math.abs(this.vel.x * fz - this.vel.z * fx);
    this.turnFeel = wrap(this.heading - Math.atan2(fx0, fz0)) / dt;
    this.body.setLinvel({ x: this.vel.x, y: 0, z: this.vel.z }, true);
    this.body.setRotation(yawQuat(this.heading), true);

    // --- turret: motor when swinging, otherwise it free-wheels after the ball
    const bp = this.ball.translation(), bv = this.ball.linvel();
    this.computeTip();
    const az = Math.atan2(bp.x - this.pivotX, bp.z - this.pivotZ), hr = Math.hypot(bp.x - this.pivotX, bp.z - this.pivotZ);
    if (Math.abs(input.swing) > 0.05) this.turretVel += clamp(input.swing * SPIN - this.turretVel, -SPIN_ACCEL * dt, SPIN_ACCEL * dt);
    else this.turretVel = hr > 1.2 ? clamp(wrap(az - this.turretYaw) * 14, -9, 9) : this.turretVel * 0.9;
    this.turretYaw = wrap(this.turretYaw + this.turretVel * dt);
    this.revolutions += Math.abs(this.turretVel * dt) / (Math.PI * 2);
    this.computeTip();
    this.tipVel.copy(this.tip).sub(this.tipPrev).divideScalar(dt); this.tipPrev.copy(this.tip);

    let vx = bv.x, vy = bv.y, vz = bv.z;
    if (Math.abs(input.swing) > 0.05 && hr > 0.5) { // swing assist: tangential shove
      const s = Math.sign(input.swing), tx = Math.cos(az) * s, tz = -Math.sin(az) * s;
      const vt = (vx - this.vel.x) * tx + (vz - this.vel.z) * tz;
      if (vt < BALL_MAX_T) { const a = BALL_ASSIST * Math.abs(input.swing) * dt; vx += tx * a; vz += tz * a; }
    }
    // keep the ball out of the truck body
    const dx = bp.x - (this.pivotX - fx * PIVOT_Z), dz = bp.z - (this.pivotZ - fz * PIVOT_Z), dd = Math.hypot(dx, dz);
    if (dd < 4 && bp.y < 4.2 && dd > 0.01) { const push = (4 - dd) * 40 * dt; vx += (dx / dd) * push; vz += (dz / dd) * push; }
    // chain: remove any velocity that would stretch it, plus a positional bias
    const cx = bp.x - this.tip.x, cy = bp.y - this.tip.y, cz = bp.z - this.tip.z, dist = Math.hypot(cx, cy, cz);
    this.taut = dist >= CHAIN - 0.05;
    if (dist > CHAIN) {
      const nx = cx / dist, ny = cy / dist, nz = cz / dist;
      const vn = (vx - this.tipVel.x) * nx + (vy - this.tipVel.y) * ny + (vz - this.tipVel.z) * nz;
      const bias = Math.min((dist - CHAIN) * 14, 45);
      if (vn > -bias) { const c = vn + bias; vx -= nx * c; vy -= ny * c; vz -= nz * c; }
    }
    const sp = Math.hypot(vx, vy, vz); if (sp > MAX_BALL) { const f = MAX_BALL / sp; vx *= f; vy *= f; vz *= f; }
    this.ballPrevVel.set(vx, vy, vz);
    this.ball.setLinvel({ x: vx, y: vy, z: vz }, true);
  }

  postStep(dt) {
    const t = this.body.translation(), v = this.body.linvel();
    this.distance += Math.hypot(t.x - this.pos.x, t.z - this.pos.z);
    this.pos.set(t.x, 0, t.z);
    const along = v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading);
    if (along < this.speed - 2) { this.bump = this.speed - along; this.speed = Math.max(along, 0); } else this.bump = 0;
    this.vel.set(v.x, 0, v.z);
    this.computeTip();
    let bp = this.ball.translation();
    const cx = bp.x - this.tip.x, cy = bp.y - this.tip.y, cz = bp.z - this.tip.z, dist = Math.hypot(cx, cy, cz);
    if (dist > CHAIN + 0.9) { // hard safety clamp (teleports, snags)
      const k = CHAIN / dist; this.ball.setTranslation({ x: this.tip.x + cx * k, y: Math.max(BALL_R, this.tip.y + cy * k), z: this.tip.z + cz * k }, true); bp = this.ball.translation();
      const lv = this.ball.linvel(); this.ball.setLinvel({ x: lv.x * 0.3 + this.vel.x * 0.7, y: 0, z: lv.z * 0.3 + this.vel.z * 0.7 }, true);
    }
    const bv = this.ball.linvel();
    this.ballPos.set(bp.x, bp.y, bp.z); this.ballVel.set(bv.x, bv.y, bv.z);
  }

  restoreBallMomentum(f) {
    const v = this.ballPrevVel; this.ball.setLinvel({ x: v.x * f, y: v.y * f, z: v.z * f }, true);
  }

  render(dt, time) {
    const g = this.group;
    g.position.set(this.pos.x, 0, this.pos.z); g.rotation.y = this.heading;
    const k = 1 - Math.exp(-8 * dt);
    this.roll += (clamp(-this.turnFeel * this.speed * 0.0035, -0.12, 0.12) - this.roll) * k;
    this.pitch += (clamp(-this.accelFeel * 0.0022, -0.07, 0.07) - this.pitch) * k;
    this.chassis.rotation.set(this.pitch, 0, this.roll);
    this.chassis.position.y = Math.sin(time * 31) * 0.012 * Math.min(1, Math.abs(this.speed) / 4);
    this.turret.rotation.y = this.turretYaw - this.heading;
    this.wheelSpin += (this.speed * dt) / (0.62 * S);
    for (const w of this.wheels) w.rotation.x = this.wheelSpin;
    this.beacon.material.color.setHSL(0.08, 1, 0.5 + 0.25 * Math.sin(time * 9));
    this.ballMesh.position.copy(this.ballPos);
    const r = this.ball.rotation(); this.ballMesh.quaternion.set(r.x, r.y, r.z, r.w);
    if (this.skin?.id === 'disco') this.ballMat.emissive.setHSL((time * 0.35) % 1, 0.8, 0.5);
    // chain links along a sagging curve from boom tip to the ball's top
    const a = this.tip, b = this._v.copy(this.ballPos); b.y += BALL_R * 0.95;
    const span = a.distanceTo(b), sag = Math.max(0, CHAIN - BALL_R - span) * 0.55;
    const up = this._v2.set(0, 1, 0);
    let px = a.x, py = a.y, pz = a.z;
    for (let i = 0; i < LINKS; i++) {
      const t = (i + 0.5) / LINKS, t2 = (i + 1) / LINKS;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, z = a.z + (b.z - a.z) * t;
      const nx = a.x + (b.x - a.x) * t2 - px, ny = a.y + (b.y - a.y) * t2 - Math.sin(t2 * Math.PI) * sag - py, nz = a.z + (b.z - a.z) * t2 - pz;
      px += nx; py += ny; pz += nz;
      this._s.set(nx, ny, nz).normalize();
      this._q.setFromUnitVectors(up, this._s);
      if (i % 2) this._q.multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2));
      this._m.compose(new THREE.Vector3(x, y, z), this._q, new THREE.Vector3(1, 1.5, 1));
      this.chain.setMatrixAt(i, this._m);
    }
    this.chain.instanceMatrix.needsUpdate = true;
  }
}
