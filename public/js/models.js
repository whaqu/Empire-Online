// 절차적 모델링 (외부 에셋 없음).
import { blockGeos } from './blocks.js';
// 팀 색: (k,0,k) 꼴 색은 인스턴스의 팀 색 × k 로 바뀐다 (TEAM = 밝기 1).
// part: 0 고정, 1/2 다리, 3/4 팔, 6 잎 흔들림, 7 깃발, 8 발광, 9 창문(밤에 불빛)
export const TEAM = [1, 0, 1];

export function hex(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

let SEED = 1;
const rnd = () => { SEED = (SEED * 16807) % 2147483647; return SEED / 2147483647; };

export class B {
  constructor() { this.v = []; this.part = 0; }
  P(p) { this.part = p; return this; }
  vert(p, n, c) {
    if (this.upN) { const k = this.upN; n = [n[0] * (1 - k), n[1] * (1 - k) + k, n[2] * (1 - k)]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], this.part); }
  tri(a, b, c, col, center, smooth) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (center) {
      const m = [(a[0] + b[0] + c[0]) / 3 - center[0], (a[1] + b[1] + c[1]) / 3 - center[1], (a[2] + b[2] + c[2]) / 3 - center[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { [b, c] = [c, b]; n = [-n[0], -n[1], -n[2]]; }
    }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / l, n[1] / l, n[2] / l];
    const cf = typeof col === 'function' ? col : () => col;
    for (const p of [a, b, c]) {
      let nn = n;
      if (smooth) {
        const d = [p[0] - smooth[0], (p[1] - smooth[1]) / (smooth[3] || 1), p[2] - smooth[2]];
        const L = Math.hypot(...d) || 1;
        nn = [d[0] / L * 0.75 + n[0] * 0.25, d[1] / L * 0.75 + n[1] * 0.25, d[2] / L * 0.75 + n[2] * 0.25];
      }
      this.vert(p, nn, cf(p));
    }
  }
  quad(a, b, c, d, col, center) { this.tri(a, b, c, col, center); this.tri(a, c, d, col, center); return this; }
  // 회전 가능한 상자. col: 색 또는 [윗면, 옆면]. tilt: x축 기울기
  box(cx, cy, cz, sx, sy, sz, col, rot = 0, tilt = 0) {
    const hx = sx / 2, hz = sz / 2;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const P = (x, y, z) => { const y2 = y * ct - z * st, z2 = y * st + z * ct; return [cx + x * cs + z2 * sn, cy + y2, cz - x * sn + z2 * cs]; };
    const p = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
    const c = P(0, sy / 2, 0);
    const two = Array.isArray(col) && Array.isArray(col[0]);
    const top = two ? col[0] : col, side = two ? col[1] : col;
    this.quad(p[4], p[5], p[6], p[7], top, c);
    this.quad(p[0], p[1], p[2], p[3], side, c);
    this.quad(p[0], p[1], p[5], p[4], side, c);
    this.quad(p[1], p[2], p[6], p[5], side, c);
    this.quad(p[2], p[3], p[7], p[6], side, c);
    this.quad(p[3], p[0], p[4], p[7], side, c);
    return this;
  }
  cyl(cx, cy, cz, r, h, col, seg = 10, r2 = r, cap = true) {
    const c = [cx, cy + h / 2, cz];
    const sm = seg >= 8 ? [cx, cy + h / 2, cz, 1e6] : null;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
      const q0 = [cx + Math.cos(a0) * r2, cy + h, cz + Math.sin(a0) * r2], q1 = [cx + Math.cos(a1) * r2, cy + h, cz + Math.sin(a1) * r2];
      this.tri(p0, p1, q1, col, c, sm);
      this.tri(p0, q1, q0, col, c, sm);
      if (cap && r2 > 0) this.tri([cx, cy + h, cz], q0, q1, col, c);
      if (cap) this.tri([cx, cy, cz], p0, p1, col, c);
    }
    return this;
  }
  // 눕힌 원기둥 (통나무·대포). 축은 rot 방향의 x
  hcyl(cx, cy, cz, r, len, col, rot = 0, seg = 8) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const P = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const y0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, y1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
      const A = P(-len / 2, y0, z0), Bq = P(len / 2, y0, z0), Cq = P(len / 2, y1, z1), D = P(-len / 2, y1, z1);
      const mid = P(0, (y0 + y1) / 2 * 0.0, 0);
      this.quad(A, Bq, Cq, D, col, mid);
      this.tri(P(-len / 2, 0, 0), A, D, col, P(0, 0, 0));
      this.tri(P(len / 2, 0, 0), Bq, Cq, col, P(0, 0, 0));
    }
    return this;
  }
  cone(cx, cy, cz, r, h, col, seg = 8, smooth = false) {
    const c = [cx, cy + h / 3, cz], top = [cx, cy + h, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
      this.tri(p0, p1, top, col, c, smooth ? [cx, cy, cz, 1] : null);
      this.tri([cx, cy, cz], p0, p1, col, c);
    }
    return this;
  }
  // 분할 정이십면체 구
  sphere(cx, cy, cz, r, col, { sy = 1, sub = 1, jit = 0, smooth = true, seed = 1, cut = -2 } = {}) {
    SEED = Math.max(1, Math.floor(seed * 7919) % 2147483646);
    const t = (1 + Math.sqrt(5)) / 2;
    const vs = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
    let fs = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let s = 0; s < sub; s++) {
      const mid = new Map();
      const m = (a, b) => {
        const k = a < b ? a + '_' + b : b + '_' + a;
        if (mid.has(k)) return mid.get(k);
        const v = [(vs[a][0] + vs[b][0]) / 2, (vs[a][1] + vs[b][1]) / 2, (vs[a][2] + vs[b][2]) / 2];
        const l = Math.hypot(...v); vs.push(v.map((x) => x / l)); mid.set(k, vs.length - 1); return vs.length - 1;
      };
      const nf = [];
      for (const [a, b, c] of fs) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      fs = nf;
    }
    const P = vs.map((v) => { const k = r * (1 + (rnd() - 0.5) * jit * 2); return [cx + v[0] * k, cy + Math.max(cut, v[1]) * k * sy, cz + v[2] * k]; });
    for (const [a, b, c] of fs) this.tri(P[a], P[b], P[c], col, [cx, cy, cz], smooth ? [cx, cy, cz, sy] : null);
    return this;
  }
  disk(r, col, seg = 16, y = 0.02) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([0, y, 0], [Math.cos(a1) * r, y, Math.sin(a1) * r], [Math.cos(a0) * r, y, Math.sin(a0) * r], col, [0, -1, 0]);
    }
    return this;
  }
  ring(size, w, h, col, y = 0) {
    const s = size / 2;
    this.box(0, y, -s + w / 2, size, h, w, col);
    this.box(0, y, s - w / 2, size, h, w, col);
    this.box(-s + w / 2, y, 0, w, h, size - 2 * w, col);
    this.box(s - w / 2, y, 0, w, h, size - 2 * w, col);
    return this;
  }
  // 겹지붕: 줄마다 턱이 있는 기와/널판. x 방향 용마루 (rot 으로 돌림)
  shingles(cx, cy, cz, sx, h, sz, col, rows = 6, rot = 0, over = 0.18) {
    const hx = sx / 2 + over, hz = sz / 2 + over;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const P = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const ctr = P(0, -h, 0);
    const lip = 0.04;
    const drop = (h / (sz / 2)) * over; // 처마가 벽 밖으로 내려감
    for (const side of [-1, 1]) {
      for (let i = 0; i < rows; i++) {
        const t0 = i / rows, t1 = (i + 1) / rows;
        const z0 = side * hz * (1 - t0), z1 = side * hz * (1 - t1);
        const y0 = -drop + (h + drop) * t0, y1 = -drop + (h + drop) * t1;
        const k = 0.88 + ((i * 7) % 3) * 0.07;
        const c = shade(col, k);
        this.quad(P(-hx, y0 - lip, z0), P(hx, y0 - lip, z0), P(hx, y1, z1), P(-hx, y1, z1), c, ctr);
        this.quad(P(-hx, y0 - lip, z0 + side * 0.001), P(hx, y0 - lip, z0 + side * 0.001), P(hx, y0 + 0.005, z0), P(-hx, y0 + 0.005, z0), shade(col, 0.62), ctr);
      }
      // 박공 쪽 판 두께
      for (const x of [-hx, hx]) this.quad(P(x, -drop - lip, side * hz), P(x, h, 0), P(x, h - 0.06, 0), P(x, -drop - lip - 0.06, side * hz), shade(col, 0.6), P(0, h * 0.3, 0));
    }
    this.box(cx, cy + h - 0.05, cz, sx + over * 2 + 0.04, 0.1, 0.14, shade(col, 0.7), rot);
    return this;
  }
  gable(cx, cy, cz, sx, h, sz, col, rot = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const P = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    for (const x of [-sx / 2, sx / 2]) this.tri(P(x, 0, -sz / 2), P(x, 0, sz / 2), P(x, h, 0), col, P(0, h / 3, 0));
    return this;
  }
  // 창문 (face: 0 +z, 1 +x, 2 -z, 3 -x). cx,cz 는 벽면 위의 점
  window(cx, cy, cz, w, h, face, frame, glass = WIN, shutter = null) {
    const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const at = (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs];
    let p = at(0, 0.02);
    this.box(p[0], cy - 0.05, p[1], w + 0.1, h + 0.1, 0.05, frame, rot);
    const prev = this.part; this.P(9);
    p = at(0, 0.048);
    this.box(p[0], cy, p[1], w, h, 0.02, glass, rot);
    this.P(prev);
    p = at(0, 0.062);
    this.box(p[0], cy + h / 2 - 0.015, p[1], w, 0.03, 0.02, frame, rot);
    this.box(p[0], cy, p[1], 0.03, h, 0.02, frame, rot);
    p = at(0, 0.075);
    this.box(p[0], cy - 0.08, p[1], w + 0.16, 0.05, 0.1, frame, rot);
    if (shutter) for (const sx of [-1, 1]) { p = at(sx * (w / 2 + 0.1), 0.045); this.box(p[0], cy, p[1], 0.15, h, 0.03, shutter, rot); }
    return this;
  }
  door(cx, cy, cz, w, h, face, col, frame) {
    const rot = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const at = (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs];
    let p = at(0, 0.02);
    this.box(p[0], cy, p[1], w + 0.12, h + 0.07, 0.05, frame, rot);
    p = at(0, 0.045);
    this.box(p[0], cy, p[1], w, h, 0.03, col, rot);
    for (const yy of [0.25, 0.7]) { p = at(0, 0.062); this.box(p[0], cy + h * yy, p[1], w * 0.85, 0.03, 0.01, shade(col, 0.75), rot); }
    p = at(w * 0.3, 0.075);
    this.box(p[0], cy + h * 0.45, p[1], 0.05, 0.05, 0.03, GOLD, rot);
    return this;
  }
  barrel(cx, cy, cz, s = 1) {
    this.cyl(cx, cy, cz, 0.17 * s, 0.22 * s, WOOD, 10, 0.2 * s, true).cyl(cx, cy + 0.22 * s, cz, 0.2 * s, 0.22 * s, WOOD, 10, 0.17 * s);
    this.cyl(cx, cy + 0.07 * s, cz, 0.188 * s, 0.03, IRON, 10, 0.19 * s, false).cyl(cx, cy + 0.35 * s, cz, 0.19 * s, 0.03, IRON, 10, 0.185 * s, false);
    return this;
  }
  crate(cx, cy, cz, s = 0.4, rot = 0) {
    this.box(cx, cy, cz, s, s, s, [WOODL, WOODL], rot);
    this.box(cx, cy + s - 0.04, cz, s + 0.02, 0.05, s + 0.02, WOOD, rot);
    this.box(cx, cy, cz, s + 0.02, 0.05, s + 0.02, WOOD, rot);
    this.box(cx, cy, cz, s + 0.015, s, 0.05, WOOD, rot + Math.PI / 4 * 0);
    return this;
  }
  fence(x0, z0, x1, z1, y = 0, col = WOOD) {
    const len = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    const n = Math.max(1, Math.round(len / 0.55));
    for (let i = 0; i <= n; i++) { const t = i / n; this.box(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.07, 0.44, 0.07, col).cone(x0 + (x1 - x0) * t, y + 0.44, z0 + (z1 - z0) * t, 0.05, 0.06, col, 4); }
    for (const hh of [0.15, 0.32]) this.box((x0 + x1) / 2, y + hh, (z0 + z1) / 2, len, 0.05, 0.035, col, rot);
    return this;
  }
  lamp(x, z, y = 0) {
    this.cyl(x, y, z, 0.08, 0.12, IRON, 8).cyl(x, y, z, 0.04, 1.5, IRON, 6).box(x, y + 1.48, z, 0.22, 0.04, 0.22, IRON);
    const prev = this.part; this.P(8); this.box(x, y + 1.52, z, 0.15, 0.2, 0.15, LIGHT); this.P(prev);
    this.cone(x, y + 1.72, z, 0.15, 0.14, IRON, 4);
    return this;
  }
  logs(cx, cy, cz, rot = 0, n = 3) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    let k = 0;
    for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) {
      const off = (i - (n - row - 1) / 2) * 0.26;
      this.hcyl(cx + sn * off, cy + 0.13 + row * 0.22, cz + cs * off, 0.12, 1.3, k++ % 2 ? BARK : BARK2, rot, 8);
      this.hcyl(cx + sn * off + cs * 0.651, cy + 0.13 + row * 0.22, cz + cs * off - sn * 0.651, 0.1, 0.005, hex('#d8b483'), rot, 8);
    }
    return this;
  }
  done() { return new Float32Array(this.v); }
}

