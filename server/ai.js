// AI 주민 (NPC). 진짜 플레이어처럼 players 에 있고, 같은 명령(c_gather, c_sell, c_land, c_found, c_build, c_war, c_sortie…)을
// 서버 안에서 직접 부른다 → 규칙·판정은 사람과 똑같다. 사람이 접속해 있을 때만 움직인다.
import { AI, PLAYER, NATION, RES, RES_KEYS, NODES, BUILDINGS, UNITS, UNIT_KEYS, WAR, LAND } from '../public/shared/data.js';
import { clipMove, posAt, chunk, CHUNKS_PER_ROW, parcelInfo, parcelCenter, parcelIndex, slotCenter, CENTER, TOWN_R, PARCELS_PER_ROW, walkable, parcelsAdjacent } from '../public/shared/world.js';
import { isWalkin, walkinGeo } from '../public/shared/interior.js';
import { findPath } from '../public/shared/path.js';

const C = 64;
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const bagN = (bag) => RES_KEYS.reduce((s, k) => s + (bag[k] || 0), 0);
const ROLE_NODES = { 나무꾼: ['tree'], 광부: ['rock', 'coal', 'ore'], 상인: ['tree', 'rock'], 목수: ['tree'], 농부: ['tree', 'rock'] };

function botConn(game, p) {
  const c = {
    ai: true,
    att: { pid: p.id, mv: { fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: Date.now(), sp: PLAYER.speed }, g: null },
    send() {}, saveAtt() {}, close() {},
  };
  return c;
}

