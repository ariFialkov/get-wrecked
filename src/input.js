// Keyboard + touch (virtual stick & swing buttons) + gamepad, merged into one state.
export class Input {
  constructor(stickEl, swingL, swingR) {
    this.keys = new Set(); this.stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 }; this.touchSwing = 0;
    this.x = 0; this.y = 0; this.swing = 0; this.touch = false; this.padStart = false; this.onAny = null;
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    const base = stickEl, knob = stickEl.firstElementChild, R = 56;
    const zone = document.getElementById('touch-zone');
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || this.stick.id !== null) return;
      this.touch = true; this.stick.id = e.pointerId; this.stick.ox = e.clientX; this.stick.oy = e.clientY;
      zone.setPointerCapture(e.pointerId);
      base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('on'); knob.style.transform = '';
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stick.id) return;
      let dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      this.stick.x = dx / R; this.stick.y = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
    });
    const end = (e) => { if (e.pointerId !== this.stick.id) return; this.stick.id = null; this.stick.x = this.stick.y = 0; base.classList.remove('on'); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    const hold = (el, v) => {
      const ids = new Set();
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); ids.add(e.pointerId); el.setPointerCapture(e.pointerId); this.touchSwing = v; el.classList.add('on'); });
      const up = (e) => { ids.delete(e.pointerId); if (!ids.size) { if (this.touchSwing === v) this.touchSwing = 0; el.classList.remove('on'); } };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    hold(swingL, 1); hold(swingR, -1);
  }

  down(...codes) { return codes.some((c) => this.keys.has(c)); }

  poll() {
    let x = (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0);
    let y = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0);
    let swing = (this.down('KeyQ', 'KeyJ') ? 1 : 0) - (this.down('KeyE', 'KeyL') ? 1 : 0);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    this.roadAligned = true; // keyboard keys follow the (diagonal) roads; sticks stay screen-relative
    if (this.stick.id !== null) { x = this.stick.x; y = this.stick.y; this.roadAligned = false; }
    if (this.touchSwing) swing = this.touchSwing;
    this.padStart = false;
    for (const p of navigator.getGamepads?.() || []) {
      if (!p || !p.connected) continue;
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
      const gx = dz(p.axes[0] || 0), gy = -dz(p.axes[1] || 0);
      if (gx || gy) { x = gx; y = gy; this.roadAligned = false; }
      const rs = dz(p.axes[2] || 0), b = p.buttons;
      const s = -rs + ((b[4]?.pressed ? 1 : 0) - (b[5]?.pressed ? 1 : 0)) + ((b[6]?.value || 0) - (b[7]?.value || 0));
      if (Math.abs(s) > 0.05) swing = Math.max(-1, Math.min(1, s));
      if (b[0]?.pressed || b[9]?.pressed) this.padStart = true;
    }
    this.x = x; this.y = y; this.swing = swing;
    return this;
  }
}