// ---------- 팔레트 ----------
const WIN = hex('#5a7d95'), GOLD = hex('#e3b341'), LIGHT = hex('#ffe3a3');
const WOOD = hex('#7a5234'), WOODL = hex('#b48654'), WOODD = hex('#4f3220'), BARK = hex('#6b4a32'), BARK2 = hex('#7d5a3c');
const IRON = hex('#3d4146'), STONE = hex('#a39e94'), STONED = hex('#7d786f'), STONEL = hex('#c9c3b6');
const PLASTER = hex('#f0e6cf'), PLASTER2 = hex('#e6d5b3'), BRICK = hex('#a5533b'), BRICKD = hex('#7f3d2b');
const SKIN = hex('#f1c8a0'), HAIR = hex('#5a3b26'), PANTS = hex('#3b3a45'), BOOT = hex('#2a211b'), WHITE = hex('#f3efe6');
const ROOFD = hex('#5a4637'), SLATE = hex('#525a66'), COAL = hex('#232323'), GLOW = hex('#ff9a2e'), WATER = hex('#4f9bc8');
const DARK = hex('#2a2725');

const grad = (bot, top, y0, y1) => (p) => mix(bot, top, Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0))));

// ---------- 사람 ----------
function person(b, { tool = false, soldier = false } = {}) {
  for (const [part, x] of [[1, -0.085], [2, 0.085]]) {
    b.P(part);
    b.box(x, 0.12, 0, 0.13, 0.36, 0.15, soldier ? WHITE : PANTS);
    b.box(x, 0, 0.02, 0.14, 0.14, 0.2, BOOT);
    if (soldier) b.box(x, 0.1, 0.01, 0.145, 0.16, 0.17, DARK);
  }
  b.P(0);
  if (soldier) {
    b.box(0, 0.38, 0, 0.36, 0.52, 0.22, TEAM);
    b.box(0, 0.34, 0, 0.38, 0.12, 0.24, shade(TEAM, 0.75));
    b.box(0, 0.46, 0, 0.37, 0.05, 0.23, WHITE);
    b.box(-0.06, 0.5, 0.115, 0.04, 0.38, 0.015, WHITE, 0, 0).box(0.06, 0.5, 0.115, 0.04, 0.38, 0.015, WHITE);
    for (const y of [0.56, 0.66, 0.76]) b.box(0, y, 0.118, 0.035, 0.035, 0.02, GOLD);
    for (const x of [-0.2, 0.2]) b.box(x, 0.84, 0, 0.1, 0.03, 0.14, GOLD);
  } else {
    b.box(0, 0.42, 0, 0.34, 0.44, 0.21, TEAM);
    b.box(0, 0.46, 0, 0.35, 0.06, 0.22, hex('#5a3d28'));
    b.box(0, 0.47, 0.115, 0.06, 0.05, 0.01, GOLD);
    b.box(0, 0.6, 0.106, 0.12, 0.24, 0.01, shade(PLASTER, 0.95));
    b.box(0, 0.42, -0.15, 0.24, 0.3, 0.1, hex('#8a6440'));
    b.box(0, 0.68, -0.2, 0.26, 0.04, 0.04, hex('#6b4a30'));
  }
  b.box(0, 0.84, 0, 0.1, 0.05, 0.1, SKIN);
  b.sphere(0, 1.02, 0, 0.17, SKIN, { sub: 1, sy: 1.05 });
  b.box(-0.06, 1.03, 0.158, 0.035, 0.045, 0.02, DARK).box(0.06, 1.03, 0.158, 0.035, 0.045, 0.02, DARK);
  b.box(0, 0.98, 0.166, 0.04, 0.035, 0.03, shade(SKIN, 0.9));
  b.box(-0.17, 1.01, 0, 0.03, 0.06, 0.05, shade(SKIN, 0.92)).box(0.17, 1.01, 0, 0.03, 0.06, 0.05, shade(SKIN, 0.92));
  if (soldier) {
    b.cyl(0, 1.1, 0, 0.16, 0.26, DARK, 10, 0.18);
    b.cyl(0, 1.35, 0, 0.185, 0.03, shade(TEAM, 0.8), 10);
    b.box(0, 1.15, 0.155, 0.1, 0.1, 0.03, GOLD);
    b.box(0, 1.09, 0.12, 0.3, 0.03, 0.12, DARK);
    b.P(6); b.sphere(0, 1.47, 0.05, 0.06, TEAM, { sub: 0, sy: 1.8 }); b.P(0);
  } else {
    b.sphere(0, 1.06, -0.02, 0.18, HAIR, { sub: 1, sy: 0.85, cut: -0.15 });
    b.cyl(0, 1.12, 0, 0.19, 0.06, TEAM, 10);
    b.cyl(0, 1.18, 0, 0.17, 0.1, hex('#4a3a2e'), 10, 0.15);
    b.box(0, 1.12, 0.15, 0.28, 0.025, 0.15, hex('#4a3a2e'));
  }
  for (const [part, x] of [[3, -0.225], [4, 0.225]]) {
    b.P(part);
    b.box(x, 0.58, 0, 0.11, 0.3, 0.13, TEAM);
    b.box(x, 0.52, 0, 0.115, 0.06, 0.135, soldier ? WHITE : shade(TEAM, 0.75));
    b.box(x, 0.44, 0, 0.09, 0.08, 0.1, SKIN);
  }
  if (tool) {
    b.P(4);
    b.box(0.225, 0.47, -0.05, 0.045, 0.045, 0.66, WOODL);
    b.box(0.225, 0.4, 0.26, 0.035, 0.2, 0.13, IRON);
    b.box(0.225, 0.44, 0.33, 0.03, 0.12, 0.04, hex('#d5d9df'));
  }
  if (soldier) {
    b.P(0);
    b.box(0.3, 0.3, 0.06, 0.05, 1.05, 0.06, WOOD);
    b.box(0.3, 0.55, 0.06, 0.06, 0.28, 0.07, IRON);
    b.box(0.3, 1.35, 0.06, 0.02, 0.24, 0.02, hex('#d5d9df'));
  }
  b.P(0);
  return b;
}

// ---------- 나무 ----------
// 잎 덩어리 색: 아래·안쪽은 어둡고 위·바깥은 햇빛 받아 밝게, 잎마다 미세한 얼룩
function leafCol(cx, cy, cz, r, dark, light, hi, seed = 1) {
  return (p) => {
    const dy = (p[1] - cy) / r;
    const k = Math.max(0, Math.min(1, dy * 0.55 + 0.5));
    let c = mix(dark, light, k * k * (3 - 2 * k));
    const n = Math.sin(p[0] * 31.7 + seed) * Math.sin(p[2] * 27.3 + seed * 1.7) * Math.sin(p[1] * 23.1);
    c = shade(c, 0.93 + n * 0.09);
    if (dy > 0.55 && hi) c = mix(c, hi, (dy - 0.55) * 1.2);
    return c;
  };
}
// 뿌리가 퍼진 휘어진 줄기
function trunk(b, h, r0, r1, col, bend = 0.12, seed = 1, roots = 4) {
  const segs = 4;
  let px = 0, pz = 0;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const nx = Math.sin(seed + t1 * 2.1) * bend * t1, nz = Math.cos(seed * 1.3 + t1 * 1.7) * bend * t1;
    const ra = r0 + (r1 - r0) * t0, rb = r0 + (r1 - r0) * t1;
    // 기울어진 원기둥 조각
    const seg = 8;
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      const A = [px + Math.cos(a0) * ra, h * t0, pz + Math.sin(a0) * ra], Bp = [px + Math.cos(a1) * ra, h * t0, pz + Math.sin(a1) * ra];
      const Cp = [nx + Math.cos(a1) * rb, h * t1, nz + Math.sin(a1) * rb], D = [nx + Math.cos(a0) * rb, h * t1, nz + Math.sin(a0) * rb];
      const c = shade(col, 0.9 + ((k * 5 + i * 3) % 4) * 0.05);
      b.quad(A, Bp, Cp, D, c, [(px + nx) / 2, h * (t0 + t1) / 2, (pz + nz) / 2]);
    }
    px = nx; pz = nz;
  }
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + seed;
    const ox = Math.cos(a), oz = Math.sin(a);
    b.tri([ox * r0 * 0.6 - oz * r0 * 0.5, 0.0, oz * r0 * 0.6 + ox * r0 * 0.5], [ox * r0 * 0.6 + oz * r0 * 0.5, 0.0, oz * r0 * 0.6 - ox * r0 * 0.5], [ox * r0 * 0.5, r0 * 2.2, oz * r0 * 0.5], shade(col, 0.85), [0, r0, 0]);
    b.tri([ox * r0 * 0.6 - oz * r0 * 0.5, 0.0, oz * r0 * 0.6 + ox * r0 * 0.5], [ox * r0 * 2.3, -0.02, oz * r0 * 2.3], [ox * r0 * 0.5, r0 * 2.2, oz * r0 * 0.5], shade(col, 0.95), [0, r0, 0]);
    b.tri([ox * r0 * 0.6 + oz * r0 * 0.5, 0.0, oz * r0 * 0.6 - ox * r0 * 0.5], [ox * r0 * 2.3, -0.02, oz * r0 * 2.3], [ox * r0 * 0.5, r0 * 2.2, oz * r0 * 0.5], shade(col, 0.8), [0, r0, 0]);
  }
  return [px, pz];
}
// 가지: 시작점에서 방향으로 뻗는 가는 원기둥
function branch(b, x0, y0, z0, x1, y1, z1, r0, r1, col) {
  const d = [x1 - x0, y1 - y0, z1 - z0], L = Math.hypot(...d);
  const u = d.map((v) => v / L);
  const a = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let s = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
  const sl = Math.hypot(...s); s = s.map((v) => v / sl);
  const t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]];
  const seg = 6;
  for (let k = 0; k < seg; k++) {
    const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
    const ring = (x, y, z, r, an) => [x + (s[0] * Math.cos(an) + t[0] * Math.sin(an)) * r, y + (s[1] * Math.cos(an) + t[1] * Math.sin(an)) * r, z + (s[2] * Math.cos(an) + t[2] * Math.sin(an)) * r];
    b.quad(ring(x0, y0, z0, r0, a0), ring(x0, y0, z0, r0, a1), ring(x1, y1, z1, r1, a1), ring(x1, y1, z1, r1, a0), shade(col, 0.88 + (k % 3) * 0.06), [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
  }
}

// 침엽수: 들쭉날쭉 처진 가지층
function pine(top, bot, tall = 1, seed = 1) {
  const b = new B();
  SEED = seed * 131 + 7;
  trunk(b, 1.9 * tall, 0.13, 0.04, BARK, 0.05, seed, 5);
  b.P(6);
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const y = (0.45 + f * 1.55) * tall, R = (0.88 - f * 0.66) * (1 + (rnd() - 0.5) * 0.08), H = 0.5 - f * 0.12;
    const n = 11, off = rnd() * 6;
    const dark = mix(shade(bot, 0.62), bot, f * 0.5), mid = mix(bot, top, 0.35 + f * 0.4), tip = mix(top, hex('#d7e9a0'), 0.18 + f * 0.2);
    const pts = [];
    for (let k = 0; k < n * 2; k++) {
      const a = (k / (n * 2)) * Math.PI * 2 + off;
      const long = k % 2 === 0;
      const rr = R * (long ? 1 : 0.72) * (0.92 + rnd() * 0.16);
      pts.push([Math.cos(a) * rr, y - (long ? 0.16 + rnd() * 0.06 : 0.04), Math.sin(a) * rr, long]);
    }
    const apex = [0, y + H, 0], under = [0, y + 0.06, 0];
    for (let k = 0; k < pts.length; k++) {
      const p0 = pts[k], p1 = pts[(k + 1) % pts.length];
      const c0 = (p) => mix(mid, tip, Math.min(1, Math.hypot(p[0], p[2]) / R) * 0.9);
      b.tri(p0, p1, apex, c0, [0, y - 1, 0]);
      b.tri(p1, p0, under, dark, [0, y + 1, 0]);
    }
  }
  b.cone(0, (0.45 + 1.55) * tall + 0.3, 0, 0.06, 0.32, top, 6);
  return b.done();
}

