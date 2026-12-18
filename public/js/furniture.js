// 실내 절차적 모델: 방(층·벽·계단·창), 고정 설치물, 가구·소품. 외부 에셋 없음.
// 모든 가구는 바닥 가운데가 원점, 앞면이 +z. TEAM 색 부분은 인스턴스 색(나라 색·고른 색)으로 칠해진다.
import { B, hex, TEAM } from './models.js';
import { INTERIOR, FURNITURE } from '../shared/data.js';
import { roomDims, stairsOf, fixedOf, windowsOf } from '../shared/interior.js';

const WOOD = hex('#8a5a34'), WOODL = hex('#b8834f'), WOODD = hex('#563620'), WOODX = hex('#3e2716');
const IRON = hex('#3b3b3f'), IRONL = hex('#6a6a70'), BRASS = hex('#caa24a'), CLOTH = hex('#efe7d6');
const STONE = hex('#8d8881'), STONED = hex('#625e59'), GLASS = hex('#bcd8e6'), LEAF = hex('#4f8a3c'), LEAFD = hex('#356a2c');
const FIRE = hex('#ffb347'), EMBER = hex('#ff6a1f'), WARM = hex('#ffe2a8'), CREAM = hex('#f3ead3');
const PAPER = hex('#e9dfc4'), RED = hex('#a33a2e'), BLUE = hex('#2f5d9e'), GREEN = hex('#3f7a46');
const TEAMD = [0.7, 0, 0.7];   // 나라 색 × 0.7 (그늘진 천)
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
let SEED = 7;
const rnd = () => { SEED = (SEED * 16807) % 2147483647; return SEED / 2147483647; };

