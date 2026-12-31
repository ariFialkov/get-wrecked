import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './ui/style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initPhysics } from './physics.js';
import { City } from './world/city.js';
import { BLOCK, DISTRICTS, districtAt } from './world/districts.js';
import { TIER_GLOW } from './world/objects.js';
import { Truck, BALL_R } from './truck.js';
import { Debris } from './debris.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui/ui.js';
import { save, persist, fmt, START_BALANCE } from './save.js';
import { settle, stakeFor } from './bet/engine.js';
import { BET_STEPS, STAKE } from './bet/paytables.js';
import { Achievements } from './meta/achievements.js';
import { BALLS, PAINTS, TRAILS, byId } from './meta/shop.js';

const SKY = 0xbfe6ff, FOV = 30, ISO_PITCH = (52 * Math.PI) / 180, ISO_YAW = Math.PI / 4;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const coarse = matchMedia('(pointer: coarse)').matches;

class Game {
  async init() {
    const canvas = document.getElementById('game');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, coarse ? 1.5 : 2)); r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(SKY); scene.fog = new THREE.Fog(SKY, 140, 300);
    const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
    this.camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 1, 900);
    scene.add(new THREE.HemisphereLight(0xdcefff, 0xb9a88c, 0.95));
    const sun = this.sun = new THREE.DirectionalLight(0xfff0d2, 2.0); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -80; sc.right = sc.top = 80; sc.near = 10; sc.far = 260; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
    scene.add(sun, sun.target);

    this.physics = await initPhysics();
    this.city = new City(scene, this.physics, { radius: coarse ? 2 : 3, isUnlocked: (k) => DISTRICTS[k].price === 0 || !!save.areas[k] });
    this.truck = new Truck(scene, this.physics);
    this.debris = new Debris(scene, this.physics, coarse ? 260 : 440, coarse ? 46 : 72);
    this.fx = new FX(scene, this.camera, document.getElementById('fx-layer'));
    this.audio = new Audio(); this.audio.muted = save.muted;
    this.input = new Input(document.getElementById('stick'), document.getElementById('swing-l'), document.getElementById('swing-r'));
    this.ui = new UI(this);
    this.ach = new Achievements(save, (a) => { this.ui.achievement(a); this.audio.achievement(); persist(); });
    this.applyCosmetics();

    this.state = 'menu'; this.paused = false; this.timeScale = 1; this.hitStop = 0; this.time = 0; this.frameNo = 0;
    this.holds = []; this.cine = null; this.combo = []; this.pending = []; this.lastClank = 0; this.distAcc = 0; this.lastDist = 0; this.district = null;
    this.camT = new THREE.Vector3(); this.zoom = 1; this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3(); this._d = new THREE.Vector3();
    this.ap = { axis: 'z', dir: 1, line: BLOCK / 2, next: BLOCK / 2 };
    this.truck.teleport(BLOCK / 2, -6, 0); this.camT.copy(this.truck.pos);
    this.city.update(this.truck.pos.x, this.truck.pos.z, 0, true);

    if (coarse) { document.body.classList.add('touch'); document.querySelector('.tap-word').textContent = 'TAP'; }
    this.ui.setMode('menu');
    const zone = document.getElementById('touch-zone');
    zone.addEventListener('pointerdown', () => { if (this.state === 'menu') this.start(); else this.skipCine(); });
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { if (this.ui.panel) this.ui.close(); return; }
      if (this.ui.panel) return;
      if (this.state === 'menu' && ['Enter', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) this.start(); else if (e.code === 'Space') this.skipCine();
    });
    addEventListener('resize', () => { r.setSize(innerWidth, innerHeight); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });
    document.addEventListener('visibilitychange', () => { const c = this.audio.ctx; if (c) document.hidden ? c.suspend() : c.resume(); this.last = performance.now(); });
    document.getElementById('loading').classList.add('out');
    this.last = performance.now();
    r.setAnimationLoop((t) => this.frame(t));
  }

  applyCosmetics() {
    this.truck.setBall(byId(BALLS, save.equip.ball)); this.truck.setPaint(byId(PAINTS, save.equip.paint).color); this.trail = byId(TRAILS, save.equip.trail);
  }

  // ------------------------------------------------------------ state changes
  start() {
    if (this.state !== 'menu' || this.ui.panel) return;
    this.audio.init(); this.audio.start();
    this.state = 'play'; this.ui.setMode('play'); this.district = null;
    this.ui.hint(coarse ? 'Drag to drive · hold ⟲ ⟳ to swing the ball' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive · hold <kbd>Q</kbd> / <kbd>E</kbd> to swing the ball');
  }

  toMenu() {
    if (this.cine) this.endCine();
    this.state = 'menu'; this.ui.setMode('menu'); this.ui.target(null); persist();
    const p = this.truck.pos, lx = (Math.round(p.x / BLOCK - 0.5) + 0.5) * BLOCK;
    this.truck.teleport(lx, p.z, 0);
    this.ap = { axis: 'z', dir: 1, line: lx, next: (Math.floor(p.z / BLOCK - 0.5) + 1.5) * BLOCK };
  }

  refill() { save.balance += START_BALANCE; persist(); this.audio.buy(); this.ui.toast(`<span class="emo">🪙</span><div><small>DEMO CREDITS</small><b>+${fmt(START_BALANCE)} added</b></div>`); }

  autopilot(out) {
    const ap = this.ap, p = this.truck.pos, along = ap.axis === 'z' ? p.z : p.x;
    if ((ap.next - along) * ap.dir < 1.2) {
      const k = Math.random();
      if (k < 0.5) ap.next += ap.dir * BLOCK;
      else { const old = ap.line; ap.line = ap.next; ap.axis = ap.axis === 'z' ? 'x' : 'z'; ap.dir = k < 0.75 ? 1 : -1; ap.next = old + ap.dir * BLOCK; }
    }
    const a2 = ap.axis === 'z' ? p.z : p.x;
    const tx = ap.axis === 'z' ? ap.line : a2 + ap.dir * 9, tz = ap.axis === 'z' ? a2 + ap.dir * 9 : ap.line;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    out.x = (dx / d) * 0.5; out.z = (dz / d) * 0.5; out.swing = 0;
  }

  // ------------------------------------------------------------ wrecking = betting
  onBallHit(o) {
    const t = this.truck, v = t.ballPrevVel, speed = v.length(), now = performance.now();
    const clank = () => { if (speed > 2.5 && now - this.lastClank > 160) { this.lastClank = now; this.audio.clank(); this.fx.sparks(t.ballPos.x, t.ballPos.y, t.ballPos.z, 6, 0xfff2b0, 7, 0.35); this.fx.addShake(0.08); } };
    if (!o.alive) return;
    if (this.state !== 'play' || speed < (o.kind === 'prop' ? 3 : 7.5)) return clank();
    if (o.locked) { clank(); this.ui.warn('lock', `<span class="emo">🔒</span><div><b>${DISTRICTS[o.district].name} is locked</b>Unlock it in the Scrap Shop</div>`); return; }
    const bet = BET_STEPS[save.bet], stake = stakeFor(bet, o.stakeMult);
    if (save.balance < stake) {
      clank();
      if (save.balance < stakeFor(BET_STEPS[0], STAKE.propS) || save.balance < stakeFor(bet, STAKE.propS)) { if (this.ui.warn('broke', `<span class="emo">🪙</span><div><b>Out of demo credits</b></div><button class="btn yellow" data-act="refill">Refill</button>`, 7000)) this.audio.deny(); }
      else if (this.ui.warn('short', `<span class="emo">🪙</span><div><b>Not enough credits</b>${o.name} costs ${fmt(stake)}</div>`)) this.audio.deny();
      return;
    }

    // ---- the bet: result is fixed here, everything after is presentation
    const { mult, payout } = settle(bet, o.stakeMult, o.tier);
    save.balance += payout - stake;
    const s = save.stats; s.wrecks++; s.wagered += stake; s.won += payout; s.best = Math.max(s.best, payout); s.bestMult = Math.max(s.bestMult, mult);
    save.scrap += o.scrap; persist();

    const prop = o.kind === 'prop', bp = t.ballPos, big = !this.cine && !prop && (payout >= bet * 12 || mult >= 10);
    const glow = TIER_GLOW[o.tier], topY = Math.min(o.top, 10) + 1.5;
    this.city.wreck(o);
    if (prop) {
      this.debris.prop(o, v.x, v.z); this.fx.dustBurst(o.x, 0.6, o.z, 0.8, 7, 0xefe7da, 4); this.fx.sparks(bp.x, bp.y, bp.z, 5, 0xfff2b0, 8, 0.35);
      this.audio.smash(); this.fx.addShake(0.14); t.restoreBallMomentum(0.95);
    } else {
      const size = o.size === 'S' ? 0.25 : o.size === 'M' ? 0.5 : o.size === 'L' ? 0.8 : 1;
      this.debris.building(o, bp.x, bp.y, bp.z, v.x, v.z, big ? 24 : payout > 0 ? 15 : 11);
      this.fx.collapse(o, 0xe6dfd2); this.fx.dustBurst(bp.x, bp.y, bp.z, 2, 14, 0xf3ede2, 9);
      this.fx.ring(o.x, 0.4, o.z, Math.max(o.hx, o.hz) * 3.2, payout > 0 ? 0xffe27a : 0xffffff, 0.6); this.fx.flash(bp.x, bp.y + 1, bp.z, 16 + size * 14, payout > 0 ? 0xfff0b0 : 0xffffff, 0.22);
      this.fx.sparks(bp.x, bp.y, bp.z, 16, 0xfff2b0, 14, 0.5);
      this.audio.thud(size); this.audio.crumble(size); this.fx.addShake(0.35 + size * 0.45); this.hitStop = big ? 0.11 : 0.055; t.restoreBallMomentum(0.6);
    }
    this.fx.burst(o.x, 1.2, o.z, Math.min(o.scrap, 7), 0xaebbd2, t.pos, () => this.audio.scrap(), 5);
    this.ui.setScrap(true);
    this._a.set(o.x, topY, o.z);
    if (payout > 0) {
      const coins = clamp(Math.round(2 + Math.log2(1 + mult) * 4 + o.stakeMult * 1.5), 3, big ? 60 : 36);
      this.fx.burst(o.x, Math.min(o.hy, 4), o.z, coins, 0xffd23f, t.pos, () => this.audio.coin());
      this.fx.sparks(o.x, Math.min(o.hy, 4), o.z, 10 + coins, 0xffe27a, 13, 0.6);
      if (!big) {
        this.fx.floater(this._a, `<span>+${fmt(payout)}<small>${mult}×</small></span>`, 'win' + (mult >= 5 ? ' mid' : ''));
        this.audio.win(mult >= 5 ? 1 : 0); this.ui.winPill(payout, mult); this.holds.push({ amount: payout, t: 0.9 });
      } else this.startCine(o, payout, mult, glow);
    } else {
      this.fx.floater(this._a, `<span>−${fmt(stake)}</span>`, 'lose'); if (!prop) this.audio.lose();
    }
    this.ach.event('wreck', { type: o.type, kind: o.kind, tier: o.tier, district: o.district, size: o.size, mult, payout });
    this.combo.push(now); while (this.combo[0] < now - 3000) this.combo.shift();
    if (this.combo.length >= 3) { this.ach.event('combo', { count: this.combo.length }); this._a.set(t.pos.x, 5, t.pos.z); if (this.combo.length % 2 === 1) this.fx.floater(this._a, `<span>COMBO ×${this.combo.length}</span>`, 'combo'); }
  }

  startCine(o, payout, mult, glow) {
    const bet = BET_STEPS[save.bet];
    const dur = 3.6 + Math.min(3.2, Math.log10(Math.max(1, payout / bet)) * 1.6), hold = { amount: payout, t: 1e9 };
    this.holds.push(hold);
    this.cine = { x: o.x, z: o.z, h: o.top, r: 24 + o.top * 0.45 + Math.max(o.hx, o.hz), t: 0, dur, payout, mult, hold, done: false, tick: 0, spawn: 0, glow };
    this.ui.bigStart(mult >= 100 ? 'JACKPOT!' : mult >= 25 ? 'MEGA WRECK!' : 'BIG WRECK!', mult);
    this.audio.bigWinStart(); this.fx.addShake(0.5); document.body.classList.add('cine'); this.ui.target(null);
  }

  skipCine() { const c = this.cine; if (c && c.t > 0.7 && c.t < c.dur - 0.9) c.t = c.dur - 0.9; }

  endCine() { const c = this.cine; if (!c) return; c.hold.amount = 0; c.hold.t = 0; this.ui.bigEnd(); document.body.classList.remove('cine'); this.cine = null; this.timeScale = 1; }

  updateCine(rawDt) {
    const c = this.cine; c.t += rawDt;
    c.k = smooth(0, 0.8, c.t) * (1 - smooth(c.dur - 0.8, c.dur, c.t));
    this.timeScale = lerp(0.2, 1, smooth(1.1, 2, c.t));
    const p = clamp((c.t - 0.35) / (c.dur - 1.6), 0, 1), e = 1 - (1 - p) ** 2.4, shown = p >= 1 ? c.payout : Math.round(c.payout * e);
    this.ui.bigUpdate(shown, p); c.hold.amount = c.payout - shown;
    if (p < 1) { c.tick -= rawDt; if (c.tick <= 0) { c.tick = 0.055; this.audio.countTick(p); } }
    else if (!c.done) { c.done = true; this.ui.bigDone(); this.audio.bigWinEnd(); this.fx.addShake(0.4); this.fx.burst(c.x, 3, c.z, 30, 0xffd23f, this.truck.pos, () => this.audio.coin(), 11); }
    c.spawn -= rawDt;
    if (c.spawn <= 0 && c.t < c.dur - 1) { c.spawn = 0.09; this.fx.sparkle(c.x, 2 + Math.random() * c.h * 0.7, c.z, 10, 5, c.glow); this.fx.sparkle(c.x, 3, c.z, 12, 3, 0xffe27a); if (Math.random() < 0.5) this.fx.burst(c.x, 2, c.z, 2, 0xffd23f, this.truck.pos, null, 9); }
    if (c.t >= c.dur) this.endCine();
  }

  // ------------------------------------------------------------ frame
  frame(now) {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000)); this.last = now;
    const { truck: t, input, fx } = this; input.poll(); this.frameNo++;
    if (input.padStart) { if (this.state === 'menu') this.start(); else this.skipCine(); }
    if (this.paused) { this.renderer.render(this.scene, this.camera); return; }
    if (this.cine) this.updateCine(rawDt);
    let dt = rawDt * this.timeScale;
    if (this.hitStop > 0) { this.hitStop -= rawDt; dt *= 0.04; }
    this.time += dt;

    const inp = this._inp || (this._inp = { x: 0, z: 0, swing: 0 });
    if (this.state === 'menu') this.autopilot(inp);
    else if (this.cine) { inp.x = inp.z = inp.swing = 0; }
    else if (input.roadAligned) { inp.x = input.x; inp.z = -input.y; inp.swing = input.swing; } // W = up-right road, D = down-right road
    else { inp.x = (input.x - input.y) * Math.SQRT1_2; inp.z = (-input.x - input.y) * Math.SQRT1_2; inp.swing = input.swing; }

    // physics (variable step, sub-stepped on slow frames)
    const w = this.physics.world, n = Math.max(1, Math.ceil(dt / (1 / 55))), h = dt / n;
    for (let i = 0; i < n && h > 1e-5; i++) {
      w.timestep = h; t.preStep(h, inp); w.step(this.physics.events); t.postStep(h);
      this.physics.events.drainCollisionEvents((a, b, started) => { if (!started) return; const other = a === t.ballCollider.handle ? b : b === t.ballCollider.handle ? a : -1; if (other >= 0) { const o = this.city.objectFor(other); if (o) this.pending.push(o); } });
      if (this.pending.length) { for (const o of this.pending) this.onBallHit(o); this.pending.length = 0; }
    }
    this.physics.recenter(t.pos.x, t.pos.z);
    this.city.update(t.pos.x, t.pos.z, dt); this.debris.update(dt);

    // ambient particles
    const bs = t.ballVel.length(), sp = Math.abs(t.speed);
    if ((t.slip > 3.5 || (Math.abs(t.accelFeel) > 20 && sp > 1 && sp < 9)) && this.frameNo % 2 === 0) {
      const bx = t.pos.x - Math.sin(t.heading) * 2, bz = t.pos.z - Math.cos(t.heading) * 2;
      fx.dust.emit(bx + (Math.random() - 0.5) * 2, 0.3, bz + (Math.random() - 0.5) * 2, 0, 1, 0, 0.6 + Math.random() * 0.4, 0.8, 2.6, 0xe9e2d6, 0.4, -0.5, 1);
    }
    if (t.ballPos.y < BALL_R + 0.25 && bs > 6 && this.frameNo % 3 === 0) fx.dust.emit(t.ballPos.x, 0.25, t.ballPos.z, (Math.random() - 0.5) * 2, 1.2, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.4, 0.7, 2.2, 0xe9e2d6, 0.35, -0.5, 1);
    if (this.trail.colors && bs > 7 && dt > 0) {
      const sys = this.trail.add ? fx.glow : fx.dust, cols = this.trail.colors, b = t.ballPos;
      for (let i = 0; i < 2; i++) sys.emit(b.x + (Math.random() - 0.5) * 1.4, b.y + (Math.random() - 0.5) * 1.4, b.z + (Math.random() - 0.5) * 1.4, 0, this.trail.add ? 0.6 : 1, 0, 0.45 + Math.random() * 0.35, this.trail.add ? 1.5 : 1.2, this.trail.add ? 0 : 2.6, cols[(Math.random() * cols.length) | 0], this.trail.add ? 0.9 : 0.4, 0, 1);
    }
    if (t.bump > 5) { fx.addShake(0.15); this.audio.clank(); }

    // meta: distance, district, HUD target
    if (this.state === 'play') {
      const d = t.distance - this.lastDist; this.lastDist = t.distance; this.distAcc += d;
      if (this.distAcc > 25) { save.stats.distance += this.distAcc; this.ach.event('distance', { meters: this.distAcc }); this.distAcc = 0; persist(); }
      if (this.frameNo % 12 === 0) {
        const dk = districtAt(t.pos.x, t.pos.z);
        if (dk !== this.district) {
          this.district = dk; const D = DISTRICTS[dk], locked = D.price > 0 && !save.areas[dk];
          this.ui.banner(D.name, locked ? `🔒 Locked — ${D.price} Scrap in the shop` : D.tagline);
          if (!save.visited[dk]) { save.visited[dk] = 1; persist(); }
          this.ach.event('visit', { count: Object.keys(save.visited).length });
        }
      }
      if (this.frameNo % 5 === 0) this.ui.target(this.cine ? null : this.city.nearest(t.ballPos.x, t.ballPos.z, 5.5));
    } else this.lastDist = t.distance;

    for (let i = this.holds.length - 1; i >= 0; i--) { const hd = this.holds[i]; hd.t -= rawDt; if (hd.t <= 0) this.holds.splice(i, 1); }
    let held = 0; for (const hd of this.holds) held += hd.amount;
    this.ui.tickBalance(save.balance - held, rawDt);

    t.render(dt, this.time); fx.update(dt, rawDt, now / 1000);
    this.updateCamera(rawDt);
    fx.updateFloaters(rawDt);
    this.audio.loops(t.speed, bs, this.state === 'play');
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(rawDt) {
    const t = this.truck, cam = this.camera, aspect = innerWidth / innerHeight, tanH = Math.tan((FOV * Math.PI) / 360);
    const extent = Math.max(50, 46 / aspect) * (this.state === 'menu' ? 0.84 : 1);
    this.zoom = lerp(this.zoom, 1 + Math.min(Math.abs(t.speed), 17) / 17 * 0.07 + Math.min(t.ballVel.length(), 26) / 26 * 0.06, 1 - Math.exp(-2 * rawDt));
    const dist = (extent / (2 * tanH)) * this.zoom;
    const goal = this._b.copy(t.pos).addScaledVector(t.vel, 0.45); goal.x += (t.ballPos.x - t.pos.x) * 0.22; goal.z += (t.ballPos.z - t.pos.z) * 0.22; goal.y = 1;
    this.camT.lerp(goal, 1 - Math.exp(-4.5 * rawDt));
    const cp = Math.cos(ISO_PITCH), pos = this._c.set(this.camT.x + Math.sin(ISO_YAW) * cp * dist, Math.sin(ISO_PITCH) * dist, this.camT.z + Math.cos(ISO_YAW) * cp * dist);
    const look = this._d.copy(this.camT);
    let k = 0, fov = FOV;
    if (this.cine) {
      const c = this.cine, a = ISO_YAW + 0.5 + c.t * 0.32; k = c.k;
      this._a.set(c.x + Math.sin(a) * c.r, 20 + c.h * 0.7, c.z + Math.cos(a) * c.r); pos.lerp(this._a, k);
      this._a.set(c.x, Math.min(c.h * 0.25, 5), c.z); look.lerp(this._a, k); fov = lerp(FOV, 46, k);
      this._a.set(c.x, 1.2, c.z);
    }
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.position.copy(pos).add(this.fx.shake); cam.lookAt(look);
    const camDist = pos.distanceTo(look); this.scene.fog.near = camDist + lerp(45, 30, k); this.scene.fog.far = camDist + lerp(190, 150, k);
    this.city.uniforms.uFocus.value.set(t.pos.x, 1.2, t.pos.z); if (k > 0) this.city.uniforms.uFocus.value.lerp(this._a, k); this.city.uniforms.uSee.value = lerp(9, 17, k);
    const sx = Math.round(this.camT.x / 2) * 2, sz = Math.round(this.camT.z / 2) * 2;
    this.sun.position.set(sx - 45, 80, sz + 28); this.sun.target.position.set(sx, 0, sz);
  }
}

const game = new Game();
game.init().catch((err) => { console.error(err); document.querySelector('#loading .bar').outerHTML = `<p style="font:800 16px system-ui;color:#fff;max-width:300px;text-align:center">Couldn't start the game: ${err.message}. WebGL and WebAssembly are required.</p>`; });
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) window.__game = game;
