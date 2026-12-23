// 🪨 물 메우기: 우리 나라의 물 낀 땅, 또는 나라 땅에 맞붙은 주인 없는 물가를 국고로 메운다. Game 에 붙는다.
import { FILL, LAND } from '../public/shared/data.js';
import { parcelCenter, parcelInfo, sideParcels, setFilled, waterTiles } from '../public/shared/world.js';

export const fill = {
  c_fill(p, m, now) {
    const i = m.i, n = p.nation && this.nations.get(p.nation);
    if (!Number.isInteger(i) || i < 0) return;
    if (!n) return '나라가 있어야 메울 수 있어요.';
    if (!this.can(p, n, 'land')) return this.noPerm('land');
    const owner = 'n:' + n.id;
    let v = this.parcels.get(i);
    if (v && (v.o !== owner || v.fill)) return v.fill ? '이미 메운 땅이에요.' : '우리 나라 땅만 메울 수 있어요.';
    if (v && v.au) return '경매 중인 땅이에요.';
    const info = parcelInfo(i);
    if (info.kind === 'town' || !waterTiles(i)) return '메울 물이 없어요.';
    if (!this.near(p, parcelCenter(i), 12, now)) return '그 땅 가까이 가야 해요.';
    if (!v) {
      if (!sideParcels(i).some((j) => (this.parcels.get(j) || {}).o === owner)) return '우리 나라 땅에 맞붙은 물가만 메울 수 있어요.';
      const max = this.landMax(n), used = this.ownedBy(owner).filter((j) => !this.parcels.get(j).ann).length;
      if (used >= max) return `나라 땅은 최대 ${max}필지예요.`;
    }
    n.stock = n.stock || {};
    if ((n.gold || 0) < FILL.gold || (n.stock.stone || 0) < FILL.stone) return `국고에 골드 ${FILL.gold}, 돌 ${FILL.stone}이 필요해요.`;
    n.gold -= FILL.gold; n.stock.stone -= FILL.stone;
    if (!v) { v = { o: owner, b: [null, null, null, null] }; this.parcels.set(i, v); }
    v.fill = 1;
    setFilled(i);
    this.mark('pc:' + i); this.mark('n:' + n.id);
    this.sendParcel(i);
    this.sendNation(n, now);
    this.toast(p.id, '물을 메워 평평한 땅을 만들었어요.');
  },
  landMax(n) {
    const boss = this.players.get(n.emperor);
    return LAND.maxPerNationBase + LAND.maxPerNationPerMember * n.members.length + LAND.maxPerNationPerLevel * (((boss && boss.lv) || 1) - 1);
  },
};