// 활엽수: 굽은 줄기 + 가지 + 잎 덩어리 여러 개 + 삐죽 나온 작은 잎뭉치
function oak(seed, top, bot, hi) {
  const b = new B();
  SEED = seed * 17 + 3;
  const H = 1.05;
  const [tx, tz] = trunk(b, H, 0.15, 0.09, BARK, 0.14, seed, 5);
  const clusters = [[tx, H + 0.55, tz, 0.62]];
  const nb = 4;
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + seed * 0.7 + rnd() * 0.5;
    const len = 0.5 + rnd() * 0.25, y0 = H * (0.6 + rnd() * 0.3);
    const ex = tx + Math.cos(a) * len, ez = tz + Math.sin(a) * len, ey = y0 + 0.45 + rnd() * 0.3;
    branch(b, tx * 0.8, y0, tz * 0.8, ex, ey, ez, 0.06, 0.03, BARK2);
    clusters.push([ex, ey + 0.18, ez, 0.38 + rnd() * 0.12]);
  }
  clusters.push([tx + (rnd() - 0.5) * 0.3, H + 1.0, tz + (rnd() - 0.5) * 0.3, 0.45]);
  b.P(6);
  for (const [x, y, z, r] of clusters) {
    b.sphere(x, y, z, r, leafCol(x, y, z, r, shade(bot, 0.62), top, hi, seed + x), { sub: 1, jit: 0.16, seed: seed + x * 13 + z * 7, sy: 0.82 });
    // 잎뭉치로 윤곽을 들쭉날쭉하게
    const m = 9;
    for (let k = 0; k < m; k++) {
      const a = rnd() * Math.PI * 2, el = (rnd() - 0.3) * 1.2;
      const px = x + Math.cos(a) * Math.cos(el) * r * 0.95, py = y + Math.sin(el) * r * 0.8, pz = z + Math.sin(a) * Math.cos(el) * r * 0.95;
      const rr = r * (0.24 + rnd() * 0.14);
      b.sphere(px, py, pz, rr, leafCol(x, y, z, r, shade(bot, 0.7), top, hi, seed + k), { sub: k % 3 === 0 ? 1 : 0, jit: 0.22, seed: seed + k * 5 + x, sy: 0.85, smooth: true });
    }
  }
  return b.done();
}

function birch(seed) {
  const b = new B();
  SEED = seed;
  const H = 1.7;
  const [tx, tz] = trunk(b, H, 0.085, 0.045, hex('#ece8de'), 0.1, seed, 3);
  for (let i = 0; i < 9; i++) {
    const y = 0.15 + i * 0.17 + rnd() * 0.05, a = rnd() * 6.28;
    const k = y / H;
    b.box(tx * k + Math.cos(a) * 0.06, y, tz * k + Math.sin(a) * 0.06, 0.06 + rnd() * 0.05, 0.022, 0.04, DARK, a);
  }
  const top = hex('#cfe07a'), bot = hex('#5f8c38');
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + seed; branch(b, tx * 0.7, H * 0.7, tz * 0.7, tx + Math.cos(a) * 0.35, H + 0.2, tz + Math.sin(a) * 0.35, 0.03, 0.015, hex('#d8d2c4')); }
  b.P(6);
  for (const [x, y, z, r] of [[tx, H + 0.35, tz, 0.4], [tx + 0.25, H + 0.05, tz + 0.1, 0.3], [tx - 0.22, H + 0.12, tz - 0.12, 0.3], [tx + 0.02, H + 0.72, tz + 0.05, 0.28], [tx - 0.1, H - 0.2, tz + 0.2, 0.22]]) {
    b.sphere(x, y, z, r, leafCol(x, y, z, r, bot, top, hex('#eef4b0'), seed), { sub: 1, jit: 0.18, seed: seed + x * 9, sy: 1.15 });
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.28; b.sphere(x + Math.cos(a) * r, y + (rnd() - 0.4) * r, z + Math.sin(a) * r, r * 0.3, leafCol(x, y, z, r, bot, top, null, k), { sub: 0, jit: 0.2, seed: k + x }); }
  }
  return b.done();
}

// ---------- 바위·광맥 ----------
// 바위: 땅에 반쯤 묻힌 각진 돌덩이 여러 개 + 윗면 이끼 + 밑동 풀·자갈 (주변과 어울리게 따뜻한 회갈색)
function rockCol(dark, light, moss, y0, y1, seed) {
  return (p) => {
    const k = Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0)));
    let c = mix(dark, light, Math.pow(k, 0.8));
    const n = Math.sin(p[0] * 17.3 + seed) * Math.sin(p[2] * 13.7 - seed) * Math.sin(p[1] * 19.1);
    c = shade(c, 0.94 + n * 0.08);
    if (moss && k > 0.62) c = mix(c, moss, Math.min(1, (k - 0.62) * 2.2) * (0.6 + 0.4 * (n * 0.5 + 0.5)));
    return c;
  };
}
function rock(seed, extra) {
  const b = new B();
  SEED = seed * 31 + 5;
  const dark = hex('#6d6558'), light = hex('#c8bea9');
  const moss = extra === 'moss' ? hex('#7d9a4a') : null;
  const tone = extra === 'coal' ? [hex('#4a4640'), hex('#8a8378')] : extra === 'ore' ? [hex('#6e5a4a'), hex('#b89d84')] : [dark, light];
  // 흙자리 (돌 밑이 땅에 박힌 느낌)
  b.cyl(0, -0.02, 0, 0.62, 0.04, hex('#6f6450'), 10, 0.5);
  const parts = [[0, 0.02, 0, 0.42, 0.78], [0.33, -0.02, -0.18, 0.27, 0.7], [-0.28, -0.03, 0.22, 0.22, 0.65], [0.12, -0.02, 0.34, 0.15, 0.6]];
  for (const [x, y, z, r, sy] of parts) {
    b.sphere(x, y + r * sy * 0.45, z, r, rockCol(tone[0], tone[1], extra === 'coal' || extra === 'ore' ? null : moss, y - 0.05, y + r * sy * 1.5, seed + x * 10), { sub: 1, jit: 0.26, smooth: false, seed: seed + x * 13 + z * 7, sy });
  }
  if (extra === 'coal') {
    // 검은 석탄 결정이 비집고 나옴
    for (const [x, y, z, sz, rot] of [[0.1, 0.38, 0.16, 0.16, 0.4], [-0.2, 0.3, 0.12, 0.13, 1.2], [0.05, 0.5, -0.1, 0.12, 2.1], [0.33, 0.22, -0.05, 0.1, 0.8], [-0.1, 0.24, 0.3, 0.1, 2.6]])
      b.box(x, y - sz / 2, z, sz, sz * 1.3, sz * 0.8, [hex('#2b2b2b'), hex('#141414')], rot, 0.4);
    for (const [x, z] of [[0.38, 0.32], [-0.42, -0.2]]) b.sphere(x, 0.02, z, 0.07, hex('#1c1c1c'), { sub: 0, smooth: false, jit: 0.3 });
  }
  if (extra === 'ore') {
    for (const [x, y, z, r] of [[0.15, 0.34, 0.2, 0.1], [-0.22, 0.28, 0.12, 0.09], [0.02, 0.48, -0.12, 0.08], [0.3, 0.18, 0.1, 0.07]])
      b.sphere(x, y, z, r, hex('#b8582a'), { sub: 0, smooth: false, jit: 0.3, seed: seed + y * 100 });
    b.P(8);
    for (const [x, y, z] of [[0.22, 0.36, 0.12], [-0.06, 0.47, 0.12], [-0.26, 0.34, -0.02], [0.08, 0.27, 0.33]]) b.box(x, y, z, 0.055, 0.055, 0.055, hex('#ffd24a'), 0.6, 0.5);
    b.P(0);
  }
  // 밑동 풀과 자갈
  b.upN = 0.65; b.P(6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.28 + rnd() * 0.4, r = 0.5 + rnd() * 0.12, h = 0.16 + rnd() * 0.16;
    blade(b, Math.cos(a) * r, Math.sin(a) * r, h, 0.03, rnd() * 3, (rnd() - 0.5) * 0.1, hex('#3f6f2a'), hex('#9cc35a'));
  }
  b.upN = 0; b.P(0);
  for (let i = 0; i < 5; i++) { const a = rnd() * 6.28, r = 0.5 + rnd() * 0.2; b.sphere(Math.cos(a) * r, 0.01, Math.sin(a) * r, 0.05 + rnd() * 0.04, rockCol(tone[0], tone[1], null, -0.05, 0.08, i), { sub: 0, smooth: false, jit: 0.3, sy: 0.6, seed: i + seed }); }
  return b.done();
}

// ---------- 건물 ----------
function timberWalls(b, cx, cy, cz, w, h, d, beam = WOODD, plaster = PLASTER) {
  b.box(cx, cy, cz, w, h, d, [plaster, plaster]);
  const hz = d / 2 + 0.015, hx = w / 2 + 0.015;
  for (const z of [-hz, hz]) {
    b.box(cx, cy, cz + z, w + 0.04, 0.08, 0.04, beam).box(cx, cy + h - 0.08, cz + z, w + 0.04, 0.08, 0.04, beam);
    for (const x of [-w / 2, -w / 6, w / 6, w / 2]) b.box(cx + x, cy, cz + z, 0.08, h, 0.04, beam);
    b.box(cx, cy + h * 0.5, cz + z, w, 0.06, 0.04, beam);
  }
  for (const x of [-hx, hx]) {
    b.box(cx + x, cy, cz, 0.04, 0.08, d + 0.04, beam).box(cx + x, cy + h - 0.08, cz, 0.04, 0.08, d + 0.04, beam);
    b.box(cx + x, cy, cz, 0.04, h, 0.08, beam);
    b.box(cx + x, cy + h * 0.5, cz, 0.04, 0.06, d, beam);
  }
}
function foundation(b, w, d, h = 0.18, col = STONED) {
  b.box(0, 0, 0, w, h, d, [STONE, col]);
  for (let i = 0; i < 5; i++) b.box(-w / 2 + (i + 0.5) * (w / 5), h * 0.45, d / 2 + 0.005, 0.015, h * 0.5, 0.01, shade(col, 0.75));
}
function chimney(b, x, y, z, h, col = BRICK) {
  b.box(x, y, z, 0.28, h, 0.28, col).box(x, y + h, z, 0.36, 0.08, 0.36, BRICKD);
  for (let i = 1; i < 4; i++) b.box(x, y + h * i / 4, z, 0.285, 0.015, 0.285, BRICKD);
}

