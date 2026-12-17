// 실내 절차적 모델: 방(층·벽·계단·창), 고정 설치물, 가구·소품. 외부 에셋 없음.
// 모든 가구는 바닥 가운데가 원점, 앞면이 +z. TEAM 색 부분은 인스턴스 색(나라 색·고른 색)으로 칠해진다.
import { B, hex, TEAM } from './models.js';
import { INTERIOR, FURNITURE } from '../shared/data.js';
import { roomDims, stairsOf } from '../shared/interior.js';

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
  counter(b) {
    b.box(0, 0, 0, 6.4, 0.95, 0.9, WOOD);
    b.box(0, 0.95, 0, 6.5, 0.06, 1.0, WOODL);
    for (let i = 0; i < 8; i++) b.box(-2.8 + i * 0.8, 0.1, 0.46, 0.66, 0.7, 0.02, WOODL);
    b.box(-2.4, 1.01, 0, 0.3, 0.22, 0.2, BRASS);                     // 계산대 저울
    b.cyl(2.3, 1.01, 0.1, 0.18, 0.2, hex('#c9a56a'), 10, 0.15);      // 빵 바구니
    for (let i = 0; i < 4; i++) b.sphere(2.2 + (i % 2) * 0.15, 1.25, 0.05 + (i > 1 ? 0.12 : 0), 0.08, hex('#d99b52'), { sy: 0.7 });
    // 뒤쪽 진열장
    b.box(0, 0, -2.85, 6.0, 2.5, 0.4, WOODD);
    for (const y of [0.6, 1.2, 1.8]) {
      b.box(0, y, -2.6, 5.9, 0.05, 0.5, WOODL);
      for (let i = 0; i < 12; i++) b.box(-2.7 + i * 0.48, y + 0.05, -2.6, 0.3, 0.2 + rnd() * 0.15, 0.3, [RED, BLUE, GREEN, CREAM, hex('#c08a3e')][i % 5]);
    }
  },
  bar(b) {
    b.box(0, 0, 0, 7.4, 1.0, 1.0, WOODD);
    b.box(0, 1.0, 0, 7.5, 0.07, 1.1, WOODL);
    b.box(0, 0.05, 0.52, 7.4, 0.06, 0.08, BRASS);                    // 발받침
    for (const x of [-0.6, 0, 0.6]) { b.cyl(x, 1.07, -0.3, 0.03, 0.3, BRASS, 6); b.box(x, 1.37, -0.3, 0.05, 0.12, 0.05, WOODX); }
    for (let i = 0; i < 5; i++) b.cyl(-3 + i * 0.35, 1.07, 0.1, 0.05, 0.16, hex('#e7c46a'), 8, 0.055);   // 맥주잔
    // 뒤쪽 술통과 술병 선반
    for (let i = 0; i < 4; i++) b.hcyl(-2.4 + i * 1.6, 0.45, -2.7, 0.42, 0.9, WOOD, Math.PI / 2, 12).hcyl(-2.4 + i * 1.6, 0.45, -2.25, 0.08, 0.1, BRASS, Math.PI / 2, 6);
    b.box(0, 1.5, -2.9, 7.0, 0.05, 0.4, WOODL).box(0, 2.1, -2.9, 7.0, 0.05, 0.4, WOODL);
    for (let i = 0; i < 26; i++) b.cyl(-3.3 + i * 0.26, i < 13 ? 1.55 : 2.15, -2.9, 0.05, 0.28, [hex('#3d6b3a'), hex('#6b2a22'), hex('#c9a046'), hex('#2f4a6e')][i % 4], 8, 0.03);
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
      // 문 밖 풍경 (빛)
      g.box(0, 0.9, D / 2 + 1.2, dw + 0.6, dh + 0.6, 0.05, TEAM);
      b.P(8).box(0, -0.1, D / 2 + 1.1, dw + 0.6, 1.0, 0.04, hex('#86a960')).box(0, 0.2, D / 2 + 1.15, 0.8, 0.5, 0.03, hex('#6e8f52')).P(0);
    } else wall(0, zf, W + 2 * T, T, 0, -1, -W / 2, W / 2);
    // 기본 창문 (앞벽 문 양옆, 위층은 앞벽 가운데)
    const wins = f === 0 ? [-(INTERIOR.doorW / 2 + Math.min(1.3, (W - INTERIOR.doorW) / 4)), INTERIOR.doorW / 2 + Math.min(1.3, (W - INTERIOR.doorW) / 4)] : [-W / 4, W / 4];
    for (const wx of wins) {
      const wy = y0 + 1.0, wh = 1.3, ww = 0.95, z = D / 2 - 0.03;
      g.box(wx, wy, z - 0.01, ww, wh, 0.02, TEAM);
      b.box(wx, wy - 0.08, z - 0.1, ww + 0.2, 0.08, 0.2, WOODL);
      b.box(wx, wy + wh, z - 0.06, ww + 0.16, 0.08, 0.1, WOOD);
      for (const s of [-1, 1]) b.box(wx + s * (ww / 2 + 0.04), wy, z - 0.06, 0.08, wh, 0.1, WOOD);
      b.box(wx, wy, z - 0.05, 0.04, wh, 0.06, WOOD).box(wx, wy + wh / 2, z - 0.05, ww, 0.04, 0.06, WOOD);
      for (const s of [-1, 1]) b.box(wx + s * (ww / 2 + 0.2), wy - 0.1, z - 0.06, 0.24, wh + 0.35, 0.03, TEAM);   // 커튼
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
    if (f === 0) for (const q of INTERIOR.fixed[kind] || []) {
      const fb = new B();
      FIX[q.k](fb);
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