// ---------- 가구 ----------
function legs(b, w, d, h, t, col, inset = 0.06) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w / 2 - inset - t / 2), 0, sz * (d / 2 - inset - t / 2), t, h, t, col);
}
const F = {
  bed(b) {
    b.box(0, 0, 0, 1.1, 0.32, 2.1, WOOD);                            // 틀
    b.box(0, 0.32, 0.02, 1.0, 0.2, 2.0, CLOTH);                      // 매트리스
    b.box(0, 0.5, 0.25, 1.04, 0.07, 1.5, TEAM);                     // 이불
    b.box(0, 0.42, 0.25, 1.08, 0.12, 1.5, TEAMD);
    b.box(0, 0.52, -0.72, 0.8, 0.14, 0.38, CREAM);                   // 베개
    b.box(0, 0, -1.02, 1.12, 1.05, 0.08, WOODD);                     // 머리판
    b.box(0, 1.05, -1.02, 1.18, 0.07, 0.12, WOOD);
    b.box(0, 0, 1.02, 1.12, 0.55, 0.06, WOODD);
    for (const sx of [-1, 1]) b.cyl(sx * 0.53, 0, -1.02, 0.05, 1.18, WOODX, 8).sphere(sx * 0.53, 1.22, -1.02, 0.07, BRASS);
  },
  table(b) {
    b.box(0, 0.72, 0, 1.7, 0.06, 1.0, WOODL);
    b.box(0, 0.64, 0, 1.55, 0.08, 0.86, WOOD);
    legs(b, 1.7, 1.0, 0.64, 0.08, WOODD, 0.1);
    b.box(0, 0.78, 0, 1.0, 0.005, 0.32, TEAM);                       // 식탁보 띠
  },
  chair(b) {
    b.box(0, 0.42, 0, 0.5, 0.05, 0.5, WOOD);
    legs(b, 0.5, 0.5, 0.42, 0.05, WOODD, 0.02);
    for (const sx of [-1, 1]) b.box(sx * 0.21, 0.47, -0.22, 0.05, 0.55, 0.05, WOODD);
    b.box(0, 0.78, -0.22, 0.46, 0.16, 0.04, WOOD);
    b.box(0, 0.47, 0, 0.42, 0.04, 0.42, TEAM);                       // 방석
  },
  stool(b) {
    b.cyl(0, 0, 0, 0.21, 0.5, WOOD, 10, 0.2);
    for (const y of [0.08, 0.4]) b.cyl(0, y, 0, 0.215, 0.04, IRON, 10);
    b.cyl(0, 0.5, 0, 0.22, 0.04, WOODL, 10);
  },
  sofa(b) {
    b.box(0, 0.08, 0, 1.9, 0.3, 0.9, TEAMD);
    b.box(0, 0.38, 0.06, 1.6, 0.12, 0.74, TEAM);                     // 방석
    for (const x of [-0.4, 0.4]) b.box(x, 0.38, 0.06, 0.78, 0.13, 0.74, TEAM);
    b.box(0, 0.38, -0.36, 1.9, 0.55, 0.2, TEAMD);                    // 등받이
    for (const sx of [-1, 1]) b.box(sx * 0.86, 0.38, 0, 0.18, 0.3, 0.9, TEAMD);
    legs(b, 1.85, 0.85, 0.08, 0.06, WOODX, 0.04);
    b.box(-0.45, 0.5, -0.18, 0.4, 0.32, 0.12, CREAM, 0, -0.25);      // 쿠션
  },
  desk(b) {
    b.box(0, 0.72, 0, 1.5, 0.06, 0.8, WOODL);
    b.box(0.45, 0, 0, 0.55, 0.72, 0.74, WOOD);                       // 서랍장
    for (const y of [0.12, 0.34, 0.56]) { b.box(0.45, y, 0.37, 0.48, 0.17, 0.02, WOODL); b.box(0.45, y + 0.07, 0.385, 0.08, 0.03, 0.02, BRASS); }
    b.box(-0.66, 0, 0, 0.07, 0.72, 0.7, WOOD);
    b.box(-0.2, 0.55, -0.34, 0.9, 0.17, 0.04, WOOD);
    b.box(-0.35, 0.78, -0.2, 0.3, 0.005, 0.22, PAPER);               // 종이
    b.cyl(0.1, 0.78, -0.25, 0.03, 0.09, IRON, 6);                    // 잉크병
  },
  shelf(b) {
    b.box(0, 0, -0.22, 1.4, 1.9, 0.05, WOODD);
    for (const sx of [-1, 1]) b.box(sx * 0.68, 0, 0, 0.05, 1.9, 0.5, WOOD);
    for (const y of [0, 0.45, 0.9, 1.35, 1.85]) b.box(0, y, 0, 1.36, 0.05, 0.48, WOOD);
    const cols = [RED, BLUE, GREEN, hex('#7a5a2e'), hex('#5d3c6e'), CREAM, TEAM];
    for (const y of [0.05, 0.5, 0.95, 1.4]) {
      let x = -0.62;
      while (x < 0.55) {
        const w = 0.05 + rnd() * 0.05, h = 0.26 + rnd() * 0.12;
        if (rnd() < 0.12) { x += 0.12; continue; }
        b.box(x + w / 2, y, 0.02, w, h, 0.3, cols[Math.floor(rnd() * cols.length)], 0, rnd() < 0.1 ? 0.25 : 0);
        x += w + 0.008;
      }
    }
  },
  wardrobe(b) {
    b.box(0, 0.08, 0, 1.3, 1.92, 0.6, WOOD);
    b.box(0, 2.0, 0, 1.4, 0.1, 0.66, WOODD);
    b.box(0, 0, 0, 1.26, 0.1, 0.56, WOODX);
    for (const sx of [-1, 1]) {
      b.box(sx * 0.32, 0.2, 0.3, 0.58, 1.7, 0.02, WOODL);
      b.box(sx * 0.32, 0.35, 0.31, 0.42, 1.4, 0.02, WOOD);
      b.box(sx * 0.05, 1.0, 0.33, 0.025, 0.16, 0.03, BRASS);
    }
  },
  chest(b) {
    b.box(0, 0, 0, 0.9, 0.42, 0.6, WOOD);
    b.box(0, 0.42, 0, 0.92, 0.12, 0.62, WOODL);
    for (const x of [-0.3, 0.3]) b.box(x, 0, 0, 0.06, 0.55, 0.63, IRON);
    b.box(0, 0.3, 0.31, 0.1, 0.12, 0.03, BRASS);
  },
  bathtub(b) {
    b.box(0, 0.1, 0, 1.7, 0.48, 0.8, CREAM);
    b.box(0, 0.5, 0, 1.5, 0.06, 0.6, hex('#86b9d0'));                // 물
    b.box(0, 0.58, -0.38, 1.72, 0.05, 0.06, CREAM).box(0, 0.58, 0.38, 1.72, 0.05, 0.06, CREAM);
    for (const sx of [-1, 1]) b.box(sx * 0.83, 0.58, 0, 0.06, 0.05, 0.8, CREAM);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.sphere(sx * 0.7, 0.07, sz * 0.3, 0.08, BRASS);
    b.cyl(-0.78, 0.58, 0, 0.025, 0.3, BRASS, 6).box(-0.73, 0.85, 0, 0.12, 0.03, 0.03, BRASS);
  },
  stove(b) {
    b.box(0, 0.1, 0, 0.8, 0.75, 0.8, IRON);
    b.box(0, 0.85, 0, 0.9, 0.06, 0.9, IRONL);
    legs(b, 0.8, 0.8, 0.1, 0.08, IRON, 0.02);
    b.box(0, 0.25, 0.4, 0.42, 0.34, 0.02, IRONL);
    b.P(8).box(0, 0.3, 0.405, 0.32, 0.22, 0.02, FIRE).P(0);
    b.cyl(0.2, 0.91, -0.2, 0.09, INTERIOR.height - 0.9, IRON, 8);    // 연통 (천장까지)
    b.cyl(-0.2, 0.91, 0.15, 0.13, 0.14, IRONL, 10).cyl(-0.2, 1.05, 0.15, 0.03, 0.04, WOODX, 6); // 주전자
  },
  fireplace(b) {
    b.box(0, 0, -0.05, 1.8, 1.25, 0.5, STONE);
    b.box(0, 1.25, -0.05, 1.95, 0.1, 0.62, WOODD);                   // 선반
    b.box(0, 1.35, -0.2, 1.3, 1.85, 0.3, STONED);
    b.box(0, 0, 0.12, 1.0, 0.85, 0.32, hex('#2a2421'));              // 아궁이
    b.P(8);
    for (let i = 0; i < 3; i++) b.box(-0.2 + i * 0.2, 0.05, 0.18, 0.08, 0.2 + i % 2 * 0.12, 0.08, i % 2 ? FIRE : EMBER, 0, 0.1 * (i - 1));
    b.P(0);
    b.hcyl(0, 0.06, 0.2, 0.05, 0.6, WOODX, Math.PI / 2 * 0.1);
    b.box(0, 0, 0.32, 2.0, 0.06, 0.4, STONED);
    b.box(-0.6, 1.35, 0.1, 0.08, 0.22, 0.08, BRASS).box(0.6, 1.35, 0.1, 0.08, 0.22, 0.08, BRASS);
  },
  piano(b) {
    b.box(0, 0.1, -0.06, 1.5, 1.15, 0.48, hex('#2a1d16'));
    b.box(0, 1.25, -0.08, 1.56, 0.06, 0.52, hex('#1f1510'));
    b.box(0, 0.7, 0.22, 1.44, 0.05, 0.22, hex('#2a1d16'));
    b.box(0, 0.75, 0.2, 1.3, 0.03, 0.16, CREAM);                     // 건반
    for (let i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) b.box(-0.6 + i * 0.072, 0.78, 0.16, 0.035, 0.03, 0.09, hex('#111'));
    legs(b, 1.5, 0.6, 0.1, 0.08, hex('#1f1510'), 0.02);
    b.box(0, 0.95, 0.19, 0.5, 0.3, 0.02, PAPER, 0, -0.2);             // 악보
    b.cyl(0.6, 1.31, -0.1, 0.03, 0.18, BRASS, 6);
  },
  clock(b) {
    b.box(0, 0, 0, 0.6, 0.3, 0.45, WOODD);
    b.box(0, 0.3, 0, 0.46, 1.3, 0.36, WOOD);
    b.box(0, 0.45, 0.18, 0.3, 0.85, 0.02, GLASS);
    b.cyl(0, 0.55, 0.2, 0.07, 0.015, BRASS, 10);                     // 추
    b.box(0, 0.62, 0.19, 0.015, 0.6, 0.01, BRASS);
    b.box(0, 1.6, 0, 0.56, 0.5, 0.42, WOODD);
    b.hcyl(0, 1.85, 0.21, 0.18, 0.02, CREAM, Math.PI / 2, 16);       // 시계판
    b.box(0, 1.85, 0.225, 0.015, 0.13, 0.01, IRON).box(0.04, 1.85, 0.225, 0.09, 0.015, 0.01, IRON);
    b.box(0, 2.1, 0, 0.62, 0.08, 0.46, WOODX).cone(0, 2.18, 0, 0.12, 0.14, BRASS, 6);
  },
  lamp(b) {
    b.cyl(0, 0, 0, 0.18, 0.05, IRON, 10);
    b.cyl(0, 0.05, 0, 0.025, 1.35, BRASS, 6);
    b.P(8).cyl(0, 1.3, 0, 0.17, 0.28, WARM, 10, 0.09).P(0);
  },
  plant(b) {
    b.cyl(0, 0, 0, 0.2, 0.36, hex('#a5553a'), 10, 0.25);
    b.cyl(0, 0.34, 0, 0.26, 0.05, hex('#b9644a'), 10);
    b.P(6);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      b.sphere(Math.cos(a) * 0.12, 0.6 + (i % 3) * 0.18, Math.sin(a) * 0.12, 0.17, i % 2 ? LEAF : LEAFD, { sub: 1, jit: 0.25, seed: i + 2, sy: 1.2 });
    }
    b.P(0);
  },
  rug(b) {
    b.box(0, 0.004, 0, 2.2, 0.018, 1.5, CREAM);
    b.box(0, 0.006, 0, 2.0, 0.018, 1.3, TEAM);
    b.box(0, 0.008, 0, 1.4, 0.018, 0.75, TEAMD);
    b.box(0, 0.01, 0, 0.6, 0.018, 0.3, CREAM);
  },
  candle(b) {
    b.cyl(0, 0, 0, 0.08, 0.03, BRASS, 8).cyl(0, 0.03, 0, 0.015, 0.14, BRASS, 6).cyl(0, 0.17, 0, 0.06, 0.02, BRASS, 8);
    b.cyl(0, 0.19, 0, 0.025, 0.12, CREAM, 6);
    b.P(8).cone(0, 0.31, 0, 0.015, 0.05, FIRE, 5).P(0);
  },
  vase(b) {
    b.cyl(0, 0, 0, 0.07, 0.08, TEAM, 10, 0.1).cyl(0, 0.08, 0, 0.1, 0.12, TEAM, 10, 0.05).cyl(0, 0.2, 0, 0.05, 0.06, TEAM, 10, 0.07);
    b.P(6);
    for (let i = 0; i < 5; i++) { const a = i * 1.3; b.box(Math.cos(a) * 0.03, 0.24, Math.sin(a) * 0.03, 0.012, 0.16, 0.012, LEAFD); b.sphere(Math.cos(a) * 0.06, 0.42, Math.sin(a) * 0.06, 0.04, [RED, CREAM, hex('#e6b33a')][i % 3]); }
    b.P(0);
  },
  books(b) {
    let y = 0;
    for (let i = 0; i < 4; i++) { const h = 0.05 + (i % 2) * 0.02; b.box(0, y, 0, 0.32 - i * 0.03, h, 0.22, [RED, BLUE, GREEN, TEAM][i], 0.15 * (i - 1.5)); y += h; }
  },
  globe(b) {
    b.cyl(0, 0, 0, 0.1, 0.03, WOODD, 10).cyl(0, 0.03, 0, 0.02, 0.12, BRASS, 6);
    b.sphere(0, 0.29, 0, 0.13, hex('#3d77a8'), { sub: 2 });
    b.sphere(0.05, 0.33, 0.07, 0.07, hex('#6fa25a'), { sub: 1, sy: 0.6 }).sphere(-0.07, 0.25, -0.05, 0.06, hex('#6fa25a'), { sub: 1, sy: 0.7 });
    b.hcyl(0, 0.29, 0, 0.145, 0.015, BRASS, 0, 14);
  },
  teaset(b) {
    b.cyl(0, 0, 0, 0.2, 0.012, CREAM, 14);
    b.cyl(-0.08, 0.012, 0, 0.07, 0.12, TEAM, 10, 0.05).sphere(-0.08, 0.14, 0, 0.025, TEAM);
    b.box(-0.17, 0.05, 0, 0.06, 0.02, 0.02, TEAM, 0, 0.6);
    for (const [x, z] of [[0.1, 0.07], [0.1, -0.08]]) b.cyl(x, 0.012, z, 0.04, 0.05, CREAM, 8, 0.045);
  },
  painting(b) {
    b.box(0, 1.35, -0.03, 1.0, 0.75, 0.06, hex('#a07a2e'));
    b.box(0, 1.41, 0.0, 0.86, 0.63, 0.03, hex('#88b5d6'));           // 하늘
    b.box(0, 1.41, 0.01, 0.86, 0.24, 0.03, hex('#6d9a4e'));          // 언덕
    b.box(0.18, 1.55, 0.01, 0.3, 0.2, 0.03, hex('#58864a'), 0, 0).box(-0.2, 1.65, 0.015, 0.12, 0.12, 0.03, hex('#f3d36b'));
    b.box(-0.05, 1.47, 0.02, 0.18, 0.12, 0.03, TEAM);                // 작은 집
  },
  wallclock(b) {
    b.hcyl(0, 1.85, -0.01, 0.24, 0.06, WOODD, Math.PI / 2, 16);
    b.hcyl(0, 1.85, 0.02, 0.2, 0.02, CREAM, Math.PI / 2, 16);
    b.box(0, 1.85, 0.035, 0.015, 0.15, 0.01, IRON).box(0.05, 1.85, 0.035, 0.11, 0.015, 0.01, IRON);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box(Math.cos(a) * 0.16, 1.845 + Math.sin(a) * 0.16, 0.033, 0.015, 0.015, 0.01, IRON); }
  },
  mirror(b) {
    b.box(0, 1.0, -0.03, 0.7, 1.15, 0.06, hex('#b08d3c'));
    b.P(8).box(0, 1.06, 0.0, 0.58, 1.02, 0.02, hex('#9fb7c4')).P(0);
    b.box(-0.12, 1.3, 0.015, 0.05, 0.5, 0.01, hex('#e9f2f5'), 0, 0.4);
  },
  sconce(b) {
    b.box(0, 1.75, -0.03, 0.12, 0.25, 0.04, BRASS);
    b.box(0, 1.8, 0.04, 0.04, 0.04, 0.14, BRASS);
    b.P(8).cyl(0, 1.84, 0.1, 0.07, 0.14, WARM, 8, 0.04).P(0);
  },
  wallwin(b) {
    b.box(0, 0.85, -0.02, 1.1, 0.08, 0.12, WOODL).box(0, 2.25, -0.02, 1.1, 0.08, 0.06, WOOD);
    for (const sx of [-1, 1]) b.box(sx * 0.52, 0.93, -0.02, 0.06, 1.32, 0.06, WOOD);
    b.box(0, 0.93, -0.03, 0.03, 1.32, 0.05, WOOD).box(0, 1.55, -0.03, 1.0, 0.03, 0.05, WOOD);
    b.P(8).box(0, 0.93, -0.06, 0.98, 1.32, 0.01, hex('#cfe6f2')).P(0);
    for (const sx of [-1, 1]) b.box(sx * 0.7, 0.85, 0.0, 0.22, 1.5, 0.03, TEAM);   // 커튼
    b.box(0, 2.3, 0.02, 1.6, 0.04, 0.04, BRASS);
  },
  pwall(b) { partition(b, 0); },
  pdoor(b) { partition(b, FURNITURE.pdoor.gap, true); },
  parch(b) { partition(b, FURNITURE.parch.gap, false, true); },
};
// 칸막이 벽: 가운데 gap 만큼 비우고, 문이면 문틀, 아치면 위쪽을 둥글게
function partition(b, gap, door, arch) {
  const H = INTERIOR.height, w = 2.0, t = 0.16, col = hex('#e6dcc4'), side = (w - gap) / 2;
  if (!gap) b.box(0, 0, 0, w, H, t, col);
  else {
    for (const s of [-1, 1]) b.box(s * (gap / 2 + side / 2), 0, 0, side, H, t, col);
    const top = door ? 2.25 : 2.0;
    b.box(0, top, 0, gap, H - top, t, col);
    if (door) {
      for (const s of [-1, 1]) b.box(s * (gap / 2 + 0.04), 0, 0, 0.08, top, t + 0.04, WOODD);
      b.box(0, top - 0.06, 0, gap + 0.16, 0.08, t + 0.04, WOODD);
      b.box(-gap / 2 + 0.04, 0, 0.45, 0.05, top - 0.08, gap * 0.92, WOOD, Math.PI / 2 * 0);   // 열린 문짝
      b.box(-gap / 2 + 0.07, 1.0, 0.9, 0.03, 0.05, 0.05, BRASS);
    }
    if (arch) for (let i = 0; i < 6; i++) {
      const a = (i + 0.5) / 6 * Math.PI, x = Math.cos(a) * gap / 2, h = Math.sin(a) * 0.35;
      b.box(x, top - h, 0, gap / 6 + 0.01, h, t, col);
    }
  }
  b.box(0, 0, 0, w, 0.12, t + 0.04, WOODD);   // 걸레받이
}