function house(lv) {
  const b = new B();
  if (lv === 1) {
    foundation(b, 2.3, 1.8);
    timberWalls(b, 0, 0.18, 0, 2.0, 1.0, 1.5);
    b.gable(0, 1.18, 0, 2.0, 0.85, 1.5, PLASTER);
    b.shingles(0, 1.18, 0, 2.0, 0.85, 1.5, TEAM, 6);
    chimney(b, 0.55, 1.25, -0.35, 0.95);
    b.door(-0.4, 0.18, 0.75, 0.38, 0.68, 0, hex('#6b3f24'), WOODD);
    b.window(0.42, 0.52, 0.75, 0.36, 0.34, 0, WHITE, WIN, TEAM);
    b.window(1.0, 0.52, 0, 0.34, 0.34, 1, WHITE, WIN);
    b.window(-1.0, 0.52, 0, 0.34, 0.34, 3, WHITE, WIN);
    b.box(0.42, 0.38, 0.88, 0.48, 0.1, 0.12, WOOD);
    [hex('#e05a6a'), hex('#f2d04a'), hex('#d86ad8')].forEach((c, i) => b.sphere(0.28 + i * 0.14, 0.52, 0.88, 0.055, c, { sub: 0 }));
    b.barrel(-0.95, 0, 0.95, 0.9);
    b.box(-0.4, 0, 1.05, 0.5, 0.06, 0.45, STONE).box(-0.4, 0, 1.4, 0.4, 0.04, 0.3, STONE);
    b.logs(1.05, 0, 0.95, Math.PI / 2, 2);
  } else if (lv === 2) {
    foundation(b, 2.7, 2.0);
    b.box(0, 0.18, 0, 2.4, 0.9, 1.7, [STONE, STONE]);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) b.box(-1.2 + i * 0.48 + 0.24 + (r % 2) * 0.12, 0.2 + r * 0.22, 0.855, 0.44, 0.2, 0.01, r % 2 ? STONEL : STONE);
    timberWalls(b, 0, 1.08, 0, 2.5, 0.85, 1.8);
    b.box(0, 1.04, 0, 2.6, 0.06, 1.9, WOODD);
    b.gable(0, 1.93, 0, 2.5, 0.95, 1.8, PLASTER2);
    b.shingles(0, 1.93, 0, 2.5, 0.95, 1.8, TEAM, 7);
    b.box(0.45, 2.0, 0.45, 0.52, 0.5, 0.5, PLASTER).window(0.45, 2.12, 0.7, 0.26, 0.24, 0, WHITE);
    b.shingles(0.45, 2.48, 0.45, 0.4, 0.22, 0.5, TEAM, 2, Math.PI / 2, 0.06);
    chimney(b, -0.75, 1.95, -0.4, 1.05);
    b.door(0, 0.18, 0.86, 0.42, 0.75, 0, hex('#2f4a63'), WOODD);
    b.box(0, 0.95, 1.0, 0.7, 0.05, 0.3, WOODD);
    for (const x of [-0.75, 0.75]) b.window(x, 0.46, 0.86, 0.34, 0.36, 0, STONEL, WIN);
    for (const x of [-0.75, 0, 0.75]) b.window(x, 1.36, 0.91, 0.3, 0.34, 0, WHITE, WIN, TEAM);
    b.window(1.26, 1.36, 0, 0.3, 0.34, 1, WHITE, WIN);
    b.fence(-1.6, 1.3, -0.45, 1.3).fence(0.45, 1.3, 1.6, 1.3).fence(-1.6, 1.3, -1.6, -0.6).fence(1.6, 1.3, 1.6, -0.6);
    b.sphere(1.2, 0.25, 1.05, 0.3, grad(hex('#3d6b2f'), hex('#78a84a'), 0, 0.5), { sub: 1, jit: 0.18, sy: 0.8 });
    b.lamp(-1.05, 1.0);
  } else {
    foundation(b, 3.2, 2.4, 0.22);
    b.box(0, 0.22, 0, 2.9, 1.0, 2.0, [BRICK, BRICK]);
    for (let r = 0; r < 8; r++) b.box(0, 0.3 + r * 0.12, 1.005, 2.9, 0.012, 0.01, BRICKD);
    b.box(0, 1.2, 0, 3.0, 0.1, 2.1, STONEL);
    b.box(0, 1.3, 0, 2.9, 0.95, 2.0, [PLASTER, PLASTER]);
    b.box(0, 2.22, 0, 3.0, 0.12, 2.1, STONEL);
    b.gable(0, 2.34, 0, 2.9, 0.9, 2.0, PLASTER);
    b.shingles(0, 2.34, 0, 2.9, 0.9, 2.0, SLATE, 8);
    chimney(b, -1.0, 2.3, -0.5, 1.0); chimney(b, 1.0, 2.3, -0.5, 1.0);
    b.door(0, 0.22, 1.0, 0.5, 0.85, 0, hex('#6d1f1f'), STONEL);
    b.box(0, 0.0, 1.2, 0.9, 0.1, 0.4, STONEL).box(0, 0.1, 1.12, 0.8, 0.1, 0.25, STONEL);
    for (const x of [-0.95, 0.95]) b.window(x, 0.55, 1.0, 0.4, 0.45, 0, STONEL, WIN);
    for (const x of [-0.95, 0, 0.95]) b.window(x, 1.55, 1.0, 0.36, 0.48, 0, WHITE, WIN, TEAM);
    for (const z of [-0.5, 0.5]) { b.window(1.45, 1.55, z, 0.32, 0.46, 1, WHITE, WIN); b.window(-1.45, 1.55, z, 0.32, 0.46, 3, WHITE, WIN); }
    b.box(0, 1.3, 1.17, 1.0, 0.06, 0.34, STONEL);
    for (let i = 0; i <= 7; i++) b.box(-0.48 + i * 0.137, 1.36, 1.32, 0.03, 0.28, 0.03, IRON);
    b.box(0, 1.63, 1.32, 1.0, 0.04, 0.04, IRON);
    b.cyl(0, 2.34, 1.05, 0.025, 0.7, IRON, 5);
    b.P(7); b.box(0.27, 2.7, 1.05, 0.5, 0.3, 0.02, TEAM); b.P(0);
    b.fence(-1.7, 1.6, -0.5, 1.6, 0, IRON).fence(0.5, 1.6, 1.7, 1.6, 0, IRON);
    b.lamp(-0.6, 1.55); b.lamp(0.6, 1.55);
    for (const x of [-1.3, 1.3]) b.cone(x, 0.05, 1.32, 0.2, 0.7, grad(hex('#2f5e2a'), hex('#5f9a48'), 0, 0.7), 10, true);
  }
  return b.done();
}

function capital(lv) {
  const b = new B();
  const s = 1 + (lv - 1) * 0.08;
  b.box(0, 0, 0, 3.8 * s, 0.14, 3.5 * s, [STONEL, STONE]);
  b.box(0, 0.14, -0.1, 3.5 * s, 0.14, 3.0 * s, [STONEL, STONE]);
  for (let i = 0; i < 3; i++) b.box(0, i * 0.09, 1.25 * s + 0.4 - i * 0.12, 1.4, 0.09, 0.26, STONEL);
  const W = 2.8 * s, D = 1.9 * s, H = 1.45 * s, Z = -0.25;
  b.box(0, 0.28, Z, W, H, D, [PLASTER, PLASTER]);
  b.box(0, 0.28, Z, W + 0.08, 0.14, D + 0.08, STONEL);
  b.box(0, 0.28 + H * 0.5, Z, W + 0.06, 0.07, D + 0.06, STONEL);
  for (const x of [-W / 2, W / 2]) for (const z of [Z - D / 2, Z + D / 2]) b.box(x, 0.28, z, 0.16, H, 0.16, STONEL);
  for (const x of [-1, -0.5, 0.5, 1]) { b.window(x * W * 0.4, 0.5, Z + D / 2, 0.24, 0.42, 0, STONEL, WIN); b.window(x * W * 0.4, 0.28 + H * 0.58, Z + D / 2, 0.24, 0.38, 0, STONEL, WIN); }
  for (const z of [-0.55, 0.15]) { b.window(W / 2, 0.28 + H * 0.58, Z + z * s, 0.24, 0.36, 1, STONEL, WIN); b.window(-W / 2, 0.28 + H * 0.58, Z + z * s, 0.24, 0.36, 3, STONEL, WIN); b.window(W / 2, 0.5, Z + z * s, 0.24, 0.36, 1, STONEL, WIN); }
  // 주랑 + 박공
  const pz = Z + D / 2 + 0.4;
  b.box(0, 0.28, pz, 1.95 * s, 0.08, 0.85, STONEL);
  for (let i = 0; i < 5; i++) { const x = (-0.8 + i * 0.4) * s; b.cyl(x, 0.36, pz + 0.28, 0.1, 0.08, STONEL, 10); b.cyl(x, 0.44, pz + 0.28, 0.075, H - 0.3, WHITE, 12, 0.065); b.box(x, 0.28 + H - 0.16, pz + 0.28, 0.2, 0.1, 0.2, STONEL); }
  b.box(0, 0.28 + H - 0.06, pz, 2.05 * s, 0.16, 0.9, STONEL);
  b.gable(0, 0.38 + H, pz + 0.02, 0.88, 0.5, 2.0 * s, STONEL, Math.PI / 2);
  b.shingles(0, 0.38 + H, pz - 0.02, 0.9, 0.5, 2.0 * s, TEAM, 4, Math.PI / 2, 0.06);
  b.door(0, 0.36, Z + D / 2, 0.55, 0.95, 0, hex('#4a2a18'), GOLD);
  b.box(0, 0.28 + H, Z, W + 0.12, 0.12, D + 0.12, STONEL);
  for (let i = 0; i < 14; i++) b.box(-W / 2 + (i + 0.5) * W / 14, 0.4 + H, Z + D / 2 + 0.03, 0.08, 0.14, 0.08, STONEL);
  b.shingles(0, 0.4 + H, Z, W - 0.1, 0.5, D - 0.1, TEAM, 5, 0, 0.04);
  // 돔
  const dy = 0.4 + H + 0.25;
  b.cyl(0, dy, Z, 0.68 * s, 0.45, PLASTER, 18);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.box(Math.cos(a) * 0.68 * s, dy, Z + Math.sin(a) * 0.68 * s, 0.1, 0.45, 0.1, STONEL, -a); }
  b.cyl(0, dy + 0.45, Z, 0.74 * s, 0.07, STONEL, 18);
  b.sphere(0, dy + 0.52, Z, 0.64 * s, TEAM, { sub: 2, sy: 0.95, cut: 0 });
  b.cyl(0, dy + 0.5 + 0.6 * s, Z, 0.16, 0.25, PLASTER, 8).cone(0, dy + 0.75 + 0.6 * s, Z, 0.2, 0.25, TEAM, 8);
  b.cyl(0, dy + 1.0 + 0.6 * s, Z, 0.025, 0.7, IRON, 5).sphere(0, dy + 1.7 + 0.6 * s, Z, 0.06, GOLD, { sub: 1 });
  b.P(7); b.box(0.32, dy + 1.25 + 0.6 * s, Z, 0.6, 0.36, 0.02, TEAM); b.P(0);
  if (lv >= 2) for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.45);
    b.box(x, 0.28, Z - 0.1, 0.9, H * 0.8, 1.5, [PLASTER2, PLASTER2]);
    b.box(x, 0.28, Z - 0.1, 0.94, 0.12, 1.54, STONEL);
    b.gable(x, 0.28 + H * 0.8, Z - 0.1, 0.9, 0.4, 1.5, PLASTER2, Math.PI / 2);
    b.shingles(x, 0.28 + H * 0.8, Z - 0.1, 1.5, 0.4, 0.9, TEAM, 4, Math.PI / 2, 0.08);
    b.window(x, 0.55, Z - 0.1 + 0.75, 0.24, 0.42, 0, STONEL, WIN);
  }
  if (lv >= 3) for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.55), z = 1.0;
    b.cyl(x, 0.28, z, 0.36, 2.3, STONE, 14, 0.32);
    for (let i = 1; i < 4; i++) b.cyl(x, 0.28 + i * 0.55, z, 0.365 - i * 0.012, 0.04, STONED, 14, 0.36 - i * 0.012, false);
    b.cyl(x, 2.58, z, 0.42, 0.1, STONEL, 14);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(x + Math.cos(a) * 0.36, 2.68, z + Math.sin(a) * 0.36, 0.12, 0.14, 0.1, STONE, -a); }
    b.cone(x, 2.7, z, 0.44, 1.0, TEAM, 14, true);
    b.window(x, 1.4, z + 0.33, 0.14, 0.3, 0, STONEL, WIN);
  }
  for (const x of [-1.4, 1.4]) b.lamp(x * s, 1.45 * s, 0.14);
  for (const x of [-0.95, 0.95]) { b.box(x * s, 0.14, 1.45 * s, 0.5, 0.18, 0.5, STONE); b.sphere(x * s, 0.45, 1.45 * s, 0.22, grad(hex('#3d6b2f'), hex('#78a84a'), 0.2, 0.7), { sub: 1, jit: 0.1 }); }
  return b.done();
}

function warehouse(lv) {
  const b = new B();
  const w = 2.5 + lv * 0.25, d = 1.7, h = 1.05 + lv * 0.15;
  foundation(b, w + 0.2, d + 0.2, 0.15, BRICKD);
  b.box(0, 0.15, 0, w, h, d, [WOODL, WOODL]);
  for (let i = 0; i <= Math.round(w / 0.2); i++) { const x = -w / 2 + i * 0.2; b.box(x, 0.15, d / 2 + 0.008, 0.02, h, 0.02, WOOD).box(x, 0.15, -d / 2 - 0.008, 0.02, h, 0.02, WOOD); }
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) b.box(x, 0.15, z, 0.13, h + 0.02, 0.13, WOODD);
  b.box(0, 0.15 + h - 0.1, 0, w + 0.06, 0.1, d + 0.06, WOODD);
  b.gable(0, 0.15 + h, 0, w, 0.65, d, WOODL);
  b.shingles(0, 0.15 + h, 0, w, 0.65, d, ROOFD, 6);
  b.box(0, 0.15, d / 2 + 0.03, 1.0, 0.95, 0.03, TEAM);
  b.box(0, 0.15, d / 2 + 0.05, 0.04, 0.95, 0.02, WOODD);
  b.box(-0.25, 0.55, d / 2 + 0.05, 0.5, 0.05, 0.02, WOODD, 0, 0).box(0.25, 0.55, d / 2 + 0.05, 0.5, 0.05, 0.02, WOODD);
  b.box(0, 1.1, d / 2 + 0.02, 1.15, 0.09, 0.06, WOODD);
  b.window(-w / 2, 0.75, 0.3, 0.3, 0.3, 3, WOODD);
  b.box(w * 0.32, 0.15 + h + 0.08, d / 2 + 0.03, 0.5, 0.22, 0.03, hex('#e8d9b8')).box(w * 0.32, 0.15 + h + 0.15, d / 2 + 0.05, 0.36, 0.05, 0.01, hex('#6b3f24'));
  b.crate(-w / 2 + 0.3, 0, d / 2 + 0.45, 0.4, 0.2).crate(-w / 2 + 0.78, 0, d / 2 + 0.4, 0.35).crate(-w / 2 + 0.5, 0.4, d / 2 + 0.42, 0.3, 0.5);
  b.barrel(w / 2 - 0.3, 0, d / 2 + 0.4).barrel(w / 2 - 0.72, 0, d / 2 + 0.5, 0.9);
  b.box(w / 2 + 0.15, 0, -0.3, 0.6, 0.12, 1.0, WOOD);
  for (let i = 0; i < 3; i++) b.box(w / 2 + 0.15, 0.12 + i * 0.22, -0.3, 0.5, 0.2, 0.32, [hex('#d9c27a'), hex('#c4a14a')], 0.1 * i);
  if (lv >= 3) b.cyl(-w / 2 - 0.25, 0, -0.4, 0.36, 1.6, STONE, 12).cone(-w / 2 - 0.25, 1.6, -0.4, 0.44, 0.5, TEAM, 12);
  return b.done();
}

