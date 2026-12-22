// 실내 절차적 모델: 방(층·벽·계단·창), 고정 설치물, 가구·소품. 외부 에셋 없음.
// 모든 가구는 바닥 가운데가 원점, 앞면이 +z. TEAM 색 부분은 인스턴스 색(나라 색·고른 색)으로 칠해진다.
import { B, hex, TEAM } from './models.js';
import { unclash } from './unclash.js';
import { Craft, arc, wood, metal, cloth, stone, gloss } from './craft.js';
import { INTERIOR, FURNITURE } from '../shared/data.js';
import { roomDims, stairsOf, fixedOf, windowsOf } from '../shared/interior.js';

// 색 = 재질: wood·metal·stone·cloth·gloss 로 만든 색은 셰이더에서 그 재질 무늬와 윤기를 받는다 (craft.js)
const WOOD = wood('#8a5a34'), WOODL = wood('#b8834f'), WOODD = wood('#563620'), WOODX = wood('#3e2716'), TABLE = wood('#a8753f'), BARK = wood('#6b4a30');
const IRON = metal('#46464b'), IRONL = metal('#77777e'), STEEL = metal('#aab0b8'), BRASS = metal('#caa24a'), COPPER = metal('#b8683e');
const GOLD = metal('#c4922f'), GOLDL = metal('#ecc862'), GOLDD = metal('#8a6420'), GOLDC = cloth('#d2a544');
const CLOTH = cloth('#efe7d6'), CREAM = cloth('#f3ead3'), SACK = cloth('#c9b184'), ROPE = cloth('#a98d5c'), WICKER = cloth('#b98d4f'), LEATHER = gloss('#5e3524');
const STONE = stone('#8d8881'), STONED = stone('#625e59'), STONEL = stone('#a9a399'), MARBLE = stone('#d6d0c4'), CREAMS = hex('#e4dac3'), POT = stone('#a5553a'), POTL = stone('#c4714f'), SOIL = stone('#4a3324'), SOOT = stone('#2a2421');
const BRICK = stone('#9a4a36'), BRICKL = stone('#b05c44'), BRICKD = stone('#6a3327');
const LACQ = gloss('#2a1c15'), LACQ2 = gloss('#3b281d'), IVORY = gloss('#f4eedd'), CREAMC = gloss('#f1e8d6'), EBONY = gloss('#17120f'), INK = gloss('#23232b'), AMBER = gloss('#d9a441'), GEM = gloss('#c22a3a'), GEMB = gloss('#2f6fd0');
const LEAF = hex('#4f8a3c'), LEAFL = hex('#6ea650'), LEAFD = hex('#356a2c'), FLOUR = hex('#efe6cf'), SKY = hex('#bcd9e8');
const FIRE = hex('#ffb347'), EMBER = hex('#ff6a1f'), WARM = hex('#ffe2a8');
const PAPER = hex('#e9dfc4'), RED = cloth('#a33a2e'), BLUE = cloth('#2f5d9e'), GREEN = cloth('#3f7a46');
const TEAMD = [0.7, 0, 0.7];   // 나라 색 × 0.7 (그늘진 천)
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
let SEED = 7;
const rnd = () => { SEED = (SEED * 16807) % 2147483647; return SEED / 2147483647; };