// 고정 설치물 (1층)
const FIX = {
  sawbench(b) {
    b.box(0, 0.75, 0, 3.6, 0.1, 1.0, WOOD);
    legs(b, 3.5, 0.95, 0.75, 0.12, WOODD, 0.05);
    b.hcyl(-0.2, 1.05, 0, 0.2, 2.4, WOODL, 0, 10);                   // 통나무
    b.box(0.6, 0.85, 0, 0.02, 0.55, 0.7, IRONL);                     // 톱날
    b.box(0.6, 1.4, 0, 0.08, 0.08, 0.9, WOODD);
    b.box(-1.3, 0, 0.9, 0.9, 0.04, 0.5, hex('#d9b77c'));             // 톱밥
    b.logs ? b.logs(1.2, 0, -0.9, 0, 3) : 0;
    for (let i = 0; i < 4; i++) b.box(-1.5 + i * 0.25, 0.85, -0.35, 0.22, 0.04 + i * 0.01, 0.8, WOODL);
  },
  furnace(b) {
    b.box(0, 0, 0, 2.8, 1.6, 2.0, STONED);
    b.box(0, 1.6, 0, 2.2, 0.6, 1.6, STONE);
    b.cyl(0, 2.2, -0.2, 0.45, INTERIOR.height - 2.2, STONED, 8, 0.4);
    b.box(0, 0.25, 1.0, 1.2, 0.9, 0.04, hex('#241c18'));
    b.P(8).box(0, 0.3, 1.02, 1.0, 0.6, 0.02, EMBER).box(0, 0.35, 1.03, 0.7, 0.35, 0.02, FIRE).P(0);
    b.box(1.6, 0, 0.2, 0.5, 0.9, 0.7, IRON);                         // 거푸집
    b.P(8).box(1.6, 0.9, 0.2, 0.36, 0.02, 0.5, FIRE).P(0);
    b.box(-1.7, 0, 0.6, 0.4, 0.7, 0.4, IRON).hcyl(-1.7, 0.85, 0.6, 0.04, 1.0, WOODD, 0.6);
  },
  anvil(b) {
    b.box(-0.6, 0.8, 0, 1.4, 0.08, 1.2, WOOD);
    legs(b, 1.4, 1.2, 0.8, 0.1, WOODD, 0.05);
    b.box(-0.6, 0.88, -0.3, 0.5, 0.04, 0.2, IRONL).box(-0.9, 0.88, 0.2, 0.3, 0.1, 0.25, IRON);
    b.cyl(0.6, 0, 0, 0.3, 0.6, WOODD, 10);                           // 모루 받침
    b.box(0.6, 0.6, 0, 0.55, 0.12, 0.28, IRON).box(0.6, 0.72, 0, 0.75, 0.16, 0.3, IRONL).cone(0.98, 0.74, 0, 0.12, 0.25, IRONL, 6);
    b.barrel ? b.barrel(1.1, 0, 0.5, 0.8) : 0;
  },
  counter(b, q) {
    const w = (q && q.w) || 6.4, n = Math.max(2, Math.round(w / 0.8));
    b.box(0, 0, 0, w, 0.95, 0.9, WOOD);
    b.box(0, 0.95, 0, w + 0.1, 0.06, 1.0, WOODL);
    for (let i = 0; i < n; i++) b.box(-w / 2 + (i + 0.5) * w / n, 0.1, 0.46, w / n - 0.14, 0.7, 0.02, WOODL);
    b.box(-w / 2 + 0.4, 1.01, 0, 0.3, 0.22, 0.2, BRASS);              // 저울
    b.cyl(w / 2 - 0.4, 1.01, 0.1, 0.18, 0.2, hex('#c9a56a'), 10, 0.15); // 빵 바구니
    for (let i = 0; i < 4; i++) b.sphere(w / 2 - 0.5 + (i % 2) * 0.15, 1.25, 0.05 + (i > 1 ? 0.12 : 0), 0.08, hex('#d99b52'), { sy: 0.7 });
  },
  shopshelf(b, q) {
    const w = (q && q.w) || 6, n = Math.max(3, Math.floor(w / 0.48));
    b.box(0, 0, 0, w, 2.5, 0.4, WOODD);
    for (const y of [0.6, 1.2, 1.8]) {
      b.box(0, y, 0.1, w - 0.1, 0.05, 0.5, WOODL);
      for (let i = 0; i < n; i++) b.box(-w / 2 + 0.3 + i * (w - 0.6) / Math.max(1, n - 1), y + 0.05, 0.12, 0.3, 0.2 + rnd() * 0.15, 0.3, [RED, BLUE, GREEN, CREAM, hex('#c08a3e')][i % 5]);
    }
  },
  bar(b, q) {
    const w = (q && q.w) || 7.4;
    b.box(0, 0, 0, w, 1.0, 1.0, WOODD);
    b.box(0, 1.0, 0, w + 0.1, 0.07, 1.1, WOODL);
    b.box(0, 0.05, 0.52, w, 0.06, 0.08, BRASS);                      // 발받침
    for (const x of [-0.6, 0, 0.6]) { b.cyl(x, 1.07, -0.3, 0.03, 0.3, BRASS, 6); b.box(x, 1.37, -0.3, 0.05, 0.12, 0.05, WOODX); }
    const n = Math.max(2, Math.floor(w / 1.4));
    for (let i = 0; i < n; i++) b.cyl(-w / 2 + 0.4 + i * 0.35, 1.07, 0.1, 0.05, 0.16, hex('#e7c46a'), 8, 0.055);   // 맥주잔
  },
  backbar(b, q) {
    const w = (q && q.w) || 7;
    const nb = Math.max(1, Math.floor(w / 1.6));
    for (let i = 0; i < nb; i++) b.hcyl(-w / 2 + 0.8 + i * (w - 1.6) / Math.max(1, nb - 1), 0.36, 0.05, 0.34, 0.7, WOOD, Math.PI / 2, 12).hcyl(-w / 2 + 0.8 + i * (w - 1.6) / Math.max(1, nb - 1), 0.36, 0.42, 0.07, 0.08, BRASS, Math.PI / 2, 6);
    b.box(0, 1.5, -0.15, w, 0.05, 0.4, WOODL).box(0, 2.1, -0.15, w, 0.05, 0.4, WOODL);
    const n = Math.floor(w / 0.26);
    for (let i = 0; i < n * 2; i++) b.cyl(-w / 2 + 0.15 + (i % n) * 0.26, i < n ? 1.55 : 2.15, -0.15, 0.05, 0.28, [hex('#3d6b3a'), hex('#6b2a22'), hex('#c9a046'), hex('#2f4a6e')][i % 4], 8, 0.03);
  },
  // 창고: 궤짝·자루·통 더미
  crates(b, q) {
    const w = (q && q.w) || 5.6, n = Math.max(2, Math.floor(w / 1.0));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.5 + i * (w - 1.0) / Math.max(1, n - 1), h = 0.55 + (i % 3) * 0.08;
      b.box(x, 0, -0.2, 0.85, h, 0.8, i % 2 ? WOODL : WOOD, (i % 3 - 1) * 0.08);
      b.box(x, h * 0.45, 0.21, 0.87, 0.06, 0.02, WOODD);
      if (i % 2 === 0) b.box(x + 0.05, h, -0.2, 0.7, 0.45, 0.65, WOOD, 0.2);
      else b.sphere(x, h + 0.2, -0.15, 0.28, hex('#cdb68a'), { sy: 0.75, sub: 1, jit: 0.1, seed: i });   // 자루
    }
    b.barrel ? b.barrel(w / 2 - 0.3, 0, 0.35, 0.8) : b.cyl(w / 2 - 0.3, 0, 0.35, 0.28, 0.8, WOOD, 10);
  },
  // 병영: 무기 걸이 (창·칼·방패)
  rack(b, q) {
    const w = (q && q.w) || 3.2, n = Math.max(3, Math.floor(w / 0.42));
    b.box(0, 0, 0, w, 0.12, 0.6, WOODD);
    for (const y of [0.55, 1.45]) b.box(0, y, -0.18, w, 0.08, 0.12, WOOD);
    for (const sx of [-1, 1]) b.box(sx * (w / 2 - 0.06), 0, -0.18, 0.1, 1.8, 0.12, WOODD);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.3 + i * (w - 0.6) / Math.max(1, n - 1);
      if (i % 3 === 2) { b.box(x, 0.12, 0.05, 0.5, 0.62, 0.06, TEAM).sphere(x, 0.43, 0.1, 0.08, BRASS); continue; }   // 방패 (나라 색)
      b.cyl(x, 0.12, -0.08, 0.025, 1.9, WOODX, 6);
      if (i % 3 === 0) b.cone(x, 2.02, -0.08, 0.05, 0.22, IRONL, 4); else b.box(x, 1.85, -0.08, 0.04, 0.35, 0.02, IRONL);
    }
  },
  throne(b) {
    b.box(0, 0, 0.2, 2.4, 0.3, 1.6, STONE);
    b.box(0, 0.3, 0.1, 2.1, 0.3, 1.3, TEAMD);
    b.box(0, 0.6, 0, 1.0, 0.5, 0.8, hex('#a8842f'));
    b.box(0, 1.1, 0.05, 0.8, 0.12, 0.7, TEAM);
    b.box(0, 1.1, -0.36, 1.0, 1.6, 0.12, hex('#a8842f'));
    b.box(0, 1.25, -0.3, 0.7, 1.3, 0.04, TEAM);
    for (const sx of [-1, 1]) b.box(sx * 0.48, 1.1, 0, 0.12, 0.45, 0.8, hex('#a8842f')).sphere(sx * 0.48, 1.6, 0.35, 0.08, hex('#e3c25a'));
    b.cone(0, 2.7, -0.36, 0.25, 0.4, hex('#e3c25a'), 5);
  },
};

