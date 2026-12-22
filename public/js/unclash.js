// 겹친 면 떼어 놓기. 같은 평면에서 같은 쪽을 보며 겹친 두 면(색이 다름)은 그래픽 카드가 매 프레임 어느 쪽을 그릴지
// 오락가락해서 깜빡인다(z-fighting). 나중에 만든 면(대개 장식)을 바깥쪽으로 eps 만큼 띄워 언제나 위에 오게 한다.
const MOVING = new Set([1, 2, 3, 4, 6, 7, 10, 11]);   // 움직이는 부품·잎·깃발은 그대로
const GAP = 0.0006;

export function unclash(v, eps = 0.0014) {
  const S = 10, T = 30, n = v.length / T, units = [], groups = new Map();
  // 1) 면(사각형 = 이어진 두 삼각형) 단위로 묶기
  let last = null;
  for (let i = 0; i < n; i++) {
    const o = i * T;
    if (MOVING.has(v[o + 9])) { last = null; continue; }
    const ux = v[o + 10] - v[o], uy = v[o + 11] - v[o + 1], uz = v[o + 12] - v[o + 2], wx = v[o + 20] - v[o], wy = v[o + 21] - v[o + 1], wz = v[o + 22] - v[o + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-5) { last = null; continue; }
    nx /= l; ny /= l; nz /= l;
    const d = nx * v[o] + ny * v[o + 1] + nz * v[o + 2];
    if (last && last.tris.length < 2 && last.i === i - 1 && Math.abs(last.d - d) < 1e-5 && nx * last.nx + ny * last.ny + nz * last.nz > 0.99999 && v[o + 6] === last.r && v[o + 7] === last.g && v[o + 8] === last.b) { last.tris.push(o); last.i = i; last = null; continue; }
    last = { i, tris: [o], nx, ny, nz, d, r: v[o + 6], g: v[o + 7], b: v[o + 8], lv: 0 };
    units.push(last);
  }
  for (const u of units) {
    // 평면 위 두 축과 둘레 상자
    const ax = Math.abs(u.nx), ay = Math.abs(u.ny), az = Math.abs(u.nz); u.p = ay >= ax && ay >= az ? 0 : ax >= az ? 2 : 0; u.q = ay >= ax && ay >= az ? 2 : 1;
    u.x0 = u.y0 = 1e9; u.x1 = u.y1 = -1e9;
    for (const o of u.tris) for (let k = 0; k < 3; k++) { const x = v[o + k * S + u.p], y = v[o + k * S + u.q]; if (x < u.x0) u.x0 = x; if (x > u.x1) u.x1 = x; if (y < u.y0) u.y0 = y; if (y > u.y1) u.y1 = y; }
    const key = (Math.round(u.nx * 40) + 50) * 40000 + (Math.round(u.ny * 40) + 50) * 200 + Math.round(u.nz * 40) + 50;
    let g = groups.get(key); if (!g) groups.set(key, g = new Map());
    u.bin = Math.round(u.d / 0.002);
    let c = g.get(u.bin); if (!c) g.set(u.bin, c = []);
    c.push(u);
    u.group = g;
  }
  // 2) 먼저 만든 면과 겹치면 한 층 위로
  const M = 0.002, A = new Float64Array(6), Bq = new Float64Array(6);
  const load = (out, o, p, q) => {   // 맞닿기만 한 면은 빼려고 조금 줄인다
    let mx = 0, my = 0; for (let k = 0; k < 3; k++) { out[k * 2] = v[o + k * S + p]; out[k * 2 + 1] = v[o + k * S + q]; mx += out[k * 2] / 3; my += out[k * 2 + 1] / 3; }
    for (let k = 0; k < 3; k++) { const dx = out[k * 2] - mx, dy = out[k * 2 + 1] - my, r = Math.sqrt(dx * dx + dy * dy) || 1, s = Math.max(0, 1 - M / r); out[k * 2] = mx + dx * s; out[k * 2 + 1] = my + dy * s; }
  };
  const apart = (P, Q) => {
    for (let e = 0; e < 3; e++) {
      const x0 = P[e * 2], y0 = P[e * 2 + 1], f = (e + 1) % 3, a = P[f * 2 + 1] - y0, b = x0 - P[f * 2];
      let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9;
      for (let k = 0; k < 3; k++) { const s = (P[k * 2] - x0) * a + (P[k * 2 + 1] - y0) * b, t = (Q[k * 2] - x0) * a + (Q[k * 2 + 1] - y0) * b; if (s < u0) u0 = s; if (s > u1) u1 = s; if (t < w0) w0 = t; if (t > w1) w1 = t; }
      if (u1 <= w0 || w1 <= u0) return true;
    }
    return false;
  };
  const overlap = (a, b) => { for (const s of a.tris) { load(A, s, a.p, a.q); for (const t of b.tris) { load(Bq, t, a.p, a.q); if (!apart(A, Bq) && !apart(Bq, A)) return true; } } return false; };
  let moved = 0;
  for (const u of units) {
    let lv = 0;
    for (let e = -1; e <= 1; e++) for (const w of u.group.get(u.bin + e) || []) {
      if (w.i >= u.i) break;
      if (w.lv < lv || Math.abs(w.d - u.d) > GAP || w.x1 - M <= u.x0 || u.x1 - M <= w.x0 || w.y1 - M <= u.y0 || u.y1 - M <= w.y0) continue;
      if (Math.abs(w.r - u.r) < 0.02 && Math.abs(w.g - u.g) < 0.02 && Math.abs(w.b - u.b) < 0.02) continue;
      const o = u.tris[0];   // 기울기가 조금 다른 면은 실제로 겹치는 자리의 거리로 본다
      if (Math.abs(w.nx * v[o] + w.ny * v[o + 1] + w.nz * v[o + 2] - w.d) > GAP * 2 || u.nx * w.nx + u.ny * w.ny + u.nz * w.nz < 0.999 || !overlap(u, w)) continue;
      lv = w.lv + 1;
    }
    u.lv = lv;
    if (lv) moved++;
  }
  for (const u of units) if (u.lv) for (const o of u.tris) for (let k = 0; k < 3; k++) { v[o + k * S] += u.nx * eps * u.lv; v[o + k * S + 1] += u.ny * eps * u.lv; v[o + k * S + 2] += u.nz * eps * u.lv; }
  unclash.moved = moved;
  return v;
}