function sawmill(lv) {
  const b = new B();
  b.box(0, 0, 0, 3.4, 0.12, 2.6, [WOODL, WOOD]);
  for (let i = 0; i < 12; i++) b.box(-1.65 + i * 0.3, 0.12, 0, 0.01, 0.005, 2.6, WOOD);
  for (const x of [-1.3, 0, 1.3]) for (const z of [-1.0, 0.4]) b.box(x, 0.12, z, 0.15, 1.35, 0.15, WOOD);
  b.box(0, 1.42, 0.4, 2.8, 0.1, 0.1, WOODD).box(0, 1.42, -1.0, 2.8, 0.1, 0.1, WOODD);
  b.gable(0, 1.47, -0.3, 2.85, 0.6, 1.6, WOODL);
  b.shingles(0, 1.47, -0.3, 2.85, 0.6, 1.6, TEAM, 5);
  b.box(0, 0.12, -1.05, 2.8, 0.9, 0.08, WOODL);
  for (let i = 0; i < 14; i++) b.box(-1.4 + i * 0.2, 0.12, -1.0, 0.02, 0.9, 0.01, WOOD);
  b.box(0.2, 0.12, -0.3, 1.8, 0.55, 0.5, WOODD);
  b.hcyl(0.2, 0.85, -0.3, 0.3, 0.035, hex('#cfd3d8'), Math.PI / 2, 16);
  b.hcyl(0.2, 0.85, -0.3, 0.07, 0.09, IRON, Math.PI / 2, 8);
  b.hcyl(-0.25, 0.8, -0.3, 0.13, 1.4, BARK, 0, 8);
  b.hcyl(-1.1, 0.5, -0.4, 0.32, 0.9, IRON, Math.PI / 2, 14);
  for (const z of [-0.7, -0.1]) b.hcyl(-1.1, 0.5, z, 0.34, 0.04, GOLD, Math.PI / 2, 14);
  b.cyl(-1.1, 0.8, -0.65, 0.09, 1.4 + lv * 0.2, IRON, 8).cyl(-1.1, 2.2 + lv * 0.2, -0.65, 0.14, 0.1, DARK, 8);
  b.P(8); b.box(-1.1, 0.3, 0.02, 0.2, 0.15, 0.03, GLOW); b.P(0);
  b.hcyl(-0.6, 0.55, -0.4, 0.15, 0.15, IRON, 0, 10);
  b.logs(-0.35, 0.12, 0.95, 0, 3 + (lv > 1 ? 1 : 0));
  for (let i = 0; i < 4 + lv * 2; i++) b.box(1.2, 0.12 + i * 0.07, 0.85, 0.9, 0.06, 0.55, i % 2 ? WOODL : hex('#c99a63'), (i % 3) * 0.03);
  if (lv >= 2) b.fence(-1.65, 1.25, 1.65, 1.25);
  if (lv >= 3) b.crate(1.5, 0.12, -0.9, 0.4).crate(1.45, 0.52, -0.9, 0.3, 0.4);
  return b.done();
}

function smelter(lv) {
  const b = new B();
  foundation(b, 3.2, 2.6, 0.12, BRICKD);
  b.box(-0.3, 0.12, -0.2, 2.2, 1.3, 1.6, [BRICK, BRICK]);
  for (let r = 0; r < 9; r++) b.box(-0.3, 0.2 + r * 0.14, 0.605, 2.2, 0.012, 0.01, BRICKD);
  for (const x of [-1.4, 0.8]) b.box(x, 0.12, 0.6, 0.12, 1.3, 0.08, BRICKD);
  b.box(-0.3, 1.42, -0.2, 2.3, 0.08, 1.7, STONED);
  b.gable(-0.3, 1.5, -0.2, 2.2, 0.45, 1.6, BRICK);
  b.shingles(-0.3, 1.5, -0.2, 2.2, 0.45, 1.6, SLATE, 4);
  for (const x of [-1.0, 0.35]) b.window(x, 0.7, 0.6, 0.36, 0.44, 0, STONEL, hex('#e0913f'));
  b.cyl(1.05, 0.12, 0.3, 0.62, 1.85, BRICKD, 14, 0.42);
  b.cyl(1.05, 0.55, 0.3, 0.635, 0.1, TEAM, 14, 0.6).cyl(1.05, 1.2, 0.3, 0.535, 0.1, TEAM, 14, 0.51);
  b.cyl(1.05, 1.95, 0.3, 0.46, 0.2, IRON, 14);
  b.P(8); b.box(1.05, 0.25, 0.88, 0.36, 0.34, 0.06, GLOW); b.sphere(1.05, 0.35, 0.95, 0.09, hex('#ffe08a'), { sub: 0 }); b.P(0);
  b.box(1.05, 0.62, 0.92, 0.52, 0.06, 0.1, IRON);
  const ch = 3.0 + lv * 0.35;
  b.cyl(-1.1, 0.12, -0.7, 0.3, ch, BRICK, 12, 0.22);
  for (let i = 1; i <= 4; i++) b.cyl(-1.1, 0.12 + ch * i / 4.2, -0.7, 0.3 - i * 0.02 + 0.02, 0.07, BRICKD, 12, 0.3 - i * 0.02 + 0.02);
  b.sphere(-1.2, 0.05, 0.9, 0.45, COAL, { sub: 1, sy: 0.55, jit: 0.25, smooth: false, seed: 4 });
  b.box(0.1, 0.12, 1.08, 2.4, 0.03, 0.06, IRON).box(0.1, 0.12, 0.84, 2.4, 0.03, 0.06, IRON);
  for (let i = 0; i < 8; i++) b.box(-1.0 + i * 0.3, 0.12, 0.96, 0.08, 0.02, 0.4, WOOD);
  b.box(0.2, 0.2, 0.96, 0.5, 0.3, 0.36, IRON);
  for (const x of [0.05, 0.35]) for (const z of [0.8, 1.12]) b.hcyl(x, 0.2, z, 0.06, 0.04, DARK, Math.PI / 2, 8);
  b.sphere(0.2, 0.47, 0.96, 0.2, hex('#9b5a3a'), { sub: 0, sy: 0.5, smooth: false });
  if (lv >= 2) b.barrel(1.65, 0.12, -0.8).barrel(1.6, 0.12, -0.4, 0.9);
  return b.done();
}

function workshop(lv) {
  const b = new B();
  foundation(b, 3.2, 2.4, 0.14);
  const w = 2.9, d = 2.0;
  b.box(0, 0.14, 0, w, 1.2, d, [STONE, STONE]);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 8; i++) b.box(-w / 2 + (i + 0.5 + (r % 2) * 0.5) * (w / 8.5), 0.18 + r * 0.19, d / 2 + 0.004, w / 8.5 - 0.03, 0.17, 0.01, r % 2 ? STONEL : STONE);
  const n = 3;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n), sw = w / n;
    b.box(x - sw / 2 + 0.06, 1.34, 0, 0.1, 0.55, d, STONED);
    b.P(9); b.box(x - sw / 2 + 0.12, 1.36, 0, 0.03, 0.48, d - 0.12, hex('#8fb3c9')); b.P(0);
    b.quad([x - sw / 2 + 0.11, 1.89, -d / 2 - 0.05], [x - sw / 2 + 0.11, 1.89, d / 2 + 0.05], [x + sw / 2 + 0.03, 1.32, d / 2 + 0.05], [x + sw / 2 + 0.03, 1.32, -d / 2 - 0.05], TEAM, [x, 0, 0]);
    b.tri([x - sw / 2 + 0.11, 1.89, d / 2], [x - sw / 2 + 0.11, 1.34, d / 2], [x + sw / 2, 1.34, d / 2], STONE, [x, 1.4, 0]);
    b.tri([x - sw / 2 + 0.11, 1.89, -d / 2], [x - sw / 2 + 0.11, 1.34, -d / 2], [x + sw / 2, 1.34, -d / 2], STONE, [x, 1.4, 0]);
  }
  b.box(0, 1.3, 0, w + 0.08, 0.06, d + 0.08, STONED);
  for (const x of [-1.0, -0.35, 0.35]) b.window(x, 0.55, d / 2, 0.44, 0.52, 0, IRON, WIN);
  b.door(1.05, 0.14, d / 2, 0.5, 0.85, 0, hex('#3a4a3a'), IRON);
  b.hcyl(-0.6, 1.62, d / 2 + 0.09, 0.36, 0.08, IRON, Math.PI / 2, 14);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(-0.6 + Math.cos(a) * 0.4, 1.62 + Math.sin(a) * 0.4 - 0.05, d / 2 + 0.09, 0.1, 0.1, 0.08, IRON, 0, 0); }
  b.hcyl(-0.6, 1.62, d / 2 + 0.15, 0.1, 0.06, GOLD, Math.PI / 2, 8);
  b.hcyl(0.25, 1.68, d / 2 + 0.09, 0.2, 0.08, IRON, Math.PI / 2, 10);
  b.cyl(1.2, 1.34, -0.6, 0.15, 1.3 + lv * 0.3, IRON, 10).cyl(1.2, 2.64 + lv * 0.3, -0.6, 0.2, 0.08, DARK, 10);
  b.hcyl(0.4, 0.5, -d / 2 - 0.15, 0.08, 1.8, hex('#8a5a3a'), 0, 8);
  b.crate(-1.6, 0, 0.9, 0.38).barrel(-1.65, 0, 0.35, 0.85).crate(-1.6, 0.38, 0.9, 0.28, 0.6);
  if (lv >= 2) b.box(1.65, 0, 0.6, 0.35, 0.6, 0.35, IRON).hcyl(1.65, 0.72, 0.6, 0.15, 0.4, IRON, 0, 8);
  return b.done();
}

function barracks(lv) {
  const b = new B();
  b.box(0, 0, 0, 3.6, 0.07, 3.0, [hex('#c9b991'), hex('#a8986e')]);
  foundation(b, 3.1, 1.5, 0.16);
  b.box(0, 0.16, -0.55, 2.9, 0.95, 1.3, [PLASTER2, PLASTER2]);
  b.box(0, 0.16, -0.55, 2.95, 0.25, 1.35, STONED);
  for (const x of [-1.45, -0.5, 0.5, 1.45]) b.box(x, 0.16, 0.11, 0.1, 0.95, 0.04, STONED);
  b.gable(0, 1.11, -0.55, 2.9, 0.6, 1.3, PLASTER2);
  b.shingles(0, 1.11, -0.55, 2.9, 0.6, 1.3, TEAM, 5);
  for (const x of [-1.0, -0.25, 0.25, 1.0]) if (Math.abs(x) > 0.3) b.window(x, 0.55, 0.11, 0.28, 0.34, 0, WOODD, WIN);
  b.door(0, 0.16, 0.11, 0.42, 0.72, 0, WOODD, STONEL);
  b.box(0, 0.95, 0.2, 0.8, 0.05, 0.25, TEAM);
  b.cyl(-1.45, 0.07, 0.8, 0.035, 2.6, IRON, 6).sphere(-1.45, 2.7, 0.8, 0.06, GOLD, { sub: 0 });
  b.P(7); b.box(-1.1, 2.2, 0.8, 0.7, 0.45, 0.02, TEAM); b.P(0);
  for (const x of [0.3, 0.85]) b.cyl(x, 0.07, 0.95, 0.04, 0.9, WOOD, 6).box(x, 0.64, 0.95, 0.5, 0.06, 0.06, WOOD).sphere(x, 0.72, 0.95, 0.17, hex('#d9c27a'), { sub: 1, sy: 1.4 }).sphere(x, 1.05, 0.95, 0.1, hex('#d9c27a'), { sub: 0 });
  b.box(-0.6, 0.07, 1.2, 0.8, 0.06, 0.08, WOOD).box(-0.6, 0.7, 1.2, 0.8, 0.06, 0.08, WOOD);
  for (let i = 0; i < 4; i++) b.box(-0.9 + i * 0.2, 0.1, 1.15, 0.03, 0.75, 0.03, IRON).box(-0.9 + i * 0.2, 0.85, 1.15, 0.015, 0.12, 0.015, hex('#d5d9df'));
  b.fence(-1.7, 1.45, 1.7, 1.45).fence(1.7, 1.45, 1.7, 0.2);
  if (lv >= 2) { b.box(1.3, 0.07, 0.3, 0.5, 0.12, 0.32, WOOD); for (const z of [0.15, 0.45]) b.hcyl(1.3, 0.22, z, 0.13, 0.04, WOODD, Math.PI / 2, 10); b.hcyl(1.3, 0.35, 0.3, 0.1, 0.8, IRON, 0.6, 10); }
  if (lv >= 3) for (let i = 0; i < 3; i++) b.sphere(1.05 + i * 0.22, 0.12, -1.25, 0.1, DARK, { sub: 0 });
  return b.done();
}

