// 공장 흐름 계산 (서버·브라우저 공통). 순수 함수.
// fx = { m: [[x, y, kind, dir], ...] }  x,y = 필지 안 칸(0..7)
// nodeAt(x, y) → 그 칸의 나무·바위 종류(살아 있을 때) 또는 null
import { FACTORY, FARM, NODES, RES, CROPS } from './data.js';
import { PARCELS_PER_ROW } from './world.js';

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const cellKey = (x, y) => y * 8192 + x;   // 음수·다른 땅 좌표도 겹치지 않게
const key = cellKey;
// 컨베이어이거나 컨베이어 위에 얹은 것
export const onBeltLine = (k) => k === 'belt' || !!(FACTORY.kinds[k] && FACTORY.kinds[k].onBelt);

// 짐을 내보내는 기계인가 (컨베이어·채굴기·벌목기·가공기·밭)
const feeder = (k) => onBeltLine(k) || !!(FACTORY.kinds[k] && (FACTORY.kinds[k].on || FACTORY.kinds[k].recipe || FACTORY.kinds[k].field));
// 컨베이어 칸이 내보내는 방향들. 앞은 늘, 옆·뒤는 '여기서 뻗어 나가는 줄'이면 → 따로 분배기 없이 갈라진다.
//  · 뻗어 나가는 줄: 반대쪽(바깥)을 가리키거나, 꺾였는데 다른 데서 들어오는 것이 없는 컨베이어
//  · 옛 분배기(split)는 옆에 붙은 상자·판매대·가공기에도 나눠 준다
export function beltOuts(cells, mm) {
  const [x, y, k, d] = mm, out = [];
  const split = !!FACTORY.kinds[k]?.split;
  for (const q of [d & 3, (d + 1) & 3, (d + 3) & 3, (d + 2) & 3]) {
    const nx = x + DIRS[q][0], ny = y + DIRS[q][1];
    const c = cells.get(key(nx, ny));
    const fwd = q === (d & 3);
    if (!c) { if (fwd) out.push(q); continue; }
    const def = FACTORY.kinds[c[2]];
    if (!def || def.on || def.field || def.rail) continue;   // 채굴기·밭·선로는 받지 않음
    const toward = (c[3] & 3) === ((q + 2) & 3);
    if (onBeltLine(c[2]) && toward) continue;                // 이 칸으로 들어오는 줄
    if (onBeltLine(k) && ((mm[4] || 0) >> q) & 1) { out.push(q); continue; }   // 손으로 끌어서 이은 길
    if (onBeltLine(c[2])) {
      if (!fwd && (c[3] & 3) !== q && DIRS.some(([dx, dy], to) => {   // 옆에서 꺾이는 줄: 다른 것이 넣고 있으면 남의 줄
        const bx = nx + dx, by = ny + dy, b = !(bx === x && by === y) && cells.get(key(bx, by));
        return !!b && feeder(b[2]) && (b[3] & 3) === ((to + 2) & 3);
      })) continue;
    } else if (!fwd && (!split || (def.recipe && toward))) continue;
    out.push(q);
  }
  return out;
}
export const cellMap = (fx) => new Map(((fx && fx.m) || []).map((mm) => [key(mm[0], mm[1]), mm]));

// 🔗 이어진 땅: 주인이 같고 맞붙은 공장 땅들은 컨베이어가 땅 경계를 넘어 이어진다. i 는 빈 땅이어도 다리가 된다
export function factoryGroup(parcels, i) {
  const start = parcels.get(i);
  if (!start) return [];
  const R = PARCELS_PER_ROW, seen = new Set([i]), out = [i];
  for (let n = 0; n < out.length; n++) {
    const j = out[n];
    for (const k of [j % R ? j - 1 : -1, j % R < R - 1 ? j + 1 : -1, j - R, j + R]) {
      const v = k >= 0 && !seen.has(k) && parcels.get(k);
      if (v && v.o === start.o && v.fx && v.fx.m.length) { seen.add(k); out.push(k); }
    }
  }
  return out;
}