// ---------- 가구 ----------
// 만드는 도구(돌려 깎은 다리·방석·휜 봉·깎은 모서리)와 재질은 craft.js
const F = {
  bed(b) {
    // 옆 난간과 널빤지, 두툼한 매트리스, 접어 내린 이불, 베개 둘, 조각한 머리판
    for (const sx of [-1, 1]) b.box(sx * 0.52, 0.2, 0, 0.06, 0.17, 1.96, WOOD);
    for (let i = 0; i < 6; i++) b.box(0, 0.27, -0.8 + i * 0.32, 0.98, 0.03, 0.12, WOODL);
    b.cushion(0, 0.3, 0.0, 1.0, 0.24, 1.98, CLOTH, { e: 0.16, nu: 20, nv: 8 });
    b.cushion(0, 0.42, 0.3, 1.1, 0.16, 1.42, TEAM, { e: 0.14, nu: 24, nv: 8 });
    b.cushion(0, 0.5, -0.37, 1.09, 0.1, 0.26, CREAM, { e: 0.2, nu: 20, nv: 6 });        // 접어 내린 단
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) b.ball(-0.36 + i * 0.24, 0.578, -0.12 + j * 0.23, 0.014, GOLDL, 0.6);   // 누빔 단추
    for (const sx of [-1, 1]) b.cushion(sx * 0.25, 0.51, -0.74, 0.46, 0.17, 0.34, CREAM, { e: 0.42, tilt: 0.12 });
    b.cushion(0, 0.6, -0.6, 0.34, 0.12, 0.24, TEAM, { e: 0.42, tilt: 0.5 });
    const post = (x, z, h) => { b.lathe(x, 0, z, [[0.045, 0], [0.055, 0.05], [0.035, 0.1], [0.042, 0.3], [0.05, 0.42], [0.034, 0.5], [0.048, h * 0.62], [0.032, h * 0.8], [0.05, h * 0.86], [0.03, h * 0.93], [0.044, h]], WOODD, 12); b.ball(x, h + 0.045, z, 0.055, BRASS); };
    for (const sx of [-1, 1]) { post(sx * 0.52, -1.0, 1.12); post(sx * 0.52, 1.0, 0.62); }
    b.box(0, 0.3, -1.0, 0.98, 0.12, 0.05, WOOD).box(0, 0.98, -1.0, 0.98, 0.07, 0.06, WOOD);
    for (let i = 0; i < 3; i++) b.panel(-0.325 + i * 0.325, 0.43, -0.985, 0.31, 0.53, WOOD, WOODD, 0.04);
    b.tube(arc(10, (t) => [-0.49 + t * 0.98, 1.05 + Math.sin(t * Math.PI) * 0.13, -1.0]), 0.028, WOOD, 8);
    b.ball(0, 1.2, -1.0, 0.05, BRASS);
    b.box(0, 0.2, 1.0, 0.98, 0.3, 0.05, WOOD).tube(arc(8, (t) => [-0.49 + t * 0.98, 0.51 + Math.sin(t * Math.PI) * 0.06, 1.0]), 0.024, WOODL, 8);
  },
  table(b) {
    // 널 다섯 장 상판과 양 끝 마구리, 앞치마, 돌려 깎은 다리, 가로대, 수놓은 식탁보
    for (let i = 0; i < 5; i++) b.box(0, 0.732, -0.4 + i * 0.2, 1.5, 0.048, 0.194, i % 2 ? WOODL : TABLE);
    for (const sx of [-1, 1]) b.box(sx * 0.8, 0.73, 0, 0.098, 0.05, 1.0, WOODL);
    for (const sz of [-1, 1]) b.box(0, 0.62, sz * 0.38, 1.36, 0.105, 0.03, WOOD);
    for (const sx of [-1, 1]) b.box(sx * 0.7, 0.62, 0, 0.03, 0.105, 0.72, WOOD);
    b.legs4(1.56, 0.92, 0.73, 0.052, WOODD, 0.08);
    for (const sx of [-1, 1]) b.box(sx * 0.7, 0.15, 0, 0.045, 0.05, 0.72, WOODD);
    b.box(0, 0.155, 0, 1.38, 0.04, 0.05, WOODD);
    b.box(0, 0.7805, 0, 1.12, 0.006, 0.34, TEAM).box(0, 0.787, 0.15, 1.12, 0.003, 0.018, GOLDL).box(0, 0.787, -0.15, 1.12, 0.003, 0.018, GOLDL);
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) b.box(sx * 0.575, 0.7805, -0.152 + i * 0.038, 0.035, 0.004, 0.012, CREAM);
  },
  chair(b) {
    // 휜 뒷다리가 등받이 기둥까지 이어지고, 세로 살·머리판·가로대·누빈 방석
    b.box(0, 0.4, 0.01, 0.48, 0.045, 0.46, WOOD);
    for (const sx of [-1, 1]) {
      b.leg(sx * 0.2, 0, 0.2, 0.4, 0.028, WOODD);
      b.tube(arc(9, (t) => [sx * 0.2, t * 1.06, -0.2 - Math.pow(Math.max(0, t - 0.4) / 0.6, 1.5) * 0.09 - Math.pow(Math.max(0, 0.4 - t) / 0.4, 1.6) * 0.05]), (t) => 0.026 - t * 0.006, WOODD, 8);
      b.ball(sx * 0.2, 1.075, -0.29, 0.026, BRASS);
      b.tube([[sx * 0.2, 0.16, 0.19], [sx * 0.2, 0.16, -0.2]], 0.012, WOOD, 6);
    }
    b.tube([[-0.2, 0.2, 0.2], [0.2, 0.2, 0.2]], 0.014, WOOD, 6);
    b.tube(arc(8, (t) => [-0.2 + t * 0.4, 0.99 + Math.sin(t * Math.PI) * 0.05, -0.28 - Math.sin(t * Math.PI) * 0.015]), 0.032, WOOD, 8);
    b.tube(arc(6, (t) => [-0.2 + t * 0.4, 0.62, -0.215 - Math.sin(t * Math.PI) * 0.012]), 0.015, WOOD, 6);
    for (let i = 0; i < 4; i++) { const x = -0.12 + i * 0.08; b.tube([[x, 0.62, -0.225], [x * 1.05, 0.8, -0.25], [x * 1.08, 1.0, -0.288]], (t) => 0.0085 + Math.sin(t * Math.PI) * 0.005, WOODL, 6); }
    b.cushion(0, 0.44, 0.015, 0.43, 0.07, 0.41, TEAM, { e: 0.28, nu: 20, nv: 8 });
    for (const [x, z] of [[-0.09, -0.07], [0.09, -0.07], [-0.09, 0.1], [0.09, 0.1]]) b.ball(x, 0.506, z, 0.012, GOLDL, 0.6);
    for (const sx of [-1, 1]) b.tube([[sx * 0.17, 0.46, -0.18], [sx * 0.205, 0.45, -0.215], [sx * 0.19, 0.36, -0.235]], 0.007, CREAM, 5);   // 묶는 끈
  },
  stool(b) {
    b.lathe(0, 0, 0, [[0, 0], [0.175, 0], [0.205, 0.12], [0.215, 0.25], [0.205, 0.38], [0.178, 0.49], [0, 0.49]], WOOD, 18);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.tube(arc(4, (t) => { const r = 0.178 + Math.sin(t * Math.PI) * 0.04; return [Math.cos(a) * r, 0.01 + t * 0.47, Math.sin(a) * r]; }), 0.0045, WOODX, 4); }   // 통널 이음새
    for (const [y, r] of [[0.06, 0.194], [0.13, 0.209], [0.35, 0.211], [0.42, 0.199]]) b.lathe(0, y, 0, [[r - 0.012, 0], [r + 0.004, 0], [r + 0.004, 0.028], [r - 0.012, 0.028]], IRON, 18);
    b.lathe(0, 0.485, 0, [[0.175, 0], [0.205, 0.005], [0.21, 0.022], [0.2, 0.038], [0, 0.04]], WOODL, 18);
    b.cushion(0, 0.515, 0, 0.34, 0.05, 0.34, TEAM, { e: 1, nu: 18, nv: 6 });
  },
  sofa(b) {
    // 말린 팔걸이, 단추를 박은 등받이, 방석 셋, 파이핑, 돌려 깎은 발
    b.box(0, 0.12, 0, 1.76, 0.17, 0.78, TEAMD).box(0, 0.1, 0.385, 1.78, 0.045, 0.03, WOODD);
    for (const x of [-0.505, 0, 0.505]) b.cushion(x, 0.27, 0.07, 0.5, 0.2, 0.68, TEAM, { e: 0.2, nu: 20, nv: 8 });
    b.cushion(0, 0.27, -0.33, 1.78, 0.66, 0.24, TEAMD, { e: 0.18, nu: 24, nv: 10, tilt: -0.08 });
    b.tube(arc(14, (t) => [-0.76 + t * 1.52, 0.88 + Math.sin(t * Math.PI) * 0.09, -0.37]), 0.034, WOOD, 8);
    for (const [y, n] of [[0.8, 7], [0.68, 6], [0.56, 7]]) for (let i = 0; i < n; i++) b.ball((i - (n - 1) / 2) * 0.22, y, -0.205 - (y - 0.5) * 0.08, 0.017, GOLDL, 1);
    for (const sx of [-1, 1]) {
      b.box(sx * 0.86, 0.12, 0.0, 0.15, 0.38, 0.8, TEAMD);
      b.cushion(sx * 0.86, 0.46, 0.01, 0.23, 0.2, 0.86, TEAMD, { e: 0.3, nu: 18, nv: 10 });
      b.lathe(sx * 0.86, 0.555, 0.425, [[0, 0.022], [0.03, 0.02], [0.05, 0.004], [0.075, 0.014], [0.09, 0]], WOOD, 16, 'z');
      b.lathe(sx * 0.86, 0.555, 0.44, [[0, 0.014], [0.02, 0.008], [0.024, 0]], BRASS, 10, 'z');
      for (const z of [-0.33, 0.33]) b.lathe(sx * 0.82, 0, z, [[0.022, 0], [0.036, 0.03], [0.02, 0.06], [0.042, 0.1], [0.042, 0.13]], WOODX, 10);
    }
    b.cushion(-0.55, 0.44, -0.1, 0.36, 0.34, 0.14, CREAM, { e: 0.45, tilt: -0.3, rot: 0.25 });
    b.cushion(0.58, 0.44, -0.1, 0.32, 0.3, 0.13, GOLDC, { e: 0.45, tilt: -0.3, rot: -0.3 });
  },
  desk(b) {
    b.box(0, 0.735, 0, 1.5, 0.045, 0.8, WOODL).box(0, 0.7, 0, 1.42, 0.035, 0.74, WOODD);
    b.box(-0.18, 0.7805, 0.06, 0.8, 0.005, 0.5, LEATHER);                        // 가죽 깔개
    for (const sx of [-1, 1]) {
      const x = sx * 0.49;
      b.box(x, 0.06, -0.01, 0.42, 0.64, 0.68, WOOD).box(x, 0, -0.01, 0.38, 0.06, 0.62, WOODX);
      for (const [y, h] of [[0.09, 0.2], [0.3, 0.19], [0.5, 0.18]]) { b.panel(x, y, 0.345, 0.37, h, WOODL, WOOD); b.tube(arc(5, (t) => [x - 0.05 + t * 0.1, y + h / 2 - Math.sin(t * Math.PI) * 0.02, 0.366 + Math.sin(t * Math.PI) * 0.018]), 0.006, BRASS, 6); }
    }
    b.panel(0, 0.56, 0.325, 0.5, 0.13, WOODL, WOOD); b.ball(0, 0.625, 0.352, 0.014, BRASS);
    b.box(-0.28, 0.786, 0.1, 0.24, 0.004, 0.32, PAPER, 0.12).box(-0.05, 0.786, 0.02, 0.22, 0.004, 0.3, CREAM, -0.18);
    for (let i = 0; i < 6; i++) b.box(-0.28 + (i % 2) * 0.01, 0.7905, 0.0 + i * 0.035, 0.17 - (i % 3) * 0.03, 0.001, 0.006, INK, 0.12);
    b.lathe(0.2, 0.78, -0.22, [[0.036, 0], [0.042, 0.02], [0.036, 0.045], [0.016, 0.055], [0.022, 0.07], [0.012, 0.07]], INK, 12);
    b.tube(arc(6, (t) => [0.2 + t * 0.09, 0.84 + t * 0.19, -0.22 - t * 0.05]), (t) => 0.003 + Math.sin(t * Math.PI) * 0.01, CREAM, 5);   // 깃펜
    for (const [i, c] of [RED, BLUE, GREEN].entries()) { b.box(0.52, 0.78 + i * 0.045, -0.2, 0.26 - i * 0.02, 0.043, 0.19, c, 0.1 - i * 0.14); }
    b.lathe(-0.6, 0.78, -0.26, [[0.07, 0], [0.075, 0.012], [0.02, 0.025], [0.014, 0.2], [0.02, 0.21]], BRASS, 12); b.as(8, () => b.lathe(-0.6, 0.97, -0.26, [[0.09, 0], [0.05, 0.1], [0.045, 0.1]], WARM, 14));
  },
  shelf(b) {
    // 기둥·받침·처마 몰딩, 칸마다 책등에 띠를 두른 책과 소품
    b.box(0, 0.06, -0.225, 1.32, 1.8, 0.03, WOODD);
    for (const sx of [-1, 1]) { b.box(sx * 0.675, 0.05, 0, 0.05, 1.82, 0.46, WOOD); b.box(sx * 0.672, 0.1, 0.236, 0.05, 1.7, 0.018, WOODL); }
    b.box(0, 0, 0, 1.4, 0.07, 0.48, WOODX).box(0, 1.84, 0, 1.4, 0.04, 0.48, WOODD).box(0, 1.875, 0, 1.44, 0.035, 0.5, WOOD);
    for (const y of [0.07, 0.48, 0.93, 1.38]) b.box(0, y, 0, 1.3, 0.035, 0.44, WOOD);
    const cols = [RED, BLUE, GREEN, hex('#7a5a2e'), hex('#5d3c6e'), CREAM, TEAM, hex('#2c5a58')];
    [0.105, 0.515, 0.965, 1.415].forEach((y, row) => {
      let x = -0.62; const stop = row === 1 ? 0.2 : row === 2 ? 0.35 : 0.58;
      while (x < stop) {
        const w = 0.035 + rnd() * 0.04, h = 0.23 + rnd() * 0.11, d = 0.2 + rnd() * 0.08, c = cols[Math.floor(rnd() * cols.length)];
        if (rnd() < 0.06) { x += 0.05; continue; }
        b.box(x + w / 2, y, 0.03, w, h, d, c); b.box(x + w / 2, y + 0.012, 0.028, w * 0.72, h - 0.02, d - 0.012, PAPER);
        for (const q of [0.18, 0.78]) b.box(x + w / 2, y + h * q, 0.03 + d / 2, w * 0.96, 0.012, 0.005, GOLDL);
        x += w + 0.005;
      }
    });
    for (const [i, c] of [GREEN, RED, BLUE].entries()) b.box(0.42, 0.515 + i * 0.047, 0.04, 0.26 - i * 0.025, 0.045, 0.19, c, i * 0.2 - 0.15);
    b.lathe(0.5, 0.965, 0.05, [[0.04, 0], [0.07, 0.06], [0.075, 0.12], [0.035, 0.19], [0.045, 0.23], [0.03, 0.23]], POT, 14);
  },
  wardrobe(b) {
    b.box(0, 0.1, -0.015, 1.24, 1.82, 0.54, WOOD).box(0, 0.05, 0, 1.3, 0.07, 0.58, WOODD);
    for (const sx of [-1, 1]) for (const z of [-0.22, 0.24]) b.ball(sx * 0.58, 0.035, z, 0.045, WOODX, 0.8);
    b.box(0, 1.92, 0, 1.3, 0.05, 0.58, WOODD).box(0, 1.965, 0, 1.38, 0.035, 0.62, WOOD).tube(arc(12, (t) => [-0.6 + t * 1.2, 2.0 + Math.sin(t * Math.PI) * 0.13, 0.24]), 0.024, WOOD, 8);
    b.box(0, 1.99, 0.22, 0.86, 0.07, 0.035, WOODD); b.ball(0, 2.07, 0.25, 0.045, BRASS);
    for (const sx of [-1, 1]) {
      b.panel(sx * 0.305, 0.42, 0.268, 0.58, 1.44, WOODL, WOOD, 0.036);
      b.panel(sx * 0.305, 0.14, 0.268, 0.58, 0.25, WOODL, WOOD, 0.036); b.ball(sx * 0.305, 0.265, 0.3, 0.02, BRASS);
      b.box(sx * 0.045, 1.04, 0.29, 0.035, 0.16, 0.012, BRASS).tube(arc(6, (t) => [sx * 0.045, 1.07 + t * 0.1, 0.296 + Math.sin(t * Math.PI) * 0.026]), 0.006, BRASS, 6);
      for (const y of [0.6, 1.65]) b.box(sx * 0.596, y, 0.285, 0.022, 0.09, 0.02, IRON);
      b.lathe(sx * 0.622, 0.12, 0.25, [[0.026, 0], [0.034, 0.05], [0.02, 0.1], [0.026, 0.9], [0.02, 1.7], [0.034, 1.75], [0.026, 1.8]], WOODD, 10);
    }
  },
  chest(b) {
    // 널판 몸통, 둥근 뚜껑, 쇠띠와 못, 자물쇠, 옆 손잡이
    for (let i = 0; i < 3; i++) b.box(0, 0.03 + i * 0.12, 0, 0.86, 0.116, 0.56, i % 2 ? WOODL : WOOD);
    b.box(0, 0, 0, 0.9, 0.035, 0.6, WOODX);
    b.as(0, () => { const n = 8; for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI, a1 = (i + 1) / n * Math.PI, am = (a0 + a1) / 2; b.box(0, 0.385 + Math.sin(am) * 0.15 - 0.018, -Math.cos(am) * 0.262, 0.88, 0.036, 0.118, i % 2 ? WOOD : WOODL, 0, Math.PI / 2 - am + 0.0 > 0 ? -(Math.PI / 2 - am) * 0.72 : (am - Math.PI / 2) * 0.72); } });
    for (const x of [-0.43, 0.43]) b.tube(arc(10, (t) => [x, 0.385 + Math.sin(t * Math.PI) * 0.145, -Math.cos(t * Math.PI) * 0.27]), 0.014, IRON, 6), b.box(x * 0.985, 0.385, 0, 0.02, 0.075, 0.44, WOOD), b.box(x * 0.985, 0.455, 0, 0.02, 0.05, 0.28, WOOD);
    for (const x of [-0.28, 0.28]) {
      b.box(x, 0.02, 0.288, 0.055, 0.365, 0.014, IRON);
      b.tube(arc(10, (t) => [x, 0.392 + Math.sin(t * Math.PI) * 0.163, -Math.cos(t * Math.PI) * 0.288]), 0.016, IRON, 6);
      for (const y of [0.07, 0.2, 0.33]) b.ball(x, y, 0.297, 0.011, IRONL);
    }
    for (const sx of [-1, 1]) for (const y of [0.04, 0.33]) b.box(sx * 0.435, y, 0.285, 0.05, 0.05, 0.02, IRON);
    b.box(0, 0.24, 0.288, 0.13, 0.15, 0.018, BRASS).ball(0, 0.32, 0.3, 0.018, IRON); b.box(0, 0.275, 0.3, 0.012, 0.04, 0.006, WOODX); b.box(0, 0.38, 0.29, 0.07, 0.06, 0.02, BRASS);
    for (const sx of [-1, 1]) b.tube(arc(6, (t) => [sx * (0.436 + Math.sin(t * Math.PI) * 0.03), 0.25 - Math.sin(t * Math.PI) * 0.05, -0.08 + t * 0.16]), 0.009, IRON, 6);
  },
  bathtub(b) {
    // 옆이 휜 주물 욕조, 말린 테, 사자 발, 놋쇠 수도와 물결
    const ring = (k, y, e = 0.62) => arc(28, (t) => { const a = t * Math.PI * 2; const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), e); return [f(Math.cos(a)) * 0.8 * k, y, f(Math.sin(a)) * 0.35 * (0.62 + k * 0.38)]; });
    const skin = (rows, col, flip) => { for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < 28; i++) { const A = rows[j][i], Bq = rows[j][i + 1], C = rows[j + 1][i + 1], D = rows[j + 1][i]; const n = (p) => { const l = Math.hypot(p[0] / 0.64, p[2] / 0.13, 0.35) * (flip ? -1 : 1); return [p[0] / 0.64 / l, (flip ? 0.35 : -0.35) / Math.abs(l), p[2] / 0.13 / l]; }; b.tn(A, Bq, C, n(A), n(Bq), n(C), col); b.tn(A, C, D, n(A), n(C), n(D), col); } };
    b.as(18, () => { skin([ring(0.7, 0.1), ring(0.84, 0.18), ring(0.92, 0.3), ring(0.96, 0.45), ring(1, 0.57)], CREAM); skin([ring(0.9, 0.4), ring(0.94, 0.5), ring(0.98, 0.585)], CREAM, true); });
    b.as(18, () => b.tube(ring(1.015, 0.585), 0.026, CREAM, 8));
    { const w = ring(0.945, 0.47); b.as(18, () => { for (let i = 0; i < 28; i++) b.tn([0, 0.47, 0], w[i], w[i + 1], [0, 1, 0], [0, 1, 0], [0, 1, 0], hex('#7fb6d0')); }); }
    for (let i = 0; i < 3; i++) b.as(18, () => b.lathe(-0.35 + i * 0.36, 0.474, (i % 2 ? 0.08 : -0.06), [[0.1, 0], [0.108, 0.006], [0.116, 0]], hex('#cfe8f2'), 18));
    for (let i = 0; i < 9; i++) b.as(18, () => b.ball(0.42 + (i % 3) * 0.075, 0.49 + (i % 2) * 0.02, -0.12 + Math.floor(i / 3) * 0.1, 0.045 + (i % 2) * 0.012, hex('#f4f8fa')));   // 거품
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.tube(arc(6, (t) => [sx * (0.62 - Math.sin(t * Math.PI) * 0.045 + t * 0.03), 0.02 + t * 0.17, sz * (0.24 + Math.sin(t * Math.PI) * 0.04 - t * 0.03)]), (t) => 0.02 + t * 0.018, BRASS, 8); b.ball(sx * 0.62, 0.028, sz * 0.25, 0.042, BRASS, 0.65); }
    b.tube([[-0.8, 0.56, 0], [-0.8, 0.82, 0], [-0.78, 0.87, 0], [-0.72, 0.885, 0], [-0.65, 0.86, 0], [-0.635, 0.81, 0]], 0.018, BRASS, 8);
    for (const sz of [-1, 1]) { b.tube([[-0.8, 0.72, 0], [-0.8, 0.72, sz * 0.09]], 0.013, BRASS, 7); b.box(-0.8, 0.712, sz * 0.105, 0.016, 0.016, 0.0, BRASS).box(-0.8, 0.685, sz * 0.1, 0.02, 0.07, 0.02, BRASS).box(-0.8, 0.71, sz * 0.1, 0.07, 0.02, 0.02, BRASS); }
    b.cushion(0.1, 0.6, 0.35, 0.34, 0.03, 0.13, TEAM, { e: 0.25 }).box(0.1, 0.34, 0.392, 0.3, 0.26, 0.018, TEAM);   // 수건
  },
  stove(b) {
    b.box(0, 0.16, 0, 0.74, 0.66, 0.72, IRON).box(0, 0.12, 0, 0.8, 0.05, 0.78, IRONL).box(0, 0.8, 0, 0.8, 0.045, 0.78, IRONL).box(0, 0.845, 0, 0.88, 0.055, 0.86, IRON);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.tube(arc(5, (t) => [sx * (0.36 - Math.sin(t * Math.PI) * 0.03), t * 0.14, sz * (0.34 - Math.sin(t * Math.PI) * 0.03)]), (t) => 0.018 + t * 0.018, IRON, 7); b.lathe(sx * 0.37, 0.16, sz * 0.36, [[0.022, 0], [0.028, 0.05], [0.016, 0.1], [0.02, 0.33], [0.016, 0.56], [0.028, 0.61], [0.022, 0.64]], IRONL, 8); }
    b.frame(0, 0.24, 0.372, 0.48, 0.4, 0.05, 0.035, IRONL); b.as(8, () => b.box(0, 0.29, 0.352, 0.38, 0.3, 0.02, EMBER));
    b.as(8, () => { for (let i = 0; i < 5; i++) b.cone(-0.13 + i * 0.065, 0.3, 0.366, 0.03, 0.12 + (i % 2) * 0.07, i % 2 ? FIRE : hex('#ffd98a'), 6); });
    for (let i = 0; i < 5; i++) b.box(-0.14 + i * 0.07, 0.29, 0.385, 0.012, 0.3, 0.012, IRON);
    b.ball(0.2, 0.44, 0.405, 0.022, BRASS); b.box(0, 0.7, 0.37, 0.34, 0.06, 0.02, BRASS);
    for (const [x, z] of [[-0.2, 0.17], [0.2, 0.17], [-0.2, -0.17]]) b.lathe(x, 0.9, z, [[0.14, 0], [0.14, 0.006], [0.115, 0.006], [0.11, 0.002], [0, 0.002]], IRONL, 18);
    b.lathe(0.2, 0.9, -0.2, [[0.12, 0], [0.12, 0.03], [0.09, 0.05], [0.09, INTERIOR.height - 0.94], [0.13, INTERIOR.height - 0.92], [0.13, INTERIOR.height - 0.9]], IRON, 14);
    for (const y of [1.4, 2.1]) b.lathe(0.2, y, -0.2, [[0.088, 0], [0.1, 0.01], [0.1, 0.04], [0.088, 0.05]], IRONL, 14);
    kettle(b, -0.2, 0.906, 0.17);
  },
  fireplace(b) {
    // 돌을 쌓은 벽난로: 기둥·아치 머릿돌, 나무 선반, 장작과 불꽃, 촛대, 부지깽이
    b.box(0, 1.36, -0.16, 1.24, 1.84, 0.26, STONED);
    for (let r = 0; r < 7; r++) for (let c = 0; c < 3; c++) b.box(-0.41 + c * 0.41 + (r % 2 ? 0.1 : -0.04), 1.38 + r * 0.25, -0.03, 0.38, 0.235, 0.05, (r + c) % 3 ? STONE : STONEL);
    b.box(0, 0, -0.12, 1.76, 1.2, 0.34, STONED);
    for (const sx of [-1, 1]) { for (let r = 0; r < 5; r++) b.box(sx * (0.7 + (r % 2) * 0.012), 0.06 + r * 0.205, 0.05, 0.34, 0.197, 0.36, r % 2 ? STONE : STONEL); b.box(sx * 0.7, 1.09, 0.06, 0.42, 0.07, 0.42, STONEL); }
    b.box(0, 0.06, 0.0, 1.08, 0.94, 0.12, SOOT);
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.14 + i / 6 * 0.72); b.box(Math.cos(a) * 0.62, 0.62 + Math.sin(a) * 0.36, 0.09, 0.2, 0.15, 0.26, i === 3 ? CREAMS : i % 2 ? STONE : STONEL); }
    b.box(0, 1.0, 0.03, 1.2, 0.17, 0.3, STONE);
    b.box(0, 1.17, 0.02, 1.86, 0.05, 0.5, WOODD).box(0, 1.215, 0.02, 1.96, 0.065, 0.56, WOOD);
    for (const sx of [-1, 1]) b.box(sx * 0.7, 1.06, 0.25, 0.09, 0.12, 0.06, WOODD);
    b.box(0, 0, 0.14, 1.96, 0.06, 0.62, STONEL);
    for (const x of [-0.27, 0.27]) b.tube([[x, 0.07, 0.3], [x, 0.24, 0.29], [x, 0.12, 0.27], [x, 0.12, 0.1]], 0.012, IRON, 6), b.ball(x, 0.26, 0.29, 0.02, BRASS);
    b.hcyl(0, 0.17, 0.14, 0.055, 0.7, BARK, 0.05, 10).hcyl(0.02, 0.17, 0.245, 0.05, 0.66, BARK, -0.06, 10).hcyl(-0.02, 0.26, 0.19, 0.048, 0.58, BARK, 0.14, 10);
    b.as(8, () => { for (let i = 0; i < 7; i++) { const x = -0.24 + i * 0.08, h = 0.2 + Math.sin(i * 2.1) * 0.09 + (3 - Math.abs(i - 3)) * 0.05; b.lathe(x, 0.24, 0.17 + (i % 2) * 0.05, [[0.01, 0], [0.05, h * 0.25], [0.035, h * 0.6], [0, h]], i % 3 === 0 ? EMBER : i % 3 === 1 ? FIRE : hex('#ffe08c'), 7); } b.box(0, 0.075, 0.18, 0.66, 0.02, 0.22, EMBER); });
    for (const x of [-0.72, 0.72]) candlestick(b, x, 1.28, 0.06, 0.2);
    b.frame(0, 1.5, 0.0, 0.62, 0.46, 0.05, 0.04, BRASS); b.box(0, 1.54, -0.006, 0.52, 0.38, 0.03, hex('#6f8fa8')); b.box(0, 1.54, 0.006, 0.52, 0.14, 0.02, hex('#4c6d3e')); b.as(8, () => b.ball(0.12, 1.82, 0.012, 0.035, hex('#ffe3a0')));
    for (let i = 0; i < 3; i++) b.tube([[0.93, 0.06, 0.3 + i * 0.04], [0.9, 0.7, 0.2 + i * 0.045]], 0.008, IRON, 5), b.ball(0.899, 0.72, 0.2 + i * 0.045, 0.016, BRASS);
  },
  piano(b) {
    b.box(0, 0.08, -0.1, 1.46, 1.1, 0.36, LACQ).box(0, 1.18, -0.09, 1.52, 0.035, 0.42, LACQ).box(0, 1.215, -0.09, 1.48, 0.035, 0.38, LACQ2);
    for (let i = 0; i < 3; i++) b.panel(-0.47 + i * 0.47, 0.88, 0.085, 0.44, 0.28, LACQ2, LACQ, 0.03);
    b.panel(0, 0.14, 0.085, 1.34, 0.44, LACQ2, LACQ, 0.03);
    b.box(0, 0.63, 0.13, 1.46, 0.07, 0.3, LACQ).box(0, 0.7, 0.265, 1.46, 0.035, 0.03, LACQ2);
    for (const sx of [-1, 1]) { b.cushion(sx * 0.69, 0.68, 0.14, 0.08, 0.14, 0.28, LACQ, { e: 0.4 }); b.leg(sx * 0.66, 0, 0.22, 0.63, 0.042, LACQ2); b.tube([[sx * 0.5, 1.0, 0.1], [sx * 0.5, 0.99, 0.2], [sx * 0.5, 1.03, 0.22]], 0.009, BRASS, 6); candlestick(b, sx * 0.5, 1.03, 0.22, 0.05); }
    const n = 28, kw = 1.28 / n;
    for (let i = 0; i < n; i++) b.box(-0.64 + (i + 0.5) * kw, 0.7, 0.165, kw - 0.0025, 0.03, 0.17, IVORY);
    for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) b.box(-0.64 + (i + 1) * kw, 0.728, 0.13, kw * 0.55, 0.018, 0.1, EBONY);
    b.box(0, 0.82, 0.13, 0.64, 0.02, 0.06, LACQ2).box(-0.11, 0.84, 0.125, 0.2, 0.26, 0.008, PAPER, 0, -0.16).box(0.11, 0.84, 0.125, 0.2, 0.26, 0.008, CREAMS, 0, -0.16);
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) b.box(sx * 0.11, 0.88 + i * 0.043, 0.124 - i * 0.007, 0.15, 0.002, 0.003, INK);
    for (const x of [-0.08, 0.08]) b.tube([[x, 0.09, 0.08], [x, 0.07, 0.2]], 0.014, BRASS, 6);
    b.lathe(0.02, 1.25, -0.1, [[0.04, 0], [0.065, 0.05], [0.055, 0.1], [0.025, 0.14], [0.035, 0.17]], TEAM, 14); flowers(b, 0.02, 1.41, -0.1, 6, 0.07);
  },
  clock(b) {
    // 괘종시계: 받침·유리문·놋쇠 추와 분동, 숫자판, 소용돌이 머리 장식
    b.box(0, 0.05, 0, 0.54, 0.32, 0.38, WOOD).box(0, 0, 0, 0.58, 0.06, 0.42, WOODX).box(0, 0.36, 0, 0.56, 0.04, 0.4, WOODD); b.panel(0, 0.09, 0.19, 0.44, 0.24, WOODL, WOOD);
    b.box(0, 0.4, -0.02, 0.4, 1.1, 0.28, WOOD); b.box(0, 0.48, 0.118, 0.28, 0.94, 0.01, SOOT); b.frame(0, 0.44, 0.13, 0.36, 1.02, 0.04, 0.035, WOODL);
    b.tube([[0, 1.42, 0.135], [0, 0.72, 0.135]], 0.006, BRASS, 6); b.lathe(0, 0.66, 0.13, [[0.066, 0], [0.062, 0.012], [0.035, 0.02], [0, 0.022]], BRASS, 18, 'z');
    for (const sx of [-1, 1]) { b.tube([[sx * 0.075, 1.42, 0.13], [sx * 0.075, 1.0 + sx * 0.08, 0.13]], 0.003, BRASS, 4); b.lathe(sx * 0.075, 0.8 + sx * 0.08, 0.135, [[0, 0], [0.024, 0.008], [0.024, 0.19], [0.008, 0.21]], BRASS, 10); b.lathe(sx * 0.2, 0.42, 0.12, [[0.02, 0], [0.026, 0.04], [0.014, 0.08], [0.018, 0.5], [0.014, 0.98], [0.026, 1.02], [0.02, 1.06]], WOODD, 10); }
    b.box(0, 1.5, 0, 0.5, 0.05, 0.38, WOODD).box(0, 1.55, 0, 0.48, 0.5, 0.35, WOOD).box(0, 2.05, 0, 0.56, 0.045, 0.42, WOODD);
    b.lathe(0, 1.8, 0.176, [[0.2, 0], [0.205, 0.018], [0.185, 0.026], [0.178, 0.012]], BRASS, 28, 'z'); dial(b, 0, 1.8, 0.182, 0.178);
    for (const sx of [-1, 1]) b.tube(arc(10, (t) => [sx * (0.26 - t * 0.2), 2.09 + Math.sin(t * 2.4) * 0.12, 0.17]), (t) => 0.024 - t * 0.008, WOOD, 7), b.ball(sx * 0.055, 2.18, 0.17, 0.028, BRASS), b.ball(sx * 0.25, 2.13, 0.0, 0.03, BRASS);
    b.lathe(0, 2.09, 0.0, [[0.03, 0], [0.04, 0.03], [0.02, 0.06], [0.035, 0.1], [0, 0.19]], BRASS, 12);
  },
  lamp(b) {
    b.lathe(0, 0, 0, [[0.17, 0], [0.175, 0.02], [0.12, 0.035], [0.1, 0.05], [0.035, 0.065], [0.022, 0.11], [0.032, 0.14], [0.016, 0.18], [0.013, 0.62], [0.03, 0.66], [0.036, 0.7], [0.014, 0.74], [0.012, 1.24], [0.022, 1.27]], BRASS, 18);
    b.as(8, () => b.lathe(0, 1.24, 0, [[0.185, 0], [0.165, 0.09], [0.125, 0.2], [0.095, 0.3]], WARM, 20)); b.as(8, () => b.lathe(0, 1.245, 0, [[0.09, 0.295], [0.18, 0.0]].map((q) => q), hex('#fff0c4'), 20));
    b.lathe(0, 1.232, 0, [[0.184, 0], [0.19, 0.006], [0.186, 0.016]], GOLDL, 20).lathe(0, 1.535, 0, [[0.094, 0], [0.099, 0.006], [0.094, 0.014]], GOLDL, 20);
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; b.box(Math.cos(a) * 0.186, 1.2, Math.sin(a) * 0.186, 0.006, 0.036, 0.006, GOLDL); }
    b.ball(0, 1.575, 0, 0.018, BRASS).tube([[0.05, 1.24, 0.03], [0.05, 1.12, 0.03]], 0.002, BRASS, 4); b.ball(0.05, 1.11, 0.03, 0.009, BRASS);
  },
  plant(b) {
    b.lathe(0, 0, 0, [[0, 0], [0.15, 0], [0.16, 0.02], [0.14, 0.03], [0.19, 0.2], [0.215, 0.3], [0.235, 0.31], [0.24, 0.36], [0.225, 0.37], [0.2, 0.34], [0, 0.335]], POT, 20);
    b.lathe(0, 0.13, 0, [[0.172, 0], [0.182, 0.008], [0.186, 0.026], [0.182, 0.034]], POTL, 20); b.lathe(0, 0.336, 0, [[0.2, 0], [0.1, 0.012], [0, 0.016]], SOIL, 14);
    // 넓은 잎이 휘어 퍼지는 화초
    b.as(6, () => { for (let i = 0; i < 13; i++) { const a = i * 2.4, L = 0.34 + (i % 4) * 0.07, up = 0.75 - (i / 13) * 0.35; leaf(b, 0, 0.34, 0, a, L, 0.075 + (i % 3) * 0.012, up, i % 3 ? (i % 2 ? LEAF : LEAFL) : LEAFD); } });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; b.as(0, () => b.tube([[0, 0.34, 0], [Math.cos(a) * 0.05, 0.7, Math.sin(a) * 0.05], [Math.cos(a) * 0.1, 0.93, Math.sin(a) * 0.1]], 0.006, LEAFD, 5)); for (let k = 0; k < 6; k++) { const q = k / 6 * Math.PI * 2; b.as(0, () => b.ball(Math.cos(a) * 0.1 + Math.cos(q) * 0.032, 0.95 + Math.sin(q) * 0.03, Math.sin(a) * 0.1 + 0.01, 0.022, i % 2 ? hex('#f2dce6') : hex('#e58aa8'))); } b.as(0, () => b.ball(Math.cos(a) * 0.1, 0.95, Math.sin(a) * 0.1 + 0.022, 0.015, hex('#f2c94c'))); }
  },
  rug(b) {
    // 가장자리 띠·마름모 무늬·술. 층마다 4mm 이상 띄워 겹쳐 깜빡이지 않는다
    b.box(0, 0.003, 0, 2.1, 0.008, 1.5, TEAMD).box(0, 0.007, 0, 1.98, 0.008, 1.38, CREAM).box(0, 0.011, 0, 1.9, 0.008, 1.3, TEAM);
    b.box(0, 0.015, 0, 1.6, 0.008, 1.0, TEAMD).box(0, 0.019, 0, 1.54, 0.008, 0.94, TEAM);
    const dia = (x, z, s, y, c) => b.box(x, y, z, s, 0.008, s, c, Math.PI / 4);
    dia(0, 0, 0.56, 0.023, CREAM); dia(0, 0, 0.47, 0.027, TEAMD); dia(0, 0, 0.26, 0.031, GOLDC); dia(0, 0, 0.14, 0.035, CREAM);
    for (const sx of [-1, 1]) { dia(sx * 0.52, 0, 0.26, 0.023, GOLDC); dia(sx * 0.52, 0, 0.17, 0.027, TEAMD); for (const sz of [-1, 1]) dia(sx * 0.62, sz * 0.34, 0.12, 0.023, CREAM); }
    for (let i = 0; i < 14; i++) for (const sz of [-1, 1]) dia(-0.85 + i * 0.1307, sz * 0.575, 0.05, 0.015, i % 2 ? CREAM : GOLDC);
    for (let i = 0; i < 30; i++) for (const sx of [-1, 1]) b.box(sx * 1.075, 0.003, -0.725 + i * 0.05, 0.055, 0.006, 0.018, CREAM);
  },
  candle(b) { candlestick(b, 0, 0, 0, 0.13); },
  vase(b) {
    b.lathe(0, 0, 0, [[0, 0], [0.055, 0], [0.06, 0.012], [0.045, 0.02], [0.085, 0.07], [0.1, 0.11], [0.092, 0.15], [0.05, 0.2], [0.045, 0.225], [0.064, 0.255], [0.058, 0.257], [0.04, 0.23]], TEAM, 20);
    b.lathe(0, 0.095, 0, [[0.097, 0], [0.103, 0.006], [0.104, 0.02], [0.099, 0.027]], GOLDL, 20).lathe(0, 0.25, 0, [[0.06, 0], [0.067, 0.004], [0.06, 0.01]], GOLDL, 20);
    flowers(b, 0, 0.24, 0, 9, 0.09);
  },
  books(b) {
    let y = 0;
    [RED, BLUE, GREEN, TEAM].forEach((c, i) => { const h = 0.05 + (i % 2) * 0.018, w = 0.32 - i * 0.028, d = 0.22 - i * 0.01, r = 0.15 * (i - 1.5); b.box(0, y, 0, w, 0.007, d, c, r).box(0, y + h - 0.007, 0, w, 0.007, d, c, r).box(0, y + 0.007, 0, w - 0.02, h - 0.014, d - 0.018, PAPER, r); const cs = Math.cos(r), sn = Math.sin(r); b.box(-(w / 2 - 0.004) * cs, y, (w / 2 - 0.004) * sn, 0.01, h, d, c, r); for (const q of [-0.3, 0.3]) b.box(-(w / 2 + 0.0) * cs + q * d * sn, y + 0.003, (w / 2) * sn + q * d * cs, 0.007, h - 0.006, 0.012, GOLDL, r); y += h; });
    b.box(0.03, y, 0.0, 0.012, 0.003, 0.19, GOLDC, 0.2);
  },
  globe(b) {
    b.lathe(0, 0, 0, [[0.1, 0], [0.105, 0.015], [0.07, 0.028], [0.025, 0.04], [0.02, 0.09], [0.03, 0.105], [0.012, 0.125]], WOODD, 18);
    const cy = 0.29; b.as(18, () => b.ball(0, cy, 0, 0.13, hex('#3a78ad')));
    // 땅: 구 위에 붙은 조각들
    const land = (la, lo, s, c) => b.as(0, () => { const cl = Math.cos(la), p = [Math.cos(lo) * cl, Math.sin(la), Math.sin(lo) * cl]; b.sphere(p[0] * 0.108, cy + p[1] * 0.108, p[2] * 0.108, s, c, { sub: 1, jit: 0.22, seed: Math.round(lo * 10 + la * 7 + 30) }); });
    for (const [la, lo, s, c] of [[0.6, 0.2, 0.05, '#6fa25a'], [0.3, 0.6, 0.045, '#8aa856'], [-0.2, 0.5, 0.042, '#c4a35a'], [0.5, 2.2, 0.052, '#6fa25a'], [0.1, 2.6, 0.04, '#7f9e4f'], [-0.6, 2.9, 0.04, '#6fa25a'], [0.7, 4.2, 0.056, '#7aa860'], [0.2, 4.6, 0.044, '#c4a35a'], [-0.4, 5.2, 0.042, '#8aa856'], [1.45, 0, 0.045, '#eef3f5'], [-1.45, 0, 0.045, '#eef3f5']]) land(la, lo, s, hex(c));
    b.tube(arc(20, (t) => { const a = -Math.PI * 0.62 + t * Math.PI * 1.24; return [Math.sin(0.4) * Math.sin(a) * 0.15 + Math.cos(a) * 0.15 * Math.cos(0.4), cy + Math.sin(a) * 0.15 * Math.cos(0.4) - Math.cos(a) * 0.15 * Math.sin(0.4), 0]; }), 0.007, BRASS, 6);
    b.tube([[0.055, cy + 0.145, 0], [-0.055, cy - 0.145, 0]].map((p) => p), 0.004, BRASS, 5); b.ball(0.058, cy + 0.15, 0, 0.012, BRASS);
  },
  teaset(b) {
    b.lathe(0, 0, 0, [[0, 0.006], [0.17, 0.006], [0.2, 0.014], [0.215, 0.026], [0.208, 0.028], [0.19, 0.012], [0, 0.011]], BRASS, 24);
    const px = -0.075, y0 = 0.012;
    b.lathe(px, y0, 0, [[0.035, 0], [0.04, 0.008], [0.07, 0.035], [0.076, 0.07], [0.06, 0.105], [0.035, 0.12], [0.04, 0.124], [0.03, 0.136], [0.01, 0.142]], TEAM, 18); b.ball(px, y0 + 0.15, 0, 0.011, GOLDL);
    b.tube([[px + 0.068, y0 + 0.05, 0], [px + 0.1, y0 + 0.07, 0], [px + 0.11, y0 + 0.1, 0], [px + 0.125, y0 + 0.115, 0]], (t) => 0.014 - t * 0.007, TEAM, 7);
    b.tube(arc(8, (t) => [px - 0.066 - Math.sin(t * Math.PI) * 0.04, y0 + 0.035 + t * 0.065, 0]), 0.0065, TEAM, 6); b.lathe(px, y0 + 0.066, 0, [[0.075, 0], [0.078, 0.003], [0.075, 0.008]], GOLDL, 18);
    for (const [x, z] of [[0.1, 0.085], [0.11, -0.075]]) { b.lathe(x, y0, z, [[0, 0.002], [0.045, 0.004], [0.054, 0.011], [0.05, 0.011], [0.02, 0.006]], CREAMC, 16).lathe(x, y0 + 0.006, z, [[0.018, 0], [0.022, 0.004], [0.034, 0.026], [0.037, 0.046], [0.034, 0.046], [0.03, 0.03], [0, 0.03]], CREAMC, 16); b.lathe(x, y0 + 0.041, z, [[0.0355, 0], [0.038, 0.002], [0.0372, 0.005]], GOLDL, 16); b.as(18, () => b.lathe(x, y0 + 0.037, z, [[0.0335, 0], [0, 0.0005]], hex('#8a4a22'), 14)); b.tube(arc(6, (t) => [x + 0.034 + Math.sin(t * Math.PI) * 0.018, y0 + 0.016 + t * 0.025, z]), 0.0035, CREAMC, 5); }
  },
  painting(b) {
    // 금테 액자와 여러 겹의 풍경: 하늘·해·산·언덕·호수·집·나무
    b.box(0, 1.34, -0.035, 1.0, 0.76, 0.03, GOLDD).frame(0, 1.34, -0.01, 1.0, 0.76, 0.075, 0.045, GOLD).frame(0, 1.405, 0.004, 0.87, 0.63, 0.022, 0.04, GOLDL);
    for (const sx of [-1, 1]) for (const y of [1.38, 2.06]) b.ball(sx * 0.462, y, 0.014, 0.03, GOLDL);
    const L = (x, y, w, h, z, c) => b.as(0, () => b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], hex(c), [x, y, z - 1]));
    const tri = (x0, x1, y, xt, yt, z, c) => b.as(0, () => b.tri([x0, y, z], [x1, y, z], [xt, yt, z], hex(c), [x0, y, z - 1]));
    L(0, 1.42, 0.84, 0.3, -0.016, '#e8c9a0'); L(0, 1.62, 0.84, 0.2, -0.0145, '#c4d2d6'); L(0, 1.8, 0.84, 0.215, -0.013, '#86b0cc');
    b.as(0, () => b.lathe(0.2, 1.83, -0.0125, [[0.05, 0], [0, 0.0005]], hex('#ffe9ae'), 18, 'z'));
    tri(-0.42, 0.02, 1.6, -0.2, 1.88, -0.0105, '#7c8fa6'); tri(-0.16, 0.42, 1.6, 0.13, 1.82, -0.0095, '#93a3b2'); tri(-0.245, -0.155, 1.825, -0.2, 1.88, -0.009, '#f2f4f5');
    L(0, 1.42, 0.84, 0.21, -0.008, '#6e9a55'); tri(-0.42, 0.25, 1.6, -0.12, 1.68, -0.007, '#7fab60'); L(0.17, 1.47, 0.5, 0.075, -0.006, '#6fa7c0'); L(0.12, 1.5, 0.22, 0.008, -0.005, '#cfe5ec'); L(-0.05, 1.42, 0.74, 0.05, -0.004, '#4f7a40');
    L(-0.2, 1.52, 0.12, 0.08, -0.003, '#e9dcc0'); b.as(0, () => b.tri([-0.275, 1.6, -0.002], [-0.125, 1.6, -0.002], [-0.2, 1.66, -0.002], TEAM, [-0.2, 1.6, -1])); L(-0.2, 1.52, 0.03, 0.045, -0.001, '#5a3820');
    for (const [x, s] of [[-0.34, 1], [0.33, 1.25], [0.25, 0.8]]) { L(x, 1.46, 0.012 * s, 0.07 * s, -0.002, '#4a321f'); for (let k = 0; k < 3; k++) tri(x - 0.045 * s + k * 0.01, x + 0.045 * s - k * 0.01, 1.5 + k * 0.035 * s, x, 1.58 + k * 0.035 * s, -0.001 + k * 0.001, k % 2 ? '#47713d' : '#3c6234'); }
  },
  wallclock(b) {
    b.lathe(0, 1.85, -0.045, [[0.25, 0], [0.25, 0.03], [0.235, 0.05], [0.215, 0.058], [0.2, 0.04]], WOODD, 28, 'z').lathe(0, 1.85, 0.0, [[0.205, 0], [0.2, 0.012], [0.19, 0.014], [0.186, 0.002]], BRASS, 28, 'z');
    dial(b, 0, 1.85, -0.008, 0.19); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; b.ball(Math.cos(a) * 0.243, 1.85 + Math.sin(a) * 0.243, -0.01, 0.02, BRASS); }
  },
  mirror(b) {
    // 윗부분이 둥근 거울, 금테, 비스듬한 빛줄기
    const cy = 1.72, r = 0.27, y0 = 1.06, out = [[-r, y0], [r, y0], ...arc(16, (t) => [Math.cos(t * Math.PI) * r, cy + Math.sin(t * Math.PI) * r])];
    b.box(0, 1.03, -0.035, 0.6, 0.72, 0.02, GOLDD);
    const c = hex('#a9c3cf'), c2 = hex('#dcebf0');
    b.as(8, () => { for (let i = 0; i < out.length; i++) { const p = out[i], q = out[(i + 1) % out.length]; b.tri([0, 1.45, -0.012], [p[0], p[1], -0.012], [q[0], q[1], -0.012], c, [0, 1.45, -1]); } });
    b.as(8, () => { for (const [x, w] of [[-0.12, 0.05], [-0.03, 0.02]]) b.quad([x - 0.08, 1.2, -0.008], [x - 0.08 + w, 1.2, -0.008], [x + 0.12 + w, 1.72, -0.008], [x + 0.12, 1.72, -0.008], c2, [0, 1.45, -1]); });
    b.tube([[r + 0.02, y0 - 0.01, -0.005], ...arc(18, (t) => [Math.cos(t * Math.PI) * (r + 0.02), cy + Math.sin(t * Math.PI) * (r + 0.02), -0.005]), [-r - 0.02, y0 - 0.01, -0.005]], 0.024, GOLD, 8);
    b.box(0, y0 - 0.045, -0.005, 0.64, 0.055, 0.055, GOLD); for (const sx of [-1, 1]) b.ball(sx * 0.3, y0 - 0.02, 0.005, 0.034, GOLDL), b.tube(arc(8, (t) => [sx * (0.03 + t * 0.13), 2.02 + Math.sin(t * 3) * 0.05, 0.0]), 0.013, GOLDL, 6);
    b.lathe(0, 2.0, 0.0, [[0.03, 0], [0.045, 0.03], [0.02, 0.07], [0, 0.13]], GOLDL, 10);
  },
  sconce(b) {
    b.lathe(0, 1.86, -0.05, [[0.07, 0], [0.075, 0.01], [0.05, 0.022], [0.02, 0.03], [0, 0.032]], BRASS, 16, 'z');
    for (const sx of [-1, 1]) { b.tube(arc(10, (t) => [sx * t * 0.1, 1.86 - Math.sin(t * Math.PI) * 0.07, -0.03 + t * 0.11]), 0.009, BRASS, 7); const x = sx * 0.1, z = 0.08; b.lathe(x, 1.855, z, [[0.012, 0], [0.036, 0.012], [0.042, 0.02], [0.038, 0.022], [0.016, 0.014]], BRASS, 12).lathe(x, 1.868, z, [[0.013, 0], [0.013, 0.085], [0.008, 0.09]], CREAM, 8); flame(b, x, 1.957, z, 1); }
  },
  wallwin(b) {
    // 벽에 거는 창: 두 짝 여닫이, 살, 걸쇠, 주름 커튼과 장식 띠, 창턱의 화분
    b.as(8, () => b.box(0, 0.95, -0.046, 0.94, 1.28, 0.006, SKY)); b.as(8, () => b.quad([-0.36, 1.05, -0.041], [-0.2, 1.05, -0.041], [0.06, 2.05, -0.041], [-0.1, 2.05, -0.041], hex('#eef7fb'), [0, 1.5, -1]));
    casement(b, 0, 0.93, -0.02, 0.98, 1.32);
    b.box(0, 0.86, 0.01, 1.16, 0.05, 0.16, WOODL).box(0, 0.8, -0.015, 1.02, 0.06, 0.05, WOOD);
    curtains(b, 0, 0.72, 0.03, 0.52, 1.62, 0.15, 0.02);
  },
  pwall(b) { partition(b, 0); },
  pdoor(b) { partition(b, FURNITURE.pdoor.gap, true); },
  parch(b) { partition(b, FURNITURE.parch.gap, false, true); },
};

