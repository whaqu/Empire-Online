// 🏰 궁전 모델: 성 바깥 모양과 왕실 설치물 (외부 에셋 없이 절차적으로)
// 설치물은 바닥 가운데가 원점, 앞면이 +z. TEAM 색은 나라 색으로 칠해진다.
import { B, hex, TEAM } from './models.js';
import { arc, wood, metal, cloth, stone, gloss } from './craft.js';

const MARBLE = stone('#d6d0c4'), MARBLEW = stone('#e8e3d8'), STONE = stone('#8d8881'), STONED = stone('#625e59');
const SAND = hex('#d9cfb8'), SANDD = hex('#bcb09a'), BASE = hex('#8f897f'), BASED = hex('#716c65');
const GOLD = metal('#c4922f'), GOLDL = metal('#ecc862'), STEEL = metal('#aab0b8'), STEELD = metal('#787f88'), IRON = metal('#46464b');
const WOOD = wood('#8a5a34'), WOODD = wood('#563620'), WOODL = wood('#b8834f');
const RED = cloth('#8e2430'), REDD = cloth('#6e1a24'), CREAM = cloth('#f3ead3'), GOLDC = cloth('#d2a544');
const GEM = gloss('#c22a3a'), BREAD = gloss('#c98a3c'), FRUIT = gloss('#b8372c'), GRAPE = gloss('#5d3b7a'), WINE = gloss('#6d1830');
const EMBER = hex('#ff6a1f'), FIRE = hex('#ffb347'), GLASS = hex('#33475a'), GLOW = hex('#ffd98a');
const TEAMD = [0.7, 0, 0.7];

