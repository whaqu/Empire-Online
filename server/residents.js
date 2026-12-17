// 같이 살기(동거인·세입자 월세)와 실내 위치 공유. Game 클래스에 메서드로 붙는다.
import { HOUSING, RENT, INTERIOR } from '../public/shared/data.js';
import { roomDims } from '../public/shared/interior.js';
import { nameKey } from './auth.js';

const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);

export const residents = {
  isResident(b, pid) { return !!(b.rs && b.rs.some((r) => r.p === pid)); },
  myHouse(p, m) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b || b.k !== 'house' || b.own !== p.id) return null;
    return { pc, b };
  },

  // 집주인 → 상대에게 같이 살기 제안 (동거인 또는 세입자)
  c_resoffer(p, m, now) {
    const h = this.myHouse(p, m);
    if (!h) return '내 집에서만 정할 수 있어요.';
    const pid = this.names.get(nameKey(String(m.name || '')));
    const q = pid && this.players.get(pid);
    if (!q) return '그 이름의 플레이어가 없어요.';
    if (q.id === p.id) return '나 자신은 이미 집주인이에요.';
    if (!this.online.has(q.id)) return '접속 중인 사람에게만 제안할 수 있어요.';
    if (this.isResident(h.b, q.id)) return '이미 함께 사는 사람이에요.';
    if ((h.b.rs || []).length >= HOUSING.maxResidents) return `함께 사는 사람은 최대 ${HOUSING.maxResidents}명이에요.`;
    const k = m.k === 'tenant' ? 'tenant' : 'mate';
    const rent = k === 'tenant' ? clampInt(m.rent, 1, HOUSING.rentMax) : 0;
    const per = HOUSING.periodsDays.includes(m.per) ? m.per : HOUSING.periodsDays[0];
    this.resOffers = this.resOffers || new Map();
    this.resSeq = (this.resSeq || 0) + 1;
    const o = { id: this.resSeq, from: p.id, fn: p.name, to: q.id, i: m.i, s: m.s, k, rent, per, exp: now + HOUSING.offerExpireSec * 1000 };
    this.resOffers.set(o.id, o);
    this.sendTo(q.id, { t: 'resoffer', o });
    this.toast(p.id, `${q.name}님에게 ${k === 'tenant' ? `세입 제안(${per}일마다 ${rent}골드)` : '동거 제안'}을 보냈어요.`);
  },
  c_resaccept(p, m, now) {
    const o = this.resOffers && this.resOffers.get(m.id);
    if (!o || o.to !== p.id) return '없어진 제안이에요.';
    this.resOffers.delete(o.id);
    if (o.exp < now) return '제안 시간이 지났어요.';
    const owner = this.players.get(o.from);
    const pc = this.parcels.get(o.i), b = pc && pc.b[o.s];
    if (!owner || !b || b.own !== owner.id) return '그 집이 더 이상 없어요.';
    if (this.isResident(b, p.id)) return;
    if ((b.rs || []).length >= HOUSING.maxResidents) return '집이 가득 찼어요.';
    const r = { p: p.id, pn: p.name, k: o.k, rent: o.rent, per: o.per };
    if (o.k === 'tenant') {
      if (p.gold < o.rent) return `첫 월세 ${o.rent}골드가 필요해요.`;
      p.gold -= o.rent; owner.gold += o.rent;
      r.next = now + o.per * RENT.dayMs;
      this.mark('p:' + owner.id); this.sendTo(owner.id, this.me(owner));
    }
    b.rs = [...(b.rs || []), r];
    this.mark('p:' + p.id); this.mark('pc:' + o.i);
    this.sendParcel(o.i); this.sendInterior(o.i, o.s);
    this.sendTo(p.id, this.me(p));
    this.toast(owner.id, `${p.name}님이 ${o.k === 'tenant' ? '세입자' : '동거인'}가 되었어요.${o.k === 'tenant' ? ` (+${o.rent}골드)` : ''}`);
    this.toast(p.id, `${owner.name}님 집에서 같이 살게 됐어요! 들어가서 침대에서 「여기서 시작하기」를 누르면 그 집에서 시작해요.`);
  },
  c_resdecline(p, m) {
    const o = this.resOffers && this.resOffers.get(m.id);
    if (!o || o.to !== p.id) return;
    this.resOffers.delete(o.id);
    this.toast(o.from, `${p.name}님이 제안을 거절했어요.`);
  },
  // 집주인이 내보내기 / 내가 나가기
  c_reskick(p, m) {
    const h = this.myHouse(p, m);
    if (!h || !this.isResident(h.b, m.p)) return;
    this.removeResident(m.i, m.s, m.p, '집주인이 같이 살기를 끝냈어요.');
  },
  c_resleave(p, m) {
    const pc = this.parcels.get(m.i), b = pc && pc.b[m.s];
    if (!b || !this.isResident(b, p.id)) return;
    this.removeResident(m.i, m.s, p.id, null);
    if (b.own) this.toast(b.own, `${p.name}님이 집에서 나갔어요.`);
  },
  removeResident(i, s, pid, msg) {
    const b = this.parcels.get(i).b[s];
    b.rs = (b.rs || []).filter((r) => r.p !== pid);
    if (!b.rs.length) delete b.rs;
    this.mark('pc:' + i);
    this.sendParcel(i); this.sendInterior(i, s);
    if (msg) this.toast(pid, msg);
    // 그 집 안에 있었으면 밖으로
    const c = this.online.get(pid);
    const p = this.players.get(pid);
    if (c && p && c.att.in && c.att.in.i === i && c.att.in.s === s) this.c_exit(p, {}, this.now || Date.now(), c);
  },

  // 월세 정산: 주기가 된 세입자 골드에서 집주인에게. 모자라면 계약 끝.
  dueRent(now) {
    let any = false;
    for (const [i, pc] of this.parcels) {
      pc.b.forEach((b, s) => {
        if (!b || !b.rs) return;
        for (const r of [...b.rs]) {
          if (r.k !== 'tenant' || !r.next || r.next > now) continue;
          any = true;
          const t = this.players.get(r.p), o = b.own && this.players.get(b.own);
          if (!t || !o) { this.removeResident(i, s, r.p, null); continue; }
          if (t.gold < r.rent) {
            this.removeResident(i, s, r.p, `월세 ${r.rent}골드가 모자라 ${o.name}님 집에서 나가게 됐어요.`);
            this.toast(o.id, `${t.name}님이 월세를 못 내서 계약이 끝났어요.`);
            continue;
          }
          t.gold -= r.rent; o.gold += r.rent;
          r.next += r.per * RENT.dayMs;
          this.mark('p:' + t.id); this.mark('p:' + o.id); this.mark('pc:' + i);
          this.sendTo(t.id, this.me(t)); this.sendTo(o.id, this.me(o));
          this.toast(o.id, `${t.name}님 월세 +${r.rent}골드`);
        }
      });
    }
    return any;
  },
  nextRent() {
    let t = Infinity;
    for (const pc of this.parcels.values()) for (const b of pc.b) if (b && b.rs) for (const r of b.rs) if (r.next) t = Math.min(t, r.next);
    return t;
  },

  // 실내 위치: 같은 건물 안 사람들에게만 전한다
  c_ipos(p, m, now, conn) {
    const at = conn.att.in;
    if (!at) return;
    if (now - (conn.ipAt || 0) < HOUSING.iposMs) return;
    conn.ipAt = now;
    const b = this.parcels.get(at.i).b[at.s];
    const R = roomDims(b.k, b.x);
    if (!R || ![m.x, m.z, m.yw].every(Number.isFinite)) return;
    const ip = {
      x: Math.max(-R.W / 2, Math.min(R.W / 2, +m.x.toFixed(2))),
      z: Math.max(-R.D / 2, Math.min(R.D / 2 + 0.5, +m.z.toFixed(2))),
      y: Math.max(-1, Math.min(R.floors * INTERIOR.height, +(+m.y || 0).toFixed(2))),
      yw: +m.yw.toFixed(2),
      sit: m.sit ? 1 : 0,
    };
    conn.att.ip = ip;
    for (const w of this.whoInside(at.i, at.s)) if (w.id !== p.id) this.sendTo(w.id, { t: 'ipos', id: p.id, ...ip });
  },
};
