// 공예용 모델 도구: 모서리를 깎은 상자, 돌려 깎은 다리(선반 가공), 방석, 휜 봉 + 재질.
// 재질은 정점의 part 번호로 넘긴다 (gl.js 셰이더): 12·13·14 나뭇결(x·y·z 방향), 15 천, 16 금속, 17 돌, 18 윤기(도자기·칠)
import { B, hex } from './models.js';

export const MAT = { woodX: 12, woodY: 13, woodZ: 14, cloth: 15, metal: 16, stone: 17, gloss: 18 };
const woods = new Set(), mats = new Map();
const keyOf = (c) => c && !Array.isArray(c[0]) ? c.map((v) => Math.round(v * 255)).join() : '';
export const wood = (h) => { const c = hex(h); woods.add(keyOf(c)); return c; };
export const metal = (h) => { const c = hex(h); mats.set(keyOf(c), MAT.metal); return c; };
export const cloth = (h) => { const c = hex(h); mats.set(keyOf(c), MAT.cloth); return c; };
export const stone = (h) => { const c = hex(h); mats.set(keyOf(c), MAT.stone); return c; };
export const gloss = (h) => { const c = hex(h); mats.set(keyOf(c), MAT.gloss); return c; };
const isTeam = (c) => c && c[1] === 0 && c[0] === c[2] && c[0] > 0.3;

// 색을 보고 재질을 정하는 B. bevel > 0 이면 상자 모서리를 깎아 빛을 받게 한다
export class Craft extends B {
  constructor(bevel = 0) { super(); this.bevel = bevel; }
  // 이 색의 재질. axis: 나뭇결 방향 (0 x, 1 y, 2 z)
  matOf(col, axis) {
    if (this.part) return this.part;
    const c = Array.isArray(col) && Array.isArray(col[0]) ? col[1] : col, k = keyOf(c);
    if (woods.has(k)) return MAT.woodX + axis;
    return mats.get(k) || (isTeam(c) ? MAT.cloth : 0);
  }
  as(p, fn) { const q = this.part; this.part = p; fn(); this.part = q; return this; }
  dim(col, k) { const c = [col[0] * k, col[1] * k, col[2] * k], m = woods.has(keyOf(col)); if (m) woods.add(keyOf(c)); else if (mats.has(keyOf(col))) mats.set(keyOf(c), mats.get(keyOf(col))); return c; }