// ---------- 실내 설치물 (크기 q = { w, d } 에 맞춘다) ----------
export const PALACE_FIX = {
  carpet(b, q) {
    const { w, d } = q;
    b.box(0, 0.001, 0, w, 0.008, d, RED);
    for (const s of [-1, 1]) {
      b.box(s * (w / 2 - 0.16), 0.0095, 0, 0.08, 0.003, d - 0.16, GOLDC);
      b.box(s * (w / 2 - 0.3), 0.0095, 0, 0.025, 0.003, d - 0.16, GOLDC);
      b.box(0, 0.0095, s * (d / 2 - 0.12), w - 0.42, 0.003, 0.08, GOLDC);
      for (let i = 0; i < Math.floor(w / 0.16); i++) b.box(-w / 2 + 0.1 + i * 0.16, 0.001, s * (d / 2 + 0.05), 0.045, 0.006, 0.09, GOLDC);
    }
    for (let z = -d / 2 + 0.9; z < d / 2 - 0.6; z += 1.5) {
      b.box(0, 0.0095, z, w * 0.2, 0.003, w * 0.2, GOLDC, Math.PI / 4);
      b.box(0, 0.0127, z, w * 0.11, 0.003, w * 0.11, REDD, Math.PI / 4);
    }
  },
  pillar(b) {
    b.box(0, 0, 0, 0.6, 0.16, 0.6, STONE).box(0, 0.16, 0, 0.5, 0.08, 0.5, MARBLE);
    b.lathe(0, 0.24, 0, [[0.235, 0], [0.245, 0.03], [0.2, 0.09], [0.215, 0.12], [0.185, 0.16], [0.19, 1.1], [0.17, 2.5], [0.2, 2.54], [0.185, 2.58], [0.24, 2.7]], MARBLEW, 18);
    for (const y of [0.42, 2.66]) b.lathe(0, y, 0, [[0.2, 0], [0.222, 0.015], [0.222, 0.04], [0.2, 0.055]], GOLD, 18);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.tube([[Math.cos(a) * 0.188, 0.52, Math.sin(a) * 0.188], [Math.cos(a) * 0.17, 2.62, Math.sin(a) * 0.17]], 0.017, MARBLE, 5); }
    b.box(0, 2.94, 0, 0.56, 0.1, 0.56, MARBLE).box(0, 3.04, 0, 0.64, 0.12, 0.64, STONE);
  },
  brazier(b) {
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a); b.tube([[c * 0.27, 0.02, s * 0.27], [c * 0.09, 0.45, s * 0.09], [c * 0.2, 0.88, s * 0.2]], 0.025, IRON, 7); b.ball(c * 0.27, 0.03, s * 0.27, 0.04, GOLD); }
    b.lathe(0, 0.42, 0, [[0.11, 0], [0.13, 0.02], [0.11, 0.05]], GOLD, 14);
    b.lathe(0, 0.82, 0, [[0.06, 0], [0.2, 0.05], [0.29, 0.17], [0.31, 0.18], [0.27, 0.19], [0.18, 0.12], [0, 0.1]], GOLD, 18);
    for (let i = 0; i < 8; i++) { const a = i * 0.79; b.ball(Math.cos(a) * 0.12, 0.96, Math.sin(a) * 0.12, 0.06, EMBER); }
    b.P(3);
    b.cone(0, 0.96, 0, 0.13, 0.34, EMBER, 8).cone(0.08, 0.95, 0.03, 0.07, 0.22, FIRE, 6).cone(-0.08, 0.95, -0.02, 0.07, 0.27, FIRE, 6);
    b.P(0);
  },
  // 장식 갑옷 (창을 든 기사)
  armor(b) {
    b.box(0, 0, 0, 0.66, 0.14, 0.56, STONED).box(0, 0.14, 0, 0.58, 0.06, 0.48, MARBLE);
    for (const s of [-1, 1]) {
      b.box(s * 0.11, 0.2, 0.04, 0.13, 0.08, 0.24, STEELD);
      b.lathe(s * 0.11, 0.28, 0, [[0.055, 0], [0.075, 0.16], [0.052, 0.34], [0.07, 0.37], [0.062, 0.4], [0.085, 0.66]], STEEL, 10);
      b.sphere(s * 0.27, 1.4, 0, 0.105, STEELD);
      b.tube([[s * 0.29, 1.38, 0], [s * 0.34, 1.12, 0.02], [s * 0.3, 0.92, 0.14]], 0.055, STEEL, 8);
      b.ball(s * 0.3, 0.92, 0.16, 0.055, STEELD);
    }
    b.lathe(0, 0.92, 0, [[0.19, 0], [0.16, 0.12], [0.18, 0.2], [0.23, 0.42], [0.21, 0.52], [0.09, 0.58]], STEEL, 14);
    b.lathe(0, 0.86, 0, [[0.21, 0], [0.18, 0.1]], STEELD, 14).lathe(0, 0.97, 0, [[0.172, 0], [0.185, 0.02], [0.172, 0.05]], GOLD, 14);
    b.box(0, 1.02, 0.195, 0.2, 0.36, 0.03, TEAM).box(0, 1.14, 0.215, 0.09, 0.09, 0.012, GOLDL, 0);
    b.lathe(0, 1.5, 0, [[0.07, 0], [0.12, 0.05], [0.13, 0.17], [0.1, 0.26], [0, 0.3]], STEEL, 14);
    b.box(0, 1.62, 0.124, 0.17, 0.025, 0.02, IRON).box(0, 1.55, 0.126, 0.025, 0.07, 0.02, IRON);
    b.tube(arc(8, (t) => [0, 1.79 + Math.sin(t * Math.PI) * 0.09, 0.1 - t * 0.28]), 0.035, TEAM, 7);
    b.lathe(0.36, 0.2, 0.17, [[0.022, 0], [0.018, 1.9]], WOOD, 8).lathe(0.36, 2.1, 0.17, [[0.028, 0], [0.05, 0.08], [0.002, 0.3]], STEEL, 8).lathe(0.36, 2.06, 0.17, [[0.03, 0], [0.034, 0.02], [0.03, 0.04]], GOLD, 8);
  },
  // 벽걸이 큰 깃발 (뒤벽에 붙음)
  banner(b) {
    b.hcyl(0, 2.95, 0, 0.03, 1.2, GOLD, 0, 10);
    for (const s of [-1, 1]) { b.ball(s * 0.63, 2.95, 0, 0.055, GOLDL); b.tube([[s * 0.45, 2.95, 0], [s * 0.45, 3.14, -0.05]], 0.012, IRON, 5); }
    b.box(0, 1.15, 0.02, 0.98, 1.78, 0.025, TEAM);
    for (const s of [-1, 1]) { b.box(s * 0.445, 1.15, 0.038, 0.05, 1.76, 0.01, GOLDC); b.tri([s * 0.49, 1.15, 0.03], [0, 1.15, 0.03], [s * 0.245, 0.78, 0.03], TEAM, [s * 0.24, 1.0, -1]); b.ball(s * 0.245, 0.76, 0.03, 0.035, GOLDL); }
    b.box(0, 1.98, 0.042, 0.34, 0.34, 0.012, GOLDC, 0).box(0, 2.34, 0.042, 0.4, 0.07, 0.012, GOLDL);
    for (const x of [-0.16, 0, 0.16]) b.box(x, 2.41, 0.042, 0.07, x ? 0.1 : 0.15, 0.012, GOLDL);
    b.ball(0, 2.15, 0.06, 0.07, GEM);
  },
  // 금화 더미와 보물 상자
  treasure(b) {
    for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 0.05 + (i % 9) * 0.045, y = Math.max(0.004, 0.17 - r * 0.42) + (i % 3) * 0.011; b.cyl(Math.cos(a) * r - 0.22, y - 0.004 + i * 0.0006, Math.sin(a) * r * 0.8 + 0.1, 0.075, 0.022, i % 4 ? GOLD : GOLDL, 9); }
    b.box(0.3, 0, -0.12, 0.58, 0.3, 0.38, WOOD);
    for (const x of [0.08, 0.52]) b.box(x, -0.005, -0.12, 0.06, 0.32, 0.4, GOLD);
    b.box(0.3, 0.3, -0.34, 0.58, 0.34, 0.07, WOOD, 0, -0.25).box(0.3, 0.12, 0.072, 0.09, 0.1, 0.02, GOLDL);
    for (let i = 0; i < 16; i++) b.cyl(0.11 + (i % 4) * 0.13, 0.3 + (i % 3) * 0.013, -0.24 + Math.floor(i / 4) * 0.075, 0.062, 0.02, i % 3 ? GOLD : GOLDL, 9);
    b.ball(0.2, 0.37, -0.1, 0.05, GEM).ball(0.42, 0.36, -0.16, 0.042, gloss('#2f6fd0'));
    b.lathe(-0.42, 0.17, -0.2, [[0.07, 0], [0.025, 0.03], [0.02, 0.14], [0.09, 0.22], [0.1, 0.3], [0.085, 0.29]], GOLDL, 12);
  },
  // 연회 식탁 (의자까지 한 벌)
  banquet(b, q) {
    const L = q.d - 0.3;
    b.box(0, 0.74, 0, 1.3, 0.09, L, WOODL).box(0, 0.66, 0, 1.12, 0.08, L - 0.3, WOOD);
    for (let z = -L / 2 + 0.3; z <= L / 2 - 0.25; z += Math.max(1.6, (L - 0.6) / 3)) for (const s of [-1, 1]) b.lathe(s * 0.46, 0, z, [[0.09, 0], [0.05, 0.1], [0.075, 0.3], [0.05, 0.56], [0.07, 0.66]], WOODD, 10);
    b.box(0, 0.832, 0, 0.5, 0.006, L + 0.02, RED);
    for (const s of [-1, 1]) b.box(s * 0.2, 0.839, 0, 0.03, 0.003, L, GOLDC);
    const n = Math.max(3, Math.floor(L / 0.9));
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * L / n;
      for (const s of [-1, 1]) {
        b.lathe(s * 0.43, 0.831, z, [[0.1, 0], [0.15, 0.014], [0.155, 0.022], [0.1, 0.012]], GOLD, 14);
        b.sphere(s * 0.43, 0.87, z, 0.055, i % 2 ? BREAD : FRUIT);
        b.lathe(s * 0.45, 0.831, z + 0.23, [[0.042, 0], [0.012, 0.012], [0.012, 0.075], [0.045, 0.1], [0.05, 0.16], [0.04, 0.155]], GOLDL, 10);
        // 의자 (높은 등받이)
        const x = s * 0.98;
        b.box(x, 0.42, z, 0.46, 0.07, 0.46, WOOD).cushion(x, 0.49, z, 0.4, 0.07, 0.4, TEAM, { e: 0.3 });
        for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) b.box(x + dx, 0, z + dz, 0.055, 0.42, 0.055, WOODD);
        b.box(x + s * 0.22, 0.49, z, 0.06, 0.82, 0.42, WOOD).box(x + s * 0.178, 0.62, z, 0.022, 0.54, 0.28, TEAM);
        for (const dz of [-0.2, 0.2]) b.ball(x + s * 0.22, 1.36, z + dz, 0.04, GOLD);
      }
      if (i % 2) { b.lathe(0, 0.842, z, [[0.09, 0], [0.025, 0.03], [0.02, 0.28], [0.05, 0.3]], GOLD, 12); for (const dx of [-0.13, 0, 0.13]) { if (dx) b.tube([[0, 1.0, z], [dx, 1.04, z], [dx, 1.14, z]], 0.012, GOLD, 6); b.lathe(dx, dx ? 1.14 : 1.142, z, [[0.014, 0], [0.014, 0.09]], CREAM, 7); b.P(3); b.cone(dx, 1.232, z, 0.02, 0.07, FIRE, 6); b.P(0); } }
      else { b.lathe(0, 0.842, z, [[0.06, 0], [0.19, 0.06], [0.2, 0.08], [0.16, 0.06]], GOLD, 14); for (let k = 0; k < 7; k++) b.sphere(Math.cos(k * 0.9) * 0.09, 0.93 + (k % 3) * 0.02, z + Math.sin(k * 0.9) * 0.09, 0.05, [FRUIT, GRAPE, BREAD][k % 3]); b.lathe(0.02, 0.84, z + 0.3, [[0.07, 0], [0.09, 0.1], [0.035, 0.22], [0.045, 0.3]], WINE, 12); }
    }
  },
  // 천개 달린 왕의 침대
  royalbed(b) {
    b.box(0, 0, 0, 3.0, 0.16, 3.2, WOODD).box(0, 0.16, 0, 2.72, 0.14, 2.92, WOOD);
    b.cushion(0, 0.3, 0, 2.55, 0.34, 2.75, CREAM, { e: 0.14, nu: 24, nv: 8 });
    b.cushion(0, 0.5, 0.4, 2.64, 0.2, 1.95, TEAM, { e: 0.12, nu: 28, nv: 8 });
    b.box(0, 0.69, 0.9, 2.2, 0.012, 0.16, GOLDC);
    for (const s of [-1, 1]) { b.cushion(s * 0.62, 0.62, -1.0, 0.95, 0.24, 0.55, CREAM, { e: 0.4, tilt: 0.14 }); b.cushion(s * 0.5, 0.7, -0.7, 0.55, 0.18, 0.34, RED, { e: 0.42, tilt: 0.4 }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * 1.4, z = sz * 1.5; b.lathe(x, 0.16, z, [[0.11, 0], [0.07, 0.2], [0.1, 0.55], [0.06, 0.8], [0.055, 2.3], [0.09, 2.38]], WOODD, 12); b.ball(x, 2.86, z, 0.08, GOLDL); }
    b.box(0, 2.54, 0, 3.0, 0.16, 3.2, RED).box(0, 2.7, 0, 2.7, 0.08, 2.9, REDD);
    for (const s of [-1, 1]) { for (let i = 0; i < 12; i++) b.cone(-1.38 + i * 0.25, 2.43, s * 1.6, 0.05, 0.11, GOLD, 6); b.box(0, 2.52, s * 1.615, 3.02, 0.04, 0.02, GOLD); }
    for (const s of [-1, 1]) { b.box(s * 1.4, 1.05, -1.28, 0.08, 1.48, 0.34, TEAM); b.hcyl(s * 1.4, 1.45, -1.28, 0.09, 0.2, GOLD, 0, 10); }
    b.box(0, 0.3, -1.54, 2.7, 1.35, 0.1, WOOD).box(0, 0.75, -1.482, 2.1, 0.72, 0.02, RED).ball(0, 1.75, -1.54, 0.12, GOLDL);
  },
};