function tower(lv) {
  const b = new B();
  const h = 2.0 + lv * 0.5;
  b.cyl(0, 0, 0, 1.15, 0.3, STONED, 16, 1.05);
  b.cyl(0, 0.3, 0, 0.95, h, STONE, 16, 0.82);
  for (let r = 1; r < 6; r++) b.cyl(0, 0.3 + h * r / 6, 0, 0.955 - r * 0.022, 0.035, STONED, 16, 0.95 - r * 0.022, false);
  b.cyl(0, 0.3 + h, 0, 1.0, 0.18, STONEL, 16);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(Math.cos(a) * 0.9, 0.48 + h, Math.sin(a) * 0.9, 0.22, 0.26, 0.18, STONE, -a + Math.PI / 2); }
  for (const a of [0.4, 2.4, 4.4]) { const r = 0.9 - 0.13 * 0.4; b.box(Math.cos(a) * r, 0.95 + h * 0.35, Math.sin(a) * r, 0.14, 0.34, 0.08, DARK, -a + Math.PI / 2); }
  b.door(0, 0.3, 0.92, 0.38, 0.62, 0, WOODD, STONED);
  b.box(0, 0.48 + h, 0, 0.55, 0.18, 0.55, WOOD);
  b.hcyl(0, 0.74 + h, 0.38, 0.13, 0.9, IRON, Math.PI / 2, 12).hcyl(0, 0.74 + h, 0.84, 0.16, 0.08, IRON, Math.PI / 2, 12);
  for (const x of [-0.24, 0.24]) b.hcyl(x, 0.62 + h, 0.1, 0.15, 0.05, WOODD, 0, 10);
  b.cyl(-0.6, 0.48 + h, -0.5, 0.025, 1.0, IRON, 5);
  b.P(7); b.box(-0.35, 1.2 + h, -0.5, 0.5, 0.3, 0.02, TEAM); b.P(0);
  for (let i = 0; i < 3; i++) b.sphere(0.5 - i * 0.15, 0.56 + h, -0.45, 0.07, DARK, { sub: 0 });
  return b.done();
}

function wall(lv) {
  const b = new B();
  const h = 0.6 + lv * 0.22, s = 1.9;
  for (const [x0, z0, x1, z1] of [[-s, -s, s, -s], [s, -s, s, s], [-s, s, -0.45, s], [0.45, s, s, s], [-s, -s, -s, s]]) {
    const len = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    b.box((x0 + x1) / 2, 0, (z0 + z1) / 2, len, h, 0.34, [STONEL, STONE], rot);
    const n = Math.floor(len / 0.3);
    for (let i = 0; i < n; i += 2) { const t = (i + 0.5) / n; b.box(x0 + (x1 - x0) * t, h, z0 + (z1 - z0) * t, 0.15, 0.16, 0.34, STONE, rot); }
  }
  for (const [x, z] of [[-s, -s], [s, -s], [s, s], [-s, s]]) { b.cyl(x, 0, z, 0.34, h + 0.5, STONED, 12, 0.3); b.cone(x, h + 0.5, z, 0.42, 0.6, TEAM, 12, true); }
  for (const x of [-0.45, 0.45]) b.box(x, 0, s, 0.3, h + 0.35, 0.4, STONED);
  b.box(0, h + 0.15, s, 1.2, 0.2, 0.4, STONED);
  b.box(0, 0, s, 0.62, h + 0.1, 0.06, WOODD);
  for (let i = 0; i < 4; i++) b.box(-0.24 + i * 0.16, 0, s + 0.04, 0.03, h + 0.1, 0.02, IRON);
  b.P(7); b.box(0.25, h + 0.65, s + 0.1, 0.45, 0.28, 0.02, TEAM); b.P(0); b.cyl(0, h + 0.35, s + 0.1, 0.02, 0.6, IRON, 4);
  return b.done();
}

function site() {
  const b = new B();
  b.box(0, 0, 0, 3.0, 0.06, 2.6, [hex('#b8a27a'), WOOD]);
  b.box(0, 0.06, 0, 2.2, 0.25, 1.8, [STONEL, STONE]);
  for (const x of [-1.15, 1.15]) for (const z of [-0.95, 0.95]) b.box(x, 0.06, z, 0.07, 1.8, 0.07, WOODL);
  for (const y of [0.7, 1.4]) { b.box(0, y, -0.95, 2.4, 0.06, 0.2, WOODL); b.box(0, y, 0.95, 2.4, 0.06, 0.2, WOODL); b.box(-1.15, y, 0, 0.2, 0.06, 1.9, WOODL); b.box(1.15, y, 0, 0.2, 0.06, 1.9, WOODL); }
  b.box(-1.15, 0.06, 0.95, 0.05, 1.7, 0.05, WOOD, 0, 0.5);
  b.box(0, 0.31, 0, 1.6, 0.5, 1.2, TEAM);
  b.box(1.35, 0.06, -1.1, 0.1, 2.6, 0.1, WOODD).box(0.75, 2.6, -1.1, 1.4, 0.08, 0.08, WOODD).box(0.2, 1.7, -1.1, 0.02, 0.9, 0.02, IRON).crate(0.2, 1.4, -1.1, 0.28);
  b.logs(-0.6, 0.06, 1.35, Math.PI / 2, 2);
  b.box(0.6, 0.06, 1.35, 0.6, 0.3, 0.4, STONE).box(0.6, 0.36, 1.35, 0.5, 0.2, 0.35, STONEL);
  b.barrel(-1.35, 0.06, -0.2, 0.8);
  return b.done();
}

function fort() {
  const b = new B();
  const r = 3.3;
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    if (a > 1.35 && a < 1.75) continue;
    const h = 1.3 + ((i * 7) % 5) * 0.08;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.cyl(x, 0, z, 0.13, h, i % 2 ? BARK : BARK2, 7).cone(x, h, z, 0.13, 0.3, WOODL, 7);
  }
  for (const y of [0.4, 0.95]) for (let i = 0; i < 11; i++) { const a0 = (i / 11) * Math.PI * 2, a1 = ((i + 1) / 11) * Math.PI * 2; if (a0 > 1.2 && a0 < 1.8) continue; const am = (a0 + a1) / 2; b.box(Math.cos(am) * (r - 0.15), y, Math.sin(am) * (r - 0.15), 0.06, 0.1, 2 * r * Math.sin(Math.PI / 11), WOODD, -am); }
  const x = -1.8, z = -1.8;
  for (const dx of [-0.35, 0.35]) for (const dz of [-0.35, 0.35]) b.box(x + dx, 0, z + dz, 0.09, 2.4, 0.09, WOOD);
  b.box(x, 2.3, z, 1.0, 0.1, 1.0, WOODD).box(x, 2.4, z + 0.47, 1.0, 0.35, 0.06, WOOD).box(x - 0.47, 2.4, z, 0.06, 0.35, 1.0, WOOD).box(x, 2.4, z - 0.47, 1.0, 0.35, 0.06, WOOD);
  b.cone(x, 2.9, z, 0.78, 0.6, hex('#4a3a2c'), 4);
  for (const [tx, tz, s, c] of [[0.9, -1.1, 1, hex('#8a7b62')], [-0.4, 0.9, 0.85, hex('#7a6a55')], [1.5, 0.8, 0.75, hex('#6f604b')]]) {
    b.cone(tx, 0, tz, 0.8 * s, 1.1 * s, c, 4);
    b.cyl(tx, 1.05 * s, tz, 0.02, 0.2, WOOD, 4);
    b.box(tx, 0, tz + 0.55 * s, 0.28 * s, 0.5 * s, 0.05, DARK, Math.PI / 4);
  }
  b.logs(-0.2, 0, -0.2, 0.6, 2);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.sphere(-0.2 + Math.cos(a) * 0.45, 0.05, -0.2 + Math.sin(a) * 0.45, 0.09, STONED, { sub: 0, smooth: false }); }
  b.P(8); b.cone(-0.2, 0.15, -0.2, 0.22, 0.5, GLOW, 7).cone(-0.15, 0.15, -0.15, 0.11, 0.35, hex('#ffe08a'), 6); b.P(0);
  b.cyl(0.3, 0, -2.3, 0.04, 3.0, DARK, 6);
  b.P(7); b.box(0.65, 2.5, -2.3, 0.7, 0.45, 0.02, hex('#1b1b1b')); b.box(0.6, 2.6, -2.28, 0.16, 0.16, 0.025, WHITE); b.P(0);
  b.crate(1.9, 0, -0.5, 0.36).barrel(2.0, 0, 0.1, 0.8).crate(1.85, 0.36, -0.5, 0.26, 0.4);
  return b.done();
}
function ruin() {
  const b = new B();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2;
    if (i % 3) b.cyl(x, 0, z, 0.13, 0.2 + (i % 4) * 0.18, hex('#3b2f25'), 7);
    else b.hcyl(x * 0.9, 0.12, z * 0.9, 0.12, 1.1, hex('#3b2f25'), a, 7);
  }
  b.sphere(0, 0, 0, 0.7, COAL, { sub: 1, sy: 0.3, jit: 0.3, smooth: false });
  b.cone(0.9, 0, -1.1, 0.8, 0.3, hex('#5a4f42'), 4);
  b.P(8); for (const [x, z] of [[0.2, 0.1], [-0.3, -0.2]]) b.box(x, 0.12, z, 0.12, 0.06, 0.12, hex('#c4521f')); b.P(0);
  return b.done();
}

