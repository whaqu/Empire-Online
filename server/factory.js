// 공장 자동화 명령: 기계 놓기·돌리기·치우기·창고 가져가기. Game 에 붙는다.
// 흐름은 shared/factory.js solve 로 계산하고, 바뀔 때·가져갈 때만 시간만큼 정산한다 (주기 저장 없음 → 행 쓰기 절약).
import { FACTORY, RES, NODES } from '../public/shared/data.js';
import { solveGroup, factoryGroup, accrue, storeCap, DIRS, onBeltLine, goldCapOf } from '../public/shared/factory.js';
import { parcelOrigin, parcelCenter, nodeAtTile, tileAt, T, buildingAt, setMachineAt, parcelIndex } from '../public/shared/world.js';

const clampInt = (v, lo, hi) => (Number.isInteger(v) ? Math.max(lo, Math.min(hi, v)) : null);
const bagCount = (bag) => Object.keys(RES).reduce((s, k) => s + (bag[k] || 0), 0);

// 칸에 놓인 기계 찾기 (충돌용, 서버·브라우저 공통으로 쓰려고 함수로 뺌)
export function machineCellFn(parcels) {
  return (x, y) => {
    const v = parcels.get(parcelIndex(x, y));
    if (!v || !v.fx || !v.fx.m || !v.fx.m.length) return false;
    const o = parcelOrigin(parcelIndex(x, y)), lx = Math.floor(x - o.x), ly = Math.floor(y - o.y);
    return v.fx.m.some((mm) => mm[0] === lx && mm[1] === ly && mm[2] !== 'field' && mm[2] !== 'rail');
  };
}

