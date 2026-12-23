// 공장 기계를 세상에 그린다: 기계(돌아가는 부품은 셰이더), 컨베이어 위로 움직이는 짐, 편집할 때 칸·미리보기.
import { FACTORY } from '../shared/data.js';
import { solveGroup, factoryGroup, cellKey, DIRS, beltOuts, cellMap, onBeltLine } from '../shared/factory.js';
import { parcelOrigin, nodeAtTile, buildingAt, tileAt, T } from '../shared/world.js';
import { machineModels, MACHINE_KEYS, CROP_KEYS, RAIL_KEYS } from './machines.js';
import { railNet, trainAt } from '../shared/rail.js';
import { fieldGrowth } from '../shared/factory.js';
import { FARM } from '../shared/data.js';
import { now } from './state.js';
import { groundH } from './terrain.js';
import { S } from './state.js';
import { hex } from './models.js';

export const RES_COL = {
  wood: hex('#9a6a3c'), stone: hex('#9c978c'), coal: hex('#2e2d2b'), ore: hex('#9b5a3e'), fish: hex('#7aa7c7'),
  plank: hex('#d8b27a'), iron: hex('#b8c0c8'), parts: hex('#d9a93c'), gold: hex('#f0c64a'),
};
const SPIN = { woodp: 14, ironp: 2.4, split: 2, drill: 9, lumber: 14, saw: 16, asm: 2.2 };
const BELT_SPEED = 1.4;   // 짐이 움직이는 빠르기 (칸/초, 보이기용)

// 같은 땅에 다 지은 농가가 있으면 빨리 자람
export function growOf(v) { return v.b.some((b) => b && b.k === 'farm' && b.done <= now()) ? 1 + FARM.farmBoost : 1; }

