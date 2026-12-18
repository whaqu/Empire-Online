// 섬 편입: 한 나라가 섬 땅의 2/3 이상을 사면 그 섬의 나머지 땅(물가 포함)이 그 나라 것이 된다.
// 편입된 땅은 pc.ann = 1 (팔 수 없고, 나라 땅 한도에 안 셈). Game 클래스에 메서드로 붙는다.
import { ISLAND_RULE } from '../public/shared/data.js';
import { islandAt, islandParcels, parcelCenter } from '../public/shared/world.js';

export const island = {
  // owner가 방금 땅 i를 가졌을 때 호출. 편입이 일어나면 편입된 필지 수를 돌려준다.
  checkIslandAnnex(owner, i) {
    if (!owner || !owner.startsWith('n:')) return 0;
    const c = parcelCenter(i), il = islandAt(c.x, c.y);
    if (!il) return 0;
    const { land, rest } = islandParcels(il);
    if (!land.length) return 0;
    const mine = land.filter((j) => { const v = this.parcels.get(j); return v && v.o === owner; }).length;
    if (mine < Math.ceil(land.length * ISLAND_RULE.annexRate)) return 0;
    let n = 0;
    for (const j of land.concat(rest)) {
      if (this.parcels.has(j)) continue;
      this.parcels.set(j, { o: owner, b: [null, null, null, null], ann: 1 });
      this.mark('pc:' + j); this.sendParcel(j); n++;
    }
    if (n) {
      const nat = this.nations.get(owner.slice(2));
      this.news(`🏝 「${nat ? nat.name : '어느 나라'}」가 ${il.name}의 2/3를 차지해 섬의 나머지 땅 ${n}필지가 그 나라 것이 되었어요!`);
    }
    return n;
  },
};
