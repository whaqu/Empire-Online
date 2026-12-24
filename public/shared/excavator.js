// 🚜 1회용 다목적 굴착기: 서 있는 땅부터 이어진 내 땅에서, 나무·바위가 있는 가까운 땅 EXCAVATOR.parcels 곳을 고른다 (서버·브라우저 공용).
import { EXCAVATOR, WORLD } from './data.js';
import { nodeAtTile, parcelOrigin, sideParcels, builtAt } from './world.js';

// 그 땅에서 없앨 것: 나무·바위 (석탄·철광맥, 채굴기가 올라간 칸, 건물 밑은 그대로)
export function clearable(i, v, gone) {
  const o = parcelOrigin(i), used = new Set(((v && v.fx && v.fx.m) || []).map((q) => q[0] + ',' + q[1])), out = [];
  for (let y = 0; y < WORLD.parcel; y++) for (let x = 0; x < WORLD.parcel; x++) {
    const n = nodeAtTile(o.x + x, o.y + y);
    if (n && (n.kind === 'tree' || n.kind === 'rock') && !used.has(x + ',' + y) && !gone(n.id) && !builtAt(n.x, n.y)) out.push(n);
  }
  return out;
}
// start = 서 있는 땅, mine(v) = 내가 치워도 되는 땅. → { list: [땅], ids: [노드], tree, rock }
export function excPlan(parcels, start, mine, gone) {
  const plan = { list: [], ids: [], tree: 0, rock: 0 }, seen = new Set([start]), q = [start];
  for (let k = 0; k < q.length && k < 200 && plan.list.length < EXCAVATOR.parcels; k++) {
    const i = q[k], v = parcels.get(i);
    if (!v || !mine(v)) continue;
    const ns = clearable(i, v, gone);
    if (ns.length) { plan.list.push(i); for (const n of ns) { plan.ids.push(n.id); plan[n.kind]++; } }
    for (const j of sideParcels(i)) if (!seen.has(j)) { seen.add(j); q.push(j); }
  }
  return plan;
}