// ---------- 바깥 모양: 성 ----------
// R = 방 크기. 모든 것은 칸 안(벽 바깥 0.31까지)에 들어가야 한다.
export function palaceShell(b, R, lv, wb, wallOf) {
  const { W, D, H, floors } = R, T = 0.36, ow = W / 2 + T, od = D / 2 + T, top = floors * H + 0.45;
  const dw = 2.2, dh = 2.45, big = W > 12;
  b.box(0, -0.6, 0, 2 * ow + 0.3, 0.62, 2 * od + 0.3, [BASED, BASE]);
  // 벽: 아래 띠는 진한 돌, 위는 밝은 사암
  for (const side of ['f', 'b', 'l', 'r']) {
    const w = wallOf(R, side), L = side === 'f' || side === 'b' ? 2 * ow : 2 * od;
    const piece = (y, h, col) => {
      if (side === 'f' && y < dh) { const sl = (L - dw) / 2, hh = Math.min(h, dh - y); for (const s of [-1, 1]) wb(b, w, s * (dw / 2 + sl / 2), 0, -(T - 0.03), y, sl, hh, 0.06, col); if (h > hh) wb(b, w, 0, 0, -(T - 0.03), y + hh, L, h - hh, 0.06, col); } else wb(b, w, 0, 0, -(T - 0.03), y, L, h, 0.06, col);
    };
    piece(0, 0.9, BASE); piece(0.9, top - 0.9, SAND);
    // 층 띠(돌 + 금선)
    for (let f = 1; f <= floors; f++) { wb(b, w, 0, 0, -(T + 0.05), f * H - 0.14, L + 0.08, 0.2, 0.09, MARBLE); wb(b, w, 0, 0, -(T + 0.1), f * H - 0.06, L + 0.1, 0.05, 0.04, GOLD); }
    // 아치 창과 사이 벽기둥
    const n = Math.max(2, Math.round((L - 2.2) / 2.5)), span = L - 2.0, step = span / n;
    for (let f = 0; f < floors; f++) {
      for (let i = 0; i < n; i++) {
        const p = -span / 2 + (i + 0.5) * step;
        if (side === 'f' && f === 0 && Math.abs(p) < dw / 2 + 1.15) continue;
        const y = f * H + 1.0, ww = 0.82, wh = 1.15;
        b.P(9); wb(b, w, p, 0, -(T + 0.02), y, ww, wh, 0.03, GLASS); b.P(0);
        arch(b, w, p, y + wh, ww / 2, -(T + 0.02), MARBLE, GLASS);
        wb(b, w, p, 0, -(T + 0.06), y - 0.13, ww + 0.32, 0.13, 0.16, MARBLE);
        for (const s of [-1, 1]) wb(b, w, p, s * (ww / 2 + 0.06), -(T + 0.04), y, 0.12, wh, 0.08, MARBLE);
        wb(b, w, p, 0, -(T + 0.04), y, 0.05, wh, 0.04, MARBLE);
        wb(b, w, p, 0, -(T + 0.04), y + wh * 0.55, ww, 0.05, 0.04, MARBLE);
      }
      for (let i = 0; i <= n; i++) {
        const p = -span / 2 + i * step;
        if (side === 'f' && Math.abs(p) < dw / 2 + 1.2) continue;
        wb(b, w, p, 0, -(T + 0.04), f * H + (f ? 0.06 : 0.9), 0.24, H - (f ? 0.2 : 1.04), 0.08, SANDD);
      }
    }
    // 흉벽(총안)
    wb(b, w, 0, 0, -(T + 0.04), top, L + 0.08, 0.28, 0.14, SANDD);
    const m = Math.max(4, Math.floor(L / 0.85));
    for (let i = 0; i < m; i++) wb(b, w, -L / 2 + (i + 0.5) * L / m, 0, -(T + 0.04), top + 0.28, L / m * 0.56, 0.42, 0.2, SAND);
  }
  b.box(0, top - 0.12, 0, 2 * ow - 0.1, 0.14, 2 * od - 0.1, STONE);   // 평지붕
  // 모서리 둥근 탑과 원뿔 지붕
  const th = top + 1.0 + lv * 0.55;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (ow - 0.28), z = sz * (od - 0.28);
    b.cyl(x, -0.1, z, 0.5, th + 0.1, SAND, 14, 0.47);
    b.cyl(x, -0.1, z, 0.54, 1.0, BASE, 14);
    for (let f = 1; f <= floors; f++) b.cyl(x, f * H - 0.12, z, 0.52, 0.16, MARBLE, 14);
    b.cyl(x, th, z, 0.54, 0.22, SANDD, 14);
    for (let f = 0; f < floors; f++) { b.P(9); b.box(x + sx * 0.475, f * H + 1.3, z, 0.04, 0.75, 0.14, GLASS).box(x, f * H + 1.3, z + sz * 0.475, 0.14, 0.75, 0.04, GLASS); b.P(0); }
    b.cone(x, th + 0.22, z, 0.56, 1.5 + lv * 0.2, TEAM, 14);
    const tip = th + 0.22 + 1.5 + lv * 0.2;
    b.cyl(x, tip - 0.15, z, 0.025, 0.75, IRON, 6).sphere(x, tip + 0.64, z, 0.07, GOLDL);
    b.P(7).box(x - sx * 0.26, tip + 0.3, z, 0.45, 0.26, 0.025, TEAM).P(0);
  }
  // 가운데 큰 탑(아성)과 지붕
  const kw = Math.min(2 * ow - 3, big ? 9 : 4.6), kd = Math.min(2 * od - 3, big && D > 12 ? 9 : 4.6), kh = 1.6 + lv * 0.7;
  b.box(0, top, 0, kw, kh, kd, SAND);
  b.box(0, top + kh, 0, kw + 0.35, 0.22, kd + 0.35, MARBLE).box(0, top + kh * 0.08, 0, kw + 0.16, 0.14, kd + 0.16, GOLD);
  for (const s of [-1, 1]) {
    for (let x = -kw / 2 + 0.9; x <= kw / 2 - 0.8; x += 1.4) { b.P(9); b.box(x, top + kh * 0.32, s * (kd / 2 + 0.01), 0.55, kh * 0.46, 0.04, GLASS); b.P(0); b.box(x, top + kh * 0.32 - 0.1, s * (kd / 2 + 0.06), 0.72, 0.1, 0.14, MARBLE).box(x, top + kh * 0.78, s * (kd / 2 + 0.04), 0.66, 0.1, 0.1, MARBLE); }
    for (let z = -kd / 2 + 0.9; z <= kd / 2 - 0.8; z += 1.4) { b.P(9); b.box(s * (kw / 2 + 0.01), top + kh * 0.32, z, 0.04, kh * 0.46, 0.55, GLASS); b.P(0); b.box(s * (kw / 2 + 0.06), top + kh * 0.32 - 0.1, z, 0.14, 0.1, 0.72, MARBLE); }
  }
  const rt = top + kh + 0.22;
  let tipY;
  if (lv >= 3) {
    // 대궁전: 황금 돔
    const r = Math.min(kw, kd) * 0.38;
    b.cyl(0, rt, 0, r * 1.06, 0.7, MARBLE, 24);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.cyl(Math.cos(a) * r * 1.1, rt, Math.sin(a) * r * 1.1, 0.09, 0.7, MARBLEW, 8); }
    b.cyl(0, rt + 0.7, 0, r * 1.18, 0.16, GOLD, 24);
    b.lathe(0, rt + 0.86, 0, [[r, 0], [r * 1.04, r * 0.25], [r * 0.93, r * 0.6], [r * 0.66, r * 0.92], [r * 0.3, r * 1.12], [r * 0.1, r * 1.22], [0, r * 1.25]], GOLDL, 28);
    tipY = rt + 0.86 + r * 1.22;
  } else {
    b.cone(0, rt, 0, Math.min(kw, kd) * 0.66, 2.0 + lv * 0.4, TEAM, 4);
    tipY = rt + 2.0 + lv * 0.4;
  }
  b.cyl(0, tipY - 0.2, 0, 0.06, 2.3, IRON, 6).sphere(0, tipY + 2.15, 0, 0.13, GOLDL);
  b.P(7).box(0.78, tipY + 1.3, 0, 1.45, 0.85, 0.035, TEAM).box(0.78, tipY + 1.62, 0, 1.2, 0.1, 0.05, GOLDL).P(0);
  // 정문: 돌 문루, 아치, 금 문장, 문짝, 깃발, 화로
  const zf = od;
  for (const s of [-1, 1]) {
    b.box(s * (dw / 2 + 0.32), 0, zf + 0.08, 0.6, 3.5, 0.3, MARBLE).box(s * (dw / 2 + 0.32), 0, zf + 0.12, 0.72, 0.4, 0.34, BASE);
    b.cyl(s * (dw / 2 + 0.32), 3.5, zf + 0.05, 0.22, 0.5, SANDD, 10).cone(s * (dw / 2 + 0.32), 4.0, zf + 0.05, 0.26, 0.75, TEAM, 10).sphere(s * (dw / 2 + 0.32), 4.78, zf + 0.05, 0.06, GOLDL);
    b.box(s * (dw / 2 + 0.95), 1.0, zf + 0.06, 0.55, floors > 1 ? 3.6 : 2.0, 0.04, TEAM);
    b.box(s * (dw / 2 + 0.95), floors > 1 ? 4.6 : 3.0, zf + 0.08, 0.7, 0.07, 0.07, GOLD);
    b.box(s * (dw / 2 + 0.95), 2.0, zf + 0.09, 0.24, 0.24, 0.02, GOLDL, 0);
  }
  b.box(0, dh, zf + 0.08, dw + 0.08, 0.7, 0.28, MARBLE).box(0, dh + 0.7, zf + 0.09, dw + 1.3, 0.2, 0.34, MARBLE);
  b.gable(0, dh + 0.9, zf + 0.09, 0.28, 0.75, dw + 1.2, SAND, Math.PI / 2);
  b.sphere(0, dh + 0.36, zf + 0.13, 0.17, GOLDL, { sy: 1.2 }).sphere(0, dh + 0.36, zf + 0.25, 0.05, GEM);
  for (const x of [-0.3, 0, 0.3]) b.cone(x, dh + 0.58, zf + 0.22, 0.065, x ? 0.14 : 0.22, GOLDL, 6);
  b.box(0, 0, D / 2 + 0.15, dw, dh, 0.08, WOODD);
  for (let i = 0; i < 6; i++) b.box(-dw / 2 + (i + 0.5) * dw / 6, 0.06, D / 2 + 0.2, dw / 6 - 0.04, dh - 0.12, 0.03, i % 2 ? WOOD : WOODL);
  for (const y of [0.4, 1.25, 2.1]) for (let i = 0; i < 9; i++) b.sphere(-0.96 + i * 0.24, y, D / 2 + 0.23, 0.035, GOLD);
  b.box(0, 0, D / 2 + 0.22, 0.04, dh, 0.02, IRON);
  b.box(0, -0.32, zf + 0.12, dw + 1.6, 0.32, 0.36, MARBLE).box(0, -0.46, zf + 0.2, dw + 2.2, 0.32, 0.2, BASE);
  for (const s of [-1, 1]) {
    const x = s * (dw / 2 + 1.55);
    if (Math.abs(x) > ow - 0.9) continue;
    b.cyl(x, -0.02, zf + 0.1, 0.07, 0.9, IRON, 8).cyl(x, 0.85, zf + 0.1, 0.1, 0.18, GOLD, 10, 0.19);
    b.P(3).cone(x, 1.02, zf + 0.1, 0.13, 0.36, EMBER, 8).cone(x, 1.02, zf + 0.12, 0.07, 0.25, GLOW, 6).P(0);
  }
}
// 창 위 반원 아치
function arch(b, w, p, y, r, out, stoneCol, glass) {
  const at = (u, v, o) => [w.px + w.ax * (p + u) + w.nx * o, y + v, w.pz + w.az * (p + u) + w.nz * o];
  const center = [w.px + w.ax * p - w.nx * 3, y, w.pz + w.az * p - w.nz * 3];
  for (let i = 0; i < 8; i++) {
    const a0 = i / 8 * Math.PI, a1 = (i + 1) / 8 * Math.PI;
    b.P(9); b.tri(at(0, 0, out + 0.015), at(Math.cos(a0) * r, Math.sin(a0) * r, out + 0.015), at(Math.cos(a1) * r, Math.sin(a1) * r, out + 0.015), glass, center); b.P(0);
    b.quad(at(Math.cos(a0) * r, Math.sin(a0) * r, out + 0.07), at(Math.cos(a1) * r, Math.sin(a1) * r, out + 0.07), at(Math.cos(a1) * (r + 0.13), Math.sin(a1) * (r + 0.13), out + 0.07), at(Math.cos(a0) * (r + 0.13), Math.sin(a0) * (r + 0.13), out + 0.07), stoneCol, center);
  }
}