// ---------- 여러 물건이 함께 쓰는 부품 ----------
function flame(b, x, y, z, k = 1) { b.as(8, () => { b.lathe(x, y, z, [[0.002, 0], [0.011 * k, 0.014 * k], [0.008 * k, 0.034 * k], [0, 0.062 * k]], FIRE, 8); b.lathe(x, y + 0.004 * k, z + 0.004 * k, [[0.001, 0], [0.007 * k, 0.012 * k], [0, 0.036 * k]], hex('#fff1b8'), 6); }); }
function candlestick(b, x, y, z, h) {
  b.lathe(x, y, z, [[0, 0.002], [0.075, 0], [0.078, 0.01], [0.05, 0.018], [0.018, 0.026], [0.012, 0.04], [0.02, 0.05], [0.01, 0.06 + h * 0.3], [0.018, 0.05 + h * 0.75], [0.012, 0.045 + h * 0.9], [0.04, 0.05 + h], [0.042, 0.06 + h], [0.016, 0.055 + h]], BRASS, 14);
  const cy = y + 0.055 + h; b.lathe(x, cy, z, [[0.017, 0], [0.017, 0.1], [0.012, 0.105], [0, 0.103]], CREAMC, 10); b.tube([[x + 0.015, cy + 0.1, z + 0.004], [x + 0.019, cy + 0.075, z + 0.004]], 0.005, CREAMC, 5);
  b.tube([[x, cy + 0.1, z], [x, cy + 0.115, z]], 0.002, INK, 4); flame(b, x, cy + 0.11, z, 1);
}
function kettle(b, x, y, z) {
  b.lathe(x, y, z, [[0.09, 0], [0.115, 0.03], [0.115, 0.06], [0.08, 0.105], [0.045, 0.118], [0.05, 0.123], [0.02, 0.135], [0, 0.136]], COPPER, 18).ball(x, y + 0.147, z, 0.013, WOODX);
  b.tube([[x + 0.1, y + 0.05, z], [x + 0.15, y + 0.075, z], [x + 0.175, y + 0.12, z]], (t) => 0.02 - t * 0.009, COPPER, 8); b.tube(arc(10, (t) => [x + Math.cos(t * Math.PI) * 0.085, y + 0.09 + Math.sin(t * Math.PI) * 0.12, z]), 0.007, IRONL, 6);
}
function leaf(b, x, y, z, a, L, w, up, col) {
  // 가운데가 접힌 휜 잎
  const n = 5, ca = Math.cos(a), sa = Math.sin(a), P = (t, s) => { const d = L * t, h = Math.sin(t * Math.PI * 0.62) * L * up * 1.5, q = Math.sin(Math.pow(t, 0.8) * Math.PI) * w * s; return [x + ca * d - sa * q, y + h - Math.abs(s) * w * 0.25, z + sa * d + ca * q]; };
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const A = P(i / n, 0), Bq = P((i + 1) / n, 0), C = P((i + 1) / n, s), D = P(i / n, s), nn = [-ca * 0.25 - sa * s * -0.25, 0.92, -sa * 0.25 + ca * s * -0.25], dn = nn.map((v) => -v); b.tn(A, Bq, C, nn, nn, nn, col); b.tn(A, C, D, nn, nn, nn, col); const c2 = [col[0] * 0.75, col[1] * 0.78, col[2] * 0.75]; b.tn(A, Bq, C, dn, dn, dn, c2); b.tn(A, C, D, dn, dn, dn, c2); }
}
function flowers(b, x, y, z, n, r) {
  const cols = [hex('#d8443a'), hex('#f4ead2'), hex('#e6b33a'), hex('#c86aa0'), hex('#7a6cc0')];
  b.as(6, () => { for (let i = 0; i < 6; i++) leaf(b, x, y, z, i * 1.05 + 0.3, r * 1.5, 0.022, 0.7, i % 2 ? LEAF : LEAFD); });
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = i ? r * (0.45 + (i % 3) * 0.28) : 0, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = y + 0.17 - q * 0.6 + (i % 2) * 0.025, c = cols[i % cols.length];
    b.as(0, () => { b.tube([[x + Math.cos(a) * 0.012, y - 0.01, z + Math.sin(a) * 0.012], [px, py, pz]], 0.0035, LEAFD, 4); for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2; b.ball(px + Math.cos(t) * 0.017, py + 0.004, pz + Math.sin(t) * 0.017, 0.015, c, 0.6); } b.ball(px, py + 0.012, pz, 0.01, hex('#f2c94c')); });
  }
}
// 시계판: 눈금 60개, 시 눈금 12개, 바늘 (앞은 +z)
function dial(b, x, y, z, r) {
  b.as(18, () => b.lathe(x, y, z, [[r, 0], [r * 0.98, 0.003], [0, 0.004]], IVORY, 28, 'z'));
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, big = i % 5 === 0, q = r * (big ? 0.82 : 0.9), s = r * (big ? 0.07 : 0.025); b.as(0, () => b.quad([x + Math.cos(a) * q - Math.sin(a) * s / 4, y + Math.sin(a) * q + Math.cos(a) * s / 4, z + 0.0065], [x + Math.cos(a) * (q + s) - Math.sin(a) * s / 4, y + Math.sin(a) * (q + s) + Math.cos(a) * s / 4, z + 0.0065], [x + Math.cos(a) * (q + s) + Math.sin(a) * s / 4, y + Math.sin(a) * (q + s) - Math.cos(a) * s / 4, z + 0.0065], [x + Math.cos(a) * q + Math.sin(a) * s / 4, y + Math.sin(a) * q - Math.cos(a) * s / 4, z + 0.0065], INK, [x, y, z - 1])); }
  for (const [a, L, w, d] of [[2.45, 0.5, 0.05, 0.009], [0.75, 0.74, 0.035, 0.012]]) { const c = Math.cos(a), s = Math.sin(a), k = r * w; b.as(0, () => b.quad([x - s * k - c * r * 0.12, y + c * k - s * r * 0.12, z + d], [x + s * k - c * r * 0.12, y - c * k - s * r * 0.12, z + d], [x + c * r * L + s * k * 0.3, y + s * r * L - c * k * 0.3, z + d], [x + c * r * L - s * k * 0.3, y + s * r * L + c * k * 0.3, z + d], INK, [x, y, z - 1])); }
  b.ball(x, y, z + 0.01, r * 0.06, BRASS);
}
// 두 짝 여닫이 창틀 (앞은 +z). 바깥 틀 → 짝마다 테·가로살 둘 → 걸쇠·경첩
function casement(b, x, y, z, w, h) {
  b.frame(x, y, z, w, h, 0.05, 0.06, WOOD); const iw = w - 0.1, sw = iw / 2;
  for (const s of [-1, 1]) {
    const cx = x + s * sw / 2; b.frame(cx, y + 0.05, z + 0.012, sw - 0.004, h - 0.1, 0.038, 0.045, WOODL);
    for (const k of [1 / 3, 2 / 3]) b.box(cx, y + 0.05 + (h - 0.1) * k - 0.009, z + 0.01, sw - 0.078, 0.018, 0.028, WOODL);
    b.box(cx, y + 0.088, z + 0.01, 0.018, h - 0.176, 0.026, WOODL);
    for (const k of [0.15, 0.85]) b.box(x + s * (iw / 2 - 0.004), y + h * k - 0.03, z + 0.03, 0.02, 0.06, 0.02, BRASS);
  }
  b.box(x, y + h * 0.44, z + 0.04, 0.022, 0.12, 0.014, BRASS).tube([[x, y + h * 0.49, z + 0.05], [x + 0.055, y + h * 0.49, z + 0.062]], 0.007, BRASS, 6);
}
// 주름 커튼 한 쌍 + 봉 + 묶는 끈. half: 가운데에서 커튼 안쪽까지
function curtains(b, x, y, z, half, h, w, dep) {
  const n = 18;
  for (const s of [-1, 1]) {
    const at = (u, v) => { const t = Math.max(0, 1 - Math.abs(v - 0.42) / 0.5), sq = 1 - 0.42 * t * t, wv = Math.sin(u * Math.PI * 7) * 0.02 * (0.7 + 0.3 * Math.cos(v * 9)); return [x + s * (half + w - (w - 0.0) * u * sq * 1.35), y + h * v, z + dep + wv]; };
    b.as(15, () => { for (let j = 0; j < 9; j++) for (let i = 0; i < n; i++) { const A = at(i / n, j / 9), Bq = at((i + 1) / n, j / 9), C = at((i + 1) / n, (j + 1) / 9), D = at(i / n, (j + 1) / 9); const nn = (u) => { const g = Math.cos(u * Math.PI * 7) * 1.5 * s, l = Math.hypot(g, 1); return [g / l, 0, 1 / l]; }; const p = nn(i / n), q = nn((i + 1) / n); b.tn(A, Bq, C, p, q, q, TEAM); b.tn(A, C, D, p, q, p, TEAM); } });
    b.tube(arc(8, (t) => [x + s * (half + w + 0.012 - t * w * 0.86), y + h * 0.42 - Math.sin(t * Math.PI) * 0.03, z + dep + 0.034]), 0.012, GOLDC, 6); b.ball(x + s * (half + w), y + h * 0.42, z + 0.02, 0.018, BRASS);
  }
  const ry = y + h + 0.035, L = half + w + 0.07;
  b.tube([[x - L, ry, z + dep], [x + L, ry, z + dep]], 0.014, BRASS, 8); for (const s of [-1, 1]) { b.ball(x + s * (L + 0.015), ry, z + dep, 0.03, BRASS); b.tube([[x + s * (L - 0.06), ry, z + dep], [x + s * (L - 0.06), ry, z - 0.02]], 0.009, BRASS, 6); for (let i = 0; i < 6; i++) b.lathe(x + s * (half + 0.0 + i * w / 5), ry - 0.02, z + dep, [[0.017, 0], [0.021, 0.004], [0.021, 0.036], [0.017, 0.04]], BRASS, 10); }
}
// 칸막이 벽: 가운데 gap 만큼 비우고, 문이면 문틀과 열린 문짝, 아치면 둥근 머리와 테
function partition(b, gap, door, arch) {
  const H = INTERIOR.height, w = 2.0, t = 0.14, col = hex('#e6dcc4'), side = (w - gap) / 2, top = door ? 2.25 : 1.75;
  const wallP = (x, len) => {
    const bv = b.bevel; b.bevel = 0; b.as(0, () => b.box(x, 0, 0, len, H - 0.002, t, col)); b.bevel = bv;
    for (const s of [-1, 1]) { b.box(x, 0, s * (t / 2 + 0.006), len, 0.11, 0.022, WOODD).box(x, 0.86, s * (t / 2 + 0.008), len, 0.04, 0.028, WOODD); const n = Math.max(1, Math.round(len / 0.45)); for (let i = 0; i < n; i++) { const pw = len / n - 0.05; if (pw > 0.1) b.frame(x - len / 2 + (i + 0.5) * len / n, 0.17, s * (t / 2 + 0.005), pw, 0.62, 0.035, 0.02, CREAMS); } b.box(x, H - 0.09, s * (t / 2 + 0.01), len, 0.085, 0.03, CREAMS); }
  };
  if (!gap) { wallP(0, w); return; }
  for (const s of [-1, 1]) wallP(s * (gap / 2 + side / 2), side);
  if (door) {
    { const bv = b.bevel; b.bevel = 0; b.as(0, () => b.box(0, top, 0, gap, H - top - 0.002, t, col)); b.bevel = bv; }
    for (const s of [-1, 1]) { b.box(s * (gap / 2 + 0.045), 0, 0, 0.09, top, t + 0.07, WOOD); b.box(s * (gap / 2 - 0.012), 0, 0, 0.025, top, t * 0.5, WOODD); }
    b.box(0, top, 0, gap + 0.24, 0.1, t + 0.09, WOOD).box(0, top + 0.1, 0, gap + 0.3, 0.035, t + 0.13, WOODL);
    // 열린 문짝 (경첩 쪽에서 앞으로)
    const L = gap * 0.92, X = -gap / 2 + 0.05, z0 = t / 2 + 0.03, h = top - 0.06, bx = (z, y, sz, sy, sx, c) => b.box(X, y, z, sx, sy, sz, c);
    bx(z0 + L / 2, 0.02, L, h, 0.036, WOOD); for (const s of [-1, 1]) for (const [y, ph] of [[0.16, 0.75], [1.05, 1.0]]) for (const k of [0.27, 0.73]) { b.box(X + s * 0.02, y, z0 + L * k, 0.012, ph, L * 0.36, WOODL); b.box(X + s * 0.027, y + 0.05, z0 + L * k, 0.01, ph - 0.1, L * 0.36 - 0.1, WOOD); }
    for (const s of [-1, 1]) b.lathe(X + s * 0.05, 0.98, z0 + L * 0.93, [[0, 0], [0.02, 0.005], [0.03, 0.025], [0.02, 0.045], [0, 0.05]], BRASS, 12); for (const y of [0.3, 1.8]) b.box(X, y, z0 - 0.005, 0.05, 0.1, 0.02, BRASS);
  } else if (arch) {
    // 반원 아치: 위 벽을 부채꼴로 채우고 앞뒤에 돌 테
    const r = gap / 2, n = 16, P = (a) => [Math.cos(a) * r, top + Math.sin(a) * r];
    b.as(0, () => { for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const p = P(i / n * Math.PI), q = P((i + 1) / n * Math.PI), z = s * t / 2; b.quad([p[0], p[1], z], [q[0], q[1], z], [q[0], H - 0.002, z], [p[0], H - 0.002, z], col, [0, 0, 0]); if (s > 0) b.quad([p[0], p[1], -t / 2], [q[0], q[1], -t / 2], [q[0], q[1], t / 2], [p[0], p[1], t / 2], CREAMS, [p[0] * 2, top + (p[1] - top) * 2 + 0.01, 0]); } });
    for (const s of [-1, 1]) { b.tube([[r + 0.03, 0, s * t / 2], [r + 0.03, top, s * t / 2], ...arc(16, (k) => [Math.cos(k * Math.PI) * (r + 0.03), top + Math.sin(k * Math.PI) * (r + 0.03), s * t / 2]), [-r - 0.03, 0, s * t / 2]], 0.032, STONEL, 8); b.box(0, top + r - 0.02, s * (t / 2 + 0.02), 0.13, 0.2, 0.06, CREAMS); for (const q of [-1, 1]) b.box(q * (r + 0.04), top - 0.05, s * (t / 2 + 0.01), 0.14, 0.07, 0.08, CREAMS); }
  }
}

