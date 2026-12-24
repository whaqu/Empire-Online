// ⛴ 항구와 뱃길: 섬의 정해진 항구 땅을 가진 나라가 항구를 짓고(3단계), 누구나 섬↔육지를 배로 오간다. Game 에 붙는다.
// 저장: meta.ports { 섬 번호: 단계 }. 항해 중인 사람은 conn.att.sail { to:{x,y}, end }.
import { PORT, RES, ISLANDS } from '../public/shared/data.js';
import { posAt, freeNear, parcelCenter, islandAt } from '../public/shared/world.js';
import { harborList } from '../public/shared/travel.js';

export const port = {
  portLevel(k) { return (this.meta.ports || {})[k] || 0; },
  c_port(p, m, now, conn) {
    const h = harborList()[m.k];
    if (!h) return;
    const n = p.nation && this.nations.get(p.nation), pc = this.parcels.get(h.parcel);
    if (!n || !pc || pc.o !== 'n:' + n.id) return `${h.name} 항구 자리의 땅을 가진 나라만 지을 수 있어요.`;
    if (!this.can(p, n, 'build')) return this.noPerm('build');
    const pos = posAt(conn.att.mv, now);
    if (Math.hypot(pos.x - h.isle.x, pos.y - h.isle.y) > 10) return '항구 자리 가까이에서 지어요.';
    const lv = this.portLevel(m.k), def = PORT.levels[lv];
    if (!def) return '이미 가장 큰 항구예요.';
    this.settleNation(n, now);
    if (n.gold < def.gold) return `국고 골드가 부족해요 (${def.gold}).`;
    for (const [r, v] of Object.entries(def.res)) if ((n.stock[r] || 0) < v) return `국고에 ${RES[r].name}이(가) 부족해요 (${v}).`;
    n.gold -= def.gold;
    for (const [r, v] of Object.entries(def.res)) n.stock[r] -= v;
    this.meta.ports = { ...(this.meta.ports || {}), [m.k]: lv + 1 };
    this.mark('meta:0'); this.mark('n:' + n.id); this.sendNation(n, now);
    this.broadcast({ t: 'ports', ports: this.meta.ports });
    this.news(`⛴ 「${n.name}」가 ${h.name}에 ${def.name} 항구를 열었어요! 육지에서도 건너갈 수 있어요.`);
    const c = parcelCenter(n.capital);
    if (lv === 0 && islandAt(c.x, c.y) === ISLANDS[m.k]) this.toast(p.id, `⚓ 이제 바다 건너 육지 항구 근처(${PORT.landR}칸 안)에도 나라 땅을 살 수 있어요.`);
  },
  c_sail(p, m, now, conn) {
    if (conn.att.tr) return '기차에서 내린 뒤에 할 수 있어요.';
    const h = harborList()[m.k];
    if (!h || conn.att.in || conn.att.sail) return;
    const lv = this.portLevel(m.k);
    if (!lv) return '아직 항구가 없어요.';
    const pos = posAt(conn.att.mv, now);
    const toIsle = Math.hypot(pos.x - h.main.x, pos.y - h.main.y) <= 5;
    if (!toIsle && Math.hypot(pos.x - h.isle.x, pos.y - h.isle.y) > 5) return '항구에 가까이 가야 탈 수 있어요.';
    this.settleGather(p, conn, now);
    this.dismount(p, now);
    const a = toIsle ? h.mainSea : h.isleSea, b = toIsle ? h.isleSea : h.mainSea, sp = PORT.levels[lv - 1].speed;
    conn.att.mv = { fx: a.x, fy: a.y, tx: b.x, ty: b.y, t0: now, sp, sh: lv };
    conn.att.sail = { to: toIsle ? h.isle : h.main, end: now + Math.hypot(b.x - a.x, b.y - a.y) / sp * 1000 };
    conn.saveAtt();
    conn.send({ t: 'fix', tp: 1, mv: conn.att.mv });
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv }, p.id);
  },
  // 도착했으면(또는 force) 육지에 내려놓는다. 아직 항해 중이면 false
  settleSail(p, conn, now, force = false) {
    const s = conn.att && conn.att.sail;
    if (!s) return true;
    if (!force && now < s.end - 300) return false;
    const q = freeNear(s.to.x, s.to.y);
    conn.att.sail = null;
    conn.att.mv = { fx: q.x, fy: q.y, tx: q.x, ty: q.y, t0: now, sp: conn.att.mv.sp };
    conn.att.rp = [q.x, q.y];
    conn.saveAtt();
    conn.send({ t: 'fix', tp: 1, mv: conn.att.mv });
    this.broadcast({ t: 'mv', id: p.id, mv: conn.att.mv, tp: 1 }, p.id);
    return true;
  },
  c_dock(p, m, now, conn) { if (conn.att.sail) this.settleSail(p, conn, now); },
};
