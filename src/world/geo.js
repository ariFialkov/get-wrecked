// Tiny immediate-mode geometry builder. Everything in a city block is written
// into one flat-shaded, vertex-coloured buffer (one draw call per block), and
// each wreckable object remembers its vertex range so it can be erased on wreck.
import * as THREE from 'three';

const colorCache = new Map();
const tmpColor = new THREE.Color();
export function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    tmpColor.setHex(hex);
    c = [tmpColor.r, tmpColor.g, tmpColor.b];
    colorCache.set(hex, c);
  }
  return c;
}

export function hsl(h, s, l) {
  return tmpColor.setHSL(((h % 360) + 360) % 360 / 360, s, l).getHex();
}

export function shade(hex, f) {
  tmpColor.setHex(hex);
  if (f < 0) tmpColor.multiplyScalar(1 + f); else tmpColor.lerp(new THREE.Color(0xffffff), f);
  return tmpColor.getHex();
}

export function mix(a, b, t) {
  return tmpColor.setHex(a).lerp(new THREE.Color(b), t).getHex();
}

export class Geo {
  constructor() {
    this.pos = []; this.nor = []; this.col = [];
    this.ox = 0; this.oy = 0; this.oz = 0; this.cs = 1; this.sn = 0;
  }
  get count() { return this.pos.length / 3; }

  /** Set the local frame every following primitive is emitted in. */
  origin(x, y, z, rot = 0) {
    this.ox = x; this.oy = y; this.oz = z; this.cs = Math.cos(rot); this.sn = Math.sin(rot);
    return this;
  }

  _tri(a, b, c, col) {
    const { cs, sn, ox, oy, oz, pos, nor } = this;
    const ax = ox + a[0] * cs + a[2] * sn, ay = oy + a[1], az = oz - a[0] * sn + a[2] * cs;
    const bx = ox + b[0] * cs + b[2] * sn, by = oy + b[1], bz = oz - b[0] * sn + b[2] * cs;
    const cx = ox + c[0] * cs + c[2] * sn, cy = oy + c[1], cz = oz - c[0] * sn + c[2] * cs;
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    const k = rgb(col);
    this.col.push(k[0], k[1], k[2], k[0], k[1], k[2], k[0], k[1], k[2]);
  }

  tri(a, b, c, col) { this._tri(a, b, c, col); return this; }
  /** Quad with counter-clockwise corners (seen from the front). */
  quad(a, b, c, d, col) { this._tri(a, b, c, col); this._tri(a, c, d, col); return this; }

