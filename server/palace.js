// 🏰 궁전 증축(업그레이드)과 이사. 판정은 전부 여기(서버)에서.
import { BUILDINGS, RES, PALACE, NATION, FURNITURE, levelCost, sizeInfo } from '../public/shared/data.js';
import { checkLayout, furnitureOf, walkinGeo } from '../public/shared/interior.js';
import { findSite, coverOf, palaceSlot, tierOf } from '../public/shared/palace.js';

const need = (i, sz) => { const z = sizeInfo(sz); return `${tierOf(i).name}은 우리 나라의 빈 ${Math.ceil(z.cols / 2) * Math.ceil(z.rows / 2)}필지가 붙어 있어야 해요`; };

export const palace = {
  palaceHead(n) {
    const pc = this.parcels.get(n.capital);
    const s = pc ? pc.b.findIndex((b) => b && b.k === 'capital') : -1;
    return s < 0 ? null : { i: n.capital, s, b: pc.b[s], pc };
  },
  // 옛 궁전을 치우고 새 터에 세운다. 가구는 새 방에 안 맞는 것만 빼고 값을 돌려준다
  setPalace(n, site, lv, now, done) {
    const old = this.palaceHead(n);
    if (!old) return false;
    const was = [...this.parcels].filter(([, v]) => v.o === 'n:' + n.id && v.b.some((b) => palaceSlot(v, b)));
    // 안에 있던 사람은 옛 문 앞으로 나온다
    for (const w of this.whoInside(old.i, old.s)) { const c = this.online.get(w.id), q = this.players.get(w.id); if (c && q) { this.c_exit(q, {}, now, c); this.toast(w.id, '궁전 공사로 밖에 나왔어요.'); } }
    const sz = tierOf(lv).sz;
    const x = { ...(old.b.x || {}), sz, fl: Math.min(lv, 3) };
    delete x.ext; delete x.grow;
    let items = furnitureOf(old.b).slice(), back = 0;
    for (let guard = 0; guard < 100; guard++) {
      const chk = checkLayout('capital', items, x);
      if (!chk.err) { items = chk.items; break; }
      if (chk.bad < 0) break;
      back += FURNITURE[items[chk.bad][0]].price;
      items.splice(chk.bad, 1);
    }
    const nb = { ...old.b, lv, done, x };
    if (old.b.f) nb.f = items;
    const touched = new Set();
    for (const [j, v] of was) { v.b = v.b.map((b) => (palaceSlot(v, b) ? null : b)); touched.add(j); }
    for (const j of coverOf(site.anchor, sz)) {
      const v = this.parcels.get(j);
      if (j === site.anchor) v.b = [nb, ...[1, 2, 3].map(() => ({ k: 'part', ref: 0, lv: 1, done: 0 }))];
      else v.b = [0, 1, 2, 3].map(() => ({ k: 'wing', pi: site.anchor, lv: 1, done: 0 }));
      touched.add(j);
    }
    n.capital = site.anchor;
    this.mark('n:' + n.id);
    for (const j of touched) { this.mark('pc:' + j); this.sendParcel(j); }
    const emp = this.players.get(n.emperor);
    if (back && emp) { emp.gold += back; this.mark('p:' + emp.id); this.sendTo(emp.id, this.me(emp)); this.toast(emp.id, `새 방에 안 맞는 가구 값 ${back}골드를 돌려받았어요.`); }
    this.sendNation(n, now);
    return true;
  },
  // 옛 저장분: 궁전이 단계 크기보다 작으면 자리가 될 때 넓혀 준다
  fitPalaces(now) {
    for (const n of this.nations.values()) {
      const h = this.palaceHead(n);
      if (!h || (h.b.x && h.b.x.sz === tierOf(h.b.lv).sz)) continue;
      const site = findSite(this.parcels, n.id, h.i, tierOf(h.b.lv).sz);
      if (!site.err) this.setPalace(n, site, h.b.lv, now, h.b.done);
    }
  },
  upgradePalace(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || n.emperor !== p.id) return '황제만 궁전을 올릴 수 있어요.';
    const h = this.palaceHead(n);
    if (!h || h.i !== m.i) return;
    if (n.move) return '궁전 이사 중이에요.';
    if (h.b.done > now) return '아직 짓는 중이에요.';
    if (h.b.lv >= BUILDINGS.capital.maxLevel) return '최고 단계예요.';
    const lv = h.b.lv + 1, site = findSite(this.parcels, n.id, h.i, tierOf(lv).sz);
    if (site.err) return `${need(lv, tierOf(lv).sz)} (${site.err}).`;
    const cost = levelCost('capital', h.b.lv);
    this.settleNation(n, now);
    for (const [k, v] of Object.entries(cost)) if ((n.stock[k] || 0) < v) return `국고에 ${RES[k].name}이(가) 부족해요 (${v}개).`;
    for (const [k, v] of Object.entries(cost)) n.stock[k] -= v;
    this.setPalace(n, site, lv, now, now + PALACE.upgradeSec * 1000 * lv);
    this.broadcast({ t: 'news', m: `「${n.name}」이(가) ${tierOf(lv).name}을 짓기 시작했어요!` });
  },
  c_pmove(p, m, now) {
    const n = p.nation && this.nations.get(p.nation);
    if (!n || n.emperor !== p.id) return '황제만 궁전을 옮길 수 있어요.';
    const h = this.palaceHead(n);
    if (!h || !Number.isInteger(m.i)) return;
    if (n.move) return '이미 이사 중이에요.';
    if (h.b.done > now) return '아직 짓는 중이에요.';
    const sz = tierOf(h.b.lv).sz, site = findSite(this.parcels, n.id, m.i, sz);
    if (site.err) return `${need(h.b.lv, sz)} (${site.err}).`;
    if (site.anchor === h.i) return '지금 궁전이 있는 자리예요.';
    if (this.underAttack(n)) return '적이 쳐들어오는 동안에는 옮길 수 없어요.';
    n.move = { i: m.i, at: now + PALACE.moveSec * 1000 };
    this.mark('n:' + n.id);
    this.sendNation(n, now);
    this.toast(p.id, `궁전 이사를 시작했어요. ${PALACE.moveSec}초 뒤에 옮겨져요.`);
  },
  underAttack(n) {
    return [...this.armies.values()].some((a) => a.n !== n.id && a.st !== 'back' && this.parcels.get(a.ti) && this.parcels.get(a.ti).o === 'n:' + n.id);
  },
  finishMoves(now) {
    let any = false;
    for (const n of this.nations.values()) {
      if (!n.move || n.move.at > now) continue;
      any = true;
      const h = this.palaceHead(n), to = n.move.i;
      delete n.move;
      this.mark('n:' + n.id);
      const site = h && findSite(this.parcels, n.id, to, tierOf(h.b.lv).sz);
      const why = !h ? '궁전이 없어요' : site.err || (this.underAttack(n) ? '적이 쳐들어왔어요' : null);
      if (why) { this.toast(n.emperor, `궁전 이사를 못 했어요 (${why}).`); this.sendNation(n, now); continue; }
      this.setPalace(n, site, h.b.lv, now, 0);
      for (const pid of n.members) this.toast(pid, '🏰 궁전 이사가 끝났어요!');
    }
    return any;
  },
  nextMove() {
    let t = Infinity;
    for (const n of this.nations.values()) if (n.move) t = Math.min(t, n.move.at);
    return t;
  },
};
