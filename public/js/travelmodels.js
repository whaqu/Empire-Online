// 🐎⛴ 말·마차·상인·항구·배 (절차 모델, 외부 에셋 없음). 앞 = +z.
import { B, hex, TEAM } from './models.js';

const COAT = hex('#8b5a32'), DARK = hex('#3d2718'), MANE = hex('#2a1b12'), HOOF = hex('#1d1712'), MUZZLE = hex('#c9a882');
const WOOD = hex('#8a5a33'), WOODL = hex('#b98a55'), WOODD = hex('#5a3a22'), IRON = hex('#55585f'), CLOTH = hex('#e8dcc0');
const RED = hex('#a93f32'), WHITE = hex('#f2efe6'), NAVY = hex('#2c3f5c'), GLASS = hex('#ffd98a'), ROPE = hex('#c9b48a');

function horseGeo() {
  const b = new B();
  b.box(0, 0.42, 0, 0.36, 0.34, 0.92, COAT);                      // 몸통
  b.box(0, 0.46, 0.34, 0.4, 0.34, 0.3, COAT);                     // 가슴
  b.box(0, 0.68, 0.52, 0.2, 0.42, 0.22, COAT, 0, 0.45);           // 목
  b.box(0, 1.0, 0.76, 0.22, 0.2, 0.34, COAT);                     // 머리
  b.box(0, 0.99, 0.97, 0.18, 0.15, 0.12, MUZZLE);
  for (const sx of [-1, 1]) { b.box(sx * 0.07, 1.2, 0.66, 0.05, 0.12, 0.05, COAT); b.box(sx * 0.115, 1.1, 0.82, 0.02, 0.04, 0.05, HOOF); }
  b.box(0, 0.82, 0.42, 0.07, 0.42, 0.14, MANE, 0, 0.45);          // 갈기
  b.box(0, 1.19, 0.73, 0.1, 0.06, 0.12, MANE);
  b.box(0, 0.38, -0.54, 0.1, 0.4, 0.1, MANE, 0, 0.35);            // 꼬리
  b.box(0, 0.755, -0.05, 0.4, 0.05, 0.38, TEAM);                  // 안장 깔개
  b.box(0, 0.8, -0.05, 0.3, 0.07, 0.28, DARK);                    // 안장
  for (const sx of [-1, 1]) for (const z of [-0.34, 0.34]) {      // 다리 (달릴 때 흔들림)
    b.P((sx > 0) === (z > 0) ? 1 : 2);
    b.box(sx * 0.12, 0.08, z, 0.1, 0.4, 0.11, COAT);
    b.box(sx * 0.12, 0, z, 0.12, 0.09, 0.13, HOOF);
    b.P(0);
  }
  return b.done();
}
function wheel(b, x, z) {
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI; b.box(x, 0.27 - Math.cos(a) * 0.25, z - Math.sin(a) * 0.25, 0.035, Math.cos(a) * 0.5, 0.045, WOODL, 0, a); }
  b.box(x, 0.22, z, 0.1, 0.1, 0.1, IRON);
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; b.box(x, 0.24 + Math.sin(a) * 0.27, z + Math.cos(a) * 0.27, 0.07, 0.07, 0.11, WOODD); }
}
function cartGeo() {
  const b = new B();
  b.box(0, 0.34, -1.35, 0.72, 0.08, 1.0, WOODL);
  for (const sx of [-1, 1]) { b.box(sx * 0.36, 0.42, -1.35, 0.05, 0.22, 1.0, WOOD); wheel(b, sx * 0.45, -1.45); b.box(sx * 0.24, 0.42, -0.5, 0.04, 0.04, 0.95, WOODD); }
  b.box(0, 0.42, -1.83, 0.72, 0.22, 0.05, WOOD);
  b.box(0, 0.42, -0.87, 0.72, 0.28, 0.05, WOOD);
  b.box(-0.12, 0.42, -1.5, 0.3, 0.26, 0.3, CLOTH); b.box(0.16, 0.42, -1.2, 0.26, 0.22, 0.26, WOODD);
  b.box(0.36, 0.56, -1.35, 0.06, 0.05, 0.9, TEAM); b.box(-0.36, 0.56, -1.35, 0.06, 0.05, 0.9, TEAM);
  return b.done();
}
// 마차 상인: 줄무늬 천막 가판 + 상인 + 여물통 (말 한 마리는 따로 그려 옆에 둔다)
function stallGeo() {
  const b = new B();
  for (const sx of [-0.7, 0.7]) for (const sz of [-0.45, 0.45]) b.cyl(sx, 0, sz, 0.05, 1.5, WOODD, 6);
  for (let k = 0; k < 6; k++) b.box(-0.625 + k * 0.25, 1.5, 0, 0.25, 0.08, 1.15, k % 2 ? CLOTH : RED, 0, 0.12);
  b.box(0, 0, 0.35, 1.3, 0.55, 0.28, WOOD); b.box(0, 0.55, 0.35, 1.42, 0.06, 0.4, WOODL);
  b.box(0, 0, -0.15, 0.3, 0.62, 0.22, NAVY); b.box(0, 0.62, -0.15, 0.24, 0.24, 0.24, MUZZLE); b.box(0, 0.86, -0.15, 0.36, 0.05, 0.36, DARK); b.box(0, 0.9, -0.15, 0.22, 0.14, 0.22, DARK);
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; b.box(0.36 + Math.cos(a) * 0.11, 0.7 + Math.sin(a) * 0.11, 0.5, 0.05, 0.05, 0.03, IRON); }   // 편자 간판
  b.box(-0.35, 0.61, 0.35, 0.2, 0.12, 0.2, hex('#d9b45a'));
  return b.done();
}
// 부두: 뭍(0)에서 바다 쪽(+z)으로 뻗은 널다리. y=0 이 널판 윗면
function pierGeo() {
  const b = new B();
  for (let k = 0; k < 14; k++) b.box(0, -0.07, -0.6 + k * 0.3, 1.3, 0.07, 0.27, k % 3 ? WOODL : WOOD);
  for (const sx of [-0.62, 0.62]) for (let k = 0; k < 5; k++) b.cyl(sx, -0.8, -0.5 + k * 0.95, 0.08, 1.05, WOODD, 7);
  b.cyl(-0.45, 0, 3.2, 0.07, 0.22, IRON, 8); b.cyl(0.45, 0, 1.4, 0.07, 0.22, IRON, 8);
  b.cyl(0.72, 0, -0.55, 0.05, 1.5, WOODD, 6); b.box(0.72, 1.45, -0.55, 0.22, 0.24, 0.22, IRON); b.P(8); b.box(0.72, 1.49, -0.55, 0.16, 0.16, 0.24, GLASS); b.P(0);
  b.box(0.72, 1.0, -0.35, 0.03, 0.26, 0.4, TEAM);
  return b.done();
}
function signGeo() {
  const b = new B();
  b.cyl(0, 0, 0, 0.05, 1.0, WOODD, 6); b.box(0, 0.68, 0, 0.7, 0.34, 0.07, WOODL);
  b.box(0, 0.74, 0.045, 0.06, 0.22, 0.01, NAVY); b.box(0, 0.76, 0.045, 0.3, 0.04, 0.01, NAVY); b.box(0, 0.73, 0.045, 0.22, 0.04, 0.01, NAVY);   // 닻
  return b.done();
}
function ferryGeo(big) {
  const b = new B(), W = big ? 1.7 : 1.25, L = big ? 4.2 : 2.8;
  b.box(0, -0.18, 0, W * 0.7, 0.18, L * 0.92, big ? RED : WOODD);
  b.box(0, 0, 0, W, 0.26, L, big ? WHITE : WOOD);
  for (const sx of [-1, 1]) {
    b.box(sx * W * 0.24, 0, L / 2 + 0.18, W * 0.46, 0.26, 0.5, big ? WHITE : WOOD, sx * 0.6);
    b.box(sx * W * 0.5, 0.2, 0, 0.05, 0.07, L, TEAM);
    for (let k = 0; k < 7; k++) b.box(sx * W * 0.48, 0.26, -L * 0.42 + k * L * 0.14, 0.04, 0.22, 0.04, IRON);
    b.box(sx * W * 0.48, 0.46, 0, 0.04, 0.03, L * 0.9, IRON);
  }
  const cz = -L * 0.2;
  b.box(0, 0.26, cz, W * 0.68, 0.5, L * 0.36, WHITE);
  b.box(0, 0.76, cz, W * 0.74, 0.06, L * 0.4, big ? NAVY : RED);
  b.P(8); for (const sx of [-1, 1]) for (let k = 0; k < (big ? 5 : 3); k++) b.box(sx * W * 0.345, 0.44, cz - L * 0.13 + k * (big ? 0.25 : 0.28), 0.02, 0.16, 0.14, GLASS); b.P(0);
  if (big) {
    b.box(0, 0.82, cz, W * 0.48, 0.4, L * 0.24, WHITE); b.box(0, 1.22, cz, W * 0.54, 0.05, L * 0.27, NAVY);
    b.P(8); for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) b.box(sx * W * 0.245, 0.96, cz - L * 0.08 + k * 0.2, 0.02, 0.13, 0.11, GLASS); b.P(0);
    b.cyl(0, 1.27, cz - 0.25, 0.16, 0.5, RED, 10); b.cyl(0, 1.77, cz - 0.25, 0.17, 0.1, DARK, 10);
  } else b.cyl(0, 0.82, cz, 0.12, 0.45, DARK, 10);
  b.cyl(0, 0.26, L * 0.3, 0.035, big ? 1.5 : 1.0, WOODD, 6);
  b.P(7); b.box(0.18, big ? 1.5 : 1.04, L * 0.3, 0.34, 0.2, 0.02, TEAM); b.P(0);
  b.box(0, 0.27, L * 0.12, W * 0.5, 0.16, 0.2, WOODL); b.box(0.2, 0.27, L * 0.4, 0.2, 0.08, 0.2, ROPE);
  return b.done();
}
export function travelModels() {
  return { horse: horseGeo(), cart: cartGeo(), stall: stallGeo(), pier: pierGeo(), sign: signGeo(), ferry: ferryGeo(false), cruise: ferryGeo(true) };
}
