// 🚤 작은 돛배 (절차 모델, 외부 에셋 없음). 앞 = +z. 돛은 파트 6(위쪽이 바람에 흔들림).
import { B, hex, TEAM } from './models.js';

const WOOD = hex('#8a5a33'), WOODL = hex('#b98a55'), WOODD = hex('#5a3a22'), SAIL = hex('#efe6cf'), ROPE = hex('#c9b48a');

export function boatModels() {
  const b = new B();
  // 선체: 아래로 갈수록 좁아지는 판자 세 겹 + 뾰족한 뱃머리
  b.box(0, -0.12, 0, 0.5, 0.12, 1.5, WOODD);
  b.box(0, 0.0, 0, 0.78, 0.14, 1.62, WOOD);
  b.box(0, 0.14, 0, 0.9, 0.1, 1.7, WOODL);
  for (const sx of [-1, 1]) {
    b.box(sx * 0.3, 0.02, 0.98, 0.34, 0.24, 0.4, WOOD, sx * 0.55);   // 뱃머리 양옆
    b.box(sx * 0.46, 0.25, 0, 0.06, 0.06, 1.66, TEAM);               // 나라 색 띠
  }
  b.box(0, 0.06, 1.12, 0.12, 0.3, 0.3, WOODD);                       // 이물
  b.box(0, 0.05, -0.86, 0.78, 0.28, 0.08, WOODD);                    // 고물
  b.box(0, 0.16, 0.3, 0.74, 0.05, 0.2, WOODL);                       // 가로 의자
  b.box(0, 0.16, -0.45, 0.74, 0.05, 0.2, WOODL);
  // 노 두 개
  for (const sx of [-1, 1]) b.box(sx * 0.62, 0.22, -0.3, 0.5, 0.04, 0.06, WOODD, sx * 0.25);
  // 돛대와 돛
  b.cyl(0, 0.1, 0.62, 0.04, 1.7, WOODD, 6);
  b.box(0, 1.55, 0.62, 0.03, 0.03, 0.9, WOODD);
  b.box(0, 1.72, 0.62, 0.02, 0.06, 0.02, ROPE);
  b.P(6);
  b.box(0, 0.55, 0.62, 0.02, 0.98, 0.86, SAIL);
  b.box(0.012, 1.0, 0.62, 0.02, 0.18, 0.86, TEAM);
  b.P(0);
  return { boat: b.done() };
}