export const ai = {
  humansOnline() { for (const c of this.online.values()) if (!c.ai) return true; return false; },
  bots() { return [...this.players.values()].filter((p) => p.ai); },
  // 봇 만들기·다시 붙이기
  aiEnsure(now) {
    if (this.aiReady) return;
    this.aiReady = true;
    const have = this.bots();
    for (let k = have.length; k < AI.count; k++) {
      const id = 'ai' + (this.meta.seq + 1).toString(36) + k;
      this.meta.seq++; this.mark('meta:0');
      let name = AI.names[k % AI.names.length];
      const role = Math.random() < AI.lordShare ? '영주' : AI.roles[k % AI.roles.length];
      name = `${role} ${name}`;
      if (this.names.has(name.toLowerCase())) name += k;
      const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 14;
      const p = { id, name, ai: { role, st: 'idle', next: 0 }, gold: 120, bag: {}, fame: 0, nation: null, x: CENTER.x + Math.cos(a) * r, y: CENTER.y + Math.sin(a) * r, created: now };
      this.players.set(id, p);
      this.names.set(name.toLowerCase(), id);
      this.mark('p:' + id);
    }
  },
  aiOnline(on, now) {
    for (const p of this.bots()) {
      const c = this.online.get(p.id);
      if (on && !c) {
        const bc = botConn(this, p);
        bc.att.mv = { fx: p.x, fy: p.y, tx: p.x, ty: p.y, t0: now, sp: PLAYER.speed };
        this.online.set(p.id, bc);
        this.broadcast({ t: 'pl', p: this.pubPlayer(p.id) }, p.id);
      } else if (!on && c && c.ai) {
        this.settleGather(p, c, now);
        const pos = posAt(c.att.mv, now); p.x = pos.x; p.y = pos.y;
        this.online.delete(p.id);
        this.broadcast({ t: 'bye', id: p.id });
        this.mark('p:' + p.id);
      }
    }
    this.aiOn = on;
  },
  // 2초마다 (사람이 있을 때만)
  aiTick(now) {
    const humans = this.humansOnline();
    if (!humans) { if (this.aiOn) this.aiOnline(false, now); return; }
    if (now - (this.aiLast || 0) < AI.thinkMs) return;
    this.aiLast = now;
    this.aiEnsure(now);
    if (!this.aiOn) this.aiOnline(true, now);
    this.now = now;
    for (const p of this.bots()) {
      if (p.ai.next > now) continue;
      try { this.aiThink(p, this.online.get(p.id), now); } catch (e) { p.ai.st = 'idle'; p.ai.next = now + 5000; }
    }
  },
  aiCmd(p, conn, t, m, now) {
    const fn = this['c_' + t];
    if (!fn) return '없는 명령';
    const r = fn.call(this, p, { t, ...m }, now, conn);
    return typeof r === 'string' ? r : null;
  },
  // 걷기: A* 길을 찾아 꼭짓점마다 한 구간씩 (목표가 바뀌면 다시 찾음)
  aiWalk(p, conn, x, y, now) {
    const s = p.ai, pos = posAt(conn.att.mv, now);
    // 계속 막히면 목표 근처 다른 자리로
    if ((s.stuck || 0) > 2) { s.jit = { x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 5 }; s.stuck = 0; s.path = null; }
    if (s.jit) { x += s.jit.x; y += s.jit.y; }
    if (!s.path || !s.goal || Math.hypot(s.goal.x - x, s.goal.y - y) > 0.5 || !s.path.length) {
      s.goal = { x, y };
      s.path = findPath(pos.x, pos.y, x, y, 5000);
      if (!s.path.length) s.path = [{ x, y }];
    }
    let wp = s.path[0];
    if (Math.hypot(wp.x - pos.x, wp.y - pos.y) < 0.3 && s.path.length > 1) { s.path.shift(); wp = s.path[0]; }
    const to = clipMove(pos.x, pos.y, wp.x, wp.y);
    if (Math.hypot(to.x - pos.x, to.y - pos.y) < 0.2) { s.path = null; s.stuck = (s.stuck || 0) + 1; } else if (Math.hypot(to.x - x, to.y - y) < 1.5) s.jit = null;
    conn.att.mv = { fx: pos.x, fy: pos.y, tx: to.x, ty: to.y, t0: now, sp: PLAYER.speed };
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv }, p.id);
    const dur = Math.hypot(to.x - pos.x, to.y - pos.y) / PLAYER.speed * 1000;
    s.next = now + Math.max(500, Math.min(dur + 50, 6000));
    if (Math.hypot(to.x - wp.x, to.y - wp.y) < 0.05 && s.path && s.path.length > 1) s.path.shift();
    return Math.hypot(to.x - x, to.y - y);
  },
  aiAt(conn, x, y, now, r = 1.2) { const q = posAt(conn.att.mv, now); return Math.hypot(q.x - x, q.y - y) <= r; },
  // 가까운 캘 곳 (주인 있는 땅 제외)
  aiFindNode(p, conn, kinds, now) {
    const pos = posAt(conn.att.mv, now);
    let best = null, bd = AI.searchR;
    const cx0 = Math.floor(pos.x / C), cy0 = Math.floor(pos.y / C);
    for (let cy = cy0 - 1; cy <= cy0 + 1; cy++) for (let cx = cx0 - 1; cx <= cx0 + 1; cx++) {
      if (cx < 0 || cy < 0 || cx >= CHUNKS_PER_ROW || cy >= CHUNKS_PER_ROW) continue;
      for (const n of chunk(cx, cy).nodes) {
        if (!kinds.includes(n.kind)) continue;
        const d = Math.hypot(n.x - pos.x, n.y - pos.y);
        if (d >= bd) continue;
        if (this.nodeGone(n.id) || this.nodeState(n.id, now).a < 6) continue;
        if (!this.canGatherNode(p, n)) continue;
        if ((this.aiTaken || new Map()).get(n.id) > now && (this.aiTaken.get(n.id + 'p') !== p.id)) continue;
        bd = d; best = n;
      }
    }
    return best;
  },
  aiThink(p, conn, now) {
    const s = p.ai;
    if (!conn) return;
    s.next = now + AI.thinkMs;
    const n = p.nation && this.nations.get(p.nation);
    // 황제: 하던 일과 따로 10초마다 전쟁·군대 판단
    if (n && n.emperor === p.id && now - (s.warAt || 0) > 10000) {
      s.warAt = now;
      if (now - (n.aiBorn || n.created) > AI.warAfterMin * 60000) this.aiWar(p, conn, now, n);
    }
    // 캐는 중이면: 충분히 모였나
    if (conn.att.g) {
      const got = (now - conn.att.g.t0) / 1000;
      if (bagN(p.bag) + got * 1.2 >= Math.min(AI.bagFill, this.capOf(p, now) - 2) || got > 40) { this.aiCmd(p, conn, 'stop', {}, now); s.st = n && Math.random() < 0.7 ? 'donate' : 'sell'; }
      else return;
    }
    // 할 일 고르기
    if (s.st === 'idle' || !s.st) s.st = bagN(p.bag) >= AI.bagFill ? (n ? 'donate' : 'sell') : 'gather';
    if (s.st === 'gather') return this.aiGather(p, conn, now);
    if (s.st === 'sell') return this.aiSell(p, conn, now, n);
    if (s.st === 'donate') return this.aiDonate(p, conn, now, n);
    if (s.st === 'land') return this.aiLand(p, conn, now);
    if (s.st === 'build') return this.aiBuild(p, conn, now, n);
    s.st = 'idle';
  },
  aiGather(p, conn, now) {
    const s = p.ai;
    const kinds = this.aiNeedKinds(p) || ROLE_NODES[s.role] || ['tree', 'rock'];
    let nd = s.node && this.aiNodeOk(p, s.node, now) && kinds.includes(s.nodeObj.kind) ? s.nodeObj : null;
    if (!nd) { nd = this.aiFindNode(p, conn, kinds, now) || this.aiFindNode(p, conn, ['tree', 'rock', 'coal', 'ore'], now); s.node = nd && nd.id; s.nodeObj = nd; }
    if (!nd) { const a = Math.random() * 6.28; const q = posAt(conn.att.mv, now); this.aiWalk(p, conn, q.x + Math.cos(a) * 15, q.y + Math.sin(a) * 15, now); return; }
    this.aiTaken = this.aiTaken || new Map();
    this.aiTaken.set(nd.id, now + 60000); this.aiTaken.set(nd.id + 'p', p.id);
    const q = posAt(conn.att.mv, now);
    const d = Math.hypot(nd.x - q.x, nd.y - q.y);
    if (d > PLAYER.gatherRange) {
      const ux = (q.x - nd.x) / (d || 1), uy = (q.y - nd.y) / (d || 1);
      const left = this.aiWalk(p, conn, nd.x + ux * 1.1, nd.y + uy * 1.1, now);
      s.stuck = left > 0.8 && Math.hypot(conn.att.mv.tx - q.x, conn.att.mv.ty - q.y) < 0.3 ? (s.stuck || 0) + 1 : 0;
      if (s.stuck > 3) { s.node = null; s.stuck = 0; }
      return;
    }
    const err = this.aiCmd(p, conn, 'gather', { node: nd.id }, now);
    if (err) { s.node = null; if (err.includes('가방')) s.st = 'sell'; }
    s.next = now + 3000;
  },
  aiNodeOk(p, id, now) { return !this.nodeGone(id) && this.nodeState(id, now).a >= 3; },
  aiSell(p, conn, now, n) {
    const s = p.ai;
    if (!this.atMarket(p, now)) {
      const a = (p.id.charCodeAt(p.id.length - 1) % 12) / 12 * Math.PI * 2;
      this.aiWalk(p, conn, CENTER.x + Math.cos(a) * 5, CENTER.y + Math.sin(a) * 5, now);
      return;
    }
    // 집 지을 재료는 남겨 둠 (목수·영주)
    const keep = {};
    if (s.role === '목수' && !this.aiHasHouse(p)) Object.assign(keep, BUILDINGS.house.cost);
    if (s.role === '영주' && !n) for (const [k, v] of Object.entries(NATION.foundCost)) if (k !== 'gold') keep[k] = (keep[k] || 0) + v;
    // 부자가 된 주민은 영주가 되어 나라를 꿈꾼다
    if (!n && s.role !== '영주' && p.gold > 1500 && [...this.nations.values()].filter((x) => x.ai).length < AI.maxNations && Math.random() < 0.2) s.role = '영주';
    for (const k of RES_KEYS) {
      const v = (p.bag[k] || 0) - (keep[k] || 0);
      if (v > 0) this.aiCmd(p, conn, 'sell', { res: k, n: v }, now);
    }
    // 다음: 나라 사람이면 기부, 돈 있으면 땅·건물, 영주면 건국
    s.st = 'gather';
    if (n) { if (p.gold > 150) s.st = 'donate'; return; }
    const owned = this.ownedBy('p:' + p.id);
    if (!owned.length && p.gold >= 260) { s.st = 'land'; return; }
    if (owned.length && (s.role === '영주') && p.gold >= NATION.foundCost.gold + 20 && [...this.nations.values()].filter((x) => x.ai).length < AI.maxNations) {
      // 건국 재료는 시장에서 사서 맞춘다
      for (const [k, v] of Object.entries(NATION.foundCost)) if (k !== 'gold' && (p.bag[k] || 0) < v && p.gold > NATION.foundCost.gold + RES[k].buy * (v - (p.bag[k] || 0))) this.aiCmd(p, conn, 'buy', { res: k, n: v - (p.bag[k] || 0) }, now);
      s.st = 'build'; s.found = 1;
      return;
    }
    if (owned.length && !this.aiHasHouse(p)) {
      for (const [k, v] of Object.entries(BUILDINGS.house.cost)) if ((p.bag[k] || 0) < v && p.gold > RES[k].buy * v + 40) this.aiCmd(p, conn, 'buy', { res: k, n: v - (p.bag[k] || 0) }, now);
      if (Object.entries(BUILDINGS.house.cost).every(([k, v]) => (p.bag[k] || 0) >= v)) s.st = 'build';
      return;
    }
    // 나라 없는 사람은 AI 나라에 합류해 보기
    if (!n && s.role !== '영주' && Math.random() < 0.35) {
      const open = [...this.nations.values()].filter((x) => x.open && x.members.length < this.memberCap(x));
      if (open.length) this.aiCmd(p, conn, 'join', { n: rnd(open).id }, now);
    }
  },
  // 궁전 문 앞 (기부하러 가는 자리)
  aiDepotSpot(n) {
    const pc = this.parcels.get(n.capital);
    const s = pc ? pc.b.findIndex((b) => b && b.k === 'capital') : -1;
    if (s >= 0 && isWalkin(pc.b[s])) { const g = walkinGeo(n.capital, s, pc.b[s]); return { x: g.door.x, y: g.door.y + 0.8 }; }
    const c = s >= 0 ? slotCenter(n.capital, s) : parcelCenter(n.capital);
    return { x: c.x, y: c.y + 2.4 };
  },
  // 지금 모자란 재료 → 캘 노드 종류
  aiNeedKinds(p) {
    const s = p.ai, n = p.nation && this.nations.get(p.nation);
    const need = {};
    if (s.role === '목수' && !this.aiHasHouse(p)) Object.assign(need, BUILDINGS.house.cost);
    if (s.role === '영주' && !n) for (const [k, v] of Object.entries(NATION.foundCost)) if (k !== 'gold') need[k] = (need[k] || 0) + v;
    const res2node = { wood: 'tree', stone: 'rock', coal: 'coal', ore: 'ore' };
    const kinds = Object.entries(need).filter(([k, v]) => (p.bag[k] || 0) < v && res2node[k]).map(([k]) => res2node[k]);
    return kinds.length ? kinds : null;
  },
  aiHasHouse(p) { for (const pc of this.parcels.values()) if (pc.o === 'p:' + p.id && pc.b.some((b) => b && b.k === 'house')) return true; return false; },
  aiDonate(p, conn, now, n) {
    const s = p.ai;
    if (!n) { s.st = 'gather'; return; }
    if (!this.nearNationDepot(p, n, now)) { const d = this.aiDepotSpot(n); this.aiWalk(p, conn, d.x, d.y, now); return; }
    const g = Math.floor(p.gold * AI.donateShare);
    this.aiCmd(p, conn, 'donate', { gold: g, res: { ...p.bag } }, now);
    s.st = n.emperor === p.id ? 'build' : 'gather';
  },
  // 땅 사기: 마을에서 가까운 빈 땅 (나라 있으면 나라 땅 옆)
  aiLand(p, conn, now) {
    const s = p.ai;
    if (s.landI === undefined || this.parcels.has(s.landI)) {
      const q = posAt(conn.att.mv, now);
      const i0 = parcelIndex(q.x, q.y);
      let best = -1, bd = 1e9;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const i = i0 + dy * PARCELS_PER_ROW + dx;
        if (i < 0 || i >= PARCELS_PER_ROW * PARCELS_PER_ROW || this.parcels.has(i)) continue;
        const inf = parcelInfo(i);
        if (!inf.buyable || inf.res || inf.price > p.gold) continue;
        const c = parcelCenter(i), d = Math.hypot(c.x - q.x, c.y - q.y) + Math.hypot(c.x - CENTER.x, c.y - CENTER.y) * 0.3;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) { s.st = 'gather'; return; }
      s.landI = best;
    }
    const c = parcelCenter(s.landI);
    if (!this.aiAt(conn, c.x, c.y, now, 3)) { this.aiWalk(p, conn, c.x, c.y, now); return; }
    const err = this.aiCmd(p, conn, 'land', { i: s.landI }, now);
    s.landI = undefined;
    s.st = err ? 'gather' : 'build';
  },
  // 짓기: 집 → (영주) 건국 → 나라 건물
  aiBuild(p, conn, now, n) {
    const s = p.ai;
    if (s.found && !n) {
      const own = this.ownedBy('p:' + p.id)[0];
      if (own === undefined) { s.st = 'land'; return; }
      const c = parcelCenter(own);
      if (!this.aiAt(conn, c.x, c.y, now, 3)) { this.aiWalk(p, conn, c.x, c.y, now); return; }
      const used = new Set([...this.nations.values()].map((x) => x.name));
      const name = AI.nationNames.find((x) => !used.has(x)) || ('AI국' + Math.floor(Math.random() * 99));
      const err = this.aiCmd(p, conn, 'found', { name, i: own }, now);
      s.found = 0;
      if (!err) {
        const nn = this.nations.get(p.nation);
        nn.ai = 1; nn.open = true; nn.aiBorn = now;
        this.mark('n:' + nn.id);
        this.news(`🏰 ${p.name}이(가) 「${nn.name}」을(를) 세웠어요!`);
      }
      s.st = 'gather';
      return;
    }
    if (n && n.emperor === p.id) return this.aiRule(p, conn, now, n);
    // 개인 집
    const own = this.ownedBy('p:' + p.id).find((i) => this.parcels.get(i).b.some((b) => !b));
    if (own === undefined || this.aiHasHouse(p)) { s.st = 'gather'; return; }
    const pc = this.parcels.get(own), slot = pc.b.findIndex((b) => !b);
    const c = slotCenter(own, slot);
    if (!this.aiAt(conn, c.x, c.y + 2.6, now, 2.5)) { this.aiWalk(p, conn, c.x, c.y + 2.6, now); return; }
    this.aiCmd(p, conn, 'build', { i: own, s: slot, k: 'house', size: '1' }, now);
    s.st = 'gather';
  },
  // 황제 AI: 나라 키우기 (건물·훈련·땅·전쟁)
  aiRule(p, conn, now, n) {
    const s = p.ai;
    s.st = 'gather';
    this.settleNation(n, now);
    // 훈련: 병영이 있으면 국고로 (철이 모자라면 시장에서 사서 기부)
    if (this.hasBuilding(n, 'barracks', now)) {
      if ((n.stock.iron || 0) < 10 && n.gold > 400 && this.atMarket(p, now)) this.aiCmd(p, conn, 'treasbuy', { res: 'iron', n: 20 }, now);
      const gs = UNIT_KEYS.reduce((t, k) => t + (n.garrison[k] || 0), 0) + n.train.reduce((t, q) => t + q.n - (q.got || 0), 0);
      if (gs < AI.maxGarrison) for (const k of ['inf', 'cav']) this.aiCmd(p, conn, 'train', { u: k, n: Math.min(10, Math.ceil((AI.maxGarrison - gs) / 2)) }, now);
    }
    // 지을 것: 나라 땅의 빈 칸
    const order = ['house', 'warehouse', 'sawmill', 'smelter', 'barracks', 'tower', 'house', 'guard', 'wall', 'cannon', 'tower', 'house'];
    const have = {};
    this.eachBuilding(n, (b) => { have[b.k] = (have[b.k] || 0) + 1; });
    const want = order.find((k, idx) => (have[k] || 0) < order.slice(0, idx + 1).filter((x) => x === k).length);
    if (want) {
      const def = BUILDINGS[want];
      const lack = Object.entries(def.cost).filter(([k, v]) => (n.stock[k] || 0) < v);
      if (!lack.length) {
        for (const i of this.ownedBy('n:' + n.id)) {
          const pc = this.parcels.get(i), slot = pc.b.findIndex((b) => !b);
          if (slot < 0 || pc.fx) continue;
          const c = slotCenter(i, slot);
          if (!this.aiAt(conn, c.x, c.y + 2.6, now, 2.5)) { this.aiWalk(p, conn, c.x, c.y + 2.6, now); s.st = 'build'; return; }
          this.aiCmd(p, conn, 'build', { i, s: slot, k: want, size: '1' }, now);
          return;
        }
        // 칸이 없으면 땅 넓히기
        if (n.gold > 300 || p.gold > 300) return this.aiExpand(p, conn, now, n);
      } else if (n.gold > 120) {
        // 국고 골드로 시장에서 재료 사기 (시장까지 걸어감)
        if (!this.atMarket(p, now)) { this.aiWalk(p, conn, CENTER.x + 3, CENTER.y + 3, now); s.st = 'build'; return; }
        for (const [k, v] of lack) if (RES[k]) this.aiCmd(p, conn, 'treasbuy', { res: k, n: v - (n.stock[k] || 0) }, now);
      } else if (p.gold > 60) {
        // 모자란 재료를 시장에서 사서 기부하러 감
        for (const [k, v] of lack) if (RES[k] && p.gold > RES[k].buy * 5) this.aiCmd(p, conn, 'buy', { res: k, n: Math.min(v - (n.stock[k] || 0), Math.floor(p.gold / RES[k].buy)) }, now);
        if (bagN(p.bag) > 0) s.st = 'donate';
      }
    }
  },
  aiExpand(p, conn, now, n) {
    const owned = this.ownedBy('n:' + n.id);
    for (const j of owned) for (const d of [1, -1, PARCELS_PER_ROW, -PARCELS_PER_ROW]) {
      const i = j + d;
      if (this.parcels.has(i) || i < 0) continue;
      const inf = parcelInfo(i);
      if (!inf.buyable || inf.res) continue;
      const c = parcelCenter(i);
      if (!this.aiAt(conn, c.x, c.y, now, 4)) { this.aiWalk(p, conn, c.x, c.y, now); p.ai.st = 'build'; return; }
      if (p.gold < inf.price && n.gold > inf.price) { /* 황제 돈으로 */ }
      this.aiCmd(p, conn, 'land', { i }, now);
      return;
    }
  },
  aiWar(p, conn, now, n) {
    const gar = n.garrison || {};
    const size = UNIT_KEYS.reduce((s, k) => s + (gar[k] || 0), 0);
    const mine = [...this.armies.values()].filter((a) => a.n === n.id);
    // 이미 나가 있는 군대: 점령하고 쉬면 다음 땅으로, 약해지면 귀환
    for (const a of mine) {
      const left = UNIT_KEYS.reduce((s, k) => s + Math.ceil(a.hp[k] / UNITS[k].hp - 1e-6), 0);
      if (left < 6 && a.st !== 'back') { this.armyBack(a, now); continue; }
      if (a.st === 'idle') {
        const t = this.aiTarget(n, parcelCenter(a.ti));
        if (t) this.c_army(p, { id: a.id, cmd: 'go', ti: t.i }, now); else this.armyBack(a, now);
      }
    }
    if (mine.length || size < AI.warArmyMin) return;
    // 가까운 나라와 전쟁
    const cap = parcelCenter(n.capital);
    let foe = null, fd = AI.warRange;
    for (const o of this.nations.values()) {
      if (o.id === n.id) continue;
      const d = Math.hypot(parcelCenter(o.capital).x - cap.x, parcelCenter(o.capital).y - cap.y);
      if (d < fd) { fd = d; foe = o; }
    }
    if (!foe) return;
    if (n.wars[foe.id] === undefined) { if (!n.aiWarAt || now - n.aiWarAt > 30 * 60000) { n.aiWarAt = now; this.aiCmd(p, conn, 'war', { n: foe.id }, now); } return; }
    const t = this.aiTarget(n, cap, foe);
    if (!t) return;
    const send = Object.fromEntries(UNIT_KEYS.map((k) => [k, Math.floor((gar[k] || 0) * 0.75)]));
    this.sortie(n, p.id, send, t.i, now);
  },
  // 공격할 땅: 적 나라 땅 중 가까운 곳 (성벽 적은 곳 우선)
  aiTarget(n, from, only) {
    let best = null, bd = 1e9;
    for (const [i, pc] of this.parcels) {
      if (!pc.o.startsWith('n:')) continue;
      const o = this.nations.get(pc.o.slice(2));
      if (!o || o.id === n.id || (only && o.id !== only.id) || n.wars[o.id] === undefined) continue;
      if (this.warReady(n, o, this.now) !== null) continue;
      const c = parcelCenter(i), walls = pc.b.filter((b) => b && b.k === 'wall').length;
      const d = Math.hypot(c.x - from.x, c.y - from.y) + walls * 20;
      if (d < bd) { bd = d; best = { i, o }; }
    }
    return best;
  },
  aiAwake() { return this.humansOnline(); },
};
export { slotCenter, isWalkin, walkinGeo, walkable, parcelsAdjacent, LAND, NODES, TOWN_R };
