// 마을·요새에 놓인 물건의 몸통 (지나갈 수 없음). 서버·브라우저 공통.
// 모양은 js/models.js 의 town()·fort() 와 같은 자리 — tests/props.test.js 가 그림과 어긋나지 않았는지 검사한다.
// 원 { x, y, r } 또는 돌린 네모 { x, y, hw, hd, c, s } (c·s = 회전). 좌표는 그 물건의 가운데 기준.
const PAD = 0.18;   // 사람 몸 두께
const circle = (x, y, r) => ({ x, y, r: r + PAD });
// 모델의 b.box(…, rot) 과 같은 회전. (dx, dz) = 돌리기 전 가운데에서 어긋난 만큼
const rect = (x, y, w, d, rot = 0, dx = 0, dz = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x: x + dx * c + dz * s, y: y - dx * s + dz * c, hw: w / 2 + PAD, hd: d / 2 + PAD, c, s };
};
const at = (n, off, r, fn) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + off; return fn(Math.cos(a) * r, Math.sin(a) * r, a); });

export const TOWN_PROPS = [
  circle(0, 0, 2.08),                                                            // 분수
  rect(0, -8.8, 2.0, 2.0),                                                       // 시계탑
  ...at(6, 0.3, 6.2, (x, y, a) => rect(x, y, 1.75, 1.45, -a + Math.PI / 2, 0, 0.27)),   // 노점 (판매대 + 앞의 궤짝·통)
  ...at(8, 0.05, 4.2, (x, y) => circle(x, y, 0.1)),                              // 가로등
  ...at(4, Math.PI / 4, 3.2, (x, y, a) => rect(x, y, 1.0, 0.32, -a)),            // 벤치
  ...at(4, Math.PI / 4, 8.6, (x, y) => circle(x, y, 0.6)),                       // 화단
];
export const TOWN_PROP_R = 10.4;

export const FORT_ROT = 0.3;      // scene.js 가 요새를 돌려 놓는 각도
const FORT_R = 3.3;
export const FORT_PROPS = [
  rect(-1.8, -1.8, 0.9, 0.9),                                                    // 망루
  circle(0.9, -1.1, 0.62), circle(-0.4, 0.9, 0.52), circle(1.5, 0.8, 0.46),      // 천막
  circle(-0.25, -0.1, 0.6),                                                       // 모닥불
  rect(1.93, -0.2, 0.42, 0.95),                                                  // 궤짝·통
];
const hitOne = (q, x, y) => {
  const dx = x - q.x, dy = y - q.y;
  if (q.r !== undefined) return dx * dx + dy * dy < q.r * q.r;
  return Math.abs(dx * q.c - dy * q.s) < q.hw && Math.abs(dx * q.s + dy * q.c) < q.hd;
};
// dx, dy = 물건 가운데(마을 중심 / 요새 필지 중심)에서 떨어진 만큼
export function townHit(dx, dy) { return dx * dx + dy * dy < TOWN_PROP_R * TOWN_PROP_R && TOWN_PROPS.some((q) => hitOne(q, dx, dy)); }
export function fortHit(dx, dy) {
  const c = Math.cos(FORT_ROT), s = Math.sin(FORT_ROT), x = dx * c - dy * s, y = dx * s + dy * c;   // 요새 안 좌표로
  const r = Math.hypot(x, y);
  if (r > FORT_R + 0.14 + PAD) return false;
  if (r > FORT_R - 0.2 - PAD) { let a = Math.atan2(y, x); if (a < 0) a += Math.PI * 2; return !(a > 1.33 && a < 1.7); }   // 통나무 울타리 (문 자리만 열림)
  return FORT_PROPS.some((q) => hitOne(q, x, y));
}