export function furnGeo(k) {
  SEED = 7 + k.length * 31;
  const b = new B();
  (F[k] || FIX[k])(b);
  return b.done();
}
export const FURN_MODEL_KEYS = [...Object.keys(F)];

// ---------- 방 ----------
const FLOOR_COLS = [
  [hex('#a57c4e'), hex('#94693f')], [hex('#5d3d26'), hex('#4c311f')], [hex('#8f8a82'), hex('#7e7972')],
  [hex('#9d4a35'), hex('#8a3f2d')], [hex('#e9e2d2'), hex('#3c3733')], [hex('#efebe3'), hex('#d9d3c7')],
];
// a 에서 h 를 뺀 사각형들 (x0,z0,x1,z1)
function rectMinus(a, h) {
  if (!h || h.x1 <= a.x0 || h.x0 >= a.x1 || h.z1 <= a.z0 || h.z0 >= a.z1) return [a];
  const out = [];
  if (h.z0 > a.z0) out.push({ x0: a.x0, z0: a.z0, x1: a.x1, z1: h.z0 });
  if (h.z1 < a.z1) out.push({ x0: a.x0, z0: h.z1, x1: a.x1, z1: a.z1 });
  const z0 = Math.max(a.z0, h.z0), z1 = Math.min(a.z1, h.z1);
  if (h.x0 > a.x0) out.push({ x0: a.x0, z0, x1: h.x0, z1 });
  if (h.x1 < a.x1) out.push({ x0: h.x1, z0, x1: a.x1, z1 });
  return out;
}
function topQuad(b, r, y, col) {
  b.quad([r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1], col, [(r.x0 + r.x1) / 2, y - 1, (r.z0 + r.z1) / 2]);
}
function botQuad(b, r, y, col) {
  b.quad([r.x0, y, r.z0], [r.x1, y, r.z0], [r.x1, y, r.z1], [r.x0, y, r.z1], col, [(r.x0 + r.x1) / 2, y + 1, (r.z0 + r.z1) / 2]);
}
// 바닥 마감: 마루(줄무늬)·돌·벽돌·체크·대리석
function floorSurface(b, W, D, y, kind, hole) {
  const [c1, c2] = FLOOR_COLS[kind] || FLOOR_COLS[0];
  const cells = [];
  if (kind <= 1) {         // 마루: 0.24 폭 널빤지, 길이 엇갈림
    const n = Math.ceil(D / 0.24);
    for (let i = 0; i < n; i++) {
      const z0 = -D / 2 + i * 0.24, z1 = Math.min(D / 2, z0 + 0.24);
      let x = -W / 2 - (i % 3) * 0.6;
      while (x < W / 2) { const L = 1.6 + ((i * 7 + Math.floor(x * 3)) % 4) * 0.3; cells.push({ x0: Math.max(-W / 2, x), z0, x1: Math.min(W / 2, x + L), z1, gap: 0.012 }); x += L; }
    }
  } else {
    const s = kind === 3 ? 0.4 : kind === 4 ? 0.6 : 0.8;
    const nx = Math.ceil(W / s), nz = Math.ceil(D / s);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const off = kind === 3 && j % 2 ? s / 2 : 0;
      const x0 = Math.max(-W / 2, -W / 2 + i * s - off), x1 = Math.min(W / 2, -W / 2 + (i + 1) * s - off);
      cells.push({ x0, z0: -D / 2 + j * s, x1, z1: Math.min(D / 2, -D / 2 + (j + 1) * s), ij: i + j, gap: kind === 4 ? 0 : 0.015 });
      if (kind === 3 && j % 2 && i === nx - 1) cells.push({ x0: x1, z0: -D / 2 + j * s, x1: W / 2, z1: Math.min(D / 2, -D / 2 + (j + 1) * s), ij: 0, gap: 0.015 });
    }
  }
  // 줄눈(어두운 바탕)
  for (const r of rectMinus({ x0: -W / 2, z0: -D / 2, x1: W / 2, z1: D / 2 }, hole)) topQuad(b, r, y - 0.002, shade(c2, 0.55));
  for (const c of cells) {
    const g = c.gap;
    const r = { x0: c.x0 + g, z0: c.z0 + g, x1: c.x1 - g, z1: c.z1 - g };
    if (r.x1 <= r.x0 || r.z1 <= r.z0) continue;
    const v = 0.9 + rnd() * 0.18;
    const col = kind === 4 ? (c.ij % 2 ? c2 : c1) : shade(rnd() < 0.5 ? c1 : c2, v);
    for (const q of rectMinus(r, hole)) topQuad(b, q, y, col);
  }
}

