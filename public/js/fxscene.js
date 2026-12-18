// 공장 기계를 세상에 그린다: 기계(돌아가는 부품은 셰이더), 컨베이어 위로 움직이는 짐, 편집할 때 칸·미리보기.
import { FACTORY } from '../shared/data.js';
import { solve, DIRS } from '../shared/factory.js';
import { parcelOrigin, nodeAtTile, buildingAt, tileAt, T } from '../shared/world.js';
import { machineModels, MACHINE_KEYS, CROP_KEYS } from './machines.js';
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
const SPIN = { drill: 9, lumber: 14, saw: 16, asm: 2.2 };
const BELT_SPEED = 1.4;   // 짐이 움직이는 빠르기 (칸/초, 보이기용)

// 같은 땅에 다 지은 농가가 있으면 빨리 자람
export function growOf(v) { return v.b.some((b) => b && b.k === 'farm' && b.done <= now()) ? 1 + FARM.farmBoost : 1; }

export class FxView {
  constructor(r) {
    this.r = r;
    const M = machineModels();
    this.m = {}; this.g = {};
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, 'fxitem', 'fxcell']) this.m[k] = r.mesh(M[k], 16);
    for (const k of MACHINE_KEYS) this.g[k] = r.mesh(M[k], 2);   // 미리보기(반투명)
    this.ver = -1; this.list = []; this.sols = new Map();
    this.edit = null;    // { i, ghost: {x,y,k,d,ok} }
  }
  nodeAtFn(i) {
    const o = parcelOrigin(i);
    return (x, y) => { const n = nodeAtTile(o.x + x, o.y + y); const st = n && S.nodes.get(n.id); return n && !(st && st.g) ? n.kind : null; };
  }
  solOf(i, v) {
    let c = this.sols.get(i);
    if (!c || c.v !== v.fx || c.nv !== S.nodeVer) { c = { v: v.fx, nv: S.nodeVer, s: solve(v.fx, this.nodeAtFn(i), { grow: growOf(v) }) }; this.sols.set(i, c); }
    return c.s;
  }
  update(t, inView) {
    const r = this.r, m = this.m;
    if (this.ver !== S.parcelVer) {
      this.ver = S.parcelVer;
      this.list = [];
      for (const [i, v] of S.parcels) if (v.fx && v.fx.m && v.fx.m.length) this.list.push(i);
      if (this.edit && !this.list.includes(this.edit.i)) this.list.push(this.edit.i);
    }
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, 'fxitem', 'fxcell']) r.begin(m[k]);
    for (const k of MACHINE_KEYS) r.begin(this.g[k]);
    const col = (i) => { const v = S.parcels.get(i); const n = v && v.o.startsWith('n:') ? S.nations.get(v.o.slice(2)) : null; return n ? hex(n.color) : hex('#8f7f62'); };
    for (const i of this.list) {
      const v = S.parcels.get(i);
      if (!v) continue;
      const o = parcelOrigin(i);
      if (!inView(o.x + 4, o.y + 4)) continue;
      const fx = v.fx || { m: [] };
      const sol = this.solOf(i, v), tc = col(i);
      for (const mm of fx.m) {
        const [x, y, k, d] = mm, cx = o.x + x + 0.5, cz = o.y + y + 0.5, gy = groundH(cx, cz);
        const st = sol.mach.get(y * 8 + x);
        const run = k === 'belt' || k === 'box' || k === 'sell' || (st && st.ok);
        const sp = run && SPIN[k] ? SPIN[k] : 0;
        const piv = k === 'lumber' ? [0.42, -0.05] : k === 'saw' ? [0.6, 0.12] : [0, 0];
        r.add(m[k], cx, gy, cz, -d * Math.PI / 2, tc[0], tc[1], tc[2], 1, sp, piv[0], piv[1]);
        if (k === 'field' && mm[4]) {
          // 작물: 자동 밭은 늘 무르익은 모습이 오르내림, 손 밭은 심은 뒤 자란 만큼
          const g = st && st.auto ? 0.65 + 0.35 * Math.abs(Math.sin(t * 0.3 + x + y)) : fieldGrowth(mm, now(), growOf(v));
          const ripe = g >= 1, sc = 0.25 + 0.75 * g;
          const col = mm[4] === 'wheat' ? (ripe ? [0.92, 0.74, 0.3] : [0.45 + 0.3 * g, 0.62, 0.25]) : [0.3 + 0.1 * g, 0.55, 0.22];
          r.add(m['crop' + mm[4]], cx, gy + 0.04, cz, (x * 7 + y * 3) % 4 * 0.2, col[0], col[1], col[2], sc);
        }
        if (k !== 'belt') continue;
        // 컨베이어 위 짐: 흐름(개/초)에 맞춰 간격을 두고 움직인다
        const L = sol.load.get(y * 8 + x);
        if (!L || L.n <= 0) continue;
        const gap = Math.max(0.28, BELT_SPEED / L.n), ress = Object.keys(L.r);
        const ph = ((t * BELT_SPEED) % gap + gap) % gap;
        let q = 0;
        for (let s = ph; s < 1; s += gap, q++) {
          const rk = ress[q % ress.length], c2 = RES_COL[rk] || RES_COL.stone, u = s - 0.5;
          r.add(m.fxitem, cx + DIRS[d][0] * u, gy + 0.19, cz + DIRS[d][1] * u, d * 0.3, c2[0], c2[1], c2[2], 1);
        }
      }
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
      const gh = e.ghost;
      if (gh && gh.k && this.g[gh.k]) {
        const cx = o.x + gh.x + 0.5, cz = o.y + gh.y + 0.5;
        const c = gh.ok ? [0.45, 1, 0.55] : [1, 0.35, 0.3];
        r.add(this.g[gh.k], cx, groundH(cx, cz) + 0.01, cz, -gh.d * Math.PI / 2, c[0], c[1], c[2], 1);
      }
    }
    for (const k of [...MACHINE_KEYS, ...CROP_KEYS, 'fxitem', 'fxcell']) r.upload(m[k]);
    for (const k of MACHINE_KEYS) r.upload(this.g[k]);
  }
  shadow() { for (const k of [...MACHINE_KEYS, ...CROP_KEYS]) this.r.shadowDraw(this.m[k]); }
  draw() {
    const r = this.r;
    for (const k of MACHINE_KEYS) r.draw(this.m[k]);
    for (const k of CROP_KEYS) r.draw(this.m[k], 0, 1, false);
    r.draw(this.m.fxitem);
    if (this.edit) { r.draw(this.m.fxcell, 0, 0.38, false); for (const k of MACHINE_KEYS) r.draw(this.g[k], 0, 0.55, false); }
  }
}
export { FACTORY };