function town() {
  const b = new B();
  const pave = [hex('#d9cfb8'), hex('#cbbfa4')];
  for (let ring = 0; ring < 7; ring++) {
    const r0 = 2.3 + ring * 1.2, r1 = r0 + 1.2, n = Math.floor(r0 * 5);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2 - 0.02;
      const c = shade(pave[(i + ring) % 2], 0.95 + ((i * 13 + ring * 7) % 5) * 0.02);
      const y = 0.03;
      b.quad([Math.cos(a0) * r0, y, Math.sin(a0) * r0], [Math.cos(a0) * (r1 - 0.04), y, Math.sin(a0) * (r1 - 0.04)], [Math.cos(a1) * (r1 - 0.04), y, Math.sin(a1) * (r1 - 0.04)], [Math.cos(a1) * r0, y, Math.sin(a1) * r0], c, [0, -1, 0]);
    }
  }
  b.cyl(0, 0, 0, 2.0, 0.45, STONE, 24).cyl(0, 0.45, 0, 2.08, 0.08, STONEL, 24);
  b.cyl(0, 0.38, 0, 1.86, 0.08, WATER, 24);
  b.cyl(0, 0.45, 0, 0.35, 0.9, STONE, 12).cyl(0, 1.35, 0, 1.0, 0.15, STONEL, 18, 0.8).cyl(0, 1.43, 0, 0.86, 0.05, WATER, 18);
  b.cyl(0, 1.5, 0, 0.18, 0.6, STONE, 10).sphere(0, 2.2, 0, 0.25, GOLD, { sub: 1 });
  b.P(6); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(Math.cos(a) * 0.55, 1.45, Math.sin(a) * 0.55, 0.05, 0.45, 0.05, hex('#c6ecf8'), -a, 0.7); } b.P(0);
  const aw = ['#c94f4f', '#3e7cc9', '#e0a526', '#3fa66b', '#8e5cc4', '#e07b39'].map(hex);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, rr = 6.2;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr, rot = -a + Math.PI / 2;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const at = (dx, dz) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs];
    b.box(x, 0, z, 1.7, 0.75, 0.8, [WOODL, WOOD], rot);
    for (const [dx, dz] of [[-0.8, -0.4], [0.8, -0.4], [-0.8, 0.5], [0.8, 0.5]]) { const p = at(dx, dz); b.box(p[0], 0, p[1], 0.07, dz > 0 ? 1.45 : 1.75, 0.07, WOOD); }
    for (let k = 0; k < 6; k++) { const p = at(-0.75 + k * 0.3, 0.05); b.box(p[0], 1.6, p[1], 0.3, 0.05, 1.15, k % 2 ? WHITE : aw[i], rot, 0.25); }
    const fruits = [hex('#d94a3a'), hex('#f0c23a'), hex('#7cb342'), hex('#e07b39')];
    for (let k = 0; k < 5; k++) for (let j = 0; j < 2; j++) { const p = at(-0.6 + k * 0.3, -0.15 + j * 0.18); b.sphere(p[0], 0.82, p[1], 0.09, fruits[(i + k + j) % 4], { sub: 0 }); }
    const p = at(0.4, 0.75); b.crate(p[0], 0, p[1], 0.32, rot); const p2 = at(-0.5, 0.75); b.barrel(p2[0], 0, p2[1], 0.8);
  }
  const tx = 0, tz = -8.8;
  b.box(tx, 0, tz, 2.0, 0.3, 2.0, STONED);
  b.box(tx, 0.3, tz, 1.7, 4.0, 1.7, [PLASTER, PLASTER]);
  for (const y of [0.3, 1.6, 2.9]) b.box(tx, y, tz, 1.78, 0.1, 1.78, STONEL);
  for (const [dx, dz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) b.box(tx + dx, 0.3, tz + dz, 0.16, 4.0, 0.16, STONE);
  b.door(tx, 0.3, tz + 0.85, 0.5, 0.9, 0, WOODD, STONE);
  for (const y of [1.8, 3.1]) { b.window(tx, y, tz + 0.85, 0.3, 0.5, 0, STONEL, WIN); b.window(tx + 0.85, y, tz, 0.3, 0.5, 1, STONEL, WIN); }
  b.box(tx, 4.3, tz, 1.9, 0.12, 1.9, STONEL);
  b.box(tx, 4.42, tz, 1.5, 1.1, 1.5, PLASTER2);
  for (const f of [0, 1]) {
    const rot = f ? 0 : Math.PI / 2;
    const p = f ? [tx + 0.76, tz] : [tx, tz + 0.76];
    b.hcyl(p[0], 4.95, p[1], 0.44, 0.04, GOLD, rot, 18).hcyl(p[0] + (f ? 0.02 : 0), 4.95, p[1] + (f ? 0 : 0.02), 0.4, 0.04, WHITE, rot, 18);
    const off = (k) => (f ? [p[0] + 0.05, p[1]] : [p[0], p[1] + 0.05]);
    const q = off();
    b.box(q[0], 4.95, q[1], f ? 0.02 : 0.04, 0.32, f ? 0.04 : 0.02, DARK);
    b.box(q[0], 4.95, q[1], f ? 0.02 : 0.22, 0.04, f ? 0.22 : 0.02, DARK);
  }
  b.cone(tx, 5.52, tz, 1.25, 1.7, SLATE, 4);
  b.cyl(tx, 7.2, tz, 0.03, 0.5, GOLD, 4);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.05; b.lamp(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0.04); }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2, rot = -a;
    b.box(x, 0.25, z, 1.0, 0.06, 0.32, WOODL, rot).box(x, 0, z, 0.9, 0.25, 0.08, IRON, rot);
    const px = Math.cos(a) * 8.6, pz = Math.sin(a) * 8.6;
    b.cyl(px, 0, pz, 0.6, 0.4, STONE, 14).sphere(px, 0.5, pz, 0.55, grad(hex('#3d6b2f'), hex('#78a84a'), 0.2, 1.0), { sub: 1, jit: 0.15 });
    for (let k = 0; k < 5; k++) b.sphere(px + Math.cos(k * 1.3) * 0.4, 0.75, pz + Math.sin(k * 1.3) * 0.4, 0.08, [hex('#e05a6a'), hex('#f2d04a'), WHITE, hex('#b86ad8'), hex('#e07b39')][k], { sub: 0 });
  }
  return b.done();
}

// ---------- 바닥 장식 ----------
// 휘어진 풀잎 하나 (3마디, 끝으로 갈수록 가늘고 밝게)
function blade(b, x, z, h, w, rot, bend, dark, light) {
  const segs = 3;
  const dx = Math.cos(rot), dz = Math.sin(rot);
  const fx = -dz, fz = dx; // 휘는 방향
  let prev = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const yy = h * t, off = bend * t * t;
    const ww = w * (1 - t * 0.92);
    const cx = x + fx * off, cz = z + fz * off;
    const L = [cx - dx * ww, yy, cz - dz * ww], R = [cx + dx * ww, yy, cz + dz * ww];
    if (prev) {
      const c = (p) => mix(dark, light, Math.min(1, p[1] / h));
      b.tri(prev[0], prev[1], R, c); b.tri(prev[0], R, L, c);
    }
    prev = [L, R];
  }
}
function grassTuft(seed, dark, light, n = 14, hmax = 0.42) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.22;
    const h = hmax * (0.45 + rnd() * 0.55);
    const hue = (rnd() - 0.5) * 0.1;
    blade(b, Math.cos(a) * r, Math.sin(a) * r, h, 0.028 + rnd() * 0.012, rnd() * Math.PI, (rnd() - 0.5) * h * 0.9, shade(dark, 1 + hue), mix(light, [1, 1, 0.8], rnd() * 0.12));
  }
  return b.done();
}
// 키 큰 들풀 (이삭 달림)
function wildGrass(seed) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  const dark = hex('#557d33'), light = hex('#c7cf7a');
  for (let i = 0; i < 10; i++) {
    const a = rnd() * 6.28, r = rnd() * 0.18, h = 0.45 + rnd() * 0.35, bend = (rnd() - 0.5) * 0.3, rot = rnd() * Math.PI;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    blade(b, x, z, h, 0.022, rot, bend, dark, light);
    if (i % 3 === 0) {
      const tx = x - Math.sin(rot) * bend, tz = z + Math.cos(rot) * bend;
      b.sphere(tx, h + 0.02, tz, 0.035, hex('#d9c98a'), { sub: 0, sy: 2.2 });
    }
  }
  return b.done();
}
// 꽃: 꽃잎 5장 + 수술 + 잎
function flower(c, seed = 1) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  const stems = 4;
  for (let s = 0; s < stems; s++) {
    const a = rnd() * 6.28, r = rnd() * 0.14, h = 0.2 + rnd() * 0.14;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    blade(b, x, z, h, 0.012, rnd() * 3, 0.03, hex('#3f6f2a'), hex('#5f9a3a'));
    blade(b, x, z, h * 0.5, 0.04, rnd() * 3, 0.08, hex('#3f6f2a'), hex('#6fae45'));
    const cy = h + 0.01;
    const tilt = 0.35;
    for (let k = 0; k < 5; k++) {
      const pa = (k / 5) * Math.PI * 2 + rnd();
      const ex = x + Math.cos(pa) * 0.07, ez = z + Math.sin(pa) * 0.07;
      const l = [x + Math.cos(pa + 0.6) * 0.035, cy + 0.01, z + Math.sin(pa + 0.6) * 0.035];
      const rr = [x + Math.cos(pa - 0.6) * 0.035, cy + 0.01, z + Math.sin(pa - 0.6) * 0.035];
      const cc = shade(c, 0.9 + (k % 2) * 0.1);
      b.tri([x, cy, z], rr, [ex, cy + tilt * 0.07, ez], cc);
      b.tri([x, cy, z], [ex, cy + tilt * 0.07, ez], l, cc);
    }
    b.sphere(x, cy + 0.015, z, 0.022, GOLD, { sub: 0, sy: 0.6 });
  }
  return b.done();
}
// 민들레: 톱니 잎 로제트 + 노란 꽃/홀씨
function dandelion(seed) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  const leaf = hex('#4f8a32'), leafL = hex('#7fb34a');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.28 + rnd() * 0.4, L = 0.2 + rnd() * 0.08;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    let prev = [[0, 0.02, 0], [0, 0.02, 0]];
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, w = (k % 2 ? 0.045 : 0.025) * (1 - t * 0.6);
      const cx = dx * L * t, cz = dz * L * t, y = 0.02 + Math.sin(t * Math.PI) * 0.06;
      const nl = [cx - px * w, y, cz - pz * w], nr = [cx + px * w, y, cz + pz * w];
      const c = (p) => mix(leaf, leafL, Math.hypot(p[0], p[2]) / L);
      b.tri(prev[0], prev[1], nr, c); b.tri(prev[0], nr, nl, c);
      prev = [nl, nr];
    }
  }
  const puff = rnd() < 0.5;
  blade(b, 0.02, 0.01, 0.3, 0.01, 1, 0.04, hex('#5d8a3a'), hex('#7fb34a'));
  if (puff) b.sphere(0.06, 0.32, 0.01, 0.06, hex('#f4f2ea'), { sub: 1, jit: 0.1 });
  else for (let k = 0; k < 8; k++) { const pa = (k / 8) * 6.28; b.box(0.06 + Math.cos(pa) * 0.035, 0.31, 0.01 + Math.sin(pa) * 0.035, 0.035, 0.02, 0.02, hex('#f4c21b'), -pa); }
  if (!puff) b.sphere(0.06, 0.32, 0.01, 0.025, hex('#e8a80e'), { sub: 0 });
  return b.done();
}
// 클로버 군락
function clover(seed) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  const c1 = hex('#4b8a35'), c2 = hex('#6fae4a');
  for (let i = 0; i < 9; i++) {
    const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.22, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.06 + rnd() * 0.06;
    blade(b, x, z, h, 0.008, rnd() * 3, 0, c1, c1);
    for (let k = 0; k < 3; k++) {
      const la = (k / 3) * 6.28 + a;
      const lx = x + Math.cos(la) * 0.03, lz = z + Math.sin(la) * 0.03;
      b.sphere(lx, h, lz, 0.03, i % 4 === 0 ? c2 : c1, { sub: 0, sy: 0.2 });
    }
    if (i % 4 === 1) b.sphere(x, h + 0.05, z, 0.03, hex('#f3eef6'), { sub: 0 });
  }
  return b.done();
}
// 고사리: 휘어 늘어진 잎줄기 + 작은 잎
function fern(seed) {
  const b = new B(); b.upN = 0.65;
  SEED = seed;
  b.P(6);
  const dark = hex('#2f5d26'), light = hex('#7fb04c');
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * 6.28 + rnd() * 0.5, L = 0.45 + rnd() * 0.15;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const pt = (t) => [dx * L * t, 0.4 * Math.sin(t * Math.PI * 0.75) * (1 - t * 0.3), dz * L * t];
    for (let k = 0; k < 8; k++) {
      const t0 = k / 8, t1 = (k + 1) / 8;
      const p0 = pt(t0), p1 = pt(t1);
      const w = 0.09 * (1 - t0 * 0.8);
      const c = mix(dark, light, t0);
      for (const sd of [-1, 1]) {
        const tip = [p0[0] + px * w * sd + dx * 0.03, p0[1] - 0.02, p0[2] + pz * w * sd + dz * 0.03];
        b.tri(p0, p1, tip, c);
      }
    }
  }
  return b.done();
}
function bush(seed = 3, berries = true) {
  const b = new B();
  SEED = seed;
  b.P(6);
  const dark = hex('#2f5626'), light = hex('#86b552');
  const cl = [[0, 0.24, 0, 0.36], [0.3, 0.17, 0.12, 0.26], [-0.24, 0.15, 0.16, 0.25], [0.05, 0.16, -0.28, 0.25], [-0.1, 0.42, 0.05, 0.22]];
  for (const [x, y, z, r] of cl) {
    b.sphere(x, y, z, r, leafCol(x, y, z, r, dark, light, null, seed), { sub: 1, jit: 0.15, sy: 0.85, seed: seed + x * 10 });
    for (let k = 0; k < 3; k++) { const a = rnd() * 6.28; b.sphere(x + Math.cos(a) * r, y + rnd() * r * 0.5, z + Math.sin(a) * r, r * 0.32, leafCol(x, y, z, r, dark, light, null, k), { sub: 0, jit: 0.2, seed: k + seed }); }
  }
  if (berries) for (let k = 0; k < 7; k++) { const a = rnd() * 6.28; b.sphere(Math.cos(a) * 0.34, 0.2 + rnd() * 0.25, Math.sin(a) * 0.34, 0.035, hex('#d23a2e'), { sub: 0 }); }
  return b.done();
}