// opts.grow: 자라는 속도 배수 (농가 보너스)
export function solve(fx, nodeAt, opts = {}) {
  return solveGroup([{ i: 0, fx, nodeAt, grow: opts.grow }]).get(0);
}

// list = [{ i: 필지, fx, nodeAt, grow }] → 필지마다 { store, gold, load, mach } (load·mach 의 키는 그 땅 안 칸 y*8+x)
export function solveGroup(list) {
  const K = FACTORY.kinds;
  const cells = new Map(), home = new Map();   // 전체 좌표 칸 → 기계, 그 칸이 있는 땅
  // 어느 땅에서 계산을 시작해도 같은 결과가 나오게 늘 같은 순서로
  for (const g of [...list].sort((a, b) => a.i - b.i)) {
    const ox = (g.i % PARCELS_PER_ROW) * 8, oy = Math.floor(g.i / PARCELS_PER_ROW) * 8;
    for (const q of (g.fx && g.fx.m) || []) {
      const mm = q.slice();
      mm[0] += ox; mm[1] += oy;
      cells.set(key(mm[0], mm[1]), mm);
      home.set(key(mm[0], mm[1]), { g, local: q[1] * 8 + q[0], x: q[0], y: q[1] });
    }
  }
  const procs = [...cells.values()].filter((mm) => K[mm[2]] && K[mm[2]].recipe);
  let procOut = new Map();     // 가공기 key → { res, rate }
  let res, steps = 0;
  const memo = new Map(), outsOf = (k, c) => memo.get(k) || memo.set(k, beltOuts(cells, c)).get(k);
  // 금고는 4방향: 앞으로 못 간 짐은 옆에 붙은 금고로
  const vaultNear = (x, y) => {
    for (const [dx, dy] of DIRS) if (cells.get(key(x + dx, y + dy))?.[2] === 'vault') return key(x + dx, y + dy);
    return null;
  };
  for (let pass = 0; pass < 8; pass++) {
    const load = new Map();    // 컨베이어 key → { n: 합, r: {res: rate} }
    const input = new Map();   // 가공기 key → {res: rate}
    const out = new Map(list.map((g) => [g.i, { store: {}, gold: 0, load: new Map(), mach: new Map() }]));
    const mach = new Map();
    const keep = (k, r, n) => { const st = out.get(home.get(k).g.i).store; st[r] = (st[r] || 0) + n; };
    // 흐름을 따라간다. (x,y)에 r 을 amt 만큼 넣고, 실제로 받아 준 양(r 기준)을 돌려준다
    const walk = (x, y, r, amt, path) => {
      const k = key(x, y), c = cells.get(k);
      if (!c || path.has(k) || ++steps > 6000) return 0;   // 갈래가 너무 많으면 거기서 멈춤
      if (onBeltLine(c[2])) {
        const L = load.get(k) || { n: 0, r: {}, o: {} };
        if (amt <= 1e-9) return 0;
        L.n += amt; L.r[r] = (L.r[r] || 0) + amt; load.set(k, L);
        const d = K[c[2]], cv = d.conv && d.conv.from === r ? d.conv : null;
        const or = cv ? cv.to : r, out_ = cv ? amt / cv.per : amt;
        L.o[or] = (L.o[or] || 0) + out_;
        path.add(k);
        const go = (q, v) => walk(x + DIRS[q][0], y + DIRS[q][1], or, v, path);
        let got = 0;
        let open = outsOf(k, c);
        // 똑같이 나누고, 못 받은 몫은 받을 수 있는 쪽에 다시 나눈다
        while (open.length && out_ - got > 1e-9) {
          const more = [];
          let rest = out_ - got;
          open.forEach((q, n) => {
            const share = rest / (open.length - n), g = go(q, share);
            rest -= g; got += g;
            if (g >= share - 1e-9) more.push(q);
          });
          if (more.length === open.length) break;
          open = more;
        }
        const v = out_ - got > 1e-9 ? vaultNear(x, y) : null;
        if (v !== null) { keep(v, or, out_ - got); got = out_; }
        path.delete(k);
        const stuck = out_ - got;   // 못 간 몫은 컨베이어 자리를 차지하지 않는다
        if (stuck > 1e-9) {
          const back = cv ? stuck * cv.per : stuck;
          L.n -= back; L.r[r] -= back; L.o[or] -= stuck;
          if (L.r[r] <= 1e-9) delete L.r[r];
          if (L.o[or] <= 1e-9) delete L.o[or];
          if (L.n <= 1e-9) load.delete(k);
        }
        if (cv) { const M = mach.get(k) || { ok: false, rate: 0, res: or, why: '내보낼 곳 없음' }; if (got > 1e-9) { M.ok = true; M.rate += got; M.why = ''; } mach.set(k, M); }
        return cv ? got * cv.per : got;
      }
      if (c[2] === 'box' || c[2] === 'vault') { keep(k, r, amt); return amt; }
      if (c[2] === 'sell') { out.get(home.get(k).g.i).gold += amt * RES[r].sell * FACTORY.sellMult; return amt; }
      const rc = K[c[2]] && K[c[2]].recipe;
      if (rc && rc.in[r]) { const I = input.get(k) || {}; I[r] = (I[r] || 0) + amt; input.set(k, I); return amt; }
      return 0;   // 받아 줄 곳 없음 → 막힘
    };
    const emit = (mm, r, rate) => {
      steps = 0;
      // 채굴기·벌목기·가공기: 화살표 앞 + 여기서 뻗어 나가는 컨베이어 (밭은 앞으로만)
      let open = [mm[3] & 3], got = 0;
      if (mm[2] !== 'field') DIRS.forEach(([dx, dy], q) => {
        const c = cells.get(key(mm[0] + dx, mm[1] + dy));
        if (q !== (mm[3] & 3) && c && onBeltLine(c[2]) && (c[3] & 3) === q) open.push(q);
      });
      while (open.length && rate - got > 1e-9) {
        const more = [];
        let rest = rate - got;
        open.forEach((q, n) => {
          const share = rest / (open.length - n), g = walk(mm[0] + DIRS[q][0], mm[1] + DIRS[q][1], r, share, new Set([key(mm[0], mm[1])]));
          rest -= g; got += g;
          if (g >= share - 1e-9) more.push(q);
        });
        if (more.length === open.length) break;
        open = more;
      }
      const v = mm[2] === 'field' || rate - got <= 1e-9 ? null : vaultNear(mm[0], mm[1]);
      if (v === null) return got;
      keep(v, r, rate - got);
      return rate;
    };
    // 밭: 앞이 받아 주면 자동 농장 (다 자라는 대로 거두고 다시 심음)
    for (const mm of cells.values()) {
      if (mm[2] !== 'field' || !CROPS[mm[4]]) continue;
      const c = CROPS[mm[4]], rate = (c.yield / c.grow) * (home.get(key(mm[0], mm[1])).g.grow || 1) * FARM.autoMult;
      const got = emit(mm, mm[4], rate);
      mach.set(key(mm[0], mm[1]), { ok: got > 1e-9, auto: got > 1e-9, rate: got, res: mm[4], why: got > 1e-9 ? '' : '손으로 거두기' });
    }
    for (const mm of cells.values()) {
      const d = K[mm[2]];
      if (!d || !d.on) continue;
      const h = home.get(key(mm[0], mm[1])), nk = h.g.nodeAt(h.x, h.y);
      if (!nk || !d.on.includes(nk)) { mach.set(key(mm[0], mm[1]), { ok: false, why: '자원 없음' }); continue; }
      const def = NODES[nk], rate = def.rate * d.mult;
      const got = emit(mm, def.res, rate);
      mach.set(key(mm[0], mm[1]), { ok: got > 1e-9, rate: got, res: def.res, why: got > 1e-9 ? '' : '내보낼 곳 없음' });
    }
    for (const mm of procs) {
      const o = procOut.get(key(mm[0], mm[1]));
      if (!o || o.rate <= 0) continue;
      const got = emit(mm, o.res, o.rate);
      o.sent = got;
    }
    // 새 가공 속도: 재료가 모자란 만큼만
    const next = new Map();
    let changed = false;
    for (const mm of procs) {
      const rc = K[mm[2]].recipe, I = input.get(key(mm[0], mm[1])) || {};
      let cyc = 1 / rc.cycle;
      for (const [r, n] of Object.entries(rc.in)) cyc = Math.min(cyc, (I[r] || 0) / n);
      const [or, on] = Object.entries(rc.out)[0];
      const rate = cyc * on, prev = procOut.get(key(mm[0], mm[1]));
      if (!prev || Math.abs(prev.rate - rate) > 1e-9) changed = true;
      next.set(key(mm[0], mm[1]), { res: or, rate, sent: prev ? prev.sent : 0 });
      mach.set(key(mm[0], mm[1]), { ok: rate > 1e-9 && (!prev || prev.sent > 1e-9 || pass === 0), rate, res: or, why: rate > 1e-9 ? '' : '재료 기다리는 중' });
    }
    for (const mm of cells.values()) {
      const d = K[mm[2]], k = key(mm[0], mm[1]);
      if (d && d.onBelt && !mach.has(k)) mach.set(k, d.split ? { ok: load.has(k), why: '' } : { ok: false, why: '재료 기다리는 중' });
    }
    for (const [k, L] of load) { const h = home.get(k); out.get(h.g.i).load.set(h.local, L); }
    for (const [k, M] of mach) { const h = home.get(k); out.get(h.g.i).mach.set(h.local, M); }
    res = out;
    if (!changed && pass > 0) break;
    procOut = next;
  }
  // 가공기 결과를 내보낼 곳이 없으면 표시
  for (const mm of procs) {
    const o = procOut.get(key(mm[0], mm[1])), h = home.get(key(mm[0], mm[1])), st = res.get(h.g.i).mach.get(h.local);
    if (o && o.rate > 1e-9 && !(o.sent > 1e-9)) { st.ok = false; st.why = '내보낼 곳 없음'; }
  }
  return res;
}

