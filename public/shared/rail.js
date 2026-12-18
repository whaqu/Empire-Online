// 철도망 계산 (서버·브라우저 공통, 순수 함수).
// parcels: Map(i → {o, fx}) . 선로 칸을 세상 좌표로 모아 이어진 덩어리(노선)를 찾고, 역 순서대로 왕복 경로를 만든다.
import { RAIL } from './data.js';
import { parcelOrigin } from './world.js';

const K = (x, y) => y * 4096 + x;
const N4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function railNet(parcels) {
  const cells = new Map();   // K → { x, y, st: station 정보 또는 null }
  for (const [i, v] of parcels) {
    if (!v.fx || !v.fx.m) continue;
    const o = parcelOrigin(i);
    for (const mm of v.fx.m) {
      if (mm[2] !== 'rail' && mm[2] !== 'station') continue;
      const x = o.x + mm[0], y = o.y + mm[1];
      cells.set(K(x, y), { x, y, st: mm[2] === 'station' ? { i, lx: mm[0], ly: mm[1], mode: mm[4] || 'load', m: mm, o: v.o } : null });
    }
  }
  const seen = new Set(), lines = [];
  for (const [k0, c0] of cells) {
    if (seen.has(k0)) continue;
    // 덩어리 모으기 (BFS) — 역은 만나는 순서대로
    const comp = [], stations = [], q = [c0];
    seen.add(k0);
    while (q.length) {
      const c = q.shift();
      comp.push(c);
      if (c.st) stations.push(c);
      for (const [dx, dy] of N4) {
        const k = K(c.x + dx, c.y + dy), n = cells.get(k);
        if (n && !seen.has(k)) { seen.add(k); q.push(n); }
      }
    }
    if (stations.length < 2) { lines.push({ cells: comp, stations, path: [], len: 0, T: 0 }); continue; }
    // 역 순서: 첫 역에서 가장 먼 역을 끝으로 잡고, 그 끝에서 가까운 순
    const dist = (from) => { const d = new Map([[K(from.x, from.y), 0]]), qq = [from]; while (qq.length) { const c = qq.shift(), dc = d.get(K(c.x, c.y)); for (const [dx, dy] of N4) { const k = K(c.x + dx, c.y + dy), n = cells.get(k); if (n && !d.has(k)) { d.set(k, dc + 1); qq.push(n); } } } return d; };
    let d0 = dist(stations[0]);
    const end = stations.reduce((a, b) => (d0.get(K(b.x, b.y)) > d0.get(K(a.x, a.y)) ? b : a));
    const dEnd = dist(end);
    stations.sort((a, b) => dEnd.get(K(a.x, a.y)) - dEnd.get(K(b.x, b.y)));
    // 역과 역 사이 가장 짧은 길 이어 붙이기
    const route = (a, b) => {
      const prev = new Map([[K(a.x, a.y), null]]), qq = [a];
      while (qq.length) { const c = qq.shift(); if (c === b) break; for (const [dx, dy] of N4) { const k = K(c.x + dx, c.y + dy), n = cells.get(k); if (n && !prev.has(k)) { prev.set(k, c); qq.push(n); } } }
      const out = []; let c = b; while (c) { out.push([c.x + 0.5, c.y + 0.5]); c = prev.get(K(c.x, c.y)); }
      return out.reverse();
    };
    let path = [];
    for (let s = 0; s + 1 < stations.length; s++) { const seg = route(stations[s], stations[s + 1]); path = path.concat(s ? seg.slice(1) : seg); }
    const there = path.length - 1;
    const full = path.concat(path.slice(0, -1).reverse().slice(0));   // 왕복
    const len = there * 2;
    const T = len / RAIL.speed + stations.length * 2 * RAIL.dwell;
    lines.push({ cells: comp, stations, path: full, len, T, there });
  }
  return lines;
}

// 기차 위치: 시각 t(초) → {x, y, ang, stop}. 역마다 dwell 초 멈춘다
export function trainAt(line, t) {
  if (!line.T || line.path.length < 2) return null;
  const P = line.path, stopsAt = new Set();
  // 역 칸 위치 (왕복 경로 안 인덱스)
  for (let k = 0; k < P.length; k++) if (line.stations.some((s) => s.x + 0.5 === P[k][0] && s.y + 0.5 === P[k][1])) stopsAt.add(k);
  let tt = ((t % line.T) + line.T) % line.T;
  for (let k = 0; k < P.length - 1; k++) {
    if (stopsAt.has(k)) { if (tt < RAIL.dwell) return { x: P[k][0], y: P[k][1], ang: Math.atan2(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]), stop: true, k }; tt -= RAIL.dwell; }
    const step = 1 / RAIL.speed;
    if (tt < step) { const f = tt / step; return { x: P[k][0] + (P[k + 1][0] - P[k][0]) * f, y: P[k][1] + (P[k + 1][1] - P[k][1]) * f, ang: Math.atan2(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]), stop: false, k }; }
    tt -= step;
  }
  const L = P[P.length - 1];
  return { x: L[0], y: L[1], ang: 0, stop: true, k: P.length - 1 };
}
