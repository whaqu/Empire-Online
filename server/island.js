// 섬 편입: 한 나라가 섬 땅의 2/3 이상을 사면 그 섬의 섬을 덮는 정사각형이 그 나라 것이 되고 물은 메워진다.
// 편입된 땅은 pc.ann = 1 (팔 수 없고, 나라 땅 한도에 안 셈). Game 클래스에 메서드로 붙는다.
import { ISLAND_RULE, ISLANDS } from '../public/shared/data.js';
import { islandAt, islandParcels, parcelCenter, islandSquare, setFilled, resetFilled } from '../public/shared/world.js';

export const island = {
  // 섬을 덮는 정사각형을 나라 땅으로 만들고 물은 메운다. 새로 생긴 필지 수를 돌려준다.
  annexSquare(owner, il) {
    const square = islandSquare(il);
    let n = 0;
    for (const j of square) {
      let v = this.parcels.get(j);
      if (v && (v.o !== owner || v.fill)) continue;
      if (!v) { v = { o: owner, b: [null, null, null, null], ann: 1 }; this.parcels.set(j, v); n++; }
      v.fill = 1;
      setFilled(j);
      this.mark('pc:' + j); this.sendParcel(j);
    }
    return n;
  },

  // 서버를 켤 때: 메운 땅을 되살리고, 예전에 편입한 섬도 정사각형으로 맞춘다
  initFill() {
    resetFilled();
    for (const [i, v] of this.parcels) if (v.fill) setFilled(i);
    let changed = false;
    // 예전 방식으로 편입한 정사각형 밖 물가는 땅에서 뺀다 (건물·기계가 있으면 그대로)
    const inside = new Set(ISLANDS.flatMap((il) => islandSquare(il)));
    for (const [i, v] of this.parcels) {
      if (!v.ann || inside.has(i) || v.fx || v.au || v.b.some(Boolean)) continue;
      this.parcels.delete(i); this.mark('pc:' + i); changed = true;
    }
    for (const il of ISLANDS) {
      const square = new Set(islandSquare(il));
      const old = [...this.parcels].filter(([i, v]) => v.ann && islandAt(parcelCenter(i).x, parcelCenter(i).y) === il);
      if (!old.length || [...square].every((j) => { const v = this.parcels.get(j); return v && (v.fill || !v.ann); })) continue;
      // 가장 많이 가진 나라의 편입 땅을 기준으로
      const count = {};
      for (const [, v] of old) count[v.o] = (count[v.o] || 0) + 1;
      const owner = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      this.annexSquare(owner, il);
      changed = true;
    }
    return changed;
  },

  // owner가 방금 땅 i를 가졌을 때 호출. 편입이 일어나면 편입된 필지 수를 돌려준다.
  checkIslandAnnex(owner, i) {
    if (!owner || !owner.startsWith('n:')) return 0;
    const c = parcelCenter(i), il = islandAt(c.x, c.y);
    if (!il) return 0;
    const { land } = islandParcels(il);
    if (!land.length) return 0;
    const mine = land.filter((j) => { const v = this.parcels.get(j); return v && v.o === owner; }).length;
    if (mine < Math.ceil(land.length * ISLAND_RULE.annexRate)) return 0;
    const n = this.annexSquare(owner, il);
    if (n) {
      const nat = this.nations.get(owner.slice(2));
      this.news(`🏝 「${nat ? nat.name : '어느 나라'}」가 ${il.name}의 2/3를 차지해 섬의 나머지 땅 ${n}필지가 그 나라 것이 되었어요!`);
    }
    return n;
  },
};
