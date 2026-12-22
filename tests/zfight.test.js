// 깜빡임(겹친 면) 검사: 같은 평면에서 같은 쪽을 보며 겹치고, 색이 다른 두 면이 있으면 화면에서 자글자글 깜빡인다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FURN_MODEL_KEYS, furnGeo, buildRoom, shellGeo } from '../public/js/furniture.js';
import { buildModels } from '../public/js/models.js';
import { defenseModels } from '../public/js/defmodels.js';
import { machineModels } from '../public/js/machines.js';
import { unclash } from '../public/js/unclash.js';

const GAP = 0.0004;   // 이보다 가까우면 같은 평면으로 본다
export function clashes(v, spinOk = true) {
  const T = [];
  for (let i = 0; i < v.length; i += 30) {
    const a = [v[i], v[i + 1], v[i + 2]], b = [v[i + 10], v[i + 11], v[i + 12]], c = [v[i + 20], v[i + 21], v[i + 22]], part = v[i + 9];
    if (spinOk && [1, 2, 3, 4, 6, 7, 10, 11].includes(part)) continue;   // 움직이는 부품·잎
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n); if (l < 2e-4) continue;   // 아주 작은 면은 안 보임
    n = n.map((x) => x / l);
    T.push({ p: [a, b, c], n, d: n[0] * a[0] + n[1] * a[1] + n[2] * a[2], col: [v[i + 6], v[i + 7], v[i + 8]] });
  }
  const bins = new Map(), key = (t, d) => [Math.round(t.n[0] * 50), Math.round(t.n[1] * 50), Math.round(t.n[2] * 50), d].join();
  T.forEach((t, i) => { const q = Math.round(t.d / 0.002); for (const e of [q - 1, q, q + 1]) { const k = key(t, e); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); } });
  const out = [], seen = new Set();
  for (const L of bins.values()) for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
    const A = T[L[x]], B = T[L[y]];
    if (Math.abs(A.d - B.d) > GAP || A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2] < 0.9999) continue;
    const cB = [0, 1, 2].map((k) => (B.p[0][k] + B.p[1][k] + B.p[2][k]) / 3); if (Math.abs(A.n[0] * cB[0] + A.n[1] * cB[1] + A.n[2] * cB[2] - A.d) > GAP) continue;
    if (Math.max(...A.col.map((c, k) => Math.abs(c - B.col[k]))) < 0.03) continue;
    const id = L[x] * 1e6 + L[y]; if (seen.has(id)) continue; seen.add(id);
    // 평면 위로 눕혀 겹친 넓이가 있는지 (두 삼각형을 조금 줄여 맞닿기만 한 것은 뺀다)
    const ax = Math.abs(A.n[1]) > 0.7 ? [0, 2] : Math.abs(A.n[0]) > 0.7 ? [2, 1] : Math.abs(A.n[2]) > 0.55 ? [0, 1] : [0, 2];
    const flat = (t) => { const q = t.p.map((p) => [p[ax[0]], p[ax[1]]]), m = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3]; return q.map((p) => { const dx = p[0] - m[0], dy = p[1] - m[1], r = Math.hypot(dx, dy) || 1, s = Math.max(0, 1 - 0.006 / r); return [m[0] + dx * s, m[1] + dy * s]; }); };
    const P = flat(A), Q = flat(B); let sep = false;
    for (const [U, V] of [[P, Q], [Q, P]]) for (let e = 0; e < 3 && !sep; e++) { const [x0, y0] = U[e], [x1, y1] = U[(e + 1) % 3], nx = y1 - y0, ny = x0 - x1, f = (r) => r.map((p) => (p[0] - x0) * nx + (p[1] - y0) * ny); const u = f(U), w = f(V); if (Math.max(...u) <= Math.min(...w) + 1e-9 || Math.max(...w) <= Math.min(...u) + 1e-9) sep = true; }
    if (!sep) out.push({ at: A.p[0].map((q) => +q.toFixed(3)), n: A.n.map((q) => +q.toFixed(1)), a: A.col.map((q) => +q.toFixed(2)), b: B.col.map((q) => +q.toFixed(2)) });
  }
  return out;
}
const check = (name, geo) => { const c = clashes(geo); assert.equal(c.length, 0, `${name}: 겹친 면 ${c.length}곳 ${JSON.stringify(c.slice(0, 3))}`); };

test('가구·설치물에 깜빡이는 겹친 면이 없다', () => {
  for (const k of [...FURN_MODEL_KEYS, 'throne', 'millstone', 'sawbench', 'furnace', 'anvil', 'counter', 'shopshelf', 'bar', 'backbar', 'crates', 'rack', 'carpet', 'pillar', 'brazier', 'armor', 'banner', 'treasure', 'banquet', 'royalbed']) check(k, furnGeo(k));
});
test('모든 방(종류·크기·층)에 깜빡이는 겹친 면이 없다', () => {
  for (const k of ['house', 'warehouse', 'sawmill', 'smelter', 'workshop', 'barracks', 'shop', 'tavern', 'capital', 'tower', 'farm', 'mill']) for (const x of [{ sz: '1' }, { sz: 'h', fl: 2 }, { sz: 'all', fl: 3 }]) {
    const g = buildRoom(k, x), all = [...g.levels, ...g.tops, ...g.glass].flatMap((v) => Array.from(v));
    check(`방 ${k} ${x.sz}`, all);
  }
  for (const [sz, fl] of [['p2', 2], ['p4', 3]]) { const g = buildRoom('capital', { sz, fl }); check(`궁전 ${sz}`, [...g.levels, ...g.tops, ...g.glass].flatMap((v) => Array.from(v))); check(`바깥 궁전 ${sz}`, shellGeo('capital', { sz, fl }, fl)); }
});
test('건물 바깥·방어 시설·자연물에 깜빡이는 겹친 면이 없다', () => {
  for (const k of ['house', 'warehouse', 'sawmill', 'smelter', 'workshop', 'barracks', 'shop', 'tavern', 'capital', 'tower', 'farm', 'mill']) for (const x of [{ sz: '1' }, { sz: 'h', fl: 2 }]) for (const lv of [1, 2, 3]) check(`바깥 ${k} ${x.sz} Lv${lv}`, shellGeo(k, x, lv));
  for (const [k, g] of Object.entries({ ...buildModels(), ...defenseModels(), ...machineModels() })) if (!/^(capital|house|warehouse|sawmill|smelter|workshop|barracks|shop|tavern|tower)\d$/.test(k)) check(k, unclash(g, 0.003));
});