  box(cx, cy, cz, sx, sy, sz, col, rot = 0, tilt = 0) {
    let axis = sy >= sx && sy >= sz ? 1 : sx >= sz ? 0 : 2;
    if (axis !== 1 && Math.abs(Math.sin(rot)) > 0.7) axis = 2 - axis;
    const m = this.matOf(col, axis), mn = Math.min(sx, sy, sz);
    const c = this.bevel && mn >= 0.03 ? Math.min(this.bevel, mn * 0.24) : 0;
    return this.as(m, () => { if (c) this.chamfer(cx, cy, cz, sx, sy, sz, c, col, rot, tilt); else super.box(cx, cy, cz, sx, sy, sz, col, rot, tilt); });
  }
  chamfer(cx, cy, cz, sx, sy, sz, c, col, rot, tilt) {
    const two = Array.isArray(col) && Array.isArray(col[0]), top = two ? col[0] : col, side = two ? col[1] : col;
    const cs = Math.cos(rot), sn = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    const P = (x, y, z) => { const y2 = y * ct - z * st, z2 = y * st + z * ct; return [cx + x * cs + z2 * sn, cy + y2, cz - x * sn + z2 * cs]; };
    const H = [sx / 2, sy / 2, sz / 2], mid = P(0, sy / 2, 0);
    const V = (s, a) => { const q = [0, 1, 2].map((i) => s[i] * (H[i] - (i === a ? 0 : c))); return P(q[0], q[1] + sy / 2, q[2]); };   // 꼭짓점 s 에서 a 축 면에 있는 점
    for (let a = 0; a < 3; a++) {
      const [u, v] = [(a + 1) % 3, (a + 2) % 3];
      for (const s of [-1, 1]) {
        const q = (i, j) => { const w = [0, 0, 0]; w[a] = s; w[u] = i; w[v] = j; return w; };
        this.quad(V(q(-1, -1), a), V(q(1, -1), a), V(q(1, 1), a), V(q(-1, 1), a), a === 1 && s > 0 ? top : side, mid);
      }
      for (const i of [-1, 1]) for (const j of [-1, 1]) {   // a 축 방향 모서리
        const e = (s) => { const w = [0, 0, 0]; w[a] = s; w[u] = i; w[v] = j; return w; };
        this.quad(V(e(-1), u), V(e(1), u), V(e(1), v), V(e(-1), v), side, mid);
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) this.tri(V([x, y, z], 0), V([x, y, z], 1), V([x, y, z], 2), side, mid);
  }
  cyl(cx, cy, cz, r, h, col, seg = 10, r2 = r, cap = true) { return this.as(this.matOf(col, 1), () => super.cyl(cx, cy, cz, r, h, col, seg, r2, cap)); }
  hcyl(cx, cy, cz, r, len, col, rot = 0, seg = 8) { return this.as(this.matOf(col, Math.abs(Math.sin(rot)) > 0.7 ? 2 : 0), () => super.hcyl(cx, cy, cz, r, len, col, rot, seg)); }
  cone(cx, cy, cz, r, h, col, seg = 8, smooth = false) { return this.as(this.matOf(col, 1), () => super.cone(cx, cy, cz, r, h, col, seg, smooth)); }
  sphere(cx, cy, cz, r, col, o = {}) { return this.as(this.matOf(col, 1), () => super.sphere(cx, cy, cz, r, col, o)); }

  // 법선을 직접 준 삼각형 (겉이 보이게 감는 방향을 맞춘다)
  tn(a, b, c, na, nb, nc, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-16) return;
    if (n[0] * (na[0] + nb[0] + nc[0]) + n[1] * (na[1] + nb[1] + nc[1]) + n[2] * (na[2] + nb[2] + nc[2]) < 0) { [b, c, nb, nc] = [c, b, nc, nb]; }
    this.vert(a, na, col); this.vert(b, nb, col); this.vert(c, nc, col);
  }
  // 돌려 깎기: prof = [[반지름, 높이], …] 아래에서 위로. axis 'y' 는 세운 것, 'z' 는 앞(+z)을 보게 눕힌 것
  lathe(cx, cy, cz, prof, col, seg = 14, axis = 'y') {
    const put = (r, y, a) => axis === 'y' ? [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r] : [cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz + y];
    const nor = (nr, ny, a) => axis === 'y' ? [Math.cos(a) * nr, ny, Math.sin(a) * nr] : [Math.cos(a) * nr, Math.sin(a) * nr, ny];
    return this.as(this.matOf(col, axis === 'y' ? 1 : 2), () => {
      // 마디 법선: 완만하게 꺾이는 곳은 이웃과 섞어 매끈하게, 크게 꺾이면 모서리로 남긴다
      const seg0 = prof.slice(1).map(([r1, y1], i) => { const [r0, y0] = prof[i], L = Math.hypot(r1 - r0, y1 - y0) || 1; return [(y1 - y0) / L, -(r1 - r0) / L, L]; });
      const join = (i, j) => { const p = seg0[i], q = seg0[j]; if (!q || p[0] * q[0] + p[1] * q[1] < 0.35) return p; const x = p[0] + q[0], y = p[1] + q[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      for (let i = 0; i < prof.length - 1; i++) {
        const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
        if (Math.hypot(r1 - r0, y1 - y0) < 1e-6) continue;
        const lo = join(i, i - 1), hi = join(i, i + 1);
        for (let k = 0; k < seg; k++) {
          const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2, n0 = nor(lo[0], lo[1], a0), n1 = nor(lo[0], lo[1], a1), m0 = nor(hi[0], hi[1], a0), m1 = nor(hi[0], hi[1], a1);
          const A = put(r0, y0, a0), Bq = put(r0, y0, a1), C = put(r1, y1, a1), D = put(r1, y1, a0);
          this.tn(A, Bq, C, n0, n1, m1, col); this.tn(A, C, D, n0, m1, m0, col);
        }
      }
    });
  }
  // 폭신한 방석: 모서리가 둥근 납작한 덩어리. cy = 아래쪽 높이. e: 작을수록 네모
  cushion(cx, cy, cz, sx, sy, sz, col, { e = 0.35, rot = 0, tilt = 0, nu = 16, nv = 8 } = {}) {
    const f = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
    const cs = Math.cos(rot), sn = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    const T = (x, y, z) => { const y2 = y * ct - z * st, z2 = y * st + z * ct; return [x * cs + z2 * sn, y2, -x * sn + z2 * cs]; };
    const pt = (i, j) => {
      const a = i / nu * Math.PI * 2, b = (j / nv - 0.5) * Math.PI, cb = Math.cos(b), sb = Math.sin(b), ca = Math.cos(a), sa = Math.sin(a);
      const x = f(cb, 0.55) * f(ca, e), y = f(sb, 0.8), z = f(cb, 0.55) * f(sa, e);
      const n = T(f(cb, 1.45) * f(ca, 2 - e) / sx, f(sb, 1.2) / sy, f(cb, 1.45) * f(sa, 2 - e) / sz), l = Math.hypot(...n) || 1;
      const p = T(x * sx / 2, y * sy / 2, z * sz / 2);
      return [[cx + p[0], cy + sy / 2 + p[1], cz + p[2]], n.map((v) => v / l)];
    };
    return this.as(this.matOf(col, 0), () => {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const A = pt(i, j), Bq = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1);
        this.tn(A[0], Bq[0], C[0], A[1], Bq[1], C[1], col); this.tn(A[0], C[0], D[0], A[1], C[1], D[1], col);
      }
    });
  }
  // 휜 봉: pts 를 따라가는 둥근 막대. r 은 숫자 또는 (0..1) → 굵기
  tube(pts, r, col, seg = 7) {
    const R = typeof r === 'function' ? r : () => r, n = pts.length, rings = [];
    let up = null;
    const nz = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = nz([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (!up) up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const s = nz(cr(up, t)); up = cr(t, s);
      rings.push(Array.from({ length: seg }, (_, k) => { const q = k / seg * Math.PI * 2, d = [0, 1, 2].map((j) => s[j] * Math.cos(q) + up[j] * Math.sin(q)), rr = R(i / (n - 1)); return [[0, 1, 2].map((j) => pts[i][j] + d[j] * rr), d]; }));
    }
    const d0 = [0, 1, 2].map((j) => Math.abs(pts[n - 1][j] - pts[0][j])), axis = d0[1] >= d0[0] && d0[1] >= d0[2] ? 1 : d0[0] >= d0[2] ? 0 : 2;
    return this.as(this.matOf(col, axis), () => {
      for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
        const A = rings[i][k], Bq = rings[i][(k + 1) % seg], C = rings[i + 1][(k + 1) % seg], D = rings[i + 1][k];
        this.tn(A[0], Bq[0], C[0], A[1], Bq[1], C[1], col); this.tn(A[0], C[0], D[0], A[1], C[1], D[1], col);
      }
      for (const [i, s] of [[0, -1], [n - 1, 1]]) {
        const o = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)], t = nz([q[0] - o[0], q[1] - o[1], q[2] - o[2]]).map((v) => v * s);
        for (let k = 0; k < seg; k++) this.tn(pts[i], rings[i][k][0], rings[i][(k + 1) % seg][0], t, t, t, col);
      }
    });
  }
  // 돌려 깎은 다리 (구슬·목이 있는 모양)
  leg(x, y, z, h, r, col) {
    return this.lathe(x, y, z, [[0, 0], [r * 0.7, 0], [r * 0.85, h * 0.05], [r * 0.55, h * 0.1], [r * 0.6, h * 0.35], [r * 0.95, h * 0.62], [r * 0.6, h * 0.7], [r, h * 0.74], [r, h * 0.8], [r * 0.65, h * 0.83], [r * 1.05, h * 0.87], [r * 1.05, h]], col, 10);
  }
  legs4(w, d, h, r, col, inset = 0.05) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.leg(sx * (w / 2 - inset), 0, sz * (d / 2 - inset), h, r, col); return this; }
  // 작은 구슬일수록 성기게 (어차피 안 보임)
  ball(x, y, z, r, col, sy = 1) {
    const n = r < 0.02 ? 4 : r < 0.05 ? 5 : 8, seg = r < 0.02 ? 6 : r < 0.05 ? 9 : 14;
    return this.lathe(x, y - r * sy, z, Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * Math.PI; return [Math.max(0, Math.cos(a) * r), (Math.sin(a) + 1) * r * sy]; }), col, seg);
  }
  // 따로 만든 조각을 돌려서 (y축 rot) 옮겨 붙인다
  attach(q, x, y, z, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), v = q.v;
    for (let i = 0; i < v.length; i += 10) this.v.push(x + v[i] * c + v[i + 2] * s, y + v[i + 1], z - v[i] * s + v[i + 2] * c, v[i + 3] * c + v[i + 5] * s, v[i + 4], -v[i + 3] * s + v[i + 5] * c, v[i + 6], v[i + 7], v[i + 8], v[i + 9]);
    return this;
  }
  // 앞(+z)을 보는 액자 테두리
  frame(cx, cy, cz, w, h, t, d, col) {
    this.box(cx, cy, cz, w, t, d, col); this.box(cx, cy + h - t, cz, w, t, d, col);
    for (const s of [-1, 1]) this.box(cx + s * (w / 2 - t / 2), cy + t, cz, t, h - 2 * t, d, col);
    return this;
  }
  // 앞(+z)을 보는 짜 넣은 판 (문짝·서랍): 테두리는 나오고 가운데는 들어가고 그 안이 다시 도톰
  panel(cx, cy, cz, w, h, col, colIn, d = 0.024) {
    const t = Math.min(0.055, w * 0.16, h * 0.2);
    this.frame(cx, cy, cz, w, h, t, d, col);
    this.box(cx, cy + t, cz - d * 0.3, w - 2 * t, h - 2 * t, d * 0.4, colIn);
    if (w > 0.2 && h > 0.16) this.box(cx, cy + t * 1.7, cz - d * 0.05, w - t * 3.4, h - t * 3.4, d * 0.5, col);
    return this;
  }
}
export const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
