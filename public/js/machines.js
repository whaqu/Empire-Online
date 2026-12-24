// 공장 기계 절차 모델 (외부 에셋 없음). 한 칸 = 1×1, 내보내는 쪽 = +x.
// 돌아가는 부품: 파트 10(세로축), 11(톱날 축) — 셰이더가 iC.x 속도로 돌린다.
import { B, hex, TEAM } from './models.js';

const STEEL = hex('#6f7780'), STEELD = hex('#474d55'), STEELL = hex('#a3abb4'), RUBBER = hex('#2a2a2e');
const YEL = hex('#e8b23a'), WOOD = hex('#8a5a33'), WOODL = hex('#b98a55'), WOODD = hex('#5a3a22');
const BRICK = hex('#a24c36'), BRICKD = hex('#7a3628'), STONE = hex('#8d887d'), GOLD = hex('#e2b84c');
const BRASS = hex('#c9a24a'), EMBER = hex('#ff8a2a'), COPPER = hex('#b8703c'), RED = hex('#b8352c'), CREAM = hex('#efe4c8');

// 받침판: 모든 기계 공통 (땅에 박힌 철판 + 모서리 볼트)
function plate(b, h = 0.08) {
  b.box(0, -0.05, 0, 0.96, h + 0.05, 0.96, STEELD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(sx * 0.4, h, sz * 0.4, 0.035, 0.03, STEELL, 6);
}
// 출구 슈트 (+x 쪽)
function chute(b, y) {
  b.box(0.36, y, 0, 0.3, 0.05, 0.34, STEEL, 0, 0.0);
  for (const sz of [-1, 1]) b.box(0.36, y, sz * 0.17, 0.3, 0.12, 0.03, STEELD);
  b.P(0);
}
// 화살표 (나가는 쪽 표시, 노란 칠)
function arrow(b, y, x = 0) {
  b.box(x - 0.06, y, 0, 0.18, 0.012, 0.07, YEL);
  b.box(x + 0.07, y, -0.05, 0.12, 0.012, 0.05, YEL, -0.7);
  b.box(x + 0.07, y, 0.05, 0.12, 0.012, 0.05, YEL, 0.7);
}

export function machineModels() {
  const M = {};
  // ⛏ 광석 채굴기: 세 다리 탑 + 모터 + 돌아가는 드릴(파트 10)
  {
    const b = new B();
    plate(b);
    for (const a of [0.5, 2.6, 4.7]) { const x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36; b.box(x, 0.08, z, 0.07, 1.3, 0.07, STEEL, -a, 0.12); }
    b.box(0, 1.25, 0, 0.5, 0.36, 0.5, TEAM).box(0, 1.6, 0, 0.42, 0.08, 0.42, STEELD);
    b.cyl(0.12, 1.68, 0.05, 0.12, 0.22, STEELL, 10).cyl(-0.14, 1.68, -0.08, 0.05, 0.4, STEELD, 6);   // 모터·배기관
    b.box(0, 0.95, 0, 0.3, 0.3, 0.3, STEELD);
    b.P(10);
    b.cyl(0, 0.08, 0, 0.07, 0.9, STEELL, 8);
    for (let k = 0; k < 6; k++) b.box(0, 0.12 + k * 0.13, 0, 0.26 - k * 0.015, 0.04, 0.05, STEEL, k * 0.9);   // 나선 날
    b.cone(0, -0.02, 0, 0.09, 0.14, STEELL, 8);
    b.P(0);
    chute(b, 0.55); b.box(0.15, 0.45, 0, 0.18, 0.35, 0.18, STEEL);
    arrow(b, 0.09, 0.3);
    M.drill = b.done();
  }
  // 🪚 벌목기: 나무를 감싼 틀 + 팔 끝 둥근 톱(파트 11) — 나무는 원래 자리에 그대로 서 있다
  {
    const b = new B();
    plate(b, 0.05);
    for (const sz of [-1, 1]) b.box(-0.34, 0.05, sz * 0.34, 0.1, 1.1, 0.1, STEEL);
    b.box(-0.34, 1.1, 0, 0.12, 0.1, 0.8, TEAM).box(0.05, 1.05, 0.34, 0.8, 0.1, 0.1, STEEL);
    b.box(-0.34, 0.25, 0, 0.18, 0.3, 0.4, STEELD).cyl(-0.34, 0.55, 0, 0.09, 0.12, STEELL, 8);   // 모터
    b.box(-0.2, 0.42, 0, 0.3, 0.05, 0.06, STEEL);   // 팔
    b.P(11);
    b.hcyl(-0.05, 0.42, 0, 0.2, 0.025, STEELL, Math.PI / 2, 16).hcyl(-0.05, 0.42, 0, 0.05, 0.05, STEELD, Math.PI / 2, 8);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; b.box(-0.05 + Math.cos(a) * 0.21, 0.42 - 0.02 + Math.sin(a) * 0.21, 0, 0.05, 0.04, 0.03, STEEL); }
    b.P(0);
    chute(b, 0.3); b.box(0.3, 0.05, 0.3, 0.3, 0.25, 0.3, WOOD);   // 통나무 받이
    arrow(b, 0.06, 0.3);
    M.lumber = b.done();
  }
  // ➡ 컨베이어: 철 옆판 + 고무 벨트 + 롤러 + 노란 화살표
  {
    const b = new B();
    for (const sz of [-1, 1]) { b.box(0, 0, sz * 0.4, 1.0, 0.24, 0.06, STEEL); b.box(0, 0.24, sz * 0.4, 1.0, 0.03, 0.09, STEELL); }
    for (const sx of [-0.35, 0.35]) for (const sz of [-1, 1]) b.box(sx, -0.03, sz * 0.4, 0.06, 0.06, 0.1, STEELD);
    b.box(0, 0.13, 0, 1.0, 0.06, 0.74, RUBBER);
    for (const x of [-0.42, 0, 0.42]) b.hcyl(x, 0.12, 0, 0.06, 0.74, STEELL, Math.PI / 2, 8);
    for (const x of [-0.26, 0.14]) arrow(b, 0.193, x);
    M.belt = b.done();
  }
  // ↪ 꺾인 컨베이어: 옆(+z=beltp, -z=beltm)에서 받아 +x 로 내보낸다. 부채꼴 띠로 이어 겹치는 면이 없다
  for (const [key, s] of [['beltp', 1], ['beltm', -1]]) {
    const b = new B(), N = 10;
    const at = (r, y, u) => [0.5 - r * Math.cos(u * Math.PI / 2), y, s * (0.5 - r * Math.sin(u * Math.PI / 2))];
    const band = (r0, r1, y0, y1, col) => {
      for (let i = 0; i < N; i++) {
        const u = i / N, v = (i + 1) / N, mid = at((r0 + r1) / 2, (y0 + y1) / 2, (u + v) / 2);
        b.quad(at(r0, y1, u), at(r1, y1, u), at(r1, y1, v), at(r0, y1, v), col, mid);
        for (const r of [r0, r1]) b.quad(at(r, y0, u), at(r, y0, v), at(r, y1, v), at(r, y1, u), col, mid);
      }
      for (const u of [0, 1]) b.quad(at(r0, y0, u), at(r1, y0, u), at(r1, y1, u), at(r0, y1, u), col, at((r0 + r1) / 2, (y0 + y1) / 2, 0.5));
    };
    for (const r of [0.1, 0.9]) { band(r - 0.03, r + 0.03, 0, 0.24, STEEL); band(r - 0.045, r + 0.045, 0.24, 0.27, STEELL); }
    band(0.135, 0.865, 0.13, 0.19, RUBBER);
    for (const u of [0.22, 0.5, 0.78]) { const p = at(0.5, 0.193, u), ang = u * Math.PI / 2, ry = Math.atan2(s * Math.cos(ang), Math.sin(ang)); b.box(p[0], p[1], p[2], 0.2, 0.012, 0.07, YEL, ry); }
    M[key] = b.done();
  }
  // 🏦 금고: 두꺼운 철 상자, 둥근 문과 손잡이, 앞에 쌓인 금화
  {
    const b = new B();
    plate(b);
    b.box(0, 0.08, 0, 0.72, 0.8, 0.66, STEELD).box(0, 0.88, 0, 0.78, 0.07, 0.72, STEEL);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.36, 0.08, sz * 0.33, 0.07, 0.8, 0.07, STEELL);
    b.hcyl(0.375, 0.5, 0, 0.27, 0.05, STEEL, 0, 16).hcyl(0.41, 0.5, 0, 0.21, 0.03, TEAM, 0, 16).hcyl(0.44, 0.5, 0, 0.06, 0.05, GOLD, 0, 10);
    b.box(0.455, 0.485, 0, 0.02, 0.03, 0.34, GOLD).box(0.467, 0.34, 0, 0.02, 0.32, 0.03, GOLD);
    for (const [x, z, n] of [[0.44, 0.33, 4], [0.42, -0.34, 3], [0.3, 0.42, 2]]) for (let i = 0; i < n; i++) b.cyl(x, 0.08 + i * 0.035, z, 0.055, 0.03, GOLD, 10);
    b.box(0, 0.95, 0, 0.3, 0.08, 0.2, GOLD);
    M.vault = b.done();
  }
  // 컨베이어 위에 얹는 것들: 양옆 기둥(벨트 옆판 바깥) + 위의 덮개. 짐(높이 0.19)은 아래로 지나간다
  const gantry = (b, col, top) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.2, -0.04, sz * 0.47, 0.08, 0.6, 0.06, STEELD);
    b.box(0, 0.42, 0, 0.52, 0.2, 1.02, col).box(0, 0.62, 0, 0.56, 0.04, 1.06, top);
  };
  // 🪓 나무 가공기: 나무 덮개 + 위에서 도는 톱
  {
    const b = new B();
    gantry(b, WOOD, WOODD);
    b.box(0, 0.66, -0.3, 0.3, 0.18, 0.24, TEAM).box(0.08, 0.66, 0.32, 0.26, 0.09, 0.14, WOODL);
    b.P(11);
    b.hcyl(0, 0.8, 0.02, 0.19, 0.025, STEELL, Math.PI / 2, 16).hcyl(0, 0.8, 0.02, 0.05, 0.06, STEELD, Math.PI / 2, 8);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; b.box(Math.cos(a) * 0.2, 0.78 + Math.sin(a) * 0.2, 0.02, 0.045, 0.036, 0.032, STEEL); }
    b.P(0);
    M.woodp = b.done();
  }
  // ♨ 철광석 가공기: 벽돌 화덕 덮개 + 굴뚝 + 빛나는 입구
  {
    const b = new B();
    gantry(b, [BRICK, BRICKD], STONE);
    b.box(-0.08, 0.66, -0.28, 0.22, 0.5, 0.22, [BRICK, BRICKD]).box(-0.08, 1.16, -0.28, 0.28, 0.06, 0.28, STONE);
    b.box(0.08, 0.66, 0.2, 0.26, 0.12, 0.3, STEELD).box(0.08, 0.78, 0.2, 0.18, 0.05, 0.22, TEAM);
    b.P(8);
    for (const sx of [-1, 1]) b.box(sx * 0.264, 0.45, 0, 0.012, 0.11, 0.5, EMBER);
    b.P(0);
    M.orep = b.done();
  }
  // 🔩 철 가공기: 강철 프레스 + 위에서 도는 톱니
  {
    const b = new B();
    gantry(b, STEEL, STEELL);
    for (const sz of [-1, 1]) b.cyl(0, 0.66, sz * 0.38, 0.06, 0.22, BRASS, 8);
    b.box(0, 0.88, 0, 0.14, 0.06, 0.9, TEAM);
    b.cyl(0, 0.28, 0, 0.07, 0.14, STEELL, 8).box(0, 0.25, 0, 0.2, 0.035, 0.24, STEELD);   // 누르는 머리
    b.P(10);
    b.cyl(0, 0.94, 0, 0.18, 0.07, BRASS, 16).cyl(0, 1.01, 0, 0.05, 0.05, STEELD, 8);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b.box(Math.cos(a) * 0.2, 0.946, Math.sin(a) * 0.2, 0.07, 0.056, 0.07, COPPER, -a); }
    b.P(0);
    M.ironp = b.done();
  }
  // 🔀 분배기: 벨트 위 낮은 원반 + 도는 날개 + 앞 화살표
  {
    const b = new B();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.4, -0.02, sz * 0.47, 0.08, 0.42, 0.07, STEELL);
    for (const sx of [-1, 1]) b.box(sx * 0.4, 0.36, 0, 0.06, 0.06, 0.96, TEAM);
    b.box(0, 0.37, 0, 0.76, 0.04, 0.08, STEEL);
    b.P(10);
    b.cyl(0, 0.41, 0, 0.14, 0.07, BRASS, 14);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; b.box(Math.cos(a) * 0.2, 0.425, Math.sin(a) * 0.2, 0.18, 0.04, 0.05, STEELL, -a); }
    b.P(0);
    arrow(b, 0.414, 0.4);
    M.split = b.done();
  }
  // 분배기 옆 출구 (+x 로 뻗음)
  {
    const b = new B();
    b.box(0.42, 0.285, 0, 0.26, 0.035, 0.3, STEEL);
    arrow(b, 0.323, 0.4);
    M.splitarm = b.done();
  }
  // 🪵 자동 제재기: 나무 받침대 + 덮개 + 돌아가는 큰 톱(파트 11)
  {
    const b = new B();
    plate(b);
    b.box(0, 0.08, 0, 0.84, 0.42, 0.7, WOOD).box(0, 0.5, 0, 0.9, 0.06, 0.76, WOODD);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.38, 0.08, sz * 0.32, 0.08, 0.42, 0.08, WOODD);
    b.box(-0.2, 0.56, 0, 0.36, 0.3, 0.5, TEAM).box(-0.2, 0.86, 0, 0.4, 0.05, 0.54, STEELD);   // 모터 덮개
    b.box(0.12, 0.56, 0, 0.5, 0.04, 0.12, STEELD);   // 톱 틈
    b.P(11);
    b.hcyl(0.12, 0.6, 0, 0.27, 0.025, STEELL, Math.PI / 2, 18).hcyl(0.12, 0.6, 0, 0.06, 0.06, STEELD, Math.PI / 2, 8);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; b.box(0.12 + Math.cos(a) * 0.28, 0.58 + Math.sin(a) * 0.28, 0, 0.05, 0.04, 0.03, STEEL); }
    b.P(0);
    b.box(-0.45, 0.56, -0.1, 0.12, 0.12, 0.5, WOODL);   // 들어가는 통나무
    chute(b, 0.35);
    arrow(b, 0.09, 0.3);
    M.saw = b.done();
  }
  // 🔥 자동 제련기: 벽돌 화덕 + 굴뚝 + 빛나는 화구(파트 8)
  {
    const b = new B();
    plate(b);
    b.box(0, 0.08, 0, 0.86, 0.75, 0.86, [BRICK, BRICKD]);
    for (let k = 1; k < 4; k++) b.box(0, 0.08 + k * 0.19, 0, 0.88, 0.025, 0.88, BRICKD);
    b.box(0, 0.83, 0, 0.92, 0.08, 0.92, STONE);
    b.box(-0.22, 0.9, -0.22, 0.3, 0.9, 0.3, [BRICK, BRICKD]).box(-0.22, 1.78, -0.22, 0.36, 0.08, 0.36, STONE);
    b.box(0.2, 0.9, 0.15, 0.36, 0.18, 0.36, STEELD);   // 투입구
    b.P(8).box(0.44, 0.18, 0, 0.03, 0.28, 0.36, EMBER).P(0);
    b.box(0.45, 0.14, 0, 0.04, 0.04, 0.44, STEELD).box(0.45, 0.48, 0, 0.04, 0.04, 0.44, STEELD);
    b.box(0.3, 0.08, -0.3, 0.3, 0.12, 0.24, hex('#3a3a3a'));   // 석탄 더미
    b.box(0.3, 0.6, 0.3, 0.2, 0.2, 0.2, TEAM);
    arrow(b, 0.09, 0.3);
    M.smelt = b.done();
  }
  // ⚙ 자동 조립기: 철 상자 + 위에서 도는 톱니(파트 10) + 놋쇠 관
  {
    const b = new B();
    plate(b);
    b.box(0, 0.08, 0, 0.82, 0.6, 0.78, STEEL).box(0, 0.68, 0, 0.86, 0.06, 0.82, STEELD);
    b.box(0, 0.25, 0.4, 0.5, 0.28, 0.02, hex('#1e2a33'));   // 창
    b.P(8).box(0.18, 0.5, 0.41, 0.06, 0.06, 0.01, hex('#6dff8a')).P(0);
    b.box(-0.3, 0.74, 0, 0.12, 0.4, 0.12, TEAM);
    b.hcyl(0, 0.85, -0.3, 0.05, 0.7, COPPER, 0, 8);
    b.P(10);
    b.cyl(0, 0.74, 0, 0.24, 0.07, hex('#c8a24a'), 12);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; b.box(Math.cos(a) * 0.27, 0.74, Math.sin(a) * 0.27, 0.07, 0.07, 0.07, hex('#c8a24a'), -a); }
    b.cyl(0, 0.81, 0, 0.06, 0.08, STEELD, 8);
    b.P(0);
    chute(b, 0.35);
    arrow(b, 0.09, 0.3);
    M.asm = b.done();
  }
  // 📦 상자: 철띠 두른 나무 궤짝 (뚜껑 살짝 열림)
  {
    const b = new B();
    b.box(0, 0, 0, 0.8, 0.5, 0.66, WOOD);
    for (const x of [-0.39, 0.39]) b.box(x, 0, 0, 0.04, 0.52, 0.68, STEELD);
    for (const y of [0.08, 0.38]) b.box(0, y, 0, 0.82, 0.05, 0.68, STEELD);
    b.box(0, 0.5, -0.05, 0.82, 0.08, 0.7, WOODL, 0, -0.12);
    b.box(0, 0.32, 0.34, 0.12, 0.12, 0.03, GOLD);
    b.box(0, 0.5, 0.05, 0.7, 0.03, 0.5, hex('#d9b77c'));   // 안에 든 것
    M.box = b.done();
  }
  // 🍞 자동 제빵기: 돌 화덕 + 굴뚝 + 빵 선반
  {
    const b = new B();
    plate(b);
    b.box(0, 0.08, 0, 0.84, 0.55, 0.8, hex('#c9b79a')).sphere(0, 0.62, 0, 0.42, hex('#c9b79a'), { sy: 0.55, sub: 1 });
    b.cyl(-0.22, 0.6, -0.22, 0.09, 0.7, BRICK, 8);
    b.P(8).box(0.42, 0.16, 0, 0.03, 0.22, 0.3, EMBER).P(0);
    for (let k = 0; k < 3; k++) b.sphere(0.2 - k * 0.2, 0.68, 0.36, 0.07, hex('#c9862e'), { sy: 0.6, sub: 0, seed: k });
    chute(b, 0.35);
    arrow(b, 0.09, 0.3);
    M.bake = b.done();
  }
  // 💰 자동 판매대: 차양 달린 가판 + 금화 간판
  {
    const b = new B();
    b.box(0, 0, 0, 0.86, 0.55, 0.55, WOOD).box(0, 0.55, 0, 0.92, 0.05, 0.6, WOODL);
    for (const sx of [-1, 1]) b.box(sx * 0.42, 0.55, -0.26, 0.05, 0.75, 0.05, WOODD);
    for (let k = 0; k < 4; k++) b.box(-0.33 + k * 0.22, 1.3, -0.1, 0.22, 0.04, 0.6, k % 2 ? CREAM : TEAM, 0, -0.25);
    b.hcyl(0, 1.0, -0.26, 0.16, 0.04, GOLD, Math.PI / 2, 14).box(0, 0.98, -0.23, 0.1, 0.04, 0.01, hex('#8a6a1a'));
    for (let k = 0; k < 5; k++) b.cyl(-0.2 + k * 0.1, 0.6, 0.1, 0.045, 0.02 + (k % 3) * 0.02, GOLD, 8);
    b.box(-0.3, 0.6, -0.05, 0.2, 0.14, 0.16, WOODD);
    M.sell = b.done();
  }
  // 🌾 밭: 갈아 놓은 이랑
  {
    const b = new B();
    b.box(0, -0.04, 0, 0.98, 0.08, 0.98, hex('#6b4a2e'));
    for (let k = 0; k < 4; k++) b.box(0, 0.04, -0.36 + k * 0.24, 0.9, 0.06, 0.12, hex('#7d5636'));
    for (const sx of [-1, 1]) b.box(sx * 0.49, -0.02, 0, 0.02, 0.1, 0.98, hex('#5a3d24'));
    M.field = b.done();
  }
  // 작물 (잎 색은 인스턴스: 어릴 땐 초록, 익으면 금빛)
  {
    const b = new B();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const x = -0.33 + c * 0.22 + (r % 2) * 0.05, z = -0.36 + r * 0.24;
      b.cyl(x, 0.06, z, 0.012, 0.5, TEAM, 4).box(x, 0.5, z, 0.04, 0.16, 0.04, TEAM, 0, 0.1);
    }
    M.cropwheat = b.done();
  }
  {
    const b = new B();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      const x = -0.3 + c * 0.3, z = -0.36 + r * 0.24;
      b.sphere(x, 0.14, z, 0.11, TEAM, { sy: 0.7, sub: 1, jit: 0.08, seed: r * 3 + c });
      b.sphere(x + 0.05, 0.2, z - 0.03, 0.07, TEAM, { sy: 0.7, sub: 0, seed: r + c });
    }
    M.croppotato = b.done();
  }
  {
    const b = new B();
    for (let k = 0; k < 3; k++) {
      const x = -0.25 + k * 0.25, z = (k % 2 ? 0.15 : -0.15);
      b.sphere(x, 0.14, z, 0.14, hex('#e07a24'), { sy: 0.8, sub: 1, seed: k });
      b.cyl(x, 0.24, z, 0.015, 0.06, hex('#4a6a2a'), 4);
    }
    for (let k = 0; k < 5; k++) b.sphere(-0.35 + k * 0.17, 0.08, 0.32 - (k % 2) * 0.64, 0.09, TEAM, { sy: 0.5, sub: 0, seed: k + 9 });
    M.croppumpkin = b.done();
  }
  // 🛤 선로 반쪽: 가운데 → +x 가장자리 (이웃 방향마다 돌려 그림). 침목 + 쇠 레일 둘
  {
    const b = new B();
    b.box(0.25, -0.03, 0, 0.5, 0.05, 0.9, hex('#8c8473'));   // 자갈
    for (const x of [0.12, 0.37]) b.box(x, 0.0, 0, 0.12, 0.05, 0.86, hex('#5e4430'));
    for (const z of [-0.24, 0.24]) b.box(0.25, 0.05, z, 0.52, 0.06, 0.06, STEELL).box(0.25, 0.04, z, 0.52, 0.02, 0.1, STEELD);
    M.railhalf = b.done();
  }
  // 선로 가운데 (모든 칸): 침목 하나 + 자갈
  {
    const b = new B();
    b.box(0, -0.03, 0, 0.9, 0.05, 0.9, hex('#8c8473'));
    b.box(0, 0.0, 0, 0.9, 0.05, 0.12, hex('#5e4430')).box(0, 0.0, 0, 0.12, 0.05, 0.9, hex('#5e4430'));
    M.railhub = b.done();
  }
  // 🚉 역: 승강장 + 지붕 + 이름판 + 등 (선로는 x축으로 지나감)
  {
    const b = new B();
    b.box(0, -0.05, -0.75, 1.0, 0.35, 0.5, STONE).box(0, 0.3, -0.75, 1.0, 0.04, 0.52, hex('#c9c2b2'));
    b.box(0, 0.33, -0.52, 1.0, 0.02, 0.05, YEL);
    for (const x of [-0.4, 0.4]) b.cyl(x, 0.34, -0.85, 0.035, 1.1, STEELD, 6);
    b.box(0, 1.42, -0.75, 1.15, 0.06, 0.7, TEAM, 0, 0.08).box(0, 1.4, -0.75, 1.15, 0.03, 0.72, STEELD);
    b.box(0, 1.05, -0.97, 0.6, 0.2, 0.04, CREAM).box(0, 1.05, -0.99, 0.64, 0.24, 0.02, WOODD);
    b.box(-0.2, 0.34, -0.92, 0.5, 0.06, 0.18, WOOD).box(-0.2, 0.4, -0.98, 0.5, 0.2, 0.04, WOOD);   // 의자
    b.cyl(0.45, 0.34, -0.55, 0.03, 0.9, STEELD, 6);
    b.P(8).box(0.45, 1.24, -0.55, 0.1, 0.12, 0.1, hex('#ffd98a')).P(0);
    M.station = b.done();
  }
  // 🚂 증기기관차 (앞 = +z): 보일러·굴뚝·기관실·바퀴·배장기
  {
    const b = new B();
    const BLK = hex('#25272b'), RED = hex('#a52a24');
    b.box(0, 0.18, -0.1, 0.62, 0.12, 1.9, BLK);
    for (const z of [-0.65, -0.15, 0.35, 0.75]) for (const sx of [-1, 1]) {
      b.hcyl(sx * 0.32, 0.22, z, z > 0.6 ? 0.12 : 0.2, 0.06, RED, 0, 12).hcyl(sx * 0.35, 0.22, z, 0.05, 0.04, STEELL, 0, 6);
    }
    for (const sx of [-1, 1]) b.box(sx * 0.37, 0.22, -0.15, 0.03, 0.05, 1.0, STEELL);   // 연결봉
    b.hcyl(0, 0.62, 0.25, 0.3, 1.2, BLK, Math.PI / 2, 14).hcyl(0, 0.62, 0.86, 0.31, 0.04, BRASS, Math.PI / 2, 14);
    b.hcyl(0, 0.62, 0.89, 0.24, 0.03, hex('#3a3c40'), Math.PI / 2, 12);
    for (const z of [-0.1, 0.35]) b.hcyl(0, 0.62, z, 0.32, 0.04, BRASS, Math.PI / 2, 14);
    b.cyl(0, 0.9, 0.65, 0.08, 0.32, BLK, 10).cyl(0, 1.2, 0.65, 0.12, 0.08, BLK, 10, 0.08);   // 굴뚝
    b.sphere(0, 0.95, 0.15, 0.1, BRASS);   // 증기 돔
    b.box(0, 0.24, -0.65, 0.7, 0.75, 0.6, TEAM).box(0, 1.0, -0.65, 0.78, 0.06, 0.72, BLK);   // 기관실
    b.P(9).box(0, 0.68, -0.34, 0.4, 0.22, 0.02, hex('#2a3a4a')).P(0);
    b.box(0, 0.12, 1.02, 0.55, 0.18, 0.12, STEELD, 0, -0.4);   // 배장기
    b.P(8).box(0, 0.62, 0.92, 0.1, 0.1, 0.04, hex('#ffe9a0')).P(0);   // 앞등
    M.loco = b.done();
  }
  // 🛋 객차 (앞 = +z): 걸어 들어간 것처럼 안에서 보이는 방. 큰 창, 빨간 긴 의자, 등, 아치 지붕
  {
    const b = new B();
    const BLK = hex('#25272b'), IRON = hex('#a52a24'), PANEL = hex('#6b3f22'), PANEL2 = hex('#8a5a33'), VELVET = hex('#9c2f36'), VELVET2 = hex('#7a232a'), CEIL = hex('#efe4c8'), LAMP = hex('#ffe3a0');
    const W = 0.46, H = 1.05, LOW = 0.3;   // 반폭, 앞뒤 반길이, 바닥
    for (const z of [-0.72, 0.72]) { b.box(0, 0.12, z, 0.7, 0.08, 0.46, BLK); for (const dz of [-0.14, 0.14]) for (const sx of [-1, 1]) b.hcyl(sx * 0.33, 0.14, z + dz, 0.11, 0.05, IRON, 0, 12).hcyl(sx * 0.36, 0.14, z + dz, 0.035, 0.03, STEELL, 0, 6); }
    b.box(0, 0.2, 0, 0.9, 0.08, H * 2 + 0.06, BLK);
    for (let k = 0; k < 8; k++) b.box(-W + 0.0575 + k * 0.115, 0.28, 0, 0.11, 0.02, H * 2, k % 2 ? WOOD : WOODL);   // 마루
    b.box(0, 0.301, 0, 0.26, 0.004, H * 2 - 0.1, VELVET2).box(0, 0.303, 0, 0.2, 0.004, H * 2 - 0.14, VELVET);   // 통로 깔개
    for (const sx of [-1, 1]) {
      // 옆벽: 창 아래 판자 + 나라 색 띠, 창 위 들보, 창살 기둥, 창턱·손잡이 봉, 커튼
      b.box(sx * W, LOW, 0, 0.05, 0.42, H * 2, PANEL).box(sx * (W + 0.028), 0.56, 0, 0.008, 0.09, H * 2 - 0.02, TEAM).box(sx * (W + 0.03), 0.66, 0, 0.008, 0.02, H * 2 - 0.04, BRASS);
      b.box(sx * (W - 0.02), 0.72, 0, 0.07, 0.035, H * 2, WOODL);
      b.box(sx * W, 1.34, 0, 0.05, 0.16, H * 2, PANEL).box(sx * (W - 0.028), 1.37, 0, 0.008, 0.025, H * 2 - 0.02, BRASS);
      for (const z of [-H + 0.04, -0.52, 0, 0.52, H - 0.04]) b.box(sx * W, 0.72, z, 0.055, 0.64, 0.07, PANEL2).box(sx * (W - 0.03), 0.72, z, 0.008, 0.62, 0.016, BRASS);
      for (const z of [-0.78, -0.26, 0.26, 0.78]) for (const e of [-1, 1]) b.box(sx * (W - 0.035), 0.98, z + e * 0.19, 0.02, 0.36, 0.06, VELVET).box(sx * (W - 0.035), 1.12, z + e * 0.19, 0.028, 0.03, 0.07, BRASS);
      // 긴 의자 (창을 등지고 마주 앉음)
      b.box(sx * 0.33, LOW, 0, 0.18, 0.12, H * 1.7, WOODD).box(sx * 0.32, 0.42, 0, 0.21, 0.06, H * 1.7, VELVET).box(sx * 0.415, 0.48, 0, 0.045, 0.22, H * 1.7, VELVET2);
      for (let z = -0.75; z <= 0.76; z += 0.25) b.box(sx * 0.39, 0.57, z, 0.012, 0.022, 0.022, BRASS);
      for (const z of [-0.9, -0.3, 0.3, 0.9]) b.box(sx * 0.32, 0.48, z, 0.22, 0.07, 0.03, WOOD);   // 팔걸이
      b.box(sx * 0.3, 1.27, 0, 0.14, 0.018, H * 1.7, BRASS);   // 선반
    }
    b.box(-0.3, 1.288, -0.35, 0.12, 0.05, 0.2, WOODL).box(0.3, 1.288, 0.42, 0.11, 0.06, 0.16, PANEL2);   // 선반 위 짐
    for (const sz of [-1, 1]) {
      // 앞뒤 벽: 문(위는 창)과 양옆 창
      for (const sx of [-1, 1]) b.box(sx * 0.3, LOW, sz * H, 0.32, 0.44, 0.04, PANEL).box(sx * 0.44, 0.74, sz * H, 0.05, 0.62, 0.045, PANEL2).box(sx * 0.15, LOW, sz * H, 0.045, 1.06, 0.05, PANEL2);
      b.box(0, LOW, sz * H, 0.27, 0.5, 0.03, PANEL2).box(0, 0.8, sz * H, 0.27, 0.025, 0.04, BRASS).box(0.08, 0.62, sz * (H - 0.03), 0.03, 0.03, 0.02, BRASS);
      b.box(0, 1.24, sz * H, 0.9, 0.26, 0.04, PANEL).box(0, 1.28, sz * (H - 0.025), 0.3, 0.1, 0.008, CEIL);
    }
    b.box(0, 1.5, 0, 0.94, 0.03, H * 2, CEIL);   // 천장
    for (const x of [-0.3, 0, 0.3]) b.box(x, 1.492, 0, 0.025, 0.012, H * 2, WOODL);
    for (const z of [-0.55, 0.15, 0.75]) { b.box(0, 1.47, z, 0.12, 0.025, 0.12, BRASS); b.P(8).box(0, 1.44, z, 0.075, 0.035, 0.075, LAMP).P(0); }
    b.box(0, 1.53, 0, 1.02, 0.06, H * 2 + 0.14, BLK).box(0, 1.59, 0, 0.8, 0.06, H * 2 + 0.08, BLK).box(0, 1.65, 0, 0.46, 0.05, H * 2, STEELD);   // 지붕
    M.coach = b.done();
  }
  // 🚃 화차 (짐 실린 나무 칸)
  {
    const b = new B();
    b.box(0, 0.16, 0, 0.6, 0.1, 1.3, hex('#25272b'));
    for (const z of [-0.4, 0.4]) for (const sx of [-1, 1]) b.hcyl(sx * 0.3, 0.18, z, 0.15, 0.05, hex('#a52a24'), 0, 10);
    b.box(0, 0.26, 0, 0.66, 0.4, 1.25, WOOD);
    for (const z of [-0.6, 0, 0.6]) b.box(0, 0.26, z, 0.68, 0.42, 0.05, WOODD);
    b.box(-0.12, 0.66, -0.25, 0.3, 0.22, 0.3, TEAM).box(0.12, 0.66, 0.2, 0.28, 0.25, 0.34, WOODL).box(0, 0.66, 0.0, 0.2, 0.18, 0.2, hex('#9c978c'));
    M.wagon = b.done();
  }
  // 컨베이어 위 짐 (색은 인스턴스)
  { const b = new B(); b.box(0, 0, 0, 0.22, 0.18, 0.22, TEAM); b.box(0, 0.18, 0, 0.23, 0.02, 0.23, TEAM); M.fxitem = b.done(); }
  // 칸 표시 (편집할 때 바닥 사각형)
  { const b = new B(); b.P(8).box(0, 0, 0, 0.96, 0.03, 0.96, TEAM).P(0); M.fxcell = b.done(); }
  return M;
}
export const MACHINE_KEYS = ['drill', 'lumber', 'belt', 'saw', 'smelt', 'asm', 'box', 'sell', 'field', 'bake', 'beltp', 'beltm', 'vault', 'woodp', 'orep', 'ironp', 'split'];
export const RAIL_KEYS = ['railhalf', 'railhub', 'station', 'loco', 'coach', 'wagon'];
export const CROP_KEYS = ['cropwheat', 'croppotato', 'croppumpkin'];