// 벽 위의 한 점 기준 상자 놓기. p: 벽을 따라 위치, along: 거기서 더 옆으로, inward: 방 안쪽으로(음수면 바깥)
export function wallOf(R, side) {
  if (side === 'f') return { px: 0, pz: R.D / 2, nx: 0, nz: -1, ax: 1, az: 0, rot: 0 };
  if (side === 'b') return { px: 0, pz: -R.D / 2, nx: 0, nz: 1, ax: 1, az: 0, rot: 0 };
  if (side === 'l') return { px: -R.W / 2, pz: 0, nx: 1, nz: 0, ax: 0, az: 1, rot: Math.PI / 2 };
  return { px: R.W / 2, pz: 0, nx: -1, nz: 0, ax: 0, az: 1, rot: Math.PI / 2 };
}
function wb(b, w, p, along, inward, y, sx, sy, sz, col) {
  b.box(w.px + w.ax * (p + along) + w.nx * inward, y, w.pz + w.az * (p + along) + w.nz * inward, sx, sy, sz, col, w.rot);
}

// 방 전체 지오메트리. 층마다 따로 (꾸미기에서 위층을 숨길 수 있게)
// 반환: { levels: [Float32Array], glass: [Float32Array], ceil: Float32Array }
export function buildRoom(kind, xs) {
  SEED = 11;
  const R = roomDims(kind, xs);
  const { W, D, H } = R;
  const wallCol = hex(INTERIOR.wallColors[(xs && xs.wc) || 0]);
  const fk = xs && xs.fc != null ? xs.fc : ({ smelter: 2, sawmill: 1, workshop: 1, warehouse: 2, barracks: 2, tower: 2, tavern: 1, capital: 5 }[kind] || 0);
  const trim = WOODD, panel = shade(wallCol, 0.8), T = 0.3;
  const levels = [], glass = [], tops = [];
  for (let f = 0; f < R.floors; f++) {
    const b = new B(), g = new B(), tp = new B();
    const y0 = f * H;
    const down = stairsOf(kind, xs, f - 1);
    const hole = down ? { x0: down.x - down.w / 2, z0: down.zt, x1: down.x + down.w / 2, z1: down.zb } : null;
    // 바닥판과 마감
    for (const r of rectMinus({ x0: -W / 2 - T, z0: -D / 2 - T, x1: W / 2 + T, z1: D / 2 + T }, hole)) {
      topQuad(b, r, y0 - 0.004, shade(trim, 0.8));
      if (f > 0) botQuad(b, r, y0 - 0.22, CREAM);                     // 아래층에서 보이는 천장
    }
    floorSurface(b, W, D, y0, fk, hole);
    if (hole) {
      // 구멍 테두리 두께와 난간
      b.box(hole.x0 + down.w / 2, y0 - 0.22, hole.z1, down.w, 0.22, 0.03, CREAM);
      const inner = down.side > 0 ? hole.x0 : hole.x1;
      b.box(inner, y0 - 0.22, (hole.z0 + hole.z1) / 2, 0.03, 0.22, hole.z1 - hole.z0, CREAM);
      const rail = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(-(z1 - z0), x1 - x0);
        b.box((x0 + x1) / 2, y0 + 0.9, (z0 + z1) / 2, L, 0.06, 0.08, WOOD, rot);
        const n = Math.max(2, Math.round(L / 0.3));
        for (let i = 0; i <= n; i++) b.box(x0 + (x1 - x0) * i / n, y0, z0 + (z1 - z0) * i / n, 0.04, 0.9, 0.04, WOODD);
      };
      rail(inner, hole.z0 + 0.0, inner, hole.z1);
      rail(hole.x0, hole.z1, hole.x1, hole.z1);
    }
    // 벽 (안쪽 판벽 + 위쪽 회벽)
    const wall = (cx, cz, sx, sz, ox, oz, x0, x1) => {
      // ox,oz: 방 안쪽 방향
      b.box(cx, y0, cz, sx, H, sz, wallCol);
      const L = x1 - x0;
      if (L <= 0.01) return;
      const along = Math.abs(oz) > 0;
      const px = along ? (x0 + x1) / 2 : cx + ox * (Math.abs(sx) / 2 + 0.015), pz = along ? cz + oz * (Math.abs(sz) / 2 + 0.015) : (x0 + x1) / 2;
      const pw = along ? L : 0.03, pd = along ? 0.03 : L;
      b.box(px, y0, pz, pw, 0.95, pd, panel);                          // 판벽
      b.box(px + (along ? 0 : ox * 0.01), y0 + 0.95, pz + (along ? oz * 0.01 : 0), along ? L : 0.05, 0.05, along ? 0.05 : L, trim);
      b.box(px, y0, pz, along ? L : 0.05, 0.12, along ? 0.05 : L, trim);  // 걸레받이
      b.box(px, y0 + H - 0.1, pz, along ? L : 0.06, 0.1, along ? 0.06 : L, CREAM);   // 몰딩
    };
    wall(0, -D / 2 - T / 2, W + 2 * T, T, 0, 1, -W / 2, W / 2);
    wall(-W / 2 - T / 2, 0, T, D, 1, 0, -D / 2, D / 2);
    wall(W / 2 + T / 2, 0, T, D, -1, 0, -D / 2, D / 2);
    const zf = D / 2 + T / 2;
    if (f === 0) {
      const dw = INTERIOR.doorW, dh = 2.45, side = (W - dw) / 2;
      wall(-dw / 2 - (side + T) / 2, zf, side + T, T, 0, -1, -W / 2, -dw / 2);
      wall(dw / 2 + (side + T) / 2, zf, side + T, T, 0, -1, dw / 2, W / 2);
      b.box(0, dh, zf, dw, H - dh, T, wallCol);
      // 문틀과 열린 문짝
      for (const s of [-1, 1]) b.box(s * (dw / 2 + 0.06), 0, zf - 0.02, 0.14, dh + 0.05, T + 0.1, WOODD);
      b.box(0, dh, zf - 0.02, dw + 0.28, 0.14, T + 0.1, WOODD);
      b.box(-dw / 2 + 0.05, 0, D / 2 - 0.45, 0.07, dh - 0.05, 0.9, WOOD, 0.25);
      b.box(0, 0, D / 2 + 0.05, dw, 0.03, 0.5, STONE);                // 문턱
      // 문 밖 풍경 (옛 방식 실내만. 걸어 들어가는 건물은 진짜 바깥이 보인다)
      if (!(xs && xs.sz)) {
        g.box(0, 0.9, D / 2 + 1.2, dw + 0.6, dh + 0.6, 0.05, TEAM);
        b.P(8).box(0, -0.1, D / 2 + 1.1, dw + 0.6, 1.0, 0.04, hex('#86a960')).box(0, 0.2, D / 2 + 1.15, 0.8, 0.5, 0.03, hex('#6e8f52')).P(0);
      }
    } else wall(0, zf, W + 2 * T, T, 0, -1, -W / 2, W / 2);
    // 창문 (밖에서 보이는 자리와 같은 곳)
    for (const wn of windowsOf(R, f)) {
      const w = wallOf(R, wn.side), wy = y0 + 1.0, wh = 1.3, ww = 0.95;
      wb(g, w, wn.p, 0, 0.015, wy, ww, wh, 0.02, TEAM);
      wb(b, w, wn.p, 0, 0.1, wy - 0.08, ww + 0.2, 0.08, 0.2, WOODL);
      wb(b, w, wn.p, 0, 0.05, wy + wh, ww + 0.16, 0.08, 0.1, WOOD);
      for (const sd of [-1, 1]) wb(b, w, wn.p, sd * (ww / 2 + 0.04), 0.05, wy, 0.08, wh, 0.1, WOOD);
      wb(b, w, wn.p, 0, 0.04, wy, 0.04, wh, 0.06, WOOD);
      wb(b, w, wn.p, 0, 0.04, wy + wh / 2, ww, 0.04, 0.06, WOOD);
      for (const sd of [-1, 1]) wb(b, w, wn.p, sd * (ww / 2 + 0.2), 0.06, wy - 0.1, 0.24, wh + 0.35, 0.03, TEAM);   // 커튼
    }
    // 천장 등 (층마다) — 꾸미기 화면에서는 숨김
    const lampAt = [[0, 0]];
    if (W >= 12) lampAt.push([-W / 4, 0], [W / 4, 0]);
    for (const [lx, lz] of lampAt) {
      const ly = y0 + H - 0.75;
      tp.cyl(lx, ly + 0.08, lz, 0.012, 0.67, IRON, 4);
      tp.cyl(lx, ly, lz, 0.38, 0.04, BRASS, 14).cyl(lx, ly - 0.12, lz, 0.06, 0.14, BRASS, 8).sphere(lx, ly - 0.14, lz, 0.05, BRASS);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2, cx = lx + Math.cos(a) * 0.32, cz = lz + Math.sin(a) * 0.32;
        tp.cyl(cx, ly + 0.04, cz, 0.05, 0.03, BRASS, 6).cyl(cx, ly + 0.07, cz, 0.02, 0.1, CREAM, 5);
        tp.P(8).cone(cx, ly + 0.17, cz, 0.018, 0.06, FIRE, 5).P(0);
      }
    }
    // 들보 (천장)
    for (let x = -W / 2 + 1.6; x < W / 2 - 0.5; x += 2.4) tp.box(x, y0 + H - 0.24, 0, 0.18, 0.24, D, trim);
    // 올라가는 계단
    const up = stairsOf(kind, xs, f);
    if (up) {
      const n = 14, rise = H / n, dz = up.d / n;
      for (let i = 0; i < n; i++) {
        const z = up.zb - (i + 0.5) * dz;
        b.box(up.x, y0, z, up.w, (i + 1) * rise, dz + 0.002, i % 2 ? WOOD : WOODL);
        b.box(up.x, y0 + (i + 1) * rise - 0.02, z + dz / 2 - 0.02, up.w + 0.02, 0.04, 0.06, WOODD);
      }
      const inner = up.x - up.side * up.w / 2;
      const L = Math.hypot(up.d, H), ang = Math.atan2(H, up.d);
      b.box(inner, y0 + H / 2 + 0.85, (up.zb + up.zt) / 2, 0.07, 0.06, L, WOOD, 0, ang);
      for (let i = 0; i <= 7; i++) { const t = i / 7; b.box(inner, y0 + H * t, up.zb - up.d * t, 0.04, 0.9, 0.04, WOODD); }
    }
    // 고정 설치물
    if (f === 0) for (const q of fixedOf(kind, xs)) {
      const fb = new B();
      FIX[q.k](fb, q);
      const v = fb.done();
      for (let i = 0; i < v.length; i += 10) { b.v.push(v[i] + q.x, v[i + 1], v[i + 2] + q.z, v[i + 3], v[i + 4], v[i + 5], v[i + 6], v[i + 7], v[i + 8], v[i + 9]); }
    }
    levels.push(b.done());
    glass.push(g.done());
    tops.push(tp.done());
  }
  // 맨 위 천장
  const c = new B();
  botQuad(c, { x0: -W / 2 - 0.4, z0: -D / 2 - 0.4, x1: W / 2 + 0.4, z1: D / 2 + 0.4 }, R.floors * H - 0.001, CREAM);
  return { levels, glass, tops, ceil: c.done(), R };
}

