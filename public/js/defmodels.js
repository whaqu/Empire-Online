// 방어 건물 모델: 대포 진지, 근위대 초소 (한 칸 = 땅 칸 1/4, 약 3.4×3.4)
import { B, hex, TEAM } from './models.js';

const STONE = hex('#8e897e'), STONEL = hex('#b3ad9f'), STONED = hex('#6b665d'), IRON = hex('#3c3f44'), IRONL = hex('#6d727a');
const WOOD = hex('#7a4f2c'), WOODL = hex('#a77748'), SAND = hex('#c9b48a'), BRASS = hex('#c9a24a'), CLOTH = hex('#d8cfb8'), SKIN = hex('#e0b48e');

function cannon(lv) {
  const b = new B();
  // 둥근 돌 진지 + 모래주머니
  b.cyl(0, -0.1, 0, 1.55, 0.35, STONED, 18).cyl(0, 0.25, 0, 1.45, 0.06, STONE, 18);
  const ring = 10 + lv * 2;
  for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.35 && Math.cos(a) > 0) continue;   // 앞쪽(+x) 포구 자리
    b.sphere(Math.cos(a) * 1.4, 0.45, Math.sin(a) * 1.4, 0.26, SAND, { sy: 0.55, sub: 1, jit: 0.06, seed: k });
    if (lv >= 2) b.sphere(Math.cos(a + 0.2) * 1.4, 0.72, Math.sin(a + 0.2) * 1.4, 0.24, SAND, { sy: 0.5, sub: 1, jit: 0.06, seed: k + 50 });
  }
  // 포가 (바퀴 둘) + 포신
  b.box(0, 0.31, 0, 1.1, 0.28, 0.6, WOOD).box(-0.45, 0.31, 0, 0.5, 0.5, 0.5, WOODL);
  for (const sz of [-1, 1]) { b.hcyl(0.1, 0.55, sz * 0.38, 0.42, 0.1, WOOD, Math.PI / 2, 14); b.hcyl(0.1, 0.55, sz * 0.44, 0.1, 0.06, IRON, Math.PI / 2, 8); }
  const L = 1.7 + lv * 0.25;
  b.hcyl(0.35, 0.9, 0, 0.22 + lv * 0.02, L, IRON, 0, 14).hcyl(0.35 + L / 2, 0.9, 0, 0.27, 0.16, IRONL, 0, 14);
  b.hcyl(0.35 - L / 2, 0.9, 0, 0.2, 0.2, IRONL, 0, 10).sphere(0.35 - L / 2 - 0.12, 0.9, 0, 0.12, IRONL);
  b.box(0.2, 1.1, 0, 0.12, 0.08, 0.5, BRASS);
  // 포탄 더미 + 화약통
  for (let k = 0; k < 6; k++) b.sphere(-0.9 + (k % 3) * 0.24, 0.42 + Math.floor(k / 3) * 0.2, 0.75 - Math.floor(k / 3) * 0.1, 0.12, IRON);
  b.cyl(-0.9, 0.31, -0.7, 0.22, 0.45, WOOD, 10).cyl(-0.9, 0.5, -0.7, 0.23, 0.04, IRON, 10);
  // 깃발
  b.cyl(-1.2, 0.3, -1.0, 0.04, 2.2, IRON, 6);
  b.P(7).box(-1.2 + 0.4, 2.1, -1.0, 0.75, 0.45, 0.03, TEAM).P(0);
  return b.done();
}

function guard(lv) {
  const b = new B();
  // 돌 기단 + 초소 건물
  b.box(0, -0.1, 0, 3.0, 0.3, 3.0, STONED);
  b.box(-0.55, 0.2, -0.55, 1.7, 1.6 + lv * 0.25, 1.7, STONE);
  for (let k = 0; k < 4; k++) b.box(-0.55, 0.35 + k * 0.42, -0.55, 1.74, 0.04, 1.74, STONED);
  const top = 1.8 + lv * 0.25;
  b.box(-0.55, top, -0.55, 1.95, 0.14, 1.95, STONEL);
  for (const [x, z] of [[-1.4, -1.4], [0.3, -1.4], [-1.4, 0.3], [0.3, 0.3], [-0.55, -1.4], [-1.4, -0.55], [0.3, -0.55], [-0.55, 0.3]]) b.box(x, top + 0.14, z, 0.32, 0.36, 0.32, STONE);
  b.box(-0.55, 0.2, 0.31, 0.6, 1.0, 0.04, hex('#3b2a1c'));   // 문
  b.P(9).box(0.31, 1.0, -0.55, 0.04, 0.4, 0.3, hex('#2a3a4a')).P(0);
  // 망루 깃발
  b.cyl(-0.55, top + 0.14, -0.55, 0.05, 1.8, IRON, 6);
  b.P(7).box(-0.55 + 0.45, top + 1.55, -0.55, 0.85, 0.5, 0.03, TEAM).P(0);
  // 근위병 둘 (서 있는 모습) + 창
  for (const [x, z] of [[0.9, 0.6], [0.9, -0.6]]) {
    b.box(x, 0.2, z, 0.26, 0.6, 0.2, hex('#2b2f3a')).box(x, 0.8, z, 0.34, 0.55, 0.24, TEAM);
    b.sphere(x, 1.5, z, 0.15, SKIN).cyl(x, 1.6, z, 0.17, 0.25, hex('#1d1f26'), 10);   // 곰 털모자
    b.cyl(x + 0.25, 0.2, z, 0.025, 1.9, WOOD, 6).cone(x + 0.25, 2.1, z, 0.05, 0.2, IRONL, 4);
  }
  // 창 걸이·방패
  b.box(-1.25, 0.2, 0.9, 0.9, 0.08, 0.2, WOOD);
  for (let k = 0; k < 4; k++) b.cyl(-1.6 + k * 0.22, 0.2, 0.9, 0.02, 1.4, WOODL, 5);
  b.box(0.2, 0.3, 1.25, 0.5, 0.6, 0.06, TEAM).sphere(0.2, 0.6, 1.3, 0.07, BRASS);
  if (lv >= 3) b.box(-0.55, top + 0.5, -0.55, 0.6, 0.6, 0.6, CLOTH);
  return b.done();
}

export function defenseModels() {
  const M = {};
  for (let lv = 1; lv <= 3; lv++) { M['cannon' + lv] = cannon(lv); M['guard' + lv] = guard(lv); }
  return M;
}