  /** Axis-aligned box (in the local frame), centred at cx,cy,cz. Optional local yaw. */
  box(cx, cy, cz, sx, sy, sz, col, yaw = 0, topCol = col) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const v = [p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, hy, -hz), p(-hx, hy, -hz), p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz)];
    this.quad(v[4], v[5], v[6], v[7], col); // +z
    this.quad(v[1], v[0], v[3], v[2], col); // -z
    this.quad(v[5], v[1], v[2], v[6], col); // +x
    this.quad(v[0], v[4], v[7], v[3], col); // -x
    this.quad(v[7], v[6], v[2], v[3], topCol); // top
    return this;
  }

  /** Box sitting on y0. */
  slab(cx, y0, cz, sx, sy, sz, col, yaw = 0, topCol = col) {
    return this.box(cx, y0 + sy / 2, cz, sx, sy, sz, col, yaw, topCol);
  }

  /** n-gon frustum standing on y0 (cylinder / cone / tapered column). */
  prism(cx, y0, cz, r, h, n, col, rTop = r, topCol = col, twist = 0) {
    const y1 = y0 + h;
    for (let i = 0; i < n; i++) {
      const a0 = twist + (i / n) * Math.PI * 2, a1 = twist + ((i + 1) / n) * Math.PI * 2;
      const b0 = [cx + Math.sin(a0) * r, y0, cz + Math.cos(a0) * r], b1 = [cx + Math.sin(a1) * r, y0, cz + Math.cos(a1) * r];
      if (rTop > 0.001) {
        const t0 = [cx + Math.sin(a0) * rTop, y1, cz + Math.cos(a0) * rTop], t1 = [cx + Math.sin(a1) * rTop, y1, cz + Math.cos(a1) * rTop];
        this.quad(b0, b1, t1, t0, col);
        this._tri([cx, y1, cz], t0, t1, topCol);
      } else {
        this._tri(b0, b1, [cx, y1, cz], col);
      }
    }
    return this;
  }

  /** Low-poly blob (two stacked frustums) — tree crowns, bushes, domes. */
  blob(cx, cy, cz, r, col, squash = 1, n = 7) {
    const h = r * squash;
    this.prism(cx, cy - h, cz, r * 0.55, h * 0.9, n, shade(col, -0.12), r, col, 0.3);
    this.prism(cx, cy - h * 0.1, cz, r, h * 0.7, n, col, r * 0.62, shade(col, 0.08), 0.3);
    this.prism(cx, cy + h * 0.6, cz, r * 0.62, h * 0.4, n, shade(col, 0.08), r * 0.15, shade(col, 0.14), 0.3);
    return this;
  }

  /** Gable roof: triangular prism on y0, ridge running along local z. */
  gable(cx, y0, cz, sx, h, sz, col, endCol = col) {
    const hx = sx / 2, hz = sz / 2, y1 = y0 + h;
    const a = [cx - hx, y0, cz - hz], b = [cx + hx, y0, cz - hz], c = [cx + hx, y0, cz + hz], d = [cx - hx, y0, cz + hz];
    const r0 = [cx, y1, cz - hz], r1 = [cx, y1, cz + hz];
    this.quad(d, r1, r0, a, col); // -x slope
    this.quad(b, r0, r1, c, col); // +x slope
    this._tri(d, c, r1, endCol);
    this._tri(b, a, r0, endCol);
    return this;
  }

  /** Hip roof / pyramid with optional flat top. */
  hip(cx, y0, cz, sx, h, sz, col, top = 0) {
    const hx = sx / 2, hz = sz / 2, y1 = y0 + h, tx = hx * top, tz = hz * top;
    const b = [[cx - hx, y0, cz + hz], [cx + hx, y0, cz + hz], [cx + hx, y0, cz - hz], [cx - hx, y0, cz - hz]];
    const t = [[cx - tx, y1, cz + tz], [cx + tx, y1, cz + tz], [cx + tx, y1, cz - tz], [cx - tx, y1, cz - tz]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (top > 0) this.quad(b[i], b[j], t[j], t[i], i % 2 ? shade(col, -0.06) : col);
      else this._tri(b[i], b[j], [cx, y1, cz], i % 2 ? shade(col, -0.06) : col);
    }
    if (top > 0) this.quad(t[0], t[1], t[2], t[3], col);
    return this;
  }

  /** Flat ground rectangle at height y. */
  floor(cx, y, cz, sx, sz, col) {
    const hx = sx / 2, hz = sz / 2;
    return this.quad([cx - hx, y, cz + hz], [cx + hx, y, cz + hz], [cx + hx, y, cz - hz], [cx - hx, y, cz - hz], col);
  }

  /** Flat panel on a wall. face: 0:+z 1:+x 2:-z 3:-x; (u along wall, y up), pushed `out` from centre. */
  panel(face, u, y, w, h, out, col) {
    const hw = w / 2, hh = h / 2;
    let a, b, c, d;
    if (face === 0) { a = [u - hw, y - hh, out]; b = [u + hw, y - hh, out]; c = [u + hw, y + hh, out]; d = [u - hw, y + hh, out]; }
    else if (face === 1) { a = [out, y - hh, u + hw]; b = [out, y - hh, u - hw]; c = [out, y + hh, u - hw]; d = [out, y + hh, u + hw]; }
    else if (face === 2) { a = [u + hw, y - hh, -out]; b = [u - hw, y - hh, -out]; c = [u - hw, y + hh, -out]; d = [u + hw, y + hh, -out]; }
    else { a = [-out, y - hh, u - hw]; b = [-out, y - hh, u + hw]; c = [-out, y + hh, u + hw]; d = [-out, y + hh, u - hw]; }
    return this.quad(a, b, c, d, col);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    return g;
  }
}