// 고정 설치물 (1층)
const FIX = {
  // 방앗간: 팔각 받침 위 맷돌 두 짝, 홈, 돌리는 축과 손잡이, 깔때기, 밀가루 자루
  millstone(b) {
    b.lathe(0, 0, 0, [[0.78, 0], [0.8, 0.05], [0.72, 0.09], [0.7, 0.42], [0.8, 0.46], [0.86, 0.5], [0.86, 0.56], [0, 0.56]], WOODD, 8).lathe(0, 0.2, 0, [[0.705, 0], [0.735, 0.01], [0.735, 0.06], [0.705, 0.07]], IRON, 8);
    b.lathe(0, 0.56, 0, [[0.62, 0], [0.64, 0.02], [0.64, 0.15], [0.6, 0.17], [0, 0.17]], STONED, 24).lathe(0, 0.745, 0, [[0.56, 0], [0.6, 0.015], [0.6, 0.18], [0.56, 0.2], [0.14, 0.2], [0.12, 0.17]], STONEL, 24);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box(Math.cos(a) * 0.36, 0.943, Math.sin(a) * 0.36, 0.36, 0.007, 0.022, STONED, -a); }
    b.lathe(0, 0.735, 0, [[0.61, 0], [0.655, 0.003], [0.61, 0.012]], FLOUR, 24);
    b.lathe(0, 0.92, 0, [[0.05, 0], [0.06, 0.03], [0.06, 1.9], [0.09, 1.95], [0.09, 2.2]], WOOD, 12).tube([[0.0, 1.25, 0], [0.5, 1.2, 0.0], [0.52, 0.94, 0]], 0.022, WOODL, 8);
    b.lathe(0, 1.5, 0, [[0.09, 0], [0.12, 0.02], [0.3, 0.34], [0.32, 0.35], [0.28, 0.35], [0.1, 0.03]], WOODL, 8);
    for (const [x, z, s, i] of [[-0.72, 0.52, 1, 2], [0.74, 0.5, 0.85, 5]]) sack(b, x, 0, z, s, i);
  },
  sawbench(b) {
    for (let i = 0; i < 4; i++) b.box(0, 0.79, -0.36 + i * 0.24, 3.5, 0.06, 0.232, i % 2 ? WOODL : WOOD);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 1.55, 0, sz * 0.38, 0.12, 0.79, 0.12, WOODD);
    for (const sz of [-1, 1]) b.box(0, 0.66, sz * 0.38, 3.0, 0.12, 0.05, WOODD).box(0, 0.16, sz * 0.38, 3.0, 0.07, 0.06, WOODD); for (const sx of [-1, 1]) b.tube([[sx * 1.5, 0.2, 0.38], [sx * 1.05, 0.68, 0.38]], 0.03, WOODD, 6), b.box(sx * 1.55, 0.2, 0, 0.06, 0.08, 0.66, WOODD);
    logd(b, -0.35, 1.03, 0.02, 0.18, 1.9);
    // 둥근 톱날: 이가 있는 원판, 축, 손잡이 바퀴
    const X = 0.62, R = 0.36, cy = 0.95; b.as(16, () => { for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, a1 = (i + 0.55) / 28 * Math.PI * 2, a2 = (i + 1) / 28 * Math.PI * 2, p = (q, r, x) => [x, cy + Math.sin(q) * r, Math.cos(q) * r]; for (const s of [-1, 1]) { const x = X + s * 0.006; b.tri([x, cy, 0], p(a, R, x), p(a2, R, x), IRONL, [X - s, cy, 0]); b.tri(p(a, R, x), p(a1, R + 0.035, x), p(a2, R, x), STEEL, [X - s, cy, 0]); } } });
    b.hcyl(X, cy, 0, 0.07, 0.05, IRON, 0, 14).hcyl(X, cy, 0, 0.025, 0.6, IRON, 0, 10); b.box(X + 0.34, 0.85, 0, 0.1, 0.22, 0.16, IRON);
    wheel(b, X + 0.46, 0.95, 0.0, 0.2, IRON);
    for (let i = 0; i < 5; i++) b.box(1.28, 0.85 + i * 0.045, -0.08 + (i % 2) * 0.03, 0.62, 0.04, 0.42, i % 2 ? WOODL : TABLE, (i % 3 - 1) * 0.04);
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = Math.sqrt(i / 22); b.as(0, () => b.sphere(0.45 + Math.cos(a) * q * 0.5, 0.01, 0.62 + Math.sin(a) * q * 0.22, 0.05 + (1 - q) * 0.09, hex(i % 2 ? '#dcbc83' : '#cda868'), { sub: 1, sy: 0.45, jit: 0.25, seed: i + 1 })); }
    b.box(-1.45, 0.85, 0.3, 0.42, 0.012, 0.07, STEEL, 0.2).box(-1.7, 0.85, 0.36, 0.13, 0.04, 0.05, WOOD, 0.2);
  },
  furnace(b) {
    // 벽돌을 쌓은 용광로: 쇠띠, 아치 화구, 굴뚝 목, 거푸집과 쇳물, 집게
    b.box(0, 0, 0, 2.7, 1.56, 1.9, BRICKD); b.box(0, 0, 0.02, 2.8, 0.12, 1.98, STONED);
    for (let r = 0; r < 9; r++) { const y = 0.14 + r * 0.158; for (let c = 0; c < 9; c++) { const x = -1.25 + c * 0.31 + (r % 2 ? 0.08 : -0.08); if (Math.abs(x) < 0.66 && y < 1.2) continue; if (Math.abs(x) > 1.24) continue; b.box(x, y, 0.955, 0.295, 0.145, 0.05, (r * 5 + c * 3) % 4 ? BRICK : BRICKL); } for (const sx of [-1, 1]) for (let c = 0; c < 6; c++) b.box(sx * 1.355, y, -0.78 + c * 0.31 + (r % 2) * 0.05, 0.05, 0.145, 0.295, (r + c) % 3 ? BRICK : BRICKL); }
    b.box(0, 1.56, 0, 2.84, 0.08, 2.0, STONE).lathe(0, 1.64, -0.1, [[1.05, 0], [0.95, 0.2], [0.62, 0.55], [0.44, 0.7], [0.42, INTERIOR.height - 1.65]], BRICK, 16); for (const y of [2.32, 2.8]) b.lathe(0, y, -0.1, [[0.43, 0], [0.46, 0.01], [0.46, 0.07], [0.43, 0.08]], IRON, 16);
    b.box(0, 0.2, 0.93, 1.14, 0.86, 0.06, SOOT); b.as(8, () => { b.box(0, 0.24, 0.955, 0.94, 0.12, 0.03, FIRE); for (let i = 0; i < 9; i++) b.lathe(-0.4 + i * 0.1, 0.32, 0.97, [[0.03, 0], [0.07, 0.1], [0.045, 0.26], [0, 0.42 + Math.sin(i * 1.7) * 0.14]], i % 3 === 0 ? EMBER : i % 3 === 1 ? FIRE : hex('#ffdf8a'), 7); });
    for (let i = 0; i < 9; i++) { const a = Math.PI * i / 8; b.box(Math.cos(a) * 0.64, 0.68 + Math.sin(a) * 0.44, 0.98, 0.17, 0.17, 0.1, i % 2 ? STONEL : STONE); } for (const sx of [-1, 1]) b.box(sx * 0.64, 0.12, 0.98, 0.18, 0.56, 0.1, STONE);
    for (let i = 0; i < 6; i++) b.box(-0.4 + i * 0.16, 0.18, 1.0, 0.022, 0.2, 0.022, IRON);
    b.box(1.08, 0, 1.02, 0.5, 0.42, 0.34, IRON); b.as(8, () => b.box(1.08, 0.4, 1.02, 0.38, 0.03, 0.22, FIRE)); b.frame(1.08, 0.05, 1.2, 0.44, 0.32, 0.03, 0.02, IRONL);
    for (let i = 0; i < 3; i++) b.tube([[-1.05 + i * 0.1, 0.02, 1.16], [-1.12 + i * 0.1, 1.1, 1.0]], 0.013, i === 1 ? IRONL : IRON, 6);
  },
  anvil(b) {
    // 작업대(바이스·연장) + 통나무 받침 위 모루
    for (let i = 0; i < 3; i++) b.box(-0.62, 0.8, -0.38 + i * 0.36, 1.36, 0.07, 0.35, i % 2 ? WOODL : WOOD); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.leg(-0.62 + sx * 0.58, 0, sz * 0.44, 0.8, 0.055, WOODD);
    b.box(-0.62, 0.28, 0, 1.2, 0.04, 0.94, WOOD).box(-0.62, 0.7, 0.5, 1.2, 0.1, 0.03, WOODD);
    b.box(-1.12, 0.87, 0.42, 0.14, 0.13, 0.12, IRON).box(-1.12, 0.87, 0.56, 0.14, 0.13, 0.06, IRON).tube([[-1.12, 0.93, 0.58], [-1.12, 0.93, 0.7]], 0.014, IRONL, 7).tube([[-1.2, 0.93, 0.69], [-1.04, 0.93, 0.69]], 0.008, IRONL, 6);
    hammer(b, -0.5, 0.885, 0.3, 0.5); hammer(b, -0.25, 0.885, 0.1, -0.35); b.lathe(-0.95, 0.87, -0.25, [[0.09, 0], [0.1, 0.02], [0.1, 0.16], [0.09, 0.17], [0.085, 0.02]], WOODD, 14); for (let i = 0; i < 4; i++) b.tube([[-0.95 + (i % 2) * 0.05 - 0.02, 0.9, -0.25 + (i > 1 ? 0.04 : -0.03)], [-1.0 + i * 0.04, 1.24 + (i % 2) * 0.05, -0.3 + i * 0.03]], 0.008, i % 2 ? IRONL : WOOD, 5);
    for (let i = 0; i < 3; i++) gear(b, -0.45 + i * 0.17, 0.875, -0.3 + (i % 2) * 0.05, 0.075 - i * 0.012);
    b.lathe(0.62, 0, 0, [[0.29, 0], [0.31, 0.04], [0.28, 0.3], [0.29, 0.56], [0, 0.565]], BARK, 14); for (const y of [0.1, 0.44]) b.lathe(0.62, y, 0, [[0.285, 0], [0.302, 0.006], [0.302, 0.04], [0.285, 0.046]], IRON, 14);
    b.box(0.62, 0.565, 0, 0.44, 0.07, 0.3, IRON).box(0.62, 0.635, 0, 0.28, 0.1, 0.18, IRON).box(0.62, 0.735, 0, 0.5, 0.13, 0.24, IRONL).box(0.62, 0.865, 0, 0.5, 0.012, 0.23, STEEL);
    b.tube([[0.86, 0.82, 0], [1.0, 0.825, 0], [1.14, 0.845, 0]], (t) => 0.062 * (1 - t) + 0.006, IRONL, 12); hammer(b, 0.6, 0.885, 0.02, 0.9);
    b.lathe(1.12, 0, 0.42, [[0.15, 0], [0.18, 0.1], [0.185, 0.2], [0.17, 0.34], [0.16, 0.345], [0.155, 0.27], [0, 0.27]], WOOD, 14).as(18, () => b.lathe(1.12, 0.275, 0.42, [[0.155, 0], [0, 0.001]], hex('#4d7689'), 14)); for (const y of [0.07, 0.26]) b.lathe(1.12, y, 0.42, [[0.172, 0], [0.188, 0.004], [0.188, 0.028], [0.176, 0.032]], IRON, 14);
  },
  counter(b, q) {
    const w = (q && q.w) || 6.4, n = Math.max(2, Math.round(w / 0.62));
    b.box(0, 0.08, -0.02, w - 0.06, 0.86, 0.8, WOOD).box(0, 0, -0.02, w - 0.12, 0.08, 0.72, WOODX).box(0, 0.94, 0, w, 0.03, 0.9, WOODD).box(0, 0.965, 0, w + 0.06, 0.045, 0.96, WOODL);
    for (let i = 0; i < n; i++) b.panel(-w / 2 + 0.03 + (i + 0.5) * (w - 0.06) / n, 0.14, 0.39, (w - 0.06) / n - 0.05, 0.74, WOODL, WOOD, 0.04); for (let i = 0; i <= n; i++) b.lathe(-w / 2 + 0.03 + i * (w - 0.06) / n, 0.09, 0.395, [[0.018, 0], [0.026, 0.04], [0.014, 0.08], [0.02, 0.42], [0.014, 0.76], [0.026, 0.8], [0.018, 0.84]], WOODD, 8);
    b.tube([[-w / 2 + 0.05, 0.18, 0.5], [w / 2 - 0.05, 0.18, 0.5]], 0.018, BRASS, 8); for (const sx of [-1, 1]) b.tube([[sx * (w / 2 - 0.2), 0.18, 0.5], [sx * (w / 2 - 0.2), 0.18, 0.4]], 0.012, BRASS, 6);
    const y = 1.01; scales(b, -w / 2 + 0.42, y, 0.05); till(b, 0.0, y, -0.12);
    const bx = w / 2 - 0.42; b.lathe(bx, y, 0.08, [[0.13, 0], [0.18, 0.05], [0.2, 0.1], [0.19, 0.115], [0.17, 0.06], [0, 0.05]], WICKER, 18); for (let i = 0; i < 6; i++) { const a = i * 1.2; b.as(0, () => { b.sphere(bx + Math.cos(a) * (i ? 0.09 : 0), y + 0.11 + (i ? 0 : 0.05), 0.08 + Math.sin(a) * (i ? 0.09 : 0), 0.07, hex(i % 2 ? '#d99b52' : '#c98641'), { sy: 0.68, sub: 2 }); }); }
  },
  shopshelf(b, q) {
    const w = (q && q.w) || 6, n = Math.max(3, Math.floor(w / 0.34));
    b.box(0, 0.05, -0.17, w, 2.42, 0.04, WOODD).box(0, 0, 0, w, 0.09, 0.42, WOODX).box(0, 2.44, 0.0, w + 0.06, 0.05, 0.46, WOODD).box(0, 2.485, 0.0, w + 0.12, 0.035, 0.52, WOOD);
    const m = Math.max(2, Math.round(w / 1.3)); for (let i = 0; i <= m; i++) b.box(-w / 2 + 0.025 + i * (w - 0.05) / m, 0.09, 0.0, 0.045, 2.35, 0.4, WOOD);
    [0.09, 0.62, 1.2, 1.78].forEach((y, r) => {
      if (r) b.box(0, y - 0.035, 0.0, w - 0.02, 0.035, 0.41, WOODL).box(0, y - 0.06, 0.2, w - 0.02, 0.05, 0.018, WOOD);
      for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + i * (w - 0.4) / Math.max(1, n - 1); goods(b, x, y, 0.03, (i * 3 + r * 2 + (i >> 2)) % 7, 0.13 + rnd() * 0.02); }
    });
  },
  bar(b, q) {
    const w = (q && q.w) || 7.4, n = Math.max(2, Math.round(w / 0.75));
    b.box(0, 0.07, -0.03, w - 0.08, 0.92, 0.84, WOODD).box(0, 0, -0.03, w - 0.16, 0.07, 0.74, WOODX).box(0, 0.985, 0, w, 0.035, 0.98, WOOD).box(0, 1.015, 0, w + 0.06, 0.05, 1.04, WOODL);
    b.tube([[-w / 2 - 0.02, 1.04, 0.52], [w / 2 + 0.02, 1.04, 0.52]], 0.035, WOOD, 10);
    for (let i = 0; i < n; i++) b.panel(-w / 2 + 0.04 + (i + 0.5) * (w - 0.08) / n, 0.16, 0.4, (w - 0.08) / n - 0.07, 0.76, WOOD, WOODD, 0.045);
    b.tube([[-w / 2 + 0.05, 0.17, 0.6], [w / 2 - 0.05, 0.17, 0.6]], 0.022, BRASS, 8); for (let i = 0; i <= Math.ceil(w / 1.6); i++) { const x = -w / 2 + 0.12 + i * (w - 0.24) / Math.ceil(w / 1.6); b.tube([[x, 0.17, 0.6], [x, 0.17, 0.41]], 0.014, BRASS, 6), b.ball(x, 0.17, 0.6, 0.032, BRASS); }
    b.box(0, 1.065, -0.28, 0.72, 0.05, 0.2, BRASS); for (const x of [-0.24, 0, 0.24]) { b.lathe(x, 1.115, -0.28, [[0.04, 0], [0.045, 0.02], [0.026, 0.05], [0.03, 0.26], [0.05, 0.29], [0.02, 0.33]], BRASS, 12); b.lathe(x, 1.44, -0.28, [[0.012, 0], [0.026, 0.05], [0.03, 0.14], [0.016, 0.2], [0, 0.21]], x ? WOODX : TEAM, 10); b.tube([[x, 1.33, -0.25], [x, 1.34, -0.14], [x, 1.27, -0.11]], 0.011, BRASS, 6); }
    const k = Math.max(2, Math.floor(w / 1.3)); for (let i = 0; i < k; i++) mug(b, -w / 2 + 0.35 + i * 0.23, 1.065, 0.12 + (i % 2) * 0.12, i % 3 !== 2);
    b.cushion(w / 2 - 0.55, 1.065, 0.15, 0.34, 0.025, 0.2, CREAM, { e: 0.25, rot: 0.3 });
  },
  backbar(b, q) {
    const w = (q && q.w) || 7, nb = Math.max(1, Math.floor(w / 1.1));
    b.box(0, 0.05, -0.33, w, 2.5, 0.05, WOODD).box(0, 2.55, -0.18, w + 0.06, 0.07, 0.42, WOOD).box(0, 0.1, 0.0, w, 0.06, 0.66, WOODX);
    for (let i = 0; i < nb; i++) cask(b, nb === 1 ? 0 : -w / 2 + 0.55 + i * (w - 1.1) / (nb - 1), 0.56, 0.02, 0.36, 0.62);
    for (const [r, y] of [[0, 1.28], [1, 1.86]]) {
      b.box(0, y, -0.15, w - 0.02, 0.04, 0.34, WOODL); for (const sx of [-1, 1]) b.box(sx * (w / 2 - 0.04), y - 0.14, -0.2, 0.05, 0.14, 0.2, WOOD); b.tube([[-w / 2 + 0.03, y + 0.1, 0.005], [w / 2 - 0.03, y + 0.1, 0.005]], 0.006, BRASS, 6);
      const n = Math.floor(w / 0.17); for (let i = 0; i < n; i++) bottle(b, -w / 2 + 0.12 + i * (w - 0.24) / Math.max(1, n - 1), y + 0.04, -0.17 + (i % 2) * 0.07, 0.8 + ((i * 7 + r * 3) % 5) * 0.08, (i * 3 + r) % 5);
    }
  },
  // 창고: 못 박은 궤짝, 끈으로 묶은 자루, 통, 밧줄
  crates(b, q) {
    const w = (q && q.w) || 5.6, n = Math.max(2, Math.floor(w / 0.95));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.48 + i * (w - 0.96) / Math.max(1, n - 1), s = 0.72 + (i % 3) * 0.05, rot = (i % 3 - 1) * 0.06;
      crate(b, x, 0, -0.2, s, rot); if (i % 3 === 0) crate(b, x + 0.05, s, -0.22, 0.54, 0.2); else if (i % 3 === 1) { sack(b, x - 0.12, s, -0.15, 0.8, i + 2); sack(b, x + 0.2, s, -0.3, 0.7, i + 5); } else { b.lathe(x, s, -0.2, Array.from({ length: 13 }, (_, k) => [0.2 + (k % 2 ? 0.035 : 0), k * 0.02]), ROPE, 16); }
    }
    b.barrel(w / 2 - 0.34, 0, 0.3, 0.78); sack(b, -w / 2 + 0.3, 0, 0.36, 1, 9);
  },
  // 병영: 무기 걸이 (창·칼·도끼·문장 방패·투구)
  rack(b, q) {
    const w = (q && q.w) || 3.2, n = Math.max(3, Math.floor(w / 0.4));
    b.box(0, 0, 0, w, 0.1, 0.56, WOODD).box(0, 0.1, -0.02, w - 0.08, 0.05, 0.46, WOOD); for (const y of [0.62, 1.42]) b.box(0, y, -0.2, w, 0.09, 0.09, WOOD).box(0, y + 0.09, -0.19, w, 0.018, 0.1, WOODL);
    for (const sx of [-1, 1]) { b.box(sx * (w / 2 - 0.05), 0.1, -0.2, 0.1, 1.72, 0.1, WOODD); b.lathe(sx * (w / 2 - 0.05), 1.82, -0.2, [[0.05, 0], [0.06, 0.03], [0.03, 0.06], [0, 0.13]], BRASS, 10); b.tube([[sx * (w / 2 - 0.05), 0.12, 0.2], [sx * (w / 2 - 0.05), 0.8, -0.17]], 0.028, WOODD, 6); }
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.28 + i * (w - 0.56) / Math.max(1, n - 1), z = -0.1;
      if (i % 4 === 2) shield(b, x, 0.8, -0.05, 0.27); else if (i % 4 === 1) sword(b, x, 0.17, z); else { b.lathe(x, 0.15, z, [[0.014, 0], [0.018, 0.02], [0.018, 1.75], [0.014, 1.77]], WOODL, 8); if (i % 4 === 0) { b.lathe(x, 1.86, z, [[0.022, 0], [0.026, 0.05], [0.016, 0.07]], BRASS, 8); b.as(16, () => { const y = 1.93; for (const s of [-1, 1]) { b.tri([x - 0.045, y + 0.08, z], [x, y, z + s * 0.012], [x, y + 0.27, z], STEEL, [x, y + 0.1, z - s]); b.tri([x + 0.045, y + 0.08, z], [x, y, z + s * 0.012], [x, y + 0.27, z], STEEL, [x, y + 0.1, z - s]); } }); b.as(15, () => b.box(x + 0.0, 1.8, z + 0.02, 0.1, 0.09, 0.012, TEAM)); } else { b.box(x + 0.02, 1.72, z, 0.1, 0.1, 0.035, IRON).tube(arc(8, (t) => [x + 0.09 + Math.sin(t * Math.PI) * 0.07, 1.64 + t * 0.27, z]), 0.014, STEEL, 6).box(x + 0.09, 1.67, z, 0.06, 0.2, 0.018, STEEL); } }
    }
    for (const sx of w > 2 ? [-1, 1] : [0]) helmet(b, sx * w * 0.22, 0.15, 0.1);
  },
  throne(b) {
    // 돌 단 네 층과 융단, 금 기둥, 부채꼴 햇살 등받이, 누빈 붉은(나라 색) 천, 사자 발, 왕관
    const steps = [[2.4, 1.0], [2.14, 0.82], [1.88, 0.64], [1.62, 0.48]];
    steps.forEach(([w, f], i) => { b.box(0, i * 0.15, (f - 0.6) / 2, w, 0.148, f + 0.6, i % 2 ? STONEL : MARBLE); b.box(0, i * 0.15 + 0.118, f - 0.004, w - 0.03, 0.02, 0.02, GOLD); });
    // 계단을 덮는 융단 (앞면·윗면), 금 테두리와 누름대
    steps.forEach(([, f], i) => { const back = i < 3 ? steps[i + 1][1] : 0.3, y = i * 0.15; b.box(0, y + 0.004, f + 0.007, 0.84, 0.15, 0.014, TEAM); b.box(0, y + 0.148, (f + back) / 2 + 0.007, 0.84, 0.012, f - back + 0.014, TEAM); for (const s of [-1, 1]) { b.box(s * 0.385, y + 0.006, f + 0.016, 0.035, 0.146, 0.008, GOLDC); b.box(s * 0.385, y + 0.159, (f + back) / 2 + 0.007, 0.035, 0.005, f - back + 0.006, GOLDC); } if (i) b.tube([[-0.45, y + 0.012, steps[i][1] + 0.022], [0.45, y + 0.012, steps[i][1] + 0.022]], 0.009, BRASS, 6); });
    const Y = 0.6;
    for (const sx of [-1, 1]) {
      // 앞다리(사자 발) → 팔걸이 받침 → 말린 팔걸이
      b.ball(sx * 0.46, Y + 0.05, 0.36, 0.068, GOLD, 0.75); for (const k of [-1, 0, 1]) b.ball(sx * 0.46 + k * 0.034, Y + 0.035, 0.415, 0.024, GOLDL);
      b.lathe(sx * 0.46, Y + 0.08, 0.34, [[0.04, 0], [0.062, 0.08], [0.04, 0.16], [0.052, 0.2], [0.06, 0.34], [0.034, 0.42], [0.046, 0.5], [0.032, 0.62], [0.05, 0.74], [0.056, 0.78]], GOLD, 14);
      b.lathe(sx * 0.46, Y, -0.3, [[0.055, 0], [0.065, 0.04], [0.045, 0.1], [0.05, 0.5]], GOLD, 12);
      b.tube(arc(12, (t) => [sx * 0.47, Y + 0.93 + Math.sin(t * Math.PI) * 0.05, -0.3 + t * 0.7]), 0.05, GOLD, 10); b.cushion(sx * 0.47, Y + 0.94, 0.03, 0.12, 0.1, 0.5, TEAM, { e: 0.35, nu: 16, nv: 6 });
      b.lathe(sx * 0.47, Y + 0.93, 0.4, [[0.085, -0.02], [0.09, 0.0], [0.07, 0.016], [0.045, 0.01], [0.04, 0.026], [0, 0.034]], GOLDL, 18, 'z');
      b.tube(arc(16, (t) => { const a = t * Math.PI * 3.2, r = 0.075 * (1 - t * 0.75); return [sx * 0.47 + Math.cos(a) * r, Y + 0.93 + Math.sin(a) * r, 0.43]; }), 0.007, GOLDD, 5);
      b.box(sx * 0.46, Y + 0.5, 0.02, 0.03, 0.38, 0.56, GOLDD); for (let i = 0; i < 4; i++) b.lathe(sx * 0.48, Y + 0.52, -0.17 + i * 0.13, [[0.016, 0], [0.024, 0.08], [0.012, 0.16], [0.024, 0.26], [0.016, 0.35]], GOLDL, 8);
    }
    b.box(0, Y + 0.28, 0.03, 0.86, 0.19, 0.68, GOLD).box(0, Y + 0.32, 0.385, 0.78, 0.1, 0.02, GOLDD); for (let i = 0; i < 7; i++) b.ball(-0.3 + i * 0.1, Y + 0.37, 0.4, 0.02, i % 2 ? GEM : GOLDL); for (let i = 0; i < 9; i++) b.lathe(-0.36 + i * 0.09, Y + 0.17, 0.375, [[0.002, 0], [0.014, 0.03], [0.008, 0.07], [0.016, 0.11]], GOLDL, 7);
    b.cushion(0, Y + 0.45, 0.05, 0.84, 0.17, 0.68, TEAM, { e: 0.22, nu: 28, nv: 10 }); for (const sx of [-1, 1]) b.tube([[sx * 0.4, Y + 0.52, 0.38], [sx * 0.41, Y + 0.44, 0.4], [sx * 0.41, Y + 0.3, 0.41]], (t) => 0.01 + t * 0.012, GOLDC, 6);
    // 등받이: 기둥 둘, 둥근 머리, 누빈 천
    const zb = -0.4, top = Y + 1.72;
    b.box(0, Y + 0.45, zb - 0.045, 0.86, 1.28, 0.05, GOLDD);
    b.as(16, () => { const n = 18; for (let i = 0; i < n; i++) { const a = i / n * Math.PI, a1 = (i + 1) / n * Math.PI, p = [Math.cos(a) * 0.43, top + Math.sin(a) * 0.36], q = [Math.cos(a1) * 0.43, top + Math.sin(a1) * 0.36]; b.tri([0, top, zb - 0.02], [p[0], p[1], zb - 0.02], [q[0], q[1], zb - 0.02], GOLDD, [0, top, zb - 1]); b.tri([0, top, zb - 0.07], [p[0], p[1], zb - 0.07], [q[0], q[1], zb - 0.07], GOLDD, [0, top, zb + 1]); } });
    b.cushion(0, Y + 0.56, zb + 0.015, 0.7, 1.16, 0.13, TEAM, { e: 0.16, nu: 28, nv: 12 });
    for (let r = 0; r < 6; r++) for (let c = 0; c < (r % 2 ? 3 : 4); c++) b.ball((c - (r % 2 ? 1 : 1.5)) * 0.165, Y + 0.7 + r * 0.175, zb + 0.079, 0.017, GOLDL);
    for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + i / 10 * 0.88), r0 = 0.12, r1 = 0.33; b.tube([[Math.cos(a) * r0, top + 0.02 + Math.sin(a) * r0 * 0.84, zb - 0.005], [Math.cos(a) * r1, top + 0.02 + Math.sin(a) * r1 * 0.84, zb - 0.005]], (t) => 0.01 + t * 0.014, i % 2 ? GOLDL : GOLD, 6); }   // 햇살
    b.lathe(0, top + 0.02, zb - 0.01, [[0.115, 0], [0.12, 0.02], [0.09, 0.03], [0.08, 0.02]], GOLDL, 20, 'z'); b.as(18, () => b.ball(0, top + 0.02, zb + 0.005, 0.078, TEAM, 1));
    b.tube([[0.43, Y + 0.45, zb], [0.43, top, zb], ...arc(18, (t) => [Math.cos(t * Math.PI) * 0.43, top + Math.sin(t * Math.PI) * 0.36, zb]), [-0.43, Y + 0.45, zb]], 0.042, GOLD, 10);
    for (const sx of [-1, 1]) { b.lathe(sx * 0.52, Y, zb, [[0.05, 0], [0.06, 0.04], [0.036, 0.1], [0.04, 0.8], [0.052, 0.86], [0.034, 0.92], [0.034, 1.62], [0.056, 1.68], [0.034, 1.74], [0.05, 1.8]], GOLD, 14); b.lathe(sx * 0.52, Y + 1.8, zb, [[0.03, 0], [0.062, 0.05], [0.066, 0.09], [0.04, 0.15], [0.012, 0.2], [0, 0.27]], GOLDL, 14); b.tube(arc(10, (t) => [sx * (0.5 - t * 0.2), Y + 1.86 + Math.sin(t * 2.6) * 0.16, zb + 0.02]), (t) => 0.024 - t * 0.012, GOLDL, 7); }
    // 왕관
    const cy = top + 0.39; b.lathe(0, cy, zb, [[0.13, 0], [0.145, 0.01], [0.145, 0.06], [0.13, 0.07], [0.12, 0.06], [0.12, 0.01]], GOLDL, 20); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 0.137, z = zb + Math.sin(a) * 0.137; b.lathe(x, cy + 0.06, z, [[0.026, 0], [0.022, 0.05], [0.002, 0.1 + (i % 2 ? 0 : 0.035)]], GOLDL, 6); b.ball(x, cy + 0.17 + (i % 2 ? 0 : 0.035), z, 0.015, GEM); b.ball(Math.cos(a) * 0.147, cy + 0.035, zb + Math.sin(a) * 0.147, 0.013, i % 2 ? GEM : GEMB); }
    b.as(15, () => b.ball(0, cy + 0.095, zb, 0.105, TEAMD, 0.75));
  },
};
// ---------- 설치물의 작은 물건들 ----------
function sack(b, x, y, z, s, seed) { b.as(15, () => b.sphere(x, y + 0.23 * s, z, 0.24 * s, SACK, { sy: 0.98, sub: 2, jit: 0.035, seed })); b.lathe(x, y + 0.42 * s, z, [[0.1 * s, 0], [0.045 * s, 0.05 * s], [0.05 * s, 0.07 * s], [0.1 * s, 0.13 * s], [0.06 * s, 0.13 * s], [0.02 * s, 0.08 * s]], SACK, 10).lathe(x, y + 0.46 * s, z, [[0.045 * s, 0], [0.06 * s, 0.008], [0.06 * s, 0.022], [0.045 * s, 0.03]], ROPE, 10); }
function crate(b, x, y, z, s, rot) {
  const cs = Math.cos(rot), sn = Math.sin(rot), P = (dx, dz) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs], h = s, t = 0.035;
  b.box(x, y + 0.01, z, s - 0.06, h - 0.02, s - 0.06, WOODD, rot);
  for (let f = 0; f < 4; f++) { const r = rot + f * Math.PI / 2, c2 = Math.cos(r), s2 = Math.sin(r), at = (dx, d) => [x + dx * c2 + d * s2, z - dx * s2 + d * c2]; for (let i = 0; i < 4; i++) { const p = at(0, s / 2 - 0.022); b.box(p[0], y + 0.03 + i * (h - 0.06) / 4, p[1], s - 0.08, (h - 0.06) / 4 - 0.012, 0.02, i % 2 ? WOODL : WOOD, r); } for (const k of [-1, 1]) { const p = at(k * (s / 2 - 0.05), s / 2 - 0.008); b.box(p[0], y, p[1], 0.09, h, 0.024, WOOD, r); for (const q of [0.08, 0.92]) { const o = at(k * (s / 2 - 0.05), s / 2 + 0.005); b.ball(o[0], y + h * q, o[1], 0.009, IRONL); } } }
  for (let i = 0; i < 4; i++) { const p = P(0, -s / 2 + (i + 0.5) * s / 4); b.box(p[0], y + h - 0.012, p[1], s, 0.024, s / 4 - 0.012, i % 2 ? WOODL : WOOD, rot); } void t;
}
function logd(b, x, y, z, r, len) { b.hcyl(x, y, z, r, len, BARK, 0, 14); for (const s of [-1, 1]) for (const [k, c] of [[0.94, WOODL], [0.62, TABLE], [0.32, WOODL]]) b.hcyl(x + s * (len / 2 + 0.002 + (1 - k) * 0.006), y, z, r * k, 0.004, c, 0, 14); for (let i = 0; i < 3; i++) b.hcyl(x - len * 0.3 + i * len * 0.3, y + r * 0.8, z + (i - 1) * 0.05, 0.03, 0.06, BARK, 0.4 * i, 7); }
function wheel(b, x, y, z, r, col) { b.tube(arc(20, (t) => [x, y + Math.sin(t * Math.PI * 2) * r, z + Math.cos(t * Math.PI * 2) * r]), 0.014, col, 7); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.tube([[x, y, z], [x, y + Math.sin(a) * r, z + Math.cos(a) * r]], 0.008, col, 5); } b.hcyl(x, y, z, 0.03, 0.05, IRONL, 0, 10); b.tube([[x, y + r, z], [x + 0.1, y + r, z]], 0.014, WOOD, 7); }
function gear(b, x, y, z, r) { b.lathe(x, y, z, [[r * 0.3, 0], [r * 0.85, 0], [r * 0.85, 0.022], [r * 0.3, 0.022], [r * 0.3, 0]], BRASS, 16); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.box(x + Math.cos(a) * r * 0.92, y, z + Math.sin(a) * r * 0.92, r * 0.2, 0.022, r * 0.22, BRASS, -a); } }
function hammer(b, x, y, z, rot) { const c = Math.cos(rot), s = Math.sin(rot); b.tube([[x, y + 0.01, z], [x + c * 0.27, y + 0.01, z - s * 0.27]], (t) => 0.011 + t * 0.003, WOODL, 7); b.box(x, y - 0.015, z, 0.055, 0.05, 0.13, IRONL, rot); }
function scales(b, x, y, z) { b.lathe(x, y, z, [[0.1, 0], [0.11, 0.015], [0.05, 0.03], [0.016, 0.05], [0.012, 0.3], [0.02, 0.32], [0, 0.35]], BRASS, 14).tube([[x - 0.17, y + 0.3, z], [x, y + 0.315, z], [x + 0.17, y + 0.28, z]], 0.007, BRASS, 6); for (const s of [-1, 1]) { const px = x + s * 0.17, py = y + (s < 0 ? 0.3 : 0.28); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; b.tube([[px, py, z], [px + Math.cos(a) * 0.065, py - 0.17, z + Math.sin(a) * 0.065]], 0.002, BRASS, 4); } b.lathe(px, py - 0.185, z, [[0, 0.002], [0.05, 0.004], [0.075, 0.018], [0.07, 0.019], [0, 0.007]], BRASS, 14); } for (let i = 0; i < 3; i++) b.lathe(x - 0.17 + i * 0.03 - 0.03, y + 0.122, z, [[0.012, 0], [0.012, 0.03], [0.005, 0.036], [0.008, 0.046], [0, 0.048]], IRONL, 8); }
function till(b, x, y, z) { b.box(x, y, z, 0.4, 0.13, 0.34, WOODD).box(x, y + 0.13, z - 0.06, 0.36, 0.17, 0.2, BRASS); b.panel(x, y + 0.015, z + 0.17, 0.34, 0.1, WOOD, WOODL); b.ball(x, y + 0.065, z + 0.195, 0.012, BRASS); for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) b.lathe(x - 0.125 + c * 0.05, y + 0.14 + r * 0.035, z + 0.1 - r * 0.028, [[0.013, 0], [0.014, 0.016], [0, 0.018]], IVORY, 8); b.box(x, y + 0.3, z - 0.06, 0.26, 0.09, 0.06, WOODX).box(x, y + 0.315, z - 0.028, 0.2, 0.055, 0.008, IVORY); }
function mug(b, x, y, z, full) { b.lathe(x, y, z, [[0.05, 0], [0.054, 0.012], [0.05, 0.02], [0.053, 0.13], [0.056, 0.14], [0.048, 0.14], [0.045, 0.03]], full ? AMBER : WOODL, 14); for (const q of [0.03, 0.1]) b.lathe(x, y + q, z, [[0.051, 0], [0.057, 0.003], [0.057, 0.013], [0.052, 0.016]], full ? BRASS : IRON, 14); b.tube(arc(8, (t) => [x + 0.052 + Math.sin(t * Math.PI) * 0.035, y + 0.03 + t * 0.08, z]), 0.008, full ? AMBER : WOODD, 6); if (full) b.as(0, () => { for (let i = 0; i < 6; i++) { const a = i * 1.05; b.ball(x + Math.cos(a) * (i ? 0.025 : 0), y + 0.14 + (i ? 0 : 0.012), z + Math.sin(a) * (i ? 0.025 : 0), 0.024, hex('#fbf5e4'), 0.8); } }); }
const BOTTLE = ['#3d6b3a', '#6b2a22', '#c9a046', '#2f4a6e', '#7b8f95'].map((h) => gloss(h));
function bottle(b, x, y, z, k, i) { const s = 0.2 * k, r = 0.038 + (i % 3) * 0.005; b.lathe(x, y, z, i === 2 ? [[r * 0.8, 0], [r * 1.25, s * 0.25], [r * 1.2, s * 0.5], [r * 0.4, s * 0.8], [r * 0.35, s * 1.2], [r * 0.45, s * 1.22]] : [[r, 0], [r, s * 0.78], [r * 0.45, s * 1.02], [r * 0.36, s * 1.32], [r * 0.48, s * 1.34], [r * 0.48, s * 1.4]], BOTTLE[i], 12); b.lathe(x, y + s * (i === 2 ? 1.22 : 1.4), z, [[r * 0.34, 0], [r * 0.36, 0.018], [0, 0.02]], WICKER, 8); b.as(0, () => b.lathe(x, y + s * 0.2, z, [[r * (i === 2 ? 1.26 : 1.02), 0], [r * (i === 2 ? 1.28 : 1.02), s * 0.36]], PAPER, 12)); }
function cask(b, x, y, z, r, len) { b.lathe(x, y, z - len / 2, [[0, 0.02], [r * 0.86, 0.02], [r * 0.88, 0], [r * 0.96, len * 0.2], [r, len * 0.5], [r * 0.96, len * 0.8], [r * 0.88, len], [r * 0.84, len - 0.02], [0, len - 0.02]], WOOD, 20, 'z'); for (const k of [0.1, 0.28, 0.72, 0.9]) { const q = r * (0.9 + Math.sin(k * Math.PI) * 0.105); b.lathe(x, y, z - len / 2 + len * k - 0.018, [[q - 0.01, 0], [q + 0.006, 0.002], [q + 0.006, 0.034], [q - 0.01, 0.036]], IRON, 20, 'z'); } for (let i = 0; i < 5; i++) b.box(x - r * 0.6 + i * r * 0.3, y - r * 0.55, z + len / 2 - 0.018, 0.006, r * 1.1, 0.005, WOODX); b.lathe(x, y - r * 0.45, z + len / 2 - 0.02, [[0.026, 0], [0.022, 0.03], [0.014, 0.035], [0.014, 0.08], [0.02, 0.085], [0, 0.09]], BRASS, 10, 'z'); b.box(x, y - r * 0.45, z + len / 2 + 0.035, 0.012, 0.05, 0.012, BRASS); for (const s of [-1, 1]) b.box(x + s * r * 0.7, y - r - 0.05, z, 0.12, 0.2, len * 0.8, WOODD); }
function shield(b, x, y, z, r) { b.lathe(x, y, z, [[r, 0], [r * 1.02, 0.012], [r * 0.97, 0.03], [r * 0.9, 0.022]], BRASS, 24, 'z'); b.as(18, () => { const n = 24; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, q = Math.floor((i + 0.5) / (n / 4)) % 2; b.tn([x, y, z + 0.055], [x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, z + 0.02], [x + Math.cos(a1) * r * 0.92, y + Math.sin(a1) * r * 0.92, z + 0.02], [0, 0, 1], [Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.95], [Math.cos(a1) * 0.25, Math.sin(a1) * 0.25, 0.95], q ? CREAM : TEAM); } }); b.lathe(x, y, z + 0.045, [[0.06, 0], [0.062, 0.012], [0.04, 0.035], [0, 0.046]], BRASS, 16, 'z'); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; b.ball(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95, z + 0.028, 0.012, IRONL); } }
function sword(b, x, y, z) { b.as(16, () => { for (const s of [-1, 1]) { b.quad([x - 0.03, y + 0.1, z], [x, y + 0.1, z + s * 0.009], [x, y + 0.92, z + s * 0.007], [x - 0.024, y + 0.92, z], STEEL, [x, y + 0.5, z - s]); b.quad([x + 0.03, y + 0.1, z], [x, y + 0.1, z + s * 0.009], [x, y + 0.92, z + s * 0.007], [x + 0.024, y + 0.92, z], IRONL, [x, y + 0.5, z - s]); b.tri([x - 0.03, y + 0.1, z], [x + 0.03, y + 0.1, z], [x, y, z], STEEL, [x, y + 0.1, z - s]); } }); b.box(x, y + 0.92, z, 0.2, 0.03, 0.035, BRASS); for (const s of [-1, 1]) b.ball(x + s * 0.1, y + 0.935, z, 0.02, BRASS); b.lathe(x, y + 0.95, z, [[0.015, 0], [0.018, 0.04], [0.015, 0.15]], LEATHER, 8).ball(x, y + 1.125, z, 0.028, BRASS); }
function helmet(b, x, y, z) { b.lathe(x, y, z, [[0.13, 0], [0.135, 0.02], [0.125, 0.1], [0.095, 0.18], [0.04, 0.225], [0, 0.23]], STEEL, 18).lathe(x, y + 0.005, z, [[0.13, 0], [0.142, 0.004], [0.142, 0.024], [0.132, 0.028]], BRASS, 18); b.box(x, y + 0.02, z + 0.13, 0.022, 0.1, 0.016, BRASS); b.as(15, () => b.tube(arc(10, (t) => [x, y + 0.2 + Math.sin(t * Math.PI) * 0.08, z + 0.1 - t * 0.24]), (t) => 0.012 + Math.sin(t * Math.PI) * 0.02, TEAM, 7)); }
const GOODS = ['#a33a2e', '#2f5d9e', '#3f7a46', '#c08a3e', '#6b4a78'].map((h) => gloss(h));
// 가게 물건: 0 단지, 1 병, 2 상자, 3 접은 천, 4 깡통, 5 항아리, 6 바구니
function goods(b, x, y, z, k, r) {
  const c = GOODS[Math.floor(rnd() * GOODS.length)];
  if (k === 0) b.lathe(x, y, z, [[r * 0.6, 0], [r * 0.95, 0.05], [r, 0.13], [r * 0.7, 0.2], [r * 0.6, 0.22], [r * 0.72, 0.235]], c, 14).lathe(x, y + 0.235, z, [[r * 0.74, 0], [r * 0.74, 0.015], [0.02, 0.035], [0.022, 0.055], [0, 0.06]], CREAMC, 14);
  else if (k === 1) { bottle(b, x - 0.05, y, z, 1.1, Math.floor(rnd() * 5)); bottle(b, x + 0.055, y, z + 0.05, 0.9, Math.floor(rnd() * 5)); }
  else if (k === 2) { b.box(x, y, z, r * 1.8, 0.2, 0.22, WOODL).box(x, y + 0.2, z, r * 1.9, 0.03, 0.24, WOOD); b.as(0, () => b.box(x, y + 0.05, z + 0.112, r * 1.1, 0.1, 0.006, PAPER)); }
  else if (k === 3) [0, 1, 2, 3].forEach((i) => b.cushion(x, y + i * 0.055, z, r * 1.9, 0.06, 0.26, [TEAM, CREAM, GOLDC, TEAMD][i], { e: 0.2, nu: 14, nv: 5 }));
  else if (k === 4) for (const [dx, dz, dy] of [[-0.055, 0, 0], [0.06, 0.03, 0], [0, 0.01, 0.14]]) { b.lathe(x + dx, y + dy, z + dz, [[0.05, 0], [0.053, 0.005], [0.05, 0.012], [0.05, 0.128], [0.053, 0.133], [0, 0.136]], IRONL, 12); b.as(18, () => b.lathe(x + dx, y + dy + 0.02, z + dz, [[0.0515, 0], [0.0515, 0.095]], c, 12)); }
  else if (k === 5) b.lathe(x, y, z, [[r * 0.5, 0], [r * 0.9, 0.1], [r * 0.92, 0.18], [r * 0.5, 0.29], [r * 0.45, 0.32], [r * 0.62, 0.34], [r * 0.5, 0.34]], POT, 14).lathe(x, y + 0.16, z, [[r * 0.925, 0], [r * 0.95, 0.006], [r * 0.93, 0.03]], CREAMC, 14);
  else { b.lathe(x, y, z, [[r * 0.75, 0], [r, 0.1], [r * 1.03, 0.115], [r * 0.93, 0.115], [r * 0.7, 0.05], [0, 0.05]], WICKER, 14).tube(arc(8, (t) => [x + Math.cos(t * Math.PI) * r, y + 0.1 + Math.sin(t * Math.PI) * 0.14, z]), 0.009, WICKER, 6); for (let i = 0; i < 5; i++) { const a = i * 1.26; b.as(18, () => b.ball(x + Math.cos(a) * r * 0.5, y + 0.12, z + Math.sin(a) * r * 0.5, 0.045, hex(i % 2 ? '#b8372c' : '#d98a2e'))); } }
}