// 손 농사 밭: 자란 정도 0..1 (자동 밭은 늘 돌아감)
export function fieldGrowth(mm, now, grow = 1) {
  const c = CROPS[mm[4]];
  if (!c || !mm[5]) return 0;
  return Math.min(1, ((now - mm[5]) / 1000) / (c.grow / grow));
}

// 상자·금고 수에 따른 저장 한도
export function storeCap(fx) { return ((fx && fx.m) || []).reduce((n, mm) => n + (mm[2] === 'box' ? FACTORY.storeCap : mm[2] === 'vault' ? FACTORY.vaultCap : 0), 0); }

// 그 땅 정산고의 골드 한도 (pc.gl = 업그레이드 단계)
export const goldCapOf = (pc) => FACTORY.goldCaps[(pc && pc.gl) || 0];
// 판매 골드 더하기: 한도까지만. 금고로 모아 이미 한도를 넘은 돈은 깎지 않는다
export const addGold = (have, add, cap) => Math.max(have, Math.min(cap, have + add));

// dt초 동안 쌓기 (st = { res: n, gold })
export function accrue(fx, sol, dt, goldCap = FACTORY.goldCaps[0], goldRate = 1) {
  const st = fx.st || (fx.st = {});
  const cap = storeCap(fx);
  let used = Object.entries(st).reduce((s, [k, v]) => (k === 'gold' ? s : s + v), 0);
  for (const [r, rate] of Object.entries(sol.store)) {
    const add = Math.min(rate * dt, Math.max(0, cap - used));
    if (add <= 0) continue;
    st[r] = +((st[r] || 0) + add).toFixed(3); used += add;
  }
  if (sol.gold > 0) st.gold = +addGold(st.gold || 0, sol.gold * dt * goldRate, goldCap).toFixed(3);
  return st;
}