export const factory = {
  fxNodeAt(i) {
    const o = parcelOrigin(i);
    return (x, y) => {
      const n = nodeAtTile(o.x + x, o.y + y);
      return n && !this.nodeGone(n.id) ? n.kind : null;
    };
  },
  // 이어진 땅(같은 주인·맞붙음)의 흐름을 한꺼번에 계산
  fxSols(i) {
    return solveGroup(factoryGroup(this.parcels, i).map((j) => {
      const v = this.parcels.get(j);
      return { i: j, fx: v.fx, nodeAt: this.fxNodeAt(j), grow: this.growOf(v) };
    }));
  },
  // 이어진 땅을 모두 지금까지 정산한다 (바꾸기 전에 불러야 함). i 의 흐름을 돌려준다
  settleFx(i, pc, now) {
    const sols = this.fxSols(i);
    for (const [j, sol] of sols) {
      const at = this.parcels.get(j), fx = at.fx;
      if (!fx) continue;
      const dt = Math.min(FACTORY.maxCatchSec, Math.max(0, (now - (fx.t || now)) / 1000));
      if (dt > 0) accrue(fx, sol, dt, goldCapOf(at), this.ownerOn(at.o) ? 1 : FACTORY.offlineRate);
      fx.t = Math.max(fx.t || now, now);
      if (j !== i) { this.mark('pc:' + j); this.sendParcel(j); }
    }
    return pc.fx ? sols.get(i) : null;
  },
  // 주인이 접속 중인가 (나라 땅은 백성 누구라도)
  ownerOn(o) {
    if (o.startsWith('p:')) return this.online.has(o.slice(2));
    const n = this.nations.get(o.slice(2));
    return !!n && n.members.some((id) => this.online.has(id));
  },
  // 접속·종료로 '접속 중' 여부가 바뀌기 직전에 판매대 땅을 정산한다 (그때까지는 지금 비율)
  settleSales(owner, at) {
    for (const [i, v] of this.parcels) {
      if (v.o !== owner || !v.fx || !v.fx.m.some((q) => q[2] === 'sell') || (v.fx.t || 0) >= at) continue;
      this.settleFx(i, v, at);
      this.mark('pc:' + i);
      this.sendParcel(i);
    }
  },
  // 🏦 정산고 업그레이드: 판매대 골드 한도를 올린다
  c_fxsilo(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const { pc, i } = r;
    if (!pc.fx || !pc.fx.m.some((q) => q[2] === 'sell')) return '자동 판매대가 있는 땅에서 올릴 수 있어요.';
    const lv = pc.gl || 0, cost = FACTORY.goldUpCost[lv];
    if (!cost) return '정산고가 이미 가장 커요.';
    const n = pc.o.startsWith('n:') ? this.nations.get(pc.o.slice(2)) : null;
    if (n) {
      if (!this.can(p, n, 'upgrade')) return this.noPerm('upgrade');
      this.settleNation(n, now);
      if (n.gold < cost) return `국고 골드가 부족해요 (${cost}).`;
    } else if (p.gold < cost) return `골드가 부족해요 (${cost}).`;
    this.settleFx(i, pc, now);   // 지금까지는 옛 한도로
    if (n) { n.gold -= cost; this.mark('n:' + n.id); this.sendNation(n, now); }
    else { p.gold -= cost; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    pc.gl = lv + 1;
    this.mark('pc:' + i);
    this.sendParcel(i);
    this.toast(p.id, `🏦 정산고 ${lv + 2}단계! 이 땅에 ${FACTORY.goldCaps[lv + 1]}골드까지 쌓여요.`);
  },
  fxCheck(p, m, now) {
    const i = m.i, pc = this.parcels.get(i);
    if (!Number.isInteger(i) || !pc) return { err: '땅이 없어요.' };
    if (!this.canWorkLand(p, pc)) return { err: '내 땅(또는 고칠 권한이 있는 나라 땅)에만 기계를 놓을 수 있어요.' };
    const c = parcelCenter(i);
    if (!this.near(p, c, 14, now)) return { err: '그 땅 가까이 가야 해요.' };
    return { pc, i };
  },

  // 컨베이어 끌어서 깔기. path = [[x,y], ...] 이웃한 칸들
  c_fxpath(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const { pc, i } = r, path = m.path;
    const ok = (c) => Array.isArray(c) && c.length === 2 && c.every((v) => Number.isInteger(v) && v >= 0 && v <= 7);
    if (!Array.isArray(path) || path.length < 2 || path.length > 64 || !path.every(ok) || new Set(path.map(String)).size !== path.length) return;
    const dirs = [];
    for (let k = 1; k < path.length; k++) {
      const q = DIRS.findIndex(([dx, dy]) => path[k][0] - path[k - 1][0] === dx && path[k][1] - path[k - 1][1] === dy);
      if (q < 0) return;
      dirs.push(q);
    }
    const exit = Number.isInteger(m.out) ? m.out & 3 : null;   // 땅 밖으로 끌고 나간 방향
    dirs.push(exit ?? dirs[dirs.length - 1]);
    const fx = pc.fx || { m: [], st: {}, t: now }, o = parcelOrigin(i), last = path.length - 1;
    const at = (x, y) => fx.m.find((mm) => mm[0] === x && mm[1] === y);
    const add = [], turn = [], link = [];
    for (let k = 0; k <= last; k++) {
      const [x, y] = path[k], u = at(x, y);
      if (!u) {
        const wx = o.x + x + 0.5, wy = o.y + y + 0.5;
        if (tileAt(wx, wy) === T.WATER || tileAt(wx, wy) === T.MOUNT) return '물·산에는 놓을 수 없어요.';
        for (const [ax, ay] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (buildingAt(wx + ax, wy + ay)) return '건물이 있는 자리예요.';
        const n = nodeAtTile(o.x + x, o.y + y);
        if (n && !this.nodeGone(n.id)) return `${NODES[n.kind].name}을(를) 먼저 철거하세요.`;
        add.push([x, y, 'belt', dirs[k]]);
        continue;
      }
      const def = FACTORY.kinds[u[2]];
      if (onBeltLine(u[2])) {
        // 이미 있는 줄은 끊지 않는다: 앞이 비어 있으면(줄 끝) 돌리고, 아니면 나가는 길을 하나 더한다. 끝 칸은 그대로(합치기)
        if ((k === last && exit === null) || (u[3] & 3) === dirs[k]) continue;
        const fx2 = x + DIRS[u[3] & 3][0], fy2 = y + DIRS[u[3] & 3][1];
        if (at(fx2, fy2) || path.some((c) => c[0] === fx2 && c[1] === fy2)) link.push([u, dirs[k]]); else turn.push([u, dirs[k]]);
      } else if (k === 0 && (def.on || def.recipe || def.field)) turn.push([u, dirs[0]]);   // 채굴기에서 끌면 그쪽을 보게
      else if (k !== last) return `${def.name}이(가) 있는 칸은 지나갈 수 없어요.`;
    }
    this.settleFx(i, pc, now);
    const bp = Math.min((p.bp && p.bp.belt) || 0, add.length), buy = add.length - bp;
    if (buy) {
      const cost = Object.fromEntries(Object.entries(FACTORY.kinds.belt.cost).map(([k, v]) => [k, v * buy]));
      const err = this.payBuild(p, p.nation && this.nations.get(p.nation), pc, cost, 'bag', `컨베이어 ${buy}칸`, now);
      if (err) return err;
    }
    if (bp) { p.bp.belt -= bp; if (!p.bp.belt) delete p.bp.belt; }
    for (const [u, d] of turn) u[3] = d;
    for (const [u, d] of link) u[4] = (u[4] || 0) | (1 << d);
    fx.m.push(...add);
    pc.fx = fx;
    this.mark('pc:' + i); this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.sendParcel(i);
  },
  // 꾹 눌러 옮기기: (x,y) → (tx,ty). 컨베이어 위 가공기를 빈 컨베이어로 옮기면 가공기만 옮겨 간다
  c_fxmove(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const { pc, i } = r, fx = pc.fx, { tx, ty } = m;
    if (![tx, ty].every((v) => Number.isInteger(v) && v >= 0 && v <= 7) || !fx) return;
    const mm = fx.m.find((q) => q[0] === m.x && q[1] === m.y);
    if (!mm || (mm[0] === tx && mm[1] === ty)) return;
    const def = FACTORY.kinds[mm[2]], to = fx.m.find((q) => q[0] === tx && q[1] === ty);
    const swap = !!(def.onBelt && to && to[2] === 'belt');
    if (to && !swap) return '이미 기계가 있는 칸이에요.';
    if (!to) {
      const o = parcelOrigin(i), wx = o.x + tx + 0.5, wy = o.y + ty + 0.5;
      if (tileAt(wx, wy) === T.WATER || tileAt(wx, wy) === T.MOUNT) return '물·산에는 놓을 수 없어요.';
      for (const [ax, ay] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (buildingAt(wx + ax, wy + ay)) return '건물이 있는 자리예요.';
      const n = nodeAtTile(o.x + tx, o.y + ty), live = n && !this.nodeGone(n.id) ? n : null;
      if (def.on) { if (!live || !def.on.includes(live.kind)) return `${def.name}은(는) ${def.on.map((k) => NODES[k].name).join('·')} 위에 놓아야 해요.`; }
      else if (live) return `${NODES[live.kind].name}을(를) 먼저 철거하세요.`;
    }
    if (def.rail) this.railSettle(now);
    this.settleFx(i, pc, now);
    if (swap) { to[2] = mm[2]; mm[2] = 'belt'; }
    else {
      mm[0] = tx; mm[1] = ty;
      if (onBeltLine(mm[2])) mm.length = 4;   // 끌어서 이은 갈래는 자리가 바뀌면 지움
    }
    this.mark('pc:' + i);
    this.sendParcel(i);
  },
  c_fxput(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const { pc, i } = r;
    const x = clampInt(m.x, 0, 7), y = clampInt(m.y, 0, 7), d = clampInt(m.d, 0, 3) ?? 0;
    const def = FACTORY.kinds[m.k];
    if (x === null || y === null || !def) return;
    const fx = pc.fx || { m: [], st: {}, t: now };
    const under = fx.m.find((mm) => mm[0] === x && mm[1] === y);
    if (def.onBelt) { if (!under || under[2] !== 'belt') return `${def.name}은(는) 컨베이어 위에 설치해요.`; }
    else if (under) return '이미 기계가 있는 칸이에요.';
    if (def.field && (pc.fx && pc.fx.m.filter((q) => q[2] === 'field').length >= 40)) return '밭은 한 땅에 40칸까지예요.';
    const o = parcelOrigin(i), wx = o.x + x + 0.5, wy = o.y + y + 0.5;
    if (tileAt(wx, wy) === T.WATER || tileAt(wx, wy) === T.MOUNT) return '물·산에는 놓을 수 없어요.';
    for (const [ax, ay] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) if (buildingAt(wx + ax, wy + ay)) return '건물이 있는 자리예요.';
    const n = nodeAtTile(o.x + x, o.y + y), live = n && !this.nodeGone(n.id) ? n : null;
    if (def.on) { if (!live || !def.on.includes(live.kind)) return `${def.name}은(는) ${def.on.map((k) => NODES[k].name).join('·')} 위에 놓아야 해요.`; }
    else if (live) return `${NODES[live.kind].name}을(를) 먼저 철거하세요.`;
    const bp = (p.bp && p.bp[m.k]) || 0;   // 설계도가 있으면 재료 대신 설계도 한 장
    if (def.rail || (pc.fx && pc.fx.m.some((q) => q[2] === 'station'))) this.railSettle(now);
    this.settleFx(i, pc, now);
    if (bp) { p.bp[m.k] = bp - 1; if (!p.bp[m.k]) delete p.bp[m.k]; }
    else {
      // 가방 재료로. 나라 땅 + 가까운 나라 상점이면 모자란 만큼 국고(→시장)에서 내 골드로 사서 놓는다
      const n = p.nation && this.nations.get(p.nation);
      const err = this.payBuild(p, n, pc, def.cost, 'bag', def.name, now);
      if (err) return err;
    }
    if (def.onBelt) under[2] = m.k;   // 방향은 깔린 컨베이어 그대로
    else fx.m.push(def.field ? [x, y, m.k, d, null, 0] : m.k === 'station' ? [x, y, m.k, d, 'load', now] : [x, y, m.k, d]);
    pc.fx = fx;
    this.mark('pc:' + i); this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.sendParcel(i);
  },
  c_fxrot(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const mm = r.pc.fx && r.pc.fx.m.find((q) => q[0] === m.x && q[1] === m.y);
    if (!mm) return;
    this.settleFx(r.i, r.pc, now);
    mm[3] = (Number.isInteger(m.d) ? m.d : mm[3] + 1) & 3;
    if (onBeltLine(mm[2])) mm.length = 4;   // 돌리면 끌어서 이은 갈래는 지움
    this.mark('pc:' + r.i);
    this.sendParcel(r.i);
  },
  // 🗑 치우기: 설계도 한 장이 남는다 (다시 놓을 때 재료 대신 씀)
  c_fxstore(p, m, now) { return this.c_fxdel(p, m, now); },
  c_fxdel(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const fx = r.pc.fx, k = fx ? fx.m.findIndex((q) => q[0] === m.x && q[1] === m.y) : -1;
    if (k < 0) return;
    if (fx.m.some((q) => q[2] === 'station' || q[2] === 'rail')) this.railSettle(now);
    this.settleFx(r.i, r.pc, now);
    const def = FACTORY.kinds[fx.m[k][2]];
    p.bp = p.bp || {}; p.bp[fx.m[k][2]] = (p.bp[fx.m[k][2]] || 0) + 1;
    if (def.onBelt) fx.m[k][2] = 'belt';   // 얹은 것만 떼고 컨베이어는 남긴다
    else fx.m.splice(k, 1);
    // 상자가 줄면 넘치는 건 버린다
    const cap = storeCap(fx);
    let used = 0;
    for (const rk of Object.keys(fx.st || {})) { if (rk === 'gold') continue; const v = Math.min(fx.st[rk], Math.max(0, cap - used)); fx.st[rk] = v; used += v; if (!v) delete fx.st[rk]; }
    if (!fx.m.length && !Object.keys(fx.st || {}).length) delete r.pc.fx;
    this.mark('pc:' + r.i); this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.sendParcel(r.i);
  },
  // 🏦 금고: 주인이 같은 땅들의 판매대 돈을 이 땅 창고로 모은다 (가져갈 때만 정산 → 행 쓰기 절약)
  fillVault(p, i, pc, now) {
    for (const [j, v] of this.parcels) {
      if (j === i || v.o !== pc.o || !v.fx || !this.canWorkLand(p, v) || !(v.fx.m.some((q) => q[2] === 'sell') || (v.fx.st && v.fx.st.gold >= 1))) continue;
      this.settleFx(j, v, now);
      const g = Math.floor((v.fx.st && v.fx.st.gold) || 0);
      if (g < 1) continue;
      v.fx.st.gold -= g;
      pc.fx.st = pc.fx.st || {};
      pc.fx.st.gold = (pc.fx.st.gold || 0) + g;
      this.mark('pc:' + j);
      this.sendParcel(j);
    }
  },
  // 창고 가져가기: 개인 땅 → 내 가방·골드, 나라 땅 → 국고
  c_fxtake(p, m, now) {
    const r = this.fxCheck(p, m, now);
    if (r.err) return r.err;
    const fx = r.pc.fx;
    if (!fx) return;
    if (fx.m.some((q) => q[2] === 'station')) this.railSettle(now);
    this.settleFx(r.i, r.pc, now);
    if (fx.m.some((q) => q[2] === 'vault')) this.fillVault(p, r.i, r.pc, now);
    const st = fx.st || (fx.st = {});
    const toNation = r.pc.o.startsWith('n:') ? this.nations.get(r.pc.o.slice(2)) : null;
    const got = [];
    if (toNation) {
      this.settleNation(toNation, now);
      const cap = this.storageCap(toNation);
      for (const rk of Object.keys(st)) {
        const v = Math.floor(st[rk]);
        if (v < 1) continue;
        if (rk === 'gold') { toNation.gold += v; st.gold -= v; got.push(`${v}골드`); continue; }
        const add = Math.min(v, Math.max(0, cap - (toNation.stock[rk] || 0)));
        if (add < 1) continue;
        toNation.stock[rk] = (toNation.stock[rk] || 0) + add; st[rk] -= add; got.push(`${RES[rk].name} ${add}`);
      }
      this.mark('n:' + toNation.id); this.sendNation(toNation, now);
    } else {
      let room = this.capOf(p, now) - bagCount(p.bag);
      for (const rk of Object.keys(st)) {
        const v = Math.floor(st[rk]);
        if (v < 1) continue;
        if (rk === 'gold') { p.gold += v; st.gold -= v; got.push(`${v}골드`); continue; }
        const add = Math.min(v, room);
        if (add < 1) continue;
        p.bag[rk] = (p.bag[rk] || 0) + add; st[rk] -= add; room -= add; got.push(`${RES[rk].name} ${add}`);
      }
      this.mark('p:' + p.id); this.sendTo(p.id, this.me(p));
    }
    for (const rk of Object.keys(st)) if (st[rk] < 1e-6) delete st[rk];
    this.mark('pc:' + r.i);
    this.sendParcel(r.i);
    // 자리가 없어 남긴 것은 무엇이 왜 남았는지 알려 준다
    const left = Object.keys(st).filter((rk) => rk !== 'gold' && st[rk] >= 1).map((rk) => `${RES[rk].name} ${Math.floor(st[rk])}`);
    if (got.length && left.length) this.toast(p.id, `${toNation ? '국고' : '가방'}이 가득 차서 ${left.join(', ')}은(는) 남겨 뒀어요.`);
    this.toast(p.id, got.length ? `📦 ${got.join(', ')} ${toNation ? '→ 국고' : '가져왔어요'}` : (toNation ? '국고가 가득 찼거나 ' : '가방이 가득 찼거나 ') + '가져올 게 없어요.');
  },
};
export { setMachineAt };