function pebbles() {
  const b = new B();
  for (const [x, z, s] of [[0, 0, 0.12], [0.2, 0.1, 0.08], [-0.15, 0.12, 0.07], [0.05, -0.18, 0.06]]) b.sphere(x, 0.02, z, s, grad(STONED, STONEL, 0, 0.1), { sub: 0, sy: 0.6, smooth: false, jit: 0.2, seed: x * 50 + 3 });
  return b.done();
}
function reeds() {
  const b = new B();
  b.P(6);
  for (let i = 0; i < 7; i++) {
    const x = ((i * 37) % 7 - 3) * 0.05, z = ((i * 53) % 5 - 2) * 0.06, h = 0.55 + (i % 3) * 0.15;
    b.box(x, 0, z, 0.025, h, 0.025, hex('#7d9a48'));
    if (i % 2) b.box(x, h, z, 0.05, 0.16, 0.05, hex('#6b4a2f'));
  }
  return b.done();
}
function mushroom() {
  const b = new B();
  for (const [x, z, s] of [[0, 0, 1], [0.14, 0.08, 0.7], [-0.1, 0.1, 0.55]]) {
    b.cyl(x, 0, z, 0.035 * s, 0.12 * s, WHITE, 6);
    b.sphere(x, 0.12 * s, z, 0.09 * s, hex('#c8382d'), { sub: 1, sy: 0.6, cut: 0 });
  }
  return b.done();
}
function stump() {
  const b = new B();
  b.cyl(0, 0, 0, 0.17, 0.24, BARK, 10, 0.15);
  b.cyl(0, 0.24, 0, 0.15, 0.006, hex('#d6b080'), 10);
  b.box(0.18, 0, 0.05, 0.28, 0.07, 0.09, BARK, 0.4).box(-0.12, 0, -0.14, 0.2, 0.06, 0.08, BARK, 2.1);
  for (let i = 0; i < 4; i++) b.box(0.3 + i * 0.08, 0, 0.2 - i * 0.05, 0.06, 0.02, 0.04, hex('#d6b080'), i);
  return b.done();
}

function shop(lv) {
  const b = new B();
  const w = 2.6 + lv * 0.15, d = 2.0;
  foundation(b, w + 0.4, d + 0.3);
  b.box(0, 0.18, 0, w, 1.15, d, [PLASTER2, PLASTER2]);
  b.box(0, 1.3, 0, w + 0.1, 0.07, d + 0.1, WOODD);
  b.gable(0, 1.37, 0, w + 0.1, 0.8, d + 0.1, PLASTER2);
  b.shingles(0, 1.37, 0, w + 0.1, 0.8, d + 0.1, TEAM, 6);
  chimney(b, w / 2 - 0.4, 1.5, -0.4, 0.8);
  // 큰 진열창 + 문
  b.window(-0.55, 0.45, d / 2, 0.8, 0.55, 0, WOODD, WIN);
  b.door(0.75, 0.18, d / 2, 0.42, 0.75, 0, hex('#8a3a2a'), WOODD);
  // 줄무늬 차양
  const n = 8, aw = (w - 0.1) / n;
  for (let i = 0; i < n; i++) b.box(-w / 2 + 0.05 + (i + 0.5) * aw, 1.0, d / 2 + 0.34, aw * 0.98, 0.04, 0.62, i % 2 ? WHITE : TEAM, 0, -0.35);
  b.box(0, 1.1, d / 2 + 0.04, w, 0.04, 0.05, WOODD);
  // 간판 (매달린 판)
  b.box(-w / 2 - 0.12, 1.55, d / 2 + 0.2, 0.04, 0.04, 0.55, IRON).box(-w / 2 - 0.12, 1.1, d / 2 + 0.4, 0.05, 0.4, 0.4, WOODL);
  b.box(-w / 2 - 0.12, 1.26, d / 2 + 0.4, 0.07, 0.1, 0.22, GOLD);
  // 진열 상자와 자루
  b.crate(-w / 2 + 0.2, 0, d / 2 + 0.35, 0.38).crate(-w / 2 + 0.65, 0, d / 2 + 0.45, 0.3, 0.4);
  b.sphere(w / 2 - 0.25, 0.14, d / 2 + 0.4, 0.2, hex('#cdb98a'), { sub: 1, jit: 0.1, sy: 0.9 });
  b.sphere(w / 2 - 0.55, 0.12, d / 2 + 0.5, 0.17, hex('#bda878'), { sub: 1, jit: 0.1, sy: 0.9 });
  b.barrel(w / 2 + 0.1, 0, 0.2, 0.9);
  b.lamp(-w / 2 - 0.3, d / 2 + 0.3);
  if (lv >= 2) b.box(0, 1.35, -d / 2 - 0.35, w * 0.5, 0.5, 0.5, PLASTER).shingles(0, 1.85, -d / 2 - 0.35, w * 0.5, 0.2, 0.5, TEAM, 2, Math.PI / 2, 0.06);
  if (lv >= 3) { b.box(w / 2 + 0.55, 0, 0.5, 0.5, 0.45, 0.9, WOODL).box(w / 2 + 0.55, 0.45, 0.5, 0.56, 0.05, 0.96, WOODD); }
  return b.done();
}
function tavern(lv) {
  const b = new B();
  const w = 3.0 + lv * 0.15, d = 2.2;
  foundation(b, w + 0.4, d + 0.3);
  b.box(0, 0.18, 0, w, 0.95, d, [STONE, STONE]);
  timberWalls(b, 0, 1.13, 0, w, 0.9, d);
  b.box(0, 1.08, 0, w + 0.1, 0.07, d + 0.1, WOODD);
  b.gable(0, 2.03, 0, w + 0.1, 0.95, d + 0.1, PLASTER2);
  b.shingles(0, 2.03, 0, w + 0.1, 0.95, d + 0.1, SLATE, 7);
  chimney(b, -w / 2 + 0.5, 2.0, -0.5, 1.0);
  b.door(0, 0.18, d / 2, 0.5, 0.85, 0, hex('#5a3320'), WOODD);
  b.box(0, 1.08, d / 2 + 0.12, 0.9, 0.05, 0.25, WOODD);
  for (const x of [-0.95, 0.95]) b.window(x, 0.5, d / 2, 0.4, 0.4, 0, WOODD, WIN, TEAM);
  for (const x of [-0.95, 0, 0.95]) b.window(x, 1.4, d / 2, 0.34, 0.36, 0, WHITE, WIN);
  b.window(w / 2, 0.5, 0.3, 0.34, 0.36, 1, WOODD, WIN); b.window(-w / 2, 0.5, 0.3, 0.34, 0.36, 3, WOODD, WIN);
  // 술통 간판 (원형)
  b.box(w / 2 + 0.25, 1.75, d / 2 + 0.3, 0.05, 0.05, 0.7, IRON);
  b.hcyl(w / 2 + 0.25, 1.35, d / 2 + 0.62, 0.22, 0.07, WOODL, 0, 12);
  b.hcyl(w / 2 + 0.25, 1.35, d / 2 + 0.62, 0.06, 0.09, GOLD, 0, 8);
  // 입구 계단과 술통, 등불
  b.box(0, 0, d / 2 + 0.25, 0.9, 0.1, 0.4, STONEL).box(0, 0.1, d / 2 + 0.15, 0.8, 0.08, 0.25, STONEL);
  b.barrel(-w / 2 + 0.2, 0, d / 2 + 0.4, 1.0).barrel(-w / 2 + 0.55, 0, d / 2 + 0.5, 0.9);
  b.barrel(-w / 2 + 0.38, 0.4, d / 2 + 0.44, 0.8);
  b.box(0.95, 0, d / 2 + 0.55, 0.9, 0.05, 0.5, WOODL).box(0.95, 0.38, d / 2 + 0.55, 0.9, 0.06, 0.5, WOODD);
  for (const x of [0.6, 1.3]) b.box(x, 0, d / 2 + 0.55, 0.06, 0.4, 0.4, WOODD);
  b.lamp(-0.7, d / 2 + 0.55);
  b.P(8); b.box(0.45, 0.95, d / 2 + 0.08, 0.1, 0.14, 0.1, LIGHT); b.P(0);
  if (lv >= 2) b.box(w / 2 + 0.5, 0, -0.2, 0.9, 0.7, 1.2, WOODD).shingles(w / 2 + 0.5, 0.7, -0.2, 0.9, 0.3, 1.2, TEAM, 3, Math.PI / 2, 0.06);
  if (lv >= 3) { b.box(0, 2.0, 0.2, 0.6, 0.5, 0.5, PLASTER).window(0, 2.15, 0.45, 0.26, 0.24, 0, WHITE, WIN); }
  return b.done();
}

export function buildModels() {
  const M = {};
  const G = (a, b2, c) => [hex(a), hex(b2), c ? hex(c) : null];
  [G('#24502a', '#5f9a48'), G('#22482c', '#4f8c48'), G('#2f6430', '#79aa52')].forEach(([bot, top], i) => { M['pine' + i] = pine(top, bot, 1 + i * 0.1, i + 1); });
  [G('#335f26', '#94c257', '#d8ec8c'), G('#3d6626', '#a9c85c', '#e4f09a'), G('#7a4a18', '#eaa83a', '#ffd77a'), G('#3f6c2a', '#8ec453', '#cfe88a')].forEach(([bot, top, hi], i) => { M['oak' + i] = oak(31 + i * 5, top, bot, hi); });
  M.birch = birch(77);
  M.stump = stump();
  M.rock = rock(5); M.rockMoss = rock(9, 'moss'); M.coal = rock(13, 'coal'); M.ore = rock(17, 'ore');
  M.person = person(new B()).done();
  M.personTool = person(new B(), { tool: true }).done();
  M.soldier = person(new B(), { soldier: true }).done();
  M.flag = (() => { const b = new B(); b.cyl(0, 0, 0, 0.04, 1.9, DARK, 6).sphere(0, 1.92, 0, 0.06, GOLD, { sub: 0 }); b.P(7); b.box(0.32, 1.4, 0, 0.62, 0.42, 0.02, TEAM); return b.done(); })();
  M.shadow = new B().disk(1, [0, 0, 0], 16, 0.03).done();
  M.border = (() => {
    const b = new B(); const s = 4;
    for (let i = 0; i < 16; i++) { const t = -s + 0.25 + i * 0.5; for (const [x, z, r] of [[t, -s + 0.08, 0], [t, s - 0.08, 0], [-s + 0.08, t, 1], [s - 0.08, t, 1]]) b.box(x, 0, z, r ? 0.08 : 0.3, 0.04, r ? 0.3 : 0.08, TEAM); }
    for (const [x, z] of [[-s, -s], [s, -s], [s, s], [-s, s]]) { b.box(x * 0.98, 0, z * 0.98, 0.16, 0.5, 0.16, STONE).box(x * 0.98, 0.5, z * 0.98, 0.2, 0.08, 0.2, TEAM); }
    return b.done();
  })();
  M.slot = new B().ring(3.6, 0.08, 0.05, TEAM).done();
  M.marker = new B().cone(0, 0, 0, 0.25, -0.5, TEAM, 4).done();
  M.arrow = (() => { const b = new B(); b.cone(0, 0, 0, 0.42, -0.7, TEAM, 8); b.cyl(0, 0, 0, 0.16, 0.6, TEAM, 8); return b.done(); })();
  M.chip = new B().box(0, -0.05, 0, 0.1, 0.1, 0.1, TEAM).done();
  M.leaf = new B().box(0, -0.01, 0, 0.16, 0.025, 0.1, TEAM).done();
  M.post = (() => { const b = new B(); b.box(0, 0, 0, 0.16, 0.5, 0.16, STONE).box(0, 0.5, 0, 0.21, 0.09, 0.21, TEAM); return b.done(); })();
  for (const [k, fn] of Object.entries({ capital, house, warehouse, sawmill, smelter, workshop, barracks, shop, tavern, tower, wall })) for (let lv = 1; lv <= 3; lv++) M[`${k}${lv}`] = fn(lv);
  Object.assign(M, blockGeos());
  M.site = site();
  M.fort = fort(); M.ruin = ruin(); M.town = town();
  M.smoke = new B().sphere(0, 0, 0, 0.28, [0.62, 0.62, 0.62], { sub: 1, jit: 0.15 }).done();
  M.grass0 = grassTuft(3, hex('#3f7a2c'), hex('#a7cf62'));
  M.grass1 = grassTuft(8, hex('#4a8230'), hex('#c3d872'), 16, 0.36);
  M.grassF = grassTuft(5, hex('#2c5424'), hex('#6f9e45'), 12, 0.48);
  M.wild = wildGrass(11);
  M.flowerW = flower(WHITE, 2); M.flowerY = flower(hex('#f2d04a'), 3); M.flowerR = flower(hex('#e0505a'), 4); M.flowerP = flower(hex('#a66ad8'), 5);
  M.dandelion = dandelion(7); M.clover = clover(9); M.fern = fern(13);
  M.bush = bush(3, true); M.bush2 = bush(19, false); M.pebbles = pebbles(); M.reeds = reeds(); M.mushroom = mushroom();
  return M;
}
