// 🚜 1회용 다목적 굴착기: 고른 땅에서 무엇이 치워지는지 (서버·브라우저 공용).
import { WORLD } from './data.js';
import { nodeAtTile, parcelOrigin } from './world.js';

// 그 땅에서 없앨 것: 나무·바위·광맥 전부 (채굴기·벌목기가 올라간 칸만 그대로: 공장이 멈추지 않게)
export function clearable(i, v, gone) {
  const o = parcelOrigin(i), used = new Set(((v && v.fx && v.fx.m) || []).map((q) => q[0] + ',' + q[1])), out = [];
  for (let y = 0; y < WORLD.parcel; y++) for (let x = 0; x < WORLD.parcel; x++) {
    const n = nodeAtTile(o.x + x, o.y + y);
    if (n && !used.has(x + ',' + y) && !gone(n.id)) out.push(n);
  }
  return out;
}
// 밀 것이 남은 땅인가 (덤불·자갈 같은 장식은 v.clr 전까지 남아 있음)
export const needsClear = (i, v, gone) => !v.clr || clearable(i, v, gone).length > 0;
// 고른 땅들 합계: { ids, tree, rock, vein }
export function excSum(parcels, list, gone) {
  const sum = { ids: [], tree: 0, rock: 0, vein: 0 };
  for (const i of list) for (const n of clearable(i, parcels.get(i), gone)) {
    sum.ids.push(n.id);
    sum[n.kind === 'tree' || n.kind === 'rock' ? n.kind : 'vein']++;
  }
  return sum;
}