export function furnGeo(k) {
  SEED = 7 + k.length * 31;
  const b = new Craft(0.012);
  (F[k] || FIX[k])(b);
  return unclash(b.done());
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
  // 줄눈(어두운 바탕): 겹쳐 깜빡이지 않게 충분히 아래에
  for (const r of rectMinus({ x0: -W / 2, z0: -D / 2, x1: W / 2, z1: D / 2 }, hole)) topQuad(b, r, y - 0.012, shade(c2, 0.5));
  const mat = b.part; b.P(kind <= 1 ? 12 : kind <= 3 ? 17 : 18);
  for (const c of cells) {
    const g = c.gap;
    const r = { x0: c.x0 + g, z0: c.z0 + g, x1: c.x1 - g, z1: c.z1 - g };
    if (r.x1 <= r.x0 || r.z1 <= r.z0) continue;
    const v = 0.9 + rnd() * 0.18;
    const col = kind === 4 ? (c.ij % 2 ? c2 : c1) : shade(rnd() < 0.5 ? c1 : c2, v);
    for (const q of rectMinus(r, hole)) topQuad(b, q, y, col);
  }
  b.P(mat);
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

// 난간 살 (돌려 깎은 것). thick: 끝 기둥
function baluster(b, x, y, z, h, thick) {
  const k = thick ? 1.8 : 1;
  b.lathe(x, y, z, [[0.02 * k, 0], [0.02 * k, 0.05], [0.012 * k, 0.08], [0.021 * k, h * 0.38], [0.011 * k, h * 0.62], [0.017 * k, h * 0.72], [0.011 * k, h * 0.8], [0.018 * k, h - 0.03], [0.018 * k, h]], WOODD, 7);
}

// 방 전체 지오메트리. 층마다 따로 (꾸미기에서 위층을 숨길 수 있게)
// 반환: { levels: [Float32Array], glass: [Float32Array], ceil: Float32Array }
const roomCache = new Map();
export function buildRoom(kind, xs) {
  const x = xs || {}, key = [kind, x.sz, x.fl || 1, x.ext || 0, x.wc || 0, x.fc != null ? x.fc : '-'].join();
  let g = roomCache.get(key);
  if (!g) { g = makeRoom(kind, xs); if (roomCache.size >= 6) roomCache.delete(roomCache.keys().next().value); roomCache.set(key, g); }
  return g;
}
function makeRoom(kind, xs) {
  SEED = 11;
  const R = roomDims(kind, xs);
  const { W, D, H } = R;
  const wallCol = hex(INTERIOR.wallColors[(xs && xs.wc) || 0]);
  const fk = xs && xs.fc != null ? xs.fc : ({ smelter: 2, sawmill: 1, workshop: 1, warehouse: 2, barracks: 2, tower: 2, tavern: 1, capital: 5 }[kind] || 0);
  const trim = WOODD, panel = shade(wallCol, 0.8), T = 0.3;
  const levels = [], glass = [], tops = [];
  for (let f = 0; f < R.floors; f++) {
    const b = new Craft(), g = new B(), tp = new Craft(0.01);
    const y0 = f * H;
    const down = stairsOf(kind, xs, f - 1);
    const hole = down ? { x0: down.x - down.w / 2, z0: down.zt, x1: down.x + down.w / 2, z1: down.zb } : null;
    // 바닥판과 마감
    for (const r of rectMinus({ x0: -W / 2 - T, z0: -D / 2 - T, x1: W / 2 + T, z1: D / 2 + T }, hole)) {
      topQuad(b, r, y0 - 0.03, shade(trim, 0.8));
      if (f > 0) botQuad(b, r, y0 - 0.22, CREAM);                     // 아래층에서 보이는 천장
    }
    floorSurface(b, W, D, y0, fk, hole);
    if (hole) {
      // 구멍 테두리 두께와 난간
      b.box(hole.x0 + down.w / 2, y0 - 0.22, hole.z1, down.w, 0.205, 0.036, CREAM);
      const inner = down.side > 0 ? hole.x0 : hole.x1;
      b.box(inner, y0 - 0.22, (hole.z0 + hole.z1) / 2, 0.03, 0.205, hole.z1 - hole.z0 - 0.03, CREAM);
      const rail = (x0, z0, x1, z1) => {
        const L = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(-(z1 - z0), x1 - x0);
        void rot;
        b.tube([[x0, y0 + 0.93, z0], [x1, y0 + 0.93, z1]], 0.036, WOOD, 8);
        const n = Math.max(2, Math.round(L / 0.16));
        for (let i = 0; i <= n; i++) baluster(b, x0 + (x1 - x0) * i / n, y0, z0 + (z1 - z0) * i / n, 0.91, i === 0 || i === n);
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
      // 안쪽 면 기준으로 벽 꾸밈을 만들어 돌려 붙인다: 판벽 액자, 걸레받이 두 단, 허리 몰딩, 천장 몰딩 두 단
      const q = new Craft(0.008), n = Math.max(1, Math.round(L / 0.72));
      q.box(0, 0.12, 0.006, L, 0.76, 0.012, panel);
      for (let i = 0; i < n; i++) { const w1 = L / n; if (w1 > 0.24) q.frame(-L / 2 + (i + 0.5) * w1, 0.2, 0.018, w1 - 0.09, 0.6, 0.04, 0.026, shade(wallCol, 0.92)); }
      q.box(0, 0, 0.014, L, 0.11, 0.028, trim).box(0, 0.11, 0.009, L, 0.025, 0.018, WOOD);
      q.box(0, 0.88, 0.018, L, 0.05, 0.032, trim).box(0, 0.93, 0.026, L, 0.022, 0.046, WOOD);
      q.box(0, H - 0.075, 0.03, L, 0.072, 0.06, CREAMS).box(0, H - 0.115, 0.016, L, 0.04, 0.032, CREAMS);
      b.attach(q, along ? (x0 + x1) / 2 : cx + ox * Math.abs(sx) / 2, y0, along ? cz + oz * Math.abs(sz) / 2 : (x0 + x1) / 2, along ? (oz > 0 ? 0 : Math.PI) : ox * Math.PI / 2);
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
      const q = new Craft(0.01);
      for (const s of [-1, 1]) { q.box(s * (dw / 2 + 0.07), 0, zf - 0.02, 0.15, dh, T + 0.12, WOODD); q.box(s * (dw / 2 + 0.07), 0, D / 2 - 0.055, 0.19, 0.22, 0.04, WOOD); for (const k of [-0.04, 0.04]) q.box(s * (dw / 2 + 0.07) + k, 0.24, D / 2 - 0.05, 0.022, dh - 0.3, 0.018, WOOD); }
      q.box(0, dh, zf - 0.02, dw + 0.3, 0.15, T + 0.12, WOODD).box(0, dh + 0.15, zf - 0.03, dw + 0.42, 0.045, T + 0.2, WOOD).box(0, dh + 0.03, D / 2 - 0.05, 0.3, 0.09, 0.03, BRASS);
      q.box(0, 0, D / 2 + 0.05, dw, 0.035, 0.5, STONEL);              // 문턱
      // 안으로 열린 문짝: 널 다섯 장, 앞뒤 판, 쇠 경첩, 고리 손잡이, 자물쇠
      const leafD = new Craft(0.008), lw = 0.92, lh = dh - 0.06;
      for (let i = 0; i < 5; i++) leafD.box(-lw / 2 + (i + 0.5) * lw / 5, 0.03, 0, lw / 5 - 0.006, lh, 0.05, i % 2 ? WOODL : WOOD);
      for (const s of [-1, 1]) {
        for (const y of [0.22, 1.12, 2.02]) leafD.box(0, y, s * 0.034, lw - 0.06, 0.13, 0.022, WOODD);
        for (const y of [0.25, 2.05]) { leafD.box(-0.08, y, s * 0.05, lw - 0.24, 0.06, 0.012, IRON); for (let i = 0; i < 5; i++) leafD.ball(-0.38 + i * 0.15, y + 0.03, s * 0.058, 0.013, IRONL); leafD.ball(0.3, y + 0.03, s * 0.05, 0.035, IRON); }
        leafD.box(0.36, 1.12, s * 0.049, 0.09, 0.2, 0.012, BRASS); leafD.tube(arc(12, (t) => [0.36 + Math.sin(t * Math.PI * 2) * 0.04, 1.2 - Math.cos(t * Math.PI * 2) * 0.04, s * 0.068]), 0.009, BRASS, 6); leafD.box(0.36, 1.145, s * 0.057, 0.012, 0.035, 0.004, INK);
      }
      q.box(0, H - 0.075, D / 2 - 0.03, dw, 0.072, 0.06, CREAMS).box(0, H - 0.115, D / 2 - 0.016, dw, 0.04, 0.032, CREAMS);   // 문 위 천장 몰딩 잇기
      q.attach(leafD, -dw / 2 + 0.05, 0, D / 2 - 0.45, Math.PI / 2 - 0.12);
      b.attach(q, 0, 0, 0);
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
      const q = new Craft(0.008), room = Math.min(0.17, Math.max(0.06, (wn.side === 'f' && f === 0 ? R.W / 2 - Math.abs(wn.p) : 9) - ww / 2 - 0.12));
      casement(q, 0, -0.04, 0.05, ww + 0.08, wh + 0.08);
      q.box(0, -0.1, 0.1, ww + 0.26, 0.055, 0.2, WOODL).box(0, -0.155, 0.05, ww + 0.12, 0.055, 0.07, WOOD);          // 창턱
      for (const sd of [-1, 1]) q.box(sd * (ww / 2 - 0.08), -0.24, 0.05, 0.06, 0.09, 0.09, WOOD);
      q.box(0, wh + 0.05, 0.06, ww + 0.2, 0.06, 0.09, WOOD);
      curtains(q, 0, -0.32, 0.09, ww / 2 - 0.04, wh + 0.5, room, 0.045);
      if ((Math.round(wn.p * 10) + f) % 2 === 0) { q.lathe(0.24, -0.045, 0.13, [[0, 0], [0.04, 0], [0.055, 0.07], [0.06, 0.075], [0.058, 0.09], [0.045, 0.085], [0, 0.08]], POT, 12); flowers(q, 0.24, 0.03, 0.13, 6, 0.06); }
      else { q.box(-0.22, -0.045, 0.12, 0.19, 0.035, 0.13, RED, 0.2).box(-0.21, -0.01, 0.12, 0.17, 0.03, 0.12, BLUE, -0.1); }
      const rot = { f: Math.PI, b: 0, l: Math.PI / 2, r: -Math.PI / 2 }[wn.side];
      b.attach(q, w.px + w.ax * wn.p, wy, w.pz + w.az * wn.p, rot);
    }
    // 천장 등 (층마다) — 꾸미기 화면에서는 숨김
    const lampAt = [[0, 0]];
    if (W >= 12) lampAt.push([-W / 4, 0], [W / 4, 0]);
    for (const [lx, lz] of lampAt) {
      const ly = y0 + H - 0.72;
      tp.lathe(lx, y0 + H - 0.05, lz, [[0.02, 0], [0.1, 0.03], [0.11, 0.05]], BRASS, 16);
      for (let i = 0; i < 9; i++) tp.tube(arc(8, (t) => { const a = t * Math.PI * 2, r = 0.016, c = Math.cos(a) * r, h = Math.sin(a) * 0.034; return i % 2 ? [lx + c, ly + 0.2 + i * 0.052 + h, lz] : [lx, ly + 0.2 + i * 0.052 + h, lz + c]; }), 0.005, BRASS, 4);   // 사슬
      tp.lathe(lx, ly - 0.2, lz, [[0, 0], [0.02, 0.015], [0.045, 0.05], [0.02, 0.085], [0.035, 0.11], [0.09, 0.16], [0.075, 0.21], [0.03, 0.26], [0.045, 0.3], [0.022, 0.34], [0.014, 0.4]], BRASS, 16);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.26, ca = Math.cos(a), sa = Math.sin(a), at = (r, h) => [lx + ca * r, ly + h, lz + sa * r];
        tp.tube(arc(10, (t) => at(0.06 + t * 0.31, -0.03 - Math.sin(t * Math.PI) * 0.09 + t * 0.06)), 0.011, BRASS, 7);
        tp.tube(arc(8, (t) => at(0.2 + Math.cos(t * 5) * 0.045 * (1 - t * 0.5), -0.0 + Math.sin(t * 5) * 0.045 * (1 - t * 0.5))), 0.006, BRASS, 5);
        const [cx, cy, cz] = at(0.37, 0.03);
        tp.lathe(cx, cy, cz, [[0.01, 0], [0.045, 0.012], [0.052, 0.022], [0.046, 0.024], [0.018, 0.016]], BRASS, 12).lathe(cx, cy + 0.018, cz, [[0.015, 0], [0.015, 0.1], [0.01, 0.105]], CREAMC, 9); flame(tp, cx, cy + 0.122, cz, 1.2);
        tp.as(18, () => tp.lathe(cx, cy - 0.075, cz, [[0, 0], [0.014, 0.025], [0.004, 0.07]], hex('#dfeef5'), 6));                    // 유리 방울
        const b0 = a + Math.PI / 6; tp.as(18, () => { for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5; tp.ball(lx + Math.cos(a + t * Math.PI / 3) * 0.35, ly + 0.02 - Math.sin(t * Math.PI) * 0.05, lz + Math.sin(a + t * Math.PI / 3) * 0.35, 0.01, hex('#dfeef5')); } }); void b0;
      }
    }
    // 들보 (천장)
    for (let x = -W / 2 + 1.6; x < W / 2 - 0.5; x += 2.4) tp.box(x, y0 + H - 0.2, 0, 0.16, 0.198, D - 0.13, trim).box(x, y0 + H - 0.225, 0, 0.1, 0.03, D - 0.13, WOOD);
    // 올라가는 계단
    const up = stairsOf(kind, xs, f);
    if (up) {
      const n = 14, rise = H / n, dz = up.d / n, q = new Craft(0.006), inner = up.x - up.side * up.w / 2;
      for (let i = 0; i < n; i++) {
        const z = up.zb - (i + 0.5) * dz;
        b.box(up.x, y0, z, up.w - 0.02, (i + 1) * rise - 0.035, dz + 0.001, WOOD);
        q.box(up.x, y0 + (i + 1) * rise - 0.035, z + 0.02, up.w, 0.034, dz + 0.04, WOODL);
        q.box(up.x, y0 + (i + 1) * rise - 0.05, z + dz / 2 + 0.008, up.w - 0.04, 0.016, 0.014, WOODD);
        baluster(q, inner + up.side * 0.05, y0 + (i + 1) * rise, z, 0.86, false);
      }
      for (const s of [-1, 1]) b.tube([[up.x + s * (up.w / 2 + 0.004), y0 + 0.02, up.zb + 0.02], [up.x + s * (up.w / 2 + 0.004), y0 + H - rise * 0.4, up.zt]], 0.05, WOODD, 4);
      b.attach(q, 0, 0, 0);
      const hx = inner + up.side * 0.05;
      b.tube([[hx, y0 + 0.93, up.zb + 0.1], [hx, y0 + 0.86 + rise, up.zb - dz / 2], [hx, y0 + H + 0.86, up.zt + dz / 2]], 0.034, WOOD, 9);
      b.lathe(hx, y0, up.zb + 0.1, [[0.075, 0], [0.075, 0.12], [0.05, 0.15], [0.04, 0.3], [0.058, 0.55], [0.04, 0.72], [0.06, 0.78], [0.06, 0.96], [0.075, 0.98], [0.075, 1.01], [0.03, 1.03]], WOODD, 12); b.ball(hx, y0 + 1.09, up.zb + 0.1, 0.065, BRASS);   // 엄지기둥
    }
    // 고정 설치물
    if (f === 0) for (const q of fixedOf(kind, xs)) {
      const fb = new Craft(0.012);
      FIX[q.k](fb, q);
      const v = fb.done();
      for (let i = 0; i < v.length; i += 10) { b.v.push(v[i] + q.x, v[i + 1], v[i + 2] + q.z, v[i + 3], v[i + 4], v[i + 5], v[i + 6], v[i + 7], v[i + 8], v[i + 9]); }
    }
    levels.push(unclash(b.done()));
    glass.push(g.done());
    tops.push(unclash(tp.done()));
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
  if (tower) { towerTop(b, ow, od, top); extras(b, kind, ow, od, top, 0, zf, dw, lv); return unclash(b.done(), 0.003); }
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
  return unclash(b.done(), 0.003);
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