// 옆에서만 받는 컨베이어는 꺾인 모양: +1 = 진행 방향의 +쪽(d+1)에서, -1 = 반대쪽, 0 = 직선
const FEEDS = new Set(['belt', 'woodp', 'orep', 'ironp', 'split', 'drill', 'lumber', 'saw', 'smelt', 'asm', 'bake', 'field']);
export function beltBend(fx, mm) {
  const [x, y, , d] = mm;
  const feeds = (q) => fx.m.some((o) => FEEDS.has(o[2]) && o[0] === x + DIRS[q][0] && o[1] === y + DIRS[q][1] && (((o[3] + 2) & 3) === q
    || (onBeltLine(o[2]) && beltOuts(cells, o).includes((q + 2) & 3))));
  const cells = cellMap(fx);
  if (feeds((d + 2) & 3)) return 0;
  const a = feeds((d + 1) & 3), b = feeds((d + 3) & 3);
  return a === b ? 0 : a ? 1 : -1;
}
export class FxView {
  constructor(r) {
    this.r = r;
    const M = machineModels();
    this.m = {}; this.g = {};
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, ...RAIL_KEYS, 'splitarm', 'fxitem', 'fxcell']) this.m[k] = r.mesh(M[k], 16);
    for (const k of MACHINE_KEYS) this.g[k] = r.mesh(M[k], 2);   // 미리보기(반투명)
    this.ver = -1; this.list = []; this.sols = new Map();
    this.edit = null;    // { i, ghost: {x,y,k,d,ok} }
    this.plant = null;   // 묘목·광맥 격자 (plantmode.js)
  }
  nodeAtFn(i) {
    const o = parcelOrigin(i);
    return (x, y) => { const n = nodeAtTile(o.x + x, o.y + y); const st = n && S.nodes.get(n.id); return n && !(st && st.g) ? n.kind : null; };
  }
  solOf(i) {
    let c = this.sols.get(i);
    if (!c || c.pv !== S.parcelVer || c.nv !== S.nodeVer) {
      const sols = solveGroup(factoryGroup(S.parcels, i).map((j) => { const u = S.parcels.get(j); return { i: j, fx: u.fx, nodeAt: this.nodeAtFn(j), grow: growOf(u) }; }));
      for (const [j, s] of sols) this.sols.set(j, { pv: S.parcelVer, nv: S.nodeVer, s });
      c = this.sols.get(i);
    }
    return c.s;
  }
  // 그릴 때 보는 칸: 내 땅 + 이어진 옆 땅의 경계 칸 (꺾임·갈래가 땅을 넘어도 맞게)
  viewOf(i, fx) {
    const o = parcelOrigin(i), m = [...fx.m];
    for (const j of factoryGroup(S.parcels, i)) {
      if (j === i) continue;
      const p = parcelOrigin(j);
      for (const q of S.parcels.get(j).fx.m) {
        const x = q[0] + p.x - o.x, y = q[1] + p.y - o.y;
        if (x >= -2 && x <= 9 && y >= -2 && y <= 9) { const c = q.slice(); c[0] = x; c[1] = y; m.push(c); }
      }
    }
    return { m };
  }
  update(t, inView) {
    const r = this.r, m = this.m;
    if (this.ver !== S.parcelVer) {
      this.ver = S.parcelVer;
      this.lines = railNet(S.parcels).filter((l) => l.T);
      this.railCells = new Set();
      for (const [i, v] of S.parcels) if (v.fx) { const o = parcelOrigin(i); for (const q of v.fx.m) if (q[2] === 'rail' || q[2] === 'station') this.railCells.add((o.y + q[1]) * 4096 + o.x + q[0]); }
      this.list = [];
      for (const [i, v] of S.parcels) if (v.fx && v.fx.m && v.fx.m.length) this.list.push(i);
      if (this.edit && !this.list.includes(this.edit.i)) this.list.push(this.edit.i);
    }
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, ...RAIL_KEYS, 'splitarm', 'fxitem', 'fxcell']) r.begin(m[k]);
    for (const k of MACHINE_KEYS) r.begin(this.g[k]);
    const col = (i) => { const v = S.parcels.get(i); const n = v && v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null; return n ? hex(n.color) : hex('#8f7f62'); };
    for (const i of this.list) {
      const v = S.parcels.get(i);
      if (!v) continue;
      const o = parcelOrigin(i);
      if (!inView(o.x + 4, o.y + 4)) continue;
      const fx = v.fx || { m: [] };
      const sol = this.solOf(i), tc = col(i), view = this.viewOf(i, fx), map = cellMap(view);
      for (const mm of fx.m) {
        const [x, y, k, d] = mm, cx = o.x + x + 0.5, cz = o.y + y + 0.5, gy = groundH(cx, cz);
        if (k === 'rail' || k === 'station') {
          // 이웃 선로 쪽으로 반쪽씩 (모퉁이·갈림길 저절로)
          const wx = o.x + x, wy = o.y + y;
          r.add(m.railhub, cx, gy, cz, 0, 1, 1, 1, 1);
          let any = false;
          for (let q = 0; q < 4; q++) if (this.railCells.has((wy + DIRS[q][1]) * 4096 + wx + DIRS[q][0])) { any = true; r.add(m.railhalf, cx, gy, cz, -q * Math.PI / 2, 1, 1, 1, 1); }
          if (!any) r.add(m.railhalf, cx, gy, cz, -d * Math.PI / 2, 1, 1, 1, 1);
          if (k === 'station') r.add(m.station, cx, gy, cz, -d * Math.PI / 2, tc[0], tc[1], tc[2], 1);
          continue;
        }
        const st = sol.mach.get(y * 8 + x);
        const run = k === 'belt' || k === 'split' || k === 'box' || k === 'sell' || (st && st.ok);
        const sp = run && SPIN[k] ? SPIN[k] : 0;
        const piv = k === 'lumber' ? [0.42, -0.05] : k === 'saw' ? [0.6, 0.12] : [0, 0];
        const line = onBeltLine(k);
        const bend = line ? beltBend(view, mm) : 0;
        const mk = bend ? (bend > 0 ? 'beltp' : 'beltm') : k;
        if (line) r.add(m[bend ? mk : 'belt'], cx, gy, cz, -d * Math.PI / 2, tc[0], tc[1], tc[2], 1);   // 밑의 컨베이어
        if (k !== 'belt') r.add(m[k], cx, gy, cz, -d * Math.PI / 2, tc[0], tc[1], tc[2], 1, sp, piv[0], piv[1]);
        else if (!line) r.add(m[mk], cx, gy, cz, -d * Math.PI / 2, tc[0], tc[1], tc[2], 1);
        if (line) { for (const q2 of beltOuts(map, mm)) if (q2 !== (d & 3) && map.has(cellKey(x + DIRS[q2][0], y + DIRS[q2][1]))) r.add(m.splitarm, cx, gy, cz, -q2 * Math.PI / 2, tc[0], tc[1], tc[2], 1); }
        if (k === 'field' && mm[4]) {
          // 작물: 자동 밭은 늘 무르익은 모습이 오르내림, 손 밭은 심은 뒤 자란 만큼
          const g = st && st.auto ? 0.65 + 0.35 * Math.abs(Math.sin(t * 0.3 + x + y)) : fieldGrowth(mm, now(), growOf(v));
          const ripe = g >= 1, sc = 0.25 + 0.75 * g;
          const col = mm[4] === 'wheat' ? (ripe ? [0.92, 0.74, 0.3] : [0.45 + 0.3 * g, 0.62, 0.25]) : [0.3 + 0.1 * g, 0.55, 0.22];
          r.add(m['crop' + mm[4]], cx, gy + 0.04, cz, (x * 7 + y * 3) % 4 * 0.2, col[0], col[1], col[2], sc);
        }
        if (!line) continue;
        // 컨베이어 위 짐: 흐름(개/초)에 맞춰 간격을 두고 움직인다
        const L = sol.load.get(y * 8 + x);
        if (!L || L.n <= 0) continue;
        const gap = Math.max(0.28, BELT_SPEED / L.n), ress = Object.keys(L.r), outs = Object.keys(L.o);
        const ph = ((t * BELT_SPEED) % gap + gap) % gap;
        let q = 0;
        for (let s = ph; s < 1; s += gap, q++) {
          const list = s < 0.5 ? ress : outs;   // 가공기를 지나면 바뀐 물건
          const rk = list[q % list.length], c2 = RES_COL[rk] || RES_COL.stone, u = s - 0.5;
          let px = u, pz = 0;
          if (bend) { px = 0.5 - 0.5 * Math.cos(s * Math.PI / 2); pz = bend * 0.5 * (1 - Math.sin(s * Math.PI / 2)); }
          const S2 = DIRS[(d + 1) & 3];
          r.add(m.fxitem, cx + DIRS[d][0] * px + S2[0] * pz, gy + 0.19, cz + DIRS[d][1] * px + S2[1] * pz, d * 0.3, c2[0], c2[1], c2[2], 1);
        }
      }
    }
    // 기차: 노선마다 한 대 (기관차 + 화차 둘). 위치는 시각으로 정해짐 → 모두에게 같게 보임
    this.smoke = [];
    for (const line of this.lines || []) {
      const tr = trainAt(line, Date.now() / 1000);
      if (!tr || !inView(tr.x, tr.y)) continue;
      const P = line.path, n = P.length;
      // 경로 위 s 위치 → 점 (고리 모양으로 감김)
      const sOf = tr.k + (tr.stop ? 0 : Math.hypot(tr.x - P[tr.k][0], tr.y - P[tr.k][1]));
      const at = (sv) => { sv = ((sv % (n - 1)) + (n - 1)) % (n - 1); const k = Math.floor(sv), f = sv - k, a = P[k], b = P[Math.min(n - 1, k + 1)]; return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, ang: Math.atan2(b[0] - a[0], b[1] - a[1]) }; };
      const v0 = S.parcels.get(line.stations[0].st.i), tc = col(line.stations[0].st.i);
      const loc = at(sOf), lgy = groundH(loc.x, loc.y);
      r.add(m.loco, loc.x, lgy + 0.06, loc.y, loc.ang, tc[0], tc[1], tc[2], 1);
      for (let w = 1; w <= 2; w++) { const q = at(sOf - w * 1.45); r.add(m.wagon, q.x, groundH(q.x, q.y) + 0.06, q.y, q.ang, tc[0], tc[1], tc[2], 1); }
      this.smoke.push([loc.x + Math.sin(loc.ang) * 0.65, lgy + 1.35, loc.y + Math.cos(loc.ang) * 0.65, tr.stop ? 0.4 : 0.7, 1.4]);
      void v0;
    }
    // 편집: 칸 표시와 미리보기
    const e = this.edit;
    if (e) {
      const o = parcelOrigin(e.i), v = S.parcels.get(e.i), fx = (v && v.fx) || { m: [] };
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const cx = o.x + x + 0.5, cz = o.y + y + 0.5;
        const used = fx.m.some((mm) => mm[0] === x && mm[1] === y);
        const blocked = buildingAt(cx, cz) || tileAt(cx, cz) === T.WATER;
        const c = used ? [0.95, 0.75, 0.3] : blocked ? [0.8, 0.25, 0.2] : [0.85, 0.92, 1];
        m.fxcell.count < 99999 && r.add(m.fxcell, cx, groundH(cx, cz) + 0.02, cz, 0, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, 1);
      }
      for (const c of e.path || []) {   // 끌어서 까는 길 미리보기
        const cx = o.x + c.x + 0.5, cz = o.y + c.y + 0.5, col3 = c.ok ? [0.45, 1, 0.55] : [1, 0.35, 0.3];
        r.add(m.belt, cx, groundH(cx, cz) + 0.08, cz, -c.d * Math.PI / 2, col3[0], col3[1], col3[2], 1);
      }
      if (e.sel) { const cx = o.x + e.sel.x + 0.5, cz = o.y + e.sel.y + 0.5; r.add(m.fxcell, cx, groundH(cx, cz) + 0.05, cz, 0, 1, 0.95, 0.45, 1); }
      const gh = e.ghost;
      if (gh && gh.k && this.g[gh.k]) {
        const cx = o.x + gh.x + 0.5, cz = o.y + gh.y + 0.5;
        const c = gh.ok ? [0.45, 1, 0.55] : [1, 0.35, 0.3];
        r.add(this.g[gh.k], cx, groundH(cx, cz) + 0.01, cz, -gh.d * Math.PI / 2, c[0], c[1], c[2], 1);
      }
    }
    if (this.plant) {
      const g = this.plant.view();
      for (const c of g.cells) {
        const cx = c.tx + 0.5, cz = c.ty + 0.5;
        const col2 = !c.why ? [0.2, 0.62, 0.25] : c.why === 'land' || c.why === 'far' ? [0.3, 0.3, 0.3] : [0.62, 0.16, 0.12];
        r.add(m.fxcell, cx, groundH(cx, cz) + 0.03, cz, 0, col2[0], col2[1], col2[2], 1);
      }
      if (g.sel) {   // 고른 칸: 밝게, 살짝 떠서 깜빡임 없이
        const cx = g.sel.tx + 0.5, cz = g.sel.ty + 0.5, y = groundH(cx, cz);
        for (const dy of [0.09, 0.15]) r.add(m.fxcell, cx, y + dy, cz, 0, 1, 0.95, 0.45, 1);
      }
    }
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, ...RAIL_KEYS, 'splitarm', 'fxitem', 'fxcell']) r.upload(m[k]);
    for (const k of MACHINE_KEYS) r.upload(this.g[k]);
  }
  shadow() { for (const k of [...MACHINE_KEYS, ...CROP_KEYS, 'station', 'loco', 'wagon']) this.r.shadowDraw(this.m[k]); }
  draw() {
    const r = this.r;
    for (const k of MACHINE_KEYS) r.draw(this.m[k]);
    for (const k of CROP_KEYS) r.draw(this.m[k], 0, 1, false);
    for (const k of RAIL_KEYS) r.draw(this.m[k]);
    r.draw(this.m.splitarm);
    r.draw(this.m.fxitem);
  }
  // 편집용 반투명 칸·미리보기 (땅을 그린 뒤에)
  drawEdit() {
    const r = this.r;
    if (this.plant) r.draw(this.m.fxcell, 0, 0.42, false);
    if (this.edit) { r.draw(this.m.fxcell, 0, 0.38, false); for (const k of MACHINE_KEYS) r.draw(this.g[k], 0, 0.55, false); }
  }
}
export { FACTORY };
