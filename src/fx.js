// Juice: particles, coin bursts, shockwave rings, flashes, floating numbers, screen shake.
import * as THREE from 'three';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 4); this.sz = new Float32Array(max);
    this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('psize', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { uScale: { value: 600 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 pcolor; attribute float psize; varying vec4 vC; uniform float uScale; void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = psize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = ${additive ? 'pow(max(0.0, 1.0 - d), 1.6)' : 'smoothstep(1.0, 0.55, d)'}; if (a <= 0.01) discard; gl_FragColor = vec4(vC.rgb, vC.a * a);
#include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(g, mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 11 : 10;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, hex, alpha = 1, grav = 0, drag = 0) {
    let i = this.n;
    if (i >= this.max) i = (Math.random() * this.max) | 0; else this.n++;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = alpha; this.grav[i] = grav; this.drag[i] = drag;
    _c.setHex(hex); this.c[i * 4] = _c.r; this.c[i * 4 + 1] = _c.g; this.c[i * 4 + 2] = _c.b; this.c[i * 4 + 3] = alpha;
  }
  update(dt) {
    const { p, v, c, sz, life, maxLife } = this;
    for (let i = 0; i < this.n; i++) {
      life[i] -= dt;
      if (life[i] <= 0) { // swap-remove
        const l = --this.n;
        if (i !== l) {
          for (let k = 0; k < 3; k++) { p[i * 3 + k] = p[l * 3 + k]; v[i * 3 + k] = v[l * 3 + k]; }
          for (let k = 0; k < 4; k++) c[i * 4 + k] = c[l * 4 + k];
          life[i] = life[l]; maxLife[i] = maxLife[l]; this.s0[i] = this.s0[l]; this.s1[i] = this.s1[l]; this.a0[i] = this.a0[l]; this.grav[i] = this.grav[l]; this.drag[i] = this.drag[l];
        }
        i--; continue;
      }
      const t = 1 - life[i] / maxLife[i], d = Math.max(0, 1 - this.drag[i] * dt);
      v[i * 3] *= d; v[i * 3 + 2] *= d; v[i * 3 + 1] = v[i * 3 + 1] * d - this.grav[i] * dt;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.05 && this.grav[i] > 0) { p[i * 3 + 1] = 0.05; v[i * 3 + 1] *= -0.35; }
      sz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      c[i * 4 + 3] = this.a0[i] * (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88);
    }
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'pcolor', 'psize']) this.geo.attributes[k].needsUpdate = true;
  }
}

