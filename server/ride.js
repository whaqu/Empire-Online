// 🐎 말·마차: 마차 상인에게서 사고, 체력이 있는 동안 빠르게 달린다. 다 쓰면 쉬며 회복(먹이를 주면 빨라진다). Game 에 붙는다.
// 사람 저장: ride(종류) · mount(타는 중) · hs(체력) · hsT(쉬기 시작) · fed(먹이 효과 끝) · noRide(내 땅 말 출입 금지)
import { RIDE, HORSE, RES, PLAYER } from '../public/shared/data.js';
import { posAt, tileAt, T } from '../public/shared/world.js';
import { MERCHANT, speedAt, restedStamina } from '../public/shared/travel.js';

export const ride = {
  stamina(p, now) {
    if (!p.ride) return 0;
    if (p.mount) return p.hs || 0;
    return restedStamina(p.ride, p.hs ?? RIDE[p.ride].stamina, p.hsT || now, p.fed, now);
  },
  rideInfo(p, now) {
    if (!p.ride) return null;
    return { k: p.ride, on: p.mount ? 1 : 0, st: +this.stamina(p, now).toFixed(1), t: now, fed: p.fed || 0 };
  },
  moveSpeed(p, x, y) { return p.mount ? speedAt(p.ride, x, y, p.id, p.nation, this.parcels, this.nations) : PLAYER.speed; },
  // 위치가 받아들여질 때마다: 빠르게 간 거리만큼 체력이 준다
  rideDrain(p, conn, pos, now) {
    const last = conn.att.rp;
    conn.att.rp = [pos.x, pos.y];
    if (!p.mount || !last || this.moveSpeed(p, pos.x, pos.y) <= PLAYER.speed) return;
    p.hs = Math.max(0, (p.hs || 0) - Math.hypot(pos.x - last[0], pos.y - last[1]));
    if (p.hs > 0) return;
    this.dismount(p, now);
    this.toast(p.id, '🐎 말이 지쳤어요. 쉬면 회복돼요. 먹이를 주면 더 빨라요!');
  },
  dismount(p, now) {
    if (!p.mount) return;
    p.mount = false; p.hsT = now;
    this.rideChanged(p, now);
  },
  rideChanged(p, now) {
    this.mark('p:' + p.id);
    this.sendTo(p.id, this.me(p));
    this.broadcast({ t: 'ride', id: p.id, k: p.mount ? p.ride : null });
  },

  c_horsebuy(p, m, now, conn) {
    const def = RIDE[m.k];
    if (!def || !Object.hasOwn(RIDE, m.k)) return;
    const pos = posAt(conn.att.mv, now);
    if (conn.att.in || Math.hypot(pos.x - MERCHANT.x, pos.y - MERCHANT.y) > PLAYER.interactRange) return '마을 동쪽의 마차 상인에게 가야 살 수 있어요.';
    if (p.ride === m.k || p.ride === 'cart') return '이미 가지고 있어요.';
    if (m.k === 'cart' && !p.ride) return '마차를 끌 말이 먼저 있어야 해요.';
    if (p.gold < def.cost) return `골드가 부족해요 (${def.cost}골드).`;
    this.dismount(p, now);
    p.gold -= def.cost; p.ride = m.k; p.hs = def.stamina; p.hsT = now;
    this.rideChanged(p, now);
    this.toast(p.id, `${m.k === 'cart' ? '🛞' : '🐎'} ${def.name}을(를) 샀어요! 「타기」를 눌러 보세요.`);
  },
  c_mount(p, m, now, conn) {
    if (conn.att.tr) return '기차에서 내린 뒤에 할 수 있어요.';
    if (!p.ride) return '말이 없어요. 마을 동쪽 마차 상인에게서 살 수 있어요.';
    if (!m.on) { this.dismount(p, now); return; }
    if (p.mount) return;
    const pos = posAt(conn.att.mv, now);
    if (conn.att.in || conn.att.sail || tileAt(pos.x, pos.y) === T.WATER) return '여기서는 탈 수 없어요.';
    const st = this.stamina(p, now), need = RIDE[p.ride].stamina * HORSE.minStart;
    if (st < need) return `말이 쉬는 중이에요 (체력 ${Math.round(st / RIDE[p.ride].stamina * 100)}%, ${Math.round(HORSE.minStart * 100)}%부터 탈 수 있어요). 먹이를 주면 빨라요.`;
    p.hs = st; p.mount = true; conn.att.rp = [pos.x, pos.y];
    this.rideChanged(p, now);
  },
  c_feed(p, m, now) {
    if (!p.ride) return '말이 없어요.';
    if (!HORSE.foods.includes(m.res) || !(p.bag[m.res] >= 1)) return '먹일 음식이 없어요 (빵·생선·밀·감자·호박).';
    if (p.mount) return '말에서 내려서 쉬게 한 뒤 먹여요.';
    if (this.stamina(p, now) >= RIDE[p.ride].stamina) return '말은 아직 팔팔해요.';
    if ((p.fed || 0) - now > (HORSE.feedMaxSec - 1) * 1000) return '말이 배불러요.';
    p.hs = this.stamina(p, now); p.hsT = now;
    p.fed = Math.min(now + HORSE.feedMaxSec * 1000, Math.max(now, p.fed || 0) + HORSE.feedSec * 1000);
    p.bag[m.res] -= 1; if (!p.bag[m.res]) delete p.bag[m.res];
    this.mark('p:' + p.id); this.sendTo(p.id, this.me(p));
    this.toast(p.id, `🥕 ${RES[m.res].name}을(를) 먹였어요. 회복이 ${HORSE.feedMult}배 빨라요!`);
  },
  // 🚫 말 출입 금지 (그 땅 주인만): 나라 땅이면 나라 전체, 개인 땅이면 내 땅 전부
  c_noride(p, m, now) {
    const pc = this.parcels.get(m.i), on = m.on ? 1 : 0;
    if (!pc) return;
    if (pc.o.startsWith('n:')) {
      const n = this.nations.get(pc.o.slice(2));
      if (!n || n.emperor !== p.id) return '나라 땅의 말 출입은 황제만 정할 수 있어요.';
      n.nr = on; this.mark('n:' + n.id); this.sendNation(n, now);
    } else {
      if (pc.o !== 'p:' + p.id) return '내 땅만 정할 수 있어요.';
      p.noRide = on; this.mark('p:' + p.id);
      for (const i of this.ownedBy(pc.o)) { this.parcels.get(i).nr = on; this.mark('pc:' + i); this.sendParcel(i); }
    }
    this.toast(p.id, on ? '🚫 다른 사람은 이 땅에서 말을 달릴 수 없어요.' : '🐎 누구나 말을 달릴 수 있게 했어요.');
  },
};
