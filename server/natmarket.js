// 나라 안 시장·땅 분양·나라 경매. Game 클래스에 메서드로 붙는다 (game.js 끝에서 설치).
import { RES, LAND, NATMARKET, PLAYER } from '../public/shared/data.js';
import { slotCenter } from '../public/shared/world.js';
import { buildingDist } from '../public/shared/interior.js';
import { rankIndex } from '../public/shared/perms.js';

const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
const bagCount = (bag) => Object.keys(RES).reduce((s, k) => s + (bag[k] || 0), 0);

export const natMarket = {
  // 황제: 백성 추방 (그 사람은 무소속, 분양 땅·임대·매물은 정리)
  c_kick(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'members')) return this.noPerm('members');
    const q = this.players.get(m.p);
    if (!q || q.nation !== n.id || q.id === p.id) return;
    if (n.emperor !== p.id && (q.id === n.emperor || rankIndex(q.fame) >= rankIndex(p.fame))) return '나보다 낮은 직급만 추방할 수 있어요.';
    this.c_leave(q, {}, now);
    this.toast(q.id, `「${n.name}」에서 추방되었어요.`);
    for (const pid of n.members) this.toast(pid, `👑 ${q.name}님이 「${n.name}」에서 추방되었어요.`);
  },
  // 황제: 국고 골드 꺼내기 (모두에게 알림 → 투명하게)
  c_treaswd(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'treasury')) return this.noPerm('treasury');
    this.settleNation(n, now);
    // 자원 꺼내기 (가방 칸만큼)
    if (m.res && RES[m.res]) {
      const r = m.res, room = this.capOf(p, now) - Object.keys(RES).reduce((t, k) => t + (p.bag[k] || 0), 0);
      const cnt = Math.max(0, Math.min(Math.floor(Number(m.n) || 0), n.stock[r] || 0, room));
      if (cnt < 1) return (n.stock[r] || 0) < 1 ? `국고에 ${RES[r].name}이(가) 없어요.` : '가방 공간이 부족해요.';
      n.stock[r] -= cnt; p.bag[r] = (p.bag[r] || 0) + cnt;
      this.mark('n:' + n.id); this.mark('p:' + p.id);
      this.sendNation(n, now); this.sendTo(p.id, this.me(p));
      for (const pid of n.members) if (pid !== p.id) this.toast(pid, `👑 ${this.titleOf(n, p)} ${p.name}님이 국고에서 ${RES[r].name} ${cnt}개를 꺼냈어요.`);
      this.toast(p.id, `국고에서 ${RES[r].name} ${cnt}개를 꺼냈어요.`);
      return;
    }
    const g = Math.floor(Number(m.gold) || 0);
    if (g < 1) return;
    if (g > n.gold) return `국고에 ${Math.floor(n.gold)}골드뿐이에요.`;
    n.gold -= g; p.gold += g;
    this.mark('n:' + n.id); this.mark('p:' + p.id);
    this.sendNation(n, now); this.sendTo(p.id, this.me(p));
    for (const pid of n.members) if (pid !== p.id) this.toast(pid, `👑 ${this.titleOf(n, p)} ${p.name}님이 국고에서 ${g}골드를 꺼냈어요.`);
    this.toast(p.id, `국고에서 ${g}골드를 꺼냈어요.`);
  },
  // 황제: 중앙 시장에서 국고 골드로 재료 사서 바로 국고에 (시장 안에서)
  c_treasbuy(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'treasury')) return this.noPerm('treasury');
    if (!this.atMarket(p, now)) return '중앙 마을 시장에서만 살 수 있어요.';
    const r = String(m.res || '');
    if (!RES[r]) return;
    this.settleNation(n, now);
    const room = Math.max(0, this.storageCap(n) - (n.stock[r] || 0));
    const cnt = Math.max(0, Math.min(Math.floor(Number(m.n) || 0), room, Math.floor(n.gold / RES[r].buy)));
    if (cnt < 1) return '국고 골드나 창고 공간이 부족해요.';
    n.gold -= cnt * RES[r].buy; n.stock[r] = (n.stock[r] || 0) + cnt;
    this.mark('n:' + n.id); this.sendNation(n, now);
    this.toast(p.id, `국고로 ${RES[r].name} ${cnt}개를 샀어요 (-${cnt * RES[r].buy}골드).`);
  },
  // 국고 판매가 (황제가 정한 값, 없으면 기본값). 0 = 팔지 않음
  natPrice(n, res) {
    if (n.mk && n.mk[res] !== undefined) return n.mk[res];
    return Math.max(1, Math.round(RES[res].buy * NATMARKET.defaultRate));
  },
  // 나라 상점 근처인가 (상점 안에 있어도 됨)
  atNatShop(p, n, now, conn) {
    if (conn && conn.att.in) {
      const pc = this.parcels.get(conn.att.in.i), b = pc && pc.b[conn.att.in.s];
      if (b && b.k === 'shop' && pc.o === 'n:' + n.id) return true;
    }
    let ok = false, any = false;
    this.eachBuilding(n, (b, t, i, s) => {
      if (b.k !== 'shop' || b.done > now) return;
      any = true;
      if (!ok && buildingDist(i, s, b, this.posOf(p, null, now)) <= NATMARKET.shopRange + PLAYER.rangeSlack) ok = true;
    });
    return ok ? true : any ? 'far' : 'none';
  },
  natShopCheck(p, n, now, conn) {
    const r = this.atNatShop(p, n, now, conn);
    if (r === 'none') return '나라에 상점을 지어야 나라 시장이 열려요.';
    if (r === 'far') return '나라 상점 가까이(또는 안)에서 이용할 수 있어요.';
    return null;
  },

  // 황제: 국고 판매가 정하기
  c_natprice(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || !this.can(p, n, 'market')) return this.noPerm('market');
    if (!RES[m.res]) return;
    n.mk = { ...(n.mk || {}), [m.res]: clampInt(m.price, 0, NATMARKET.priceMax) };
    this.mark('n:' + n.id);
    this.sendNation(n, now);
  },

  // 국고에서 사기 (건축 재료 등). 골드는 국고로.
  c_natbuyres(p, m, now, conn) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return '나라 사람만 이용할 수 있어요.';
    const err = this.natShopCheck(p, n, now, conn);
    if (err) return err;
    if (!RES[m.res]) return;
    const price = this.natPrice(n, m.res);
    if (!price) return '국고에서 팔지 않는 물건이에요.';
    this.settleNation(n, now);
    const room = this.capOf(p, now) - bagCount(p.bag);
    const want = clampInt(m.n, 1, 10000);
    const cnt = Math.min(want, room, n.stock[m.res] || 0, Math.floor(p.gold / price));
    if (cnt < 1) return (n.stock[m.res] || 0) < 1 ? '국고에 남은 게 없어요.' : room < 1 ? '가방이 가득 찼어요.' : '골드가 부족해요.';
    n.stock[m.res] -= cnt;
    p.bag[m.res] = (p.bag[m.res] || 0) + cnt;
    p.gold -= cnt * price;
    n.gold += cnt * price;
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.sendTo(p.id, this.me(p));
    this.toast(p.id, `${RES[m.res].name} ${cnt}개를 샀어요 (-${cnt * price}골드, 국고로).`);
  },

  // 회원 매물: 내 가방에서 꺼내 맡기고 값을 붙인다
  c_natorder(p, m, now, conn) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return '나라 사람만 이용할 수 있어요.';
    const err = this.natShopCheck(p, n, now, conn);
    if (err) return err;
    if (!RES[m.res]) return;
    n.ord = n.ord || [];
    if (n.ord.length >= NATMARKET.ordersMax) return '나라 시장 매물이 가득 찼어요.';
    if (n.ord.filter((o) => o.p === p.id).length >= NATMARKET.orderMax) return `매물은 한 사람당 ${NATMARKET.orderMax}개까지예요.`;
    const cnt = clampInt(m.n, 1, p.bag[m.res] || 0);
    if (!p.bag[m.res]) return '팔 물건이 없어요.';
    const pr = clampInt(m.price, 1, NATMARKET.priceMax);
    p.bag[m.res] -= cnt;
    if (!p.bag[m.res]) delete p.bag[m.res];
    n.oid = (n.oid || 0) + 1;
    n.ord.push({ id: n.oid, p: p.id, pn: p.name, res: m.res, n: cnt, pr });
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.sendTo(p.id, this.me(p));
  },
  c_natcancel(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    const o = n && (n.ord || []).find((x) => x.id === m.id);
    if (!o || (o.p !== p.id && !this.can(p, n, 'market'))) return;
    this.returnOrder(n, o);
    n.ord = n.ord.filter((x) => x !== o);
    this.mark('n:' + n.id);
    this.sendNation(n, now);
  },
  // 매물을 맡긴 사람 가방으로 (가방이 차도 돌려준다)
  returnOrder(n, o) {
    const q = this.players.get(o.p);
    if (!q) return;
    q.bag[o.res] = (q.bag[o.res] || 0) + o.n;
    this.mark('p:' + q.id);
    this.sendTo(q.id, this.me(q));
  },
  c_natfill(p, m, now, conn) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n) return;
    const err = this.natShopCheck(p, n, now, conn);
    if (err) return err;
    const o = (n.ord || []).find((x) => x.id === m.id);
    if (!o) return '이미 팔린 매물이에요.';
    if (o.p === p.id) return '내 매물이에요.';
    const room = this.capOf(p, now) - bagCount(p.bag);
    const cnt = Math.min(clampInt(m.n, 1, o.n), room, Math.floor(p.gold / o.pr));
    if (cnt < 1) return room < 1 ? '가방이 가득 찼어요.' : '골드가 부족해요.';
    const pay = cnt * o.pr, fee = Math.floor(pay * NATMARKET.feeRate);
    p.gold -= pay;
    p.bag[o.res] = (p.bag[o.res] || 0) + cnt;
    const sl = this.players.get(o.p);
    if (sl) { sl.gold += pay - fee; this.mark('p:' + sl.id); this.sendTo(sl.id, this.me(sl)); this.toast(sl.id, `${p.name}님이 ${RES[o.res].name} ${cnt}개를 샀어요 (+${pay - fee}골드).`); }
    n.gold += fee;
    o.n -= cnt;
    if (o.n <= 0) n.ord = n.ord.filter((x) => x !== o);
    this.mark('p:' + p.id); this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.sendTo(p.id, this.me(p));
  },

  // ---------- 나라 땅 분양 ----------
  heldBy(pid) {
    const out = [];
    for (const [i, v] of this.parcels) if (v.h && v.h.p === pid) out.push(i);
    return out;
  },
  natLand(p, i) {
    const n = p.nation && this.nations.get(p.nation);
    const pc = this.parcels.get(i);
    if (!n || !pc || pc.o !== 'n:' + n.id) return { err: '우리 나라 땅이 아니에요.' };
    return { n, pc };
  },
  // 황제: 고정가 분양 등록 / 취소
  c_natlist(p, m, now) {
    const r = this.natLand(p, m.i);
    if (r.err) return r.err;
    if (!this.can(p, r.n, 'estate')) return this.noPerm('estate');
    if (r.pc.h) return '이미 주인이 있는 땅이에요.';
    if (r.pc.au) return '경매 중인 땅이에요.';
    if (r.pc.b.some((b) => b && (b.k === 'capital' || b.k === 'wing'))) return '궁전이 있는 땅은 분양할 수 없어요.';
    if (m.off) delete r.pc.ns;
    else r.pc.ns = clampInt(m.price, LAND.held.minPrice, NATMARKET.priceMax);
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
  },
  // 나라 사람: 분양받기
  c_natbuyland(p, m, now) {
    const r = this.natLand(p, m.i);
    if (r.err) return r.err;
    const pc = r.pc;
    if (!pc.ns) return '분양 중인 땅이 아니에요.';
    if (pc.h) return '이미 주인이 있어요.';
    if (this.heldBy(p.id).length >= LAND.held.maxPerMember) return `나라 안 개인 땅은 최대 ${LAND.held.maxPerMember}필지예요.`;
    if (p.gold < pc.ns) return `골드가 부족해요 (${pc.ns}골드).`;
    p.gold -= pc.ns;
    r.n.gold += pc.ns;
    this.giveHeld(pc, p, pc.ns);
    delete pc.ns;
    this.mark('p:' + p.id); this.mark('n:' + r.n.id); this.mark('pc:' + m.i);
    this.sendParcel(m.i); this.sendNation(r.n, now); this.sendTo(p.id, this.me(p));
    this.toast(p.id, '땅을 분양받았어요! 이제 이 땅에 내 건물을 지을 수 있어요.');
  },
  giveHeld(pc, p, price) {
    pc.h = { p: p.id, pn: p.name, pr: price };
    // 비어 있는 나라 집 등은 그대로 나라 것, 새로 짓는 건물부터 내 것
  },
  // 황제: 회수 (산 값을 국고에서 돌려주고, 그 땅의 개인 건물은 나라 것이 된다)
  c_natreclaim(p, m, now) {
    const r = this.natLand(p, m.i);
    if (r.err) return r.err;
    if (!this.can(p, r.n, 'estate')) return this.noPerm('estate');
    const h = r.pc.h;
    if (!h) return '분양된 땅이 아니에요.';
    const back = Math.floor((h.pr || 0) * LAND.held.reclaimRefund);
    if (r.n.gold < back) return `국고 골드가 부족해요 (돌려줄 값 ${back}골드).`;
    r.n.gold -= back;
    const q = this.players.get(h.p);
    if (q) { q.gold += back; this.mark('p:' + q.id); this.sendTo(q.id, this.me(q)); this.toast(q.id, `나라가 분양한 땅을 회수했어요. ${back}골드를 돌려받았어요.`); }
    this.releaseHeld(r.pc);
    this.mark('n:' + r.n.id); this.mark('pc:' + m.i);
    this.sendParcel(m.i); this.sendNation(r.n, now);
  },
  releaseHeld(pc) {
    delete pc.h;
    pc.b = pc.b.map((b) => (b && b.own ? (({ own, ...rest }) => rest)(b) : b));
  },
  // 황제: 나라 사람끼리만 입찰하는 경매 (낙찰자가 그 땅의 보유자가 됨)
  c_natauction(p, m, now) {
    const r = this.natLand(p, m.i), A = LAND.auction;
    if (r.err) return r.err;
    if (!this.can(p, r.n, 'estate')) return this.noPerm('estate');
    if (r.pc.h) return '이미 주인이 있는 땅이에요.';
    if (r.pc.au) return '이미 경매 중이에요.';
    if (r.pc.b.some((b) => b && (b.k === 'capital' || b.k === 'wing'))) return '궁전이 있는 땅은 경매에 올릴 수 없어요.';
    const start = clampInt(m.start, A.minStart, 1000000);
    const mins = A.durationsMin.includes(m.min) ? m.min : A.durationsMin[1];
    delete r.pc.ns;
    r.pc.au = { s: p.id, sn: p.name, sk: 'n', nat: r.n.id, st: start, bid: 0, by: null, bn: null, end: now + mins * 60000 };
    this.auctions.add(m.i);
    this.mark('pc:' + m.i);
    this.sendParcel(m.i);
    for (const id of r.n.members) if (id !== p.id) this.toast(id, `나라 땅 경매가 열렸어요! 시작가 ${start}골드`);
  },
  // 나라를 떠나면 분양받은 땅은 나라로 돌아간다 (값은 돌려주지 않음)
  dropHeldOf(pid) {
    for (const i of this.heldBy(pid)) { this.releaseHeld(this.parcels.get(i)); this.mark('pc:' + i); this.sendParcel(i); }
  },
};
