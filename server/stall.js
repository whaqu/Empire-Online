// 가게: 어느 건물에서나 물건을 진열해 팔고 산다. Game 클래스에 메서드로 붙는다.
// 진열 한 칸 = { id, r: 자원, n: 개수, pr: 개당 값, p: 판 사람 id (나라 국고면 'n:나라id'), pn: 이름 }
import { STALL, RES, BUILDINGS, PLAYER } from '../public/shared/data.js';
import { isWalkin, walkinGeo } from '../public/shared/interior.js';
import { slotCenter } from '../public/shared/world.js';

const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
const bagCount = (bag) => Object.keys(RES).reduce((s, k) => s + (bag[k] || 0), 0);

export const stall = {
  // 그 건물 안에 있거나 벽 가까이 있어야 한다
  stallAt(p, m, now, conn) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b || !BUILDINGS[b.k] || b.k === 'part' || b.k === 'wing' || b.k === 'wall') return null;
    if (b.done > now) return null;
    const inside = conn && conn.att.in && conn.att.in.i === m.i && conn.att.in.s === m.s;
    if (!inside) {
      if (conn && conn.att.in) return null;
      const g = isWalkin(b) ? walkinGeo(m.i, m.s, b) : null;
      const c = g ? { x: g.cx, y: g.cy } : slotCenter(m.i, m.s);
      const r = (g ? Math.max(g.hw, g.hd) : 2) + STALL.near;
      if (!this.near(p, c, r, now)) return null;
    }
    return { pc, b, i: m.i, s: m.s };
  },
  // 이 건물에 물건을 올릴 수 있는 사람: 집은 주인·입주자, 개인 건물은 주인·입주자, 나라 땅 건물은 그 나라 사람, 내 땅 건물은 나
  canStall(p, pc, b) {
    if (b.k === 'house') return this.houseCtl(pc, b) === p.id || this.isResident(b, p.id);
    if (b.own) return b.own === p.id || this.isResident(b, p.id);
    if (pc.o === 'p:' + p.id) return true;
    return !!(p.nation && pc.o === 'n:' + p.nation);
  },
  sendStall(i) { this.mark('pc:' + i); this.sendParcel(i); },

  c_stallput(p, m, now, conn) {
    const at = this.stallAt(p, m, now, conn);
    if (!at) return '가게 건물 안이나 가까이에서 올릴 수 있어요.';
    if (!this.canStall(p, at.pc, at.b)) return '이 건물에는 물건을 올릴 수 없어요 (주인·입주자·그 나라 사람만).';
    const r = String(m.r || '');
    if (!RES[r]) return;
    const pr = clampInt(m.pr, 1, STALL.priceMax);
    const fromNat = !!m.nat;
    const n = fromNat && p.nation && this.nations.get(p.nation);
    if (fromNat && (!n || !this.can(p, n, 'market') || at.pc.o !== 'n:' + n.id)) return '국고 물건은 「시장 관리」 권한이 있는 사람(황제 포함)이 나라 건물에서만 올릴 수 있어요.';
    if (fromNat) this.settleNation(n, now);
    const have = fromNat ? n.stock[r] || 0 : p.bag[r] || 0;
    const cnt = clampInt(m.n, 1, Math.min(STALL.maxN, have));
    if (have < 1 || cnt < 1) return `${fromNat ? '국고에' : '가방에'} ${RES[r].name}이(가) 없어요.`;
    const sl = at.b.sl || [];
    const who = fromNat ? 'n:' + n.id : p.id;
    // 같은 사람이 같은 값으로 올린 같은 물건은 한 칸에 합친다
    const same = sl.find((x) => x.p === who && x.r === r && x.pr === pr);
    if (!same && sl.length >= STALL.max) return `진열 칸이 가득 찼어요 (최대 ${STALL.max}칸).`;
    if (same && same.n + cnt > STALL.maxN) return `한 칸에 ${STALL.maxN}개까지예요.`;
    if (fromNat) { n.stock[r] -= cnt; this.mark('n:' + n.id); this.sendNation(n, now); }
    else { p.bag[r] -= cnt; if (!p.bag[r]) delete p.bag[r]; this.mark('p:' + p.id); this.sendTo(p.id, this.me(p)); }
    if (same) same.n += cnt;
    else {
      at.b.sq = (at.b.sq || 0) + 1;
      sl.push({ id: at.b.sq, r, n: cnt, pr, p: who, pn: fromNat ? n.name : p.name });
    }
    at.b.sl = sl;
    this.sendStall(at.i);
    this.toast(p.id, `${RES[r].name} ${cnt}개를 개당 ${pr}골드에 올렸어요.`);
  },

  // 내가 올린 물건 거두기 (황제는 국고 물건도). 건물 주인은 남의 물건을 내려 돌려줄 수 있다.
  c_stalltake(p, m, now, conn) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    const sl = b && b.sl;
    const k = sl ? sl.findIndex((x) => x.id === m.k) : -1;
    if (k < 0) return;
    const it = sl[k];
    const nat = it.p.startsWith && it.p.startsWith('n:') ? this.nations.get(it.p.slice(2)) : null;
    const owner = b.k === 'house' ? this.houseCtl(pc, b) === p.id : b.own ? b.own === p.id : pc.o === 'p:' + p.id || (pc.o.startsWith('n:') && this.can(p, this.nations.get(pc.o.slice(2)), 'market'));
    const mine = it.p === p.id || (nat && this.can(p, nat, 'market'));
    if (!mine && !owner) return '내가 올린 물건만 거둘 수 있어요.';
    if (nat) {
      this.settleNation(nat, now);
      nat.stock[it.r] = (nat.stock[it.r] || 0) + it.n;
      this.mark('n:' + nat.id); this.sendNation(nat, now);
    } else {
      const q = this.players.get(it.p);
      if (q) {
        // 내 물건은 가방 칸이 있어야 거둔다. 남이 내리면 가방이 넘쳐도 돌려준다 (잃어버리지 않게)
        if (q.id === p.id && bagCount(q.bag) + it.n > this.capOf(q, now)) return '가방 공간이 부족해요.';
        q.bag[it.r] = (q.bag[it.r] || 0) + it.n;
        this.mark('p:' + q.id); this.sendTo(q.id, this.me(q));
        if (q.id !== p.id) this.toast(q.id, `${p.name}님이 진열한 ${RES[it.r].name} ${it.n}개를 내려서 돌려받았어요.`);
      }
    }
    sl.splice(k, 1);
    if (!sl.length) delete b.sl;
    this.sendStall(m.i);
  },

  c_stallbuy(p, m, now, conn) {
    const at = this.stallAt(p, m, now, conn);
    if (!at) return '가게 건물 안이나 가까이 가야 살 수 있어요.';
    const sl = at.b.sl || [];
    const it = sl.find((x) => x.id === m.k);
    if (!it) return '이미 팔린 물건이에요.';
    if (it.p === p.id) return '내가 올린 물건이에요.';
    const room = this.capOf(p, now) - bagCount(p.bag);
    const cnt = clampInt(m.n, 1, Math.min(it.n, room, Math.floor(p.gold / it.pr)));
    if (room < 1) return '가방 공간이 부족해요.';
    if (p.gold < it.pr || cnt < 1) return '골드가 부족해요.';
    const total = cnt * it.pr;
    // 나라 땅이면 수수료는 그 나라 국고로 (나라가 판 물건은 수수료 없음)
    const landN = at.pc.o.startsWith('n:') ? this.nations.get(at.pc.o.slice(2)) : null;
    const seller = it.p.startsWith('n:') ? this.nations.get(it.p.slice(2)) : null;
    const fee = landN && (!seller || seller.id !== landN.id) ? Math.floor(total * STALL.fee) : 0;
    p.gold -= total;
    p.bag[it.r] = (p.bag[it.r] || 0) + cnt;
    if (seller) { seller.gold += total - fee; this.mark('n:' + seller.id); this.sendNation(seller, now); }
    else {
      const q = this.players.get(it.p);
      if (q) { q.gold += total - fee; this.mark('p:' + q.id); this.sendTo(q.id, this.me(q)); this.toast(q.id, `🛒 ${p.name}님이 ${RES[it.r].name} ${cnt}개를 샀어요 (+${total - fee}골드).`); }
    }
    if (fee) { landN.gold += fee; this.mark('n:' + landN.id); this.sendNation(landN, now); }
    it.n -= cnt;
    if (it.n <= 0) sl.splice(sl.indexOf(it), 1);
    if (!sl.length) delete at.b.sl; else at.b.sl = sl;
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.sendStall(at.i);
    this.toast(p.id, `${RES[it.r].name} ${cnt}개를 샀어요 (-${total}골드).`);
  },
};
void PLAYER;