// 꾸미기 화면의 바닥 표시(초록=놓을 수 있음, 빨강=안 됨, 노랑=선택)
export function footGeo(w, d, col) {
  const b = new B();
  b.P(8);
  const t = 0.05;
  b.box(0, 0.02, -d / 2 + t / 2, w, 0.02, t, col).box(0, 0.02, d / 2 - t / 2, w, 0.02, t, col);
  b.box(-w / 2 + t / 2, 0.02, 0, t, 0.02, d, col).box(w / 2 - t / 2, 0.02, 0, t, 0.02, d, col);
  b.P(0);
  return b.done();
}

// ---------- 바깥 모양 (안과 똑같은 크기) ----------
// 안 단위로 만들고 세상에는 WALKIN.scale 로 줄여 놓는다. 원점 = 1층 바닥 가운데.
const PLASTER_X = hex('#efe3c8'), PLASTER_Y = hex('#e2d2b2'), TIMBER = hex('#4a2d1a'), STONE_X = hex('#9a948a'), STONE_Y = hex('#7f7a72');
const GLASS_X = hex('#33475a'), GOLD_X = hex('#d8b24a'), BRICK_X = hex('#9a4a36'), PLANK_X = hex('#a2744a');
export function shellGeo(kind, xs, lv) {
  SEED = 23 + (lv || 1);
  const R = roomDims(kind, xs), { W, D, H, floors } = R;
  const T = 0.36, ow = W / 2 + T, od = D / 2 + T, top = floors * H;
  const b = new B();
  const palace = kind === 'capital', tower = kind === 'tower';
  // 종류마다 벽 재료: 돌(궁전·제련소·병영·포탑), 판자(제재소·창고), 회벽(나머지)
  const stoneAll = palace || ['smelter', 'barracks', 'tower'].includes(kind);
  const stoneBase = stoneAll ? top : kind === 'tavern' || kind === 'workshop' ? H : 0.7;
  const LOW = kind === 'smelter' ? BRICK_X : STONE_X, UP = ['sawmill', 'warehouse'].includes(kind) ? PLANK_X : PLASTER_X;
  // 기단
  b.box(0, -0.6, 0, 2 * ow + 0.3, 0.62, 2 * od + 0.3, [STONE_Y, STONE_X]);
  // 바깥벽: 아래는 돌, 위는 회벽 (문 구멍은 비움)
  const dw = INTERIOR.doorW, dh = 2.45;
  const wallPiece = (side, y, h, col) => {
    const w = wallOf(R, side), len = side === 'f' || side === 'b' ? 2 * ow : 2 * D / 2 * 1 + 0.001;
    if (side === 'f' && y < dh) {
      // 문 양옆
      const sideLen = (2 * ow - dw) / 2, hh = Math.min(h, dh - y);
      for (const sd of [-1, 1]) wb(b, w, sd * (dw / 2 + sideLen / 2), 0, -(T - 0.03), y, sideLen, hh, 0.06, col);
      if (h > hh) wb(b, w, 0, 0, -(T - 0.03), y + hh, 2 * ow, h - hh, 0.06, col);
      return;
    }
    wb(b, w, 0, 0, -(T - 0.03), y, side === 'f' || side === 'b' ? 2 * ow : 2 * od, h, 0.06, col);
    void len;
  };
  for (const side of ['f', 'b', 'l', 'r']) {
    wallPiece(side, 0, stoneBase, LOW);
    if (top > stoneBase) wallPiece(side, stoneBase, top - stoneBase, UP);
  }
  // 반목조: 기둥·층 들보·가새 (돌벽 위 회벽에만)
  const beam = 0.16;
  for (const side of stoneAll ? [] : ['f', 'b', 'l', 'r']) {
    const w = wallOf(R, side), L = side === 'f' || side === 'b' ? 2 * ow : 2 * od;
    const out = -(T + 0.04);
    for (let f = 0; f <= floors; f++) { const y = Math.max(stoneBase, f * H) - (f === floors ? beam : 0); if (y >= stoneBase - 0.01) wb(b, w, 0, 0, out, y, L + 0.02, beam, 0.06, TIMBER); }
    const n = Math.max(2, Math.round(L / 1.9));
    for (let i = 0; i <= n; i++) {
      const p = -L / 2 + (i * L) / n;
      if (side === 'f' && Math.abs(p) < dw / 2 + 0.25) continue;
      wb(b, w, p, 0, out, stoneBase, beam, top - stoneBase, 0.06, TIMBER);
    }
  }
  // 모서리 기둥
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (ow + 0.02), -0.05, sz * (od + 0.02), stoneAll ? 0.4 : 0.26, top + 0.05, stoneAll ? 0.4 : 0.26, stoneAll ? STONE_Y : TIMBER);
  if (stoneAll) for (let f = 1; f <= floors; f++) if (!palace) for (const side of ['f', 'b', 'l', 'r']) { const w = wallOf(R, side); wb(b, w, 0, 0, -(T + 0.05), f * H - 0.16, (side === 'f' || side === 'b' ? 2 * ow : 2 * od) + 0.1, 0.16, 0.08, STONE_Y); }
  if (palace) {
    // 궁전: 층마다 돌 띠, 정면 기둥 현관(문 양옆 기둥은 문을 막지 않게 바깥으로), 삼각 지붕머리, 깃발
    for (let f = 1; f <= floors; f++) for (const side of ['f', 'b', 'l', 'r']) { const w = wallOf(R, side); wb(b, w, 0, 0, -(T + 0.06), f * H - 0.18, (side === 'f' || side === 'b' ? 2 * ow : 2 * od) + 0.1, 0.18, 0.1, STONE_Y); }
    const ph = Math.min(top, 3.0), pd = 0.1, colX = [dw / 2 + 0.35, dw / 2 + 1.25].filter((x) => x < ow - 0.3);
    for (const x of colX) for (const sd of [-1, 1]) {
      b.box(sd * x, 0, od + pd, 0.38, 0.18, 0.38, STONE_Y);
      b.cyl(sd * x, 0.18, od + pd, 0.16, ph - 0.4, hex('#ece4d2'), 12);
      b.box(sd * x, ph - 0.22, od + pd, 0.38, 0.22, 0.38, STONE_Y);
    }
    const pw = 2 * (colX.length ? colX[colX.length - 1] + 0.4 : dw / 2 + 0.4);
    b.box(0, ph, od + 0.08, pw, 0.25, 0.4, STONE_Y);
    b.gable(0, ph + 0.25, od + 0.12, 0.24, 0.7, pw, hex('#ece4d2'), Math.PI / 2);
    b.box(0, ph + 0.25, od + 0.22, pw, 0.06, 0.06, GOLD_X);
    b.box(0, -0.3, od + 0.12, pw + 0.4, 0.3, 0.3, STONE_X);
  }
  // 창문 (안과 같은 자리)
  for (let f = 0; f < floors; f++) for (const wn of windowsOf(R, f)) {
    const w = wallOf(R, wn.side), wy = f * H + 1.0, wh = 1.3, ww = 0.95, o = -(T + 0.02);
    b.P(9); wb(b, w, wn.p, 0, o, wy, ww, wh, 0.03, GLASS_X); b.P(0);
    wb(b, w, wn.p, 0, o - 0.04, wy - 0.12, ww + 0.3, 0.12, 0.22, STONE_X);                 // 창턱
    wb(b, w, wn.p, 0, o - 0.03, wy + wh, ww + 0.24, 0.12, 0.1, TIMBER);
    for (const sd of [-1, 1]) wb(b, w, wn.p, sd * (ww / 2 + 0.05), o - 0.03, wy, 0.1, wh, 0.08, TIMBER);
    wb(b, w, wn.p, 0, o - 0.02, wy, 0.05, wh, 0.05, TIMBER);
    wb(b, w, wn.p, 0, o - 0.02, wy + wh / 2, ww, 0.05, 0.05, TIMBER);
    for (const sd of [-1, 1]) wb(b, w, wn.p, sd * (ww / 2 + 0.33), o - 0.03, wy - 0.02, 0.5, wh + 0.04, 0.05, TEAMD);  // 덧문 (나라 색)
    if ((lv || 1) >= 2) {   // 꽃 상자
      wb(b, w, wn.p, 0, o - 0.12, wy - 0.38, ww + 0.1, 0.26, 0.2, WOODD);
      for (let k = 0; k < 4; k++) { const fl = [RED, hex('#f2c94c'), CREAM, hex('#e06aa0')][k]; const pw = wallOf(R, wn.side); b.sphere(pw.px + pw.ax * (wn.p - 0.36 + k * 0.24) + pw.nx * (o - 0.12), wy - 0.06, pw.pz + pw.az * (wn.p - 0.36 + k * 0.24) + pw.nz * (o - 0.12), 0.1, k % 2 ? LEAF : fl, { sub: 1, jit: 0.2, seed: k + 3 }); }
    }
  }
  // 문: 문틀·닫힌 문짝·계단·등
  const zf = od;
  for (const sd of [-1, 1]) b.box(sd * (dw / 2 + 0.1), 0, zf + 0.02, 0.2, dh + 0.1, 0.16, TIMBER);
  b.box(0, dh, zf + 0.02, dw + 0.5, 0.22, 0.18, TIMBER);
  b.box(0, dh + 0.22, zf + 0.04, dw + 0.8, 0.08, 0.5, TEAM);              // 작은 차양
  b.box(0, 0, D / 2 + 0.15, dw, dh, 0.08, WOOD);                          // 닫힌 문짝 (벽 안쪽에)
  for (let i = 0; i < 4; i++) b.box(-dw / 2 + (i + 0.5) * dw / 4, 0.15, D / 2 + 0.2, 0.03, dh - 0.3, 0.02, WOODD);
  b.sphere(dw / 2 - 0.25, 1.15, D / 2 + 0.22, 0.05, BRASS);
  b.box(0, -0.3, zf + 0.15, dw + 0.4, 0.3, 0.3, STONE_X);
  for (const sd of [-1, 1]) {
    b.box(sd * (dw / 2 + 0.55), 1.8, zf + 0.08, 0.06, 0.06, 0.3, IRON);
    b.P(8).box(sd * (dw / 2 + 0.55), 1.6, zf + 0.17, 0.16, 0.24, 0.16, WARM).P(0);
    b.box(sd * (dw / 2 + 0.55), 1.84, zf + 0.17, 0.2, 0.05, 0.2, IRON);
  }
  // 지붕: 긴 쪽으로 용마루 (포탑은 평지붕 + 총안 흉벽)
  if (tower) { towerTop(b, ow, od, top); extras(b, kind, ow, od, top, 0, zf, dw, lv); return b.done(); }
  const along = W >= D, rx = along ? 2 * ow : 2 * od, rz = along ? 2 * od : 2 * ow, rh = Math.max(1.4, rz * 0.42), rot = along ? 0 : Math.PI / 2;
  b.gable(0, top, 0, rx, rh, rz, PLASTER_Y, rot);
  b.shingles(0, top, 0, rx, rh, rz, TEAM, Math.max(5, Math.round(rh * 3)), rot, 0.24);
  b.box(0, top - 0.05, 0, along ? rx + 0.1 : 2 * ow + 0.1, 0.18, along ? 2 * od + 0.1 : rx + 0.1, TIMBER);   // 처마 들보
  if (palace) {
    const fy = top + rh;
    b.cyl(0, fy - 0.2, 0, 0.05, 2.2, IRON, 6).sphere(0, fy + 2.0, 0, 0.1, GOLD_X);
    b.P(7).box(0.65, fy + 1.3, 0, 1.2, 0.75, 0.03, TEAM).P(0);
  }
  // 굴뚝 (제련소는 따로 큰 굴뚝)
  const cxp = along ? ow - 1.0 : 0.6, czp = along ? -0.5 : -(od - 1.0);
  if (kind !== 'smelter') b.box(cxp, top, czp, 0.7, rh + 0.9, 0.7, [STONE_X, STONE_Y]).box(cxp, top + rh + 0.9, czp, 0.86, 0.14, 0.86, STONE_Y);
  extras(b, kind, ow, od, top, rh, zf, dw, lv);
  // 가게 표시
  if (kind === 'shop') {
    const n = Math.max(4, Math.round(2 * ow / 0.6)), aw = (2 * ow) / n;
    // 차양·간판·궤짝은 칸 경계 안에 (이웃 건물과 겹쳐 깜빡이지 않게)
    for (let i = 0; i < n; i++) b.box(-ow + (i + 0.5) * aw, 2.7, zf + 0.15, aw * 0.98, 0.05, 0.32, i % 2 ? CREAM : TEAM, 0, -0.32);
    b.box(-dw / 2 - 1.0, 2.0, zf + 0.14, 0.06, 0.06, 0.28, IRON).box(-dw / 2 - 1.0, 1.35, zf + 0.17, 0.06, 0.6, 0.24, WOODL).box(-dw / 2 - 1.0, 1.55, zf + 0.17, 0.08, 0.16, 0.18, BRASS);
    for (let i = 0; i < 2; i++) b.box(dw / 2 + 0.7 + i * 0.45, -0.04, zf + 0.12, 0.3, 0.32, 0.26, WOODL, 0.1 * i);
  }
  if (kind === 'tavern') {
    b.hcyl(dw / 2 + 0.8, 1.85, zf + 0.04, 0.38, 0.08, WOODL, Math.PI / 2, 14).hcyl(dw / 2 + 0.8, 1.85, zf + 0.09, 0.14, 0.04, BRASS, Math.PI / 2, 10);   // 둥근 간판 (벽에)
    for (let i = 0; i < 2; i++) b.cyl(-dw / 2 - 0.7 - i * 0.5, -0.04, zf + 0.1, 0.17, 0.55, WOOD, 10, 0.15).cyl(-dw / 2 - 0.7 - i * 0.5, 0.22, zf + 0.1, 0.18, 0.04, IRON, 10);
  }
  if ((lv || 1) >= 3) {   // 풍향계
    b.cyl(along ? -ow + 0.8 : 0, top + rh, along ? 0 : od - 0.8, 0.03, 0.9, IRON, 6);
    b.box(along ? -ow + 0.8 : 0, top + rh + 0.8, along ? 0 : od - 0.8, 0.6, 0.12, 0.03, BRASS);
  }
  return b.done();
}
// 방앗간 풍차 축 높이 (안 단위) — 셰이더 회전 축
export function millHub(xs) {
  const R = roomDims('mill', xs), T = 0.36, ow = R.W / 2 + T, od = R.D / 2 + T, top = R.floors * R.H;
  const along = R.W >= R.D, rz = along ? 2 * od : 2 * ow, rh = Math.max(1.4, rz * 0.42);
  return top + rh * 0.6 - 0.04;
}
// 바깥 모양의 굴뚝 꼭대기 (연기용, 안 단위). 연기가 없으면 null
export function shellChimney(kind, xs) {
  if (kind === 'tower' || kind === 'barracks' || kind === 'warehouse') return null;
  const R = roomDims(kind, xs), T = 0.36, ow = R.W / 2 + T, od = R.D / 2 + T, top = R.floors * R.H;
  if (kind === 'smelter') return { x: -ow + 0.75, y: top + 4.4, z: -od + 0.75, big: true };
  const along = R.W >= R.D, rz = along ? 2 * od : 2 * ow, rh = Math.max(1.4, rz * 0.42);
  return { x: along ? ow - 1.0 : 0.6, y: top + rh + 1.1, z: along ? -0.5 : -(od - 1.0) };
}
// 포탑 꼭대기: 돌 흉벽과 총안, 대포
function towerTop(b, ow, od, top) {
  b.box(0, top - 0.1, 0, 2 * ow + 0.5, 0.25, 2 * od + 0.5, STONE_Y);
  const m = 0.55;
  for (const [L, along, fixed] of [[2 * ow + 0.5, 'x', od + 0.12], [2 * ow + 0.5, 'x', -(od + 0.12)], [2 * od + 0.5, 'z', ow + 0.12], [2 * od + 0.5, 'z', -(ow + 0.12)]]) {
    const n = Math.max(3, Math.floor(L / (2 * m)));
    for (let i = 0; i < n; i++) {
      const p = -L / 2 + (i + 0.5) * L / n;
      if (along === 'x') b.box(p, top + 0.15, fixed, L / n * 0.55, 0.75, 0.28, STONE_X); else b.box(fixed, top + 0.15, p, 0.28, 0.75, L / n * 0.55, STONE_X);
    }
    if (along === 'x') b.box(0, top + 0.15, fixed, L, 0.3, 0.3, STONE_X); else b.box(fixed, top + 0.15, 0, 0.3, 0.3, L, STONE_X);
  }
  // 대포 (앞으로)
  b.box(0, top + 0.15, od - 0.8, 0.8, 0.3, 0.9, WOODD).hcyl(0, top + 0.6, od - 0.6, 0.17, 1.2, IRON, Math.PI / 2, 10);
  for (const sx of [-1, 1]) b.hcyl(sx * 0.42, top + 0.3, od - 0.8, 0.22, 0.06, WOOD, 0, 10);
  // 깃발
  b.cyl(-ow + 0.4, top + 0.15, -od + 0.4, 0.05, 2.6, IRON, 6);
  b.P(7).box(-ow + 0.4 + 0.55, top + 2.1, -od + 0.4, 1.0, 0.6, 0.03, TEAM).P(0);
}
// 종류마다 바깥 장식 (가게 간판·통나무 더미·큰 굴뚝·깃발…)
function extras(b, kind, ow, od, top, rh, zf, dw, lv) {
  if (kind === 'smelter') {
    // 벽돌 큰 굴뚝 + 옆 화구 불빛
    const x = -ow + 0.75, z = -od + 0.75;
    b.box(x, -0.05, z, 1.3, top + 3.6, 1.3, [BRICK_X, shade(BRICK_X, 0.8)]).box(x, top + 3.55, z, 1.55, 0.3, 1.55, STONE_Y);
    for (let k = 1; k < 4; k++) b.box(x, k * (top + 3.6) / 4, z, 1.36, 0.12, 1.36, STONE_Y);
    b.box(ow + 0.05, 0.2, 0.3, 0.1, 0.9, 1.2, STONE_Y);
    b.P(8).box(ow + 0.11, 0.3, 0.3, 0.04, 0.6, 0.9, EMBER).P(0);
    for (let i = 0; i < 3; i++) b.box(ow + 0.13, -0.04 + i * 0.2, -0.8 + i * 0.06, 0.26, 0.18, 0.8 - i * 0.1, IRON);   // 쇠 주괴 더미
  } else if (kind === 'sawmill') {
    // 옆에 쌓인 통나무, 정면에 둥근 톱날 간판
    // 옆벽에 기대 쌓은 통나무 (벽 따라 길게)
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3 - r; c++) b.hcyl(ow + 0.12 + (r ? 0 : 0), 0.1 + r * 0.17, -od + 0.9 + c * 0.2 + r * 0.1, 0.09, 1.8, c % 2 ? WOOD : WOODL, Math.PI / 2, 8);
    b.hcyl(dw / 2 + 0.85, 1.75, zf + 0.06, 0.4, 0.05, IRONL, Math.PI / 2, 16).hcyl(dw / 2 + 0.85, 1.75, zf + 0.1, 0.1, 0.05, WOODD, Math.PI / 2, 8);   // 톱날 간판
    b.box(-ow - 0.05, -0.04, od - 1.0, 0.45, 0.08, 1.2, hex('#d9b77c'));   // 톱밥
  } else if (kind === 'workshop') {
    // 톱니바퀴 간판 + 모루
    b.hcyl(-dw / 2 - 0.85, 1.75, zf + 0.06, 0.32, 0.08, BRASS, Math.PI / 2, 8);   // 톱니바퀴 간판 (벽에)
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b.box(-dw / 2 - 0.85 + Math.cos(a) * 0.36, 1.71 + Math.sin(a) * 0.36, zf + 0.06, 0.12, 0.12, 0.08, BRASS); }
    b.cyl(dw / 2 + 0.75, -0.04, zf + 0.14, 0.15, 0.5, WOODD, 10).box(dw / 2 + 0.75, 0.46, zf + 0.14, 0.4, 0.1, 0.2, IRON);
  } else if (kind === 'warehouse') {
    // 문 위 도르래 들보, 앞에 궤짝
    b.box(0, top - 0.5, zf + 0.12, 0.18, 0.18, 0.28, TIMBER).box(0, top - 1.0, zf + 0.2, 0.03, 0.5, 0.03, IRON);
    b.box(0, top - 1.25, zf + 0.18, 0.3, 0.25, 0.24, WOOD);
    for (let i = 0; i < 3; i++) b.box(dw / 2 + 0.55 + (i % 2) * 0.4, -0.04 + Math.floor(i / 2) * 0.32, zf + 0.11, 0.32, 0.32, 0.26, i % 2 ? WOOD : WOODL, 0.1 * i);
    b.box(-dw / 2 - 0.6, -0.04, zf + 0.11, 0.34, 0.34, 0.26, WOODL, 0.1);
  } else if (kind === 'farm') {
    // 농가: 건초 더미, 울타리, 수레바퀴, 우유통
    for (let i = 0; i < 3; i++) b.hcyl(ow + 0.14, 0.2 + (i === 2 ? 0.36 : 0), -od + 0.8 + (i % 2) * 0.55 + (i === 2 ? 0.27 : 0), 0.16, 0.5, hex('#d8b65a'), Math.PI / 2, 10);
    for (let k = 0; k < 5; k++) b.box(-ow - 0.1, -0.04, -od + 0.5 + k * 0.6, 0.06, 0.7, 0.06, WOOD);
    for (const y of [0.25, 0.55]) b.box(-ow - 0.1, y, -od + 1.7, 0.04, 0.06, 2.45, WOODL);
    b.hcyl(dw / 2 + 0.7, 0.42, zf + 0.1, 0.4, 0.06, WOOD, Math.PI / 2, 12).hcyl(dw / 2 + 0.7, 0.42, zf + 0.13, 0.08, 0.06, WOODD, Math.PI / 2, 8);
    b.cyl(-dw / 2 - 0.6, -0.04, zf + 0.12, 0.14, 0.5, hex('#b9c0c6'), 10);
  } else if (kind === 'mill') {
    // 방앗간: 앞 지붕 꼭대기에 도는 풍차 날개 (파트 11, 축은 앞뒤)
    const hy = top + rh * 0.6;
    b.hcyl(0, hy, zf + 0.12, 0.16, 0.24, WOODD, Math.PI / 2, 10);
    b.P(11);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      b.box(ca * 0.85, hy - 0.04 + sa * 0.85, zf + 0.26, Math.abs(ca) * 1.7 + 0.08, Math.abs(sa) * 1.7 + 0.08, 0.05, WOODL);
      b.box(ca * 1.0 + (-sa) * 0.18, hy - 0.04 + sa * 1.0 + ca * 0.18, zf + 0.28, Math.abs(ca) * 1.2 + Math.abs(sa) * 0.36, Math.abs(sa) * 1.2 + Math.abs(ca) * 0.36, 0.02, hex('#efe6cf'));
    }
    b.P(0);
    for (let i = 0; i < 2; i++) b.box(dw / 2 + 0.55 + i * 0.4, -0.04, zf + 0.12, 0.32, 0.4, 0.24, hex('#e8dcc0'), 0.1 * i);   // 밀가루 포대
  } else if (kind === 'barracks') {
    // 깃대와 나라 깃발, 정면 방패 두 개, 과녁
    b.cyl(-ow - 0.12, -0.04, zf - 0.12, 0.06, top + rh + 1.4, IRON, 6).sphere(-ow - 0.12, top + rh + 1.4, zf - 0.12, 0.09, BRASS);
    b.P(7).box(-ow - 0.12 + 0.65, top + rh + 0.75, zf - 0.12, 1.2, 0.7, 0.03, TEAM).P(0);
    for (const sd of [-1, 1]) b.box(sd * (dw / 2 + 0.75), 1.5, zf + 0.06, 0.6, 0.75, 0.06, TEAM).sphere(sd * (dw / 2 + 0.75), 1.85, zf + 0.12, 0.08, BRASS);
    b.hcyl(ow + 0.06, 1.3, 0, 0.42, 0.08, CREAM, 0, 14).hcyl(ow + 0.11, 1.3, 0, 0.28, 0.04, RED, 0, 12).hcyl(ow + 0.14, 1.3, 0, 0.11, 0.04, CREAM, 0, 10);   // 과녁 (벽에)
  }
}