export class FX {
  constructor(scene, camera, layer) {
    this.scene = scene; this.camera = camera; this.layer = layer;
    this.dust = new Particles(scene, 2200, false); this.glow = new Particles(scene, 1800, true);
    this.trauma = 0; this.shake = new THREE.Vector3();
    this.coins = []; this.coinMax = 260;
    this.coinMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12), new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.25 }), this.coinMax);
    this.coinMesh.count = 0; this.coinMesh.frustumCulled = false; this.coinMesh.setColorAt(0, _c.set(0xffffff)); scene.add(this.coinMesh);
    this.rings = [];
    const rg = new THREE.RingGeometry(0.82, 1, 40); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 9; scene.add(m); this.rings.push({ m, t: 1, dur: 1, r: 1 }); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    this.flashes = [];
    for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 })); s.visible = false; s.renderOrder = 12; scene.add(s); this.flashes.push({ s, t: 1, dur: 1, size: 1 }); }
    this.floaters = [];
  }

  addShake(a) { this.trauma = Math.min(1, this.trauma + a); }

  ring(x, y, z, r, hex, dur = 0.5) {
    const o = this.rings.reduce((a, b) => (b.t / b.dur > a.t / a.dur ? b : a));
    o.t = 0; o.dur = dur; o.r = r; o.m.position.set(x, y, z); o.m.material.color.setHex(hex); o.m.visible = true;
  }
  flash(x, y, z, size, hex, dur = 0.25) {
    const o = this.flashes.reduce((a, b) => (b.t / b.dur > a.t / a.dur ? b : a));
    o.t = 0; o.dur = dur; o.size = size; o.s.position.set(x, y, z); o.s.material.color.setHex(hex); o.s.visible = true;
  }

  dustBurst(x, y, z, radius, n, hex = 0xe9e2d6, speed = 5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = Math.random() * radius, sp = speed * (0.3 + Math.random());
      this.dust.emit(x + Math.cos(a) * r, y + Math.random() * radius * 0.6, z + Math.sin(a) * r, Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp, 0.7 + Math.random() * 1.1, 1.2 + Math.random(), 3.5 + Math.random() * 3.5, hex, 0.5 + Math.random() * 0.25, -0.6, 1.6);
    }
  }
  /** Tall dust column for a collapsing building. */
  collapse(o, hex) {
    const n = Math.min(70, 14 + o.hx * o.hz * 0.6);
    for (let i = 0; i < n; i++) {
      const x = o.x + (Math.random() - 0.5) * o.hx * 2.2, z = o.z + (Math.random() - 0.5) * o.hz * 2.2, y = Math.random() * o.hy * 1.6;
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || 1;
      this.dust.emit(x, y, z, (dx / d) * (2 + Math.random() * 5), 0.5 + Math.random() * 2.5, (dz / d) * (2 + Math.random() * 5), 1.2 + Math.random() * 1.6, 2 + Math.random() * 2, 6 + Math.random() * 5, hex, 0.42 + Math.random() * 0.25, -0.4, 1.2);
    }
  }
  sparks(x, y, z, n, hex, speed = 12, size = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.3, sp = speed * (0.4 + Math.random() * 0.8);
      this.glow.emit(x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp, 0.35 + Math.random() * 0.6, size * (0.6 + Math.random()), 0.05, hex, 1, 22, 0.8);
    }
  }
  sparkle(x, y, z, r, n, hex) {
    for (let i = 0; i < n; i++) this.glow.emit(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r, z + (Math.random() - 0.5) * r, (Math.random() - 0.5) * 2, 1 + Math.random() * 3, (Math.random() - 0.5) * 2, 0.6 + Math.random() * 0.9, 0.9 + Math.random() * 0.8, 0, hex, 0.9, 0, 0.5);
  }

  /** Burst of coins (or scrap nuts) that pop out, bounce, then fly to `target`. */
  burst(x, y, z, n, hex, target, onArrive, spread = 7) {
    for (let i = 0; i < n; i++) {
      if (this.coins.length >= this.coinMax) break;
      const a = Math.random() * 6.283, sp = spread * (0.25 + Math.random() * 0.75);
      this.coins.push({ x, y: y + Math.random(), z, vx: Math.cos(a) * sp, vy: 9 + Math.random() * 10, vz: Math.sin(a) * sp, rx: Math.random() * 6, rz: Math.random() * 6, spin: 6 + Math.random() * 10, t: -Math.random() * 0.25, hold: 0.75 + Math.random() * 0.5, hex, target, onArrive, s: hex === 0xffd23f ? 1 : 0.75 });
    }
  }

  floater(pos, text, cls = '') {
    const el = document.createElement('div'); el.className = 'floater ' + cls; el.innerHTML = text; this.layer.appendChild(el);
    this.floaters.push({ el, pos: pos.clone(), t: 0, dur: cls.includes('big') ? 2 : 1.5 });
    if (this.floaters.length > 14) this.floaters.shift().el.remove();
  }

  update(dt, rawDt, time) {
    this.dust.uniforms.uScale.value = this.glow.uniforms.uScale.value = innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.dust.update(dt); this.glow.update(dt);
    // coins
    const cs = this.coins;
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i]; c.t += dt;
      if (c.t < 0) continue;
      if (c.t < c.hold) {
        c.vy -= 34 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.y < 0.3) { c.y = 0.3; c.vy = Math.abs(c.vy) * 0.45; c.vx *= 0.7; c.vz *= 0.7; }
      } else {
        const tg = c.target, k = Math.min(1, (c.t - c.hold) * 3.2), f = 1 - Math.exp(-(4 + k * 26) * dt);
        c.x += (tg.x - c.x) * f; c.y += (tg.y + 2.2 - c.y) * f; c.z += (tg.z - c.z) * f;
        if (Math.abs(tg.x - c.x) + Math.abs(tg.z - c.z) < 1.2 || c.t > c.hold + 1.2) { c.onArrive?.(); cs.splice(i, 1); continue; }
      }
      c.rx += c.spin * dt; c.rz += c.spin * 0.7 * dt;
    }
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i], sc = c.t < 0 ? 0 : c.s;
      this.coinMesh.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.rx, 0, c.rz)), _s.set(sc, sc, sc)));
      this.coinMesh.setColorAt(i, _c.setHex(c.hex));
    }
    this.coinMesh.count = cs.length; this.coinMesh.instanceMatrix.needsUpdate = true; if (this.coinMesh.instanceColor) this.coinMesh.instanceColor.needsUpdate = true;
    for (const o of this.rings) {
      if (!o.m.visible) continue; o.t += dt; const t = o.t / o.dur;
      if (t >= 1) { o.m.visible = false; continue; }
      const e = 1 - (1 - t) ** 3; o.m.scale.setScalar(0.3 + o.r * e); o.m.material.opacity = (1 - t) * 0.85;
    }
    for (const o of this.flashes) {
      if (!o.s.visible) continue; o.t += rawDt; const t = o.t / o.dur;
      if (t >= 1) { o.s.visible = false; continue; }
      o.s.scale.setScalar(o.size * (0.6 + t * 0.8)); o.s.material.opacity = (1 - t) ** 2;
    }
    // shake
    this.trauma = Math.max(0, this.trauma - rawDt * 1.9);
    const sh = this.trauma * this.trauma * 1.5;
    this.shake.set(Math.sin(time * 91) * sh, Math.sin(time * 113 + 1.3) * sh, Math.sin(time * 79 + 2.1) * sh * 0.6);
  }

  /** Project world-space floaters after the camera has moved this frame. */
  updateFloaters(rawDt) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]; f.t += rawDt;
      if (f.t > f.dur) { f.el.remove(); this.floaters.splice(i, 1); continue; }
      _p.copy(f.pos); _p.y += f.t * 2.2; _p.project(this.camera);
      f.el.style.transform = `translate(-50%,-50%) translate(${((_p.x + 1) / 2) * innerWidth}px,${((1 - _p.y) / 2) * innerHeight}px)`;
    }
  }
}
