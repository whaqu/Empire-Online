// 장면 구성: 서버 상태 → 인스턴스 목록 → 그림자 패스 + 본 패스
import { NODES } from '../shared/data.js';
import { chunk, posAt, parcelOrigin, slotCenter, parcelCenter, CENTER, CHUNKS_PER_ROW } from '../shared/world.js';
import { buildModels, hex } from './models.js';
import { chunkGeometry, waterGeometry, chunksAround, groundH, decorations } from './terrain.js';
import { S, now, nodeAmount } from './state.js';

const GRAY = hex('#9a927f');
const DECOR = ['grass0', 'grass1', 'grassF', 'wild', 'flowerW', 'flowerY', 'flowerR', 'flowerP', 'dandelion', 'clover', 'fern', 'bush', 'bush2', 'pebbles', 'reeds', 'mushroom'];
const SOFT = ['grass0', 'grass1', 'grassF', 'wild', 'flowerW', 'flowerY', 'flowerR', 'flowerP', 'dandelion', 'clover', 'fern', 'reeds'];
const TREES = ['pine0', 'pine1', 'pine2', 'oak0', 'oak1', 'oak2', 'oak3', 'birch', 'stump'];
const ROCKS = ['rock', 'rockMoss', 'coal', 'ore'];

function hid(id, k) { let h = Math.imul(id ^ Math.imul(k, 0x9e3779b1), 2654435761); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

export class Scene {
  constructor(r) {
    this.r = r;
    const M = buildModels();
    this.m = {};
    for (const [k, geo] of Object.entries(M)) this.m[k] = r.mesh(geo, 16);
    this.chunks = new Map();
    this.visKey = '';
    this.nodeVer = -1;
    this.parcelVer = -1;
    this.lastBuild = 0;
    this.nodeList = [];
    this.decorDensity = 1;
    this.selected = null;
    this.marker = null;
    r.begin(this.m.town); r.add(this.m.town, CENTER.x, 0.0, CENTER.y, 0, 1, 1, 1, 1); r.upload(this.m.town);
    this.buildingKeys = Object.keys(this.m).filter((k) => /^(capital|house|warehouse|sawmill|smelter|workshop|barracks|tower|wall)\d$/.test(k));
    this.casters = [...TREES, ...ROCKS, ...this.buildingKeys, 'site', 'fort', 'ruin', 'town', 'person', 'personTool', 'soldier', 'flag', 'bush', 'bush2'];
  }

  colorOf(nid) { const n = S.nations.get(nid); return n ? hex(n.color) : GRAY; }

  updateChunks(cam) {
    const want = chunksAround(cam.tx, cam.tz, cam.fogR + 6);
    let built = 0;
    for (const [cx, cy] of want) {
      const k = cy * CHUNKS_PER_ROW + cx;
      if (this.chunks.has(k)) continue;
      if (built++ >= 1) continue;
      const ground = this.r.mesh(chunkGeometry(cx, cy), 1); this.r.single(ground);
      const wg = waterGeometry(cx, cy);
      let water = null;
      if (wg.length) { water = this.r.mesh(wg, 1); this.r.single(water); }
      this.chunks.set(k, { ground, water, decor: decorations(cx, cy, this.decorDensity), cx, cy });
    }
    const keep = new Set(want.map(([x, y]) => y * CHUNKS_PER_ROW + x));
    for (const [k, ch] of this.chunks) {
      if (!keep.has(k) && this.chunks.size > keep.size + 4) {
        this.r.free(ch.ground); if (ch.water) this.r.free(ch.water);
        this.chunks.delete(k);
      }
    }
    const cell = Math.floor(cam.tx / 10) + '_' + Math.floor(cam.tz / 10) + '_' + Math.round(cam.fogR / 4);
    const key = [...keep].filter((k) => this.chunks.has(k)).join(',') + '|' + cell;
    const R2 = (cam.fogR + 14) ** 2, ctx = cam.tx, ctz = cam.tz;
    if (key !== this.visKey) {
      this.visKey = key;
      this.nodeList = [];
      const r = this.r, m = this.m;
      for (const d of DECOR) r.begin(m[d]);
      for (const k of keep) {
        const ch = this.chunks.get(k);
        if (!ch) continue;
        for (const n of chunk(ch.cx, ch.cy).nodes) if ((n.x - ctx) ** 2 + (n.y - ctz) ** 2 < R2) this.nodeList.push(n);
        for (const [kind, x, y, rot, s] of ch.decor) if ((x - ctx) ** 2 + (y - ctz) ** 2 < R2 * 0.8) r.add(m[kind], x, groundH(x, y) - 0.02, y, rot, 1, 1, 1, s);
      }
      for (const d of DECOR) r.upload(m[d]);
      this.nodeVer = -1;
    }
  }

  buildNodes(t) {
    if (this.nodeVer === S.nodeVer && t - (this.lastNodes || 0) < 2000) return;
    this.nodeVer = S.nodeVer; this.lastNodes = t;
    const r = this.r, m = this.m;
    for (const k of [...TREES, ...ROCKS]) r.begin(m[k]);
    for (const n of this.nodeList) {
      const y = groundH(n.x, n.y);
      const rot = hid(n.id, 1) * 6.28;
      const amt = S.nodes.has(n.id) ? nodeAmount(n.id) : NODES[n.kind].max;
      const frac = amt / NODES[n.kind].max;
      if (n.kind === 'tree') {
        if (amt < 3) { r.add(m.stump, n.x, y, n.y, rot, 1, 1, 1, n.s); continue; }
        const h = hid(n.id, 2);
        const key = h < 0.5 ? 'pine' + Math.floor(hid(n.id, 3) * 3) : h < 0.85 ? 'oak' + Math.floor(hid(n.id, 4) * 4) : 'birch';
        r.add(m[key], n.x, y - 0.03, n.y, rot, 1, 1, 1, n.s * (0.6 + 0.4 * Math.min(1, frac + 0.2)));
      } else {
        const key = n.kind === 'rock' ? (hid(n.id, 5) < 0.3 ? 'rockMoss' : 'rock') : n.kind;
        r.add(m[key], n.x, y - 0.05, n.y, rot, 1, 1, 1, n.s * (0.55 + 0.5 * Math.max(0.3, frac)));
      }
    }
    for (const k of [...TREES, ...ROCKS]) r.upload(m[k]);
  }

  buildParcels(t) {
    if (this.parcelVer === S.parcelVer && t - this.lastBuild < 1000) return;
    this.parcelVer = S.parcelVer; this.lastBuild = t;
    const r = this.r, m = this.m;
    for (const k of this.buildingKeys) r.begin(m[k]);
    for (const k of ['border', 'site', 'fort', 'ruin']) r.begin(m[k]);
    this.emitters = [];
    const tn = now();
    for (const [i, v] of S.parcels) {
      const o = parcelOrigin(i);
      const col = v.o.startsWith('n:') ? this.colorOf(v.o.slice(2)) : hex('#f4f1ea');
      r.add(m.border, o.x + 4, groundH(o.x + 4, o.y + 4), o.y + 4, 0, col[0], col[1], col[2], 1);
      v.b.forEach((b, s) => {
        if (!b) return;
        const c = slotCenter(i, s);
        const y = groundH(c.x, c.y) - 0.02;
        if (b.done > tn) { r.add(m.site, c.x, y, c.y, 0, col[0], col[1], col[2], 1); return; }
        const key = b.k + Math.min(3, b.lv);
        if (m[key]) r.add(m[key], c.x, y, c.y, 0, col[0], col[1], col[2], 1);
        if (b.k === 'smelter') this.emitters.push([c.x - 1.1, y + 3.1 + b.lv * 0.35, c.y - 0.7, 1.2, 0.5]);
        if (b.k === 'house') this.emitters.push(b.lv === 1 ? [c.x + 0.55, y + 2.25, c.y - 0.35, 0.5, 0.75] : b.lv === 2 ? [c.x - 0.75, y + 3.05, c.y - 0.4, 0.5, 0.75] : [c.x - 1.0, y + 3.4, c.y - 0.5, 0.5, 0.75]);
        if (b.k === 'workshop') this.emitters.push([c.x + 1.2, y + 2.8 + b.lv * 0.3, c.y - 0.6, 0.7, 0.6]);
        if (b.k === 'sawmill') this.emitters.push([c.x - 1.1, y + 2.35 + b.lv * 0.2, c.y - 0.65, 0.6, 0.6]);
      });
    }
    for (const f of S.forts) {
      const c = parcelCenter(f.parcel);
      const y = groundH(c.x, c.y);
      if (f.down > tn) r.add(m.ruin, c.x, y, c.y, 0, 1, 1, 1, 1);
      else { r.add(m.fort, c.x, y, c.y, 0.3, 1, 1, 1, 1); this.emitters.push([c.x - 0.2, y + 0.7, c.y - 0.2, 0.4, 0.5]); }
    }
    for (const k of this.buildingKeys) r.upload(m[k]);
    for (const k of ['border', 'site', 'fort', 'ruin']) r.upload(m[k]);
  }

  dynamic(t, dt) {
    const r = this.r, m = this.m;
    const tn = now();
    for (const k of ['person', 'personTool', 'soldier', 'flag', 'shadow', 'smoke', 'slot', 'marker']) r.begin(m[k]);
    for (const p of S.players.values()) {
      if (!p.mv) continue;
      const pos = posAt(p.mv, tn);
      if (p.sx === undefined) { p.sx = pos.x; p.sy = pos.y; p.walk = 0; p.amp = 0; }
      const k = Math.min(1, dt * 12);
      const ox = p.sx, oy = p.sy;
      p.sx += (pos.x - p.sx) * k; p.sy += (pos.y - p.sy) * k;
      p.walk += Math.hypot(p.sx - ox, p.sy - oy) * 3.4;
      p.amp += ((pos.moving ? 0.65 : 0) - p.amp) * Math.min(1, dt * 10);
      const dx = p.mv.tx - p.mv.fx, dy = p.mv.ty - p.mv.fy;
      let target = p.rot || 0;
      if (pos.moving && (dx || dy)) target = Math.atan2(dx, dy);
      if (p.g != null) {
        const nd = this.nodeList.find((n) => n.id === p.g);
        if (nd) target = Math.atan2(nd.x - p.sx, nd.y - p.sy);
      }
      let dr = target - (p.rot || 0);
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      p.rot = (p.rot || 0) + dr * Math.min(1, dt * 12);
      const y = groundH(p.sx, p.sy);
      const col = p.n ? this.colorOf(p.n) : hex('#8f7f62');
      if (p.g != null) r.add(m.personTool, p.sx, y, p.sy, p.rot, col[0], col[1], col[2], 0.95, t * 7, 1, 1);
      else r.add(m.person, p.sx, y + Math.abs(Math.sin(p.walk)) * 0.04 * p.amp, p.sy, p.rot, col[0], col[1], col[2], 0.95, p.walk, p.amp, 0);
      r.add(m.shadow, p.sx, y, p.sy, 0, 0, 0, 0, 0.32);
      p.wy = y;
    }
    for (const mr of S.marches.values()) {
      const k = Math.max(0, Math.min(1, (tn - mr.dep) / (mr.arr - mr.dep)));
      const x = mr.x0 + (mr.x1 - mr.x0) * k, z = mr.y0 + (mr.y1 - mr.y0) * k;
      const rot = Math.atan2(mr.x1 - mr.x0, mr.y1 - mr.y0);
      const col = this.colorOf(mr.from);
      const n = Math.min(12, Math.max(3, Math.ceil(mr.size / 5)));
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 3), cl = (i % 3) - 1;
        const ox = Math.cos(rot) * cl * 0.55 - Math.sin(rot) * row * 0.65;
        const oz = -Math.sin(rot) * cl * 0.55 - Math.cos(rot) * row * 0.65;
        const sx = x + ox, sz = z + oz;
        r.add(m.soldier, sx, groundH(sx, sz), sz, rot, col[0], col[1], col[2], 0.85, t * 8 + row * 0.6, 0.55, 0);
      }
      const fx = x + Math.sin(rot) * 0.8, fz = z + Math.cos(rot) * 0.8;
      r.add(m.flag, fx, groundH(fx, fz), fz, rot - Math.PI / 2, col[0], col[1], col[2], 0.9);
    }
    for (const [x, y, z, s, a] of this.emitters || []) {
      for (let i = 0; i < 6; i++) {
        const ph = (t * 0.28 * (0.8 + a * 0.4) + i / 6 + x * 0.13) % 1;
        r.add(m.smoke, x + Math.sin(ph * 4 + i) * 0.15 + ph * 0.7, y + ph * 2.6, z - ph * 0.35, ph * 3, 1, 1, 1, s * (0.35 + ph * 1.3));
      }
    }
    if (this.selected) {
      const { parcel, slot } = this.selected;
      if (slot != null) { const c = slotCenter(parcel, slot); r.add(m.slot, c.x, groundH(c.x, c.y) + 0.05, c.y, 0, 1, 0.92, 0.55, 0.85 + Math.sin(t * 5) * 0.05); }
      const o = parcelOrigin(parcel);
      r.add(m.slot, o.x + 4, groundH(o.x + 4, o.y + 4) + 0.08, o.y + 4, 0, 1, 1, 1, 2.2);
    }
    if (this.marker && t - this.marker.t < 0.8) {
      const a = (t - this.marker.t) / 0.8;
      r.add(m.marker, this.marker.x, groundH(this.marker.x, this.marker.y) + 0.6 + Math.sin(a * Math.PI) * 0.3, this.marker.y, t * 3, 1, 1, 1, 1 - a * 0.5);
    }
    for (const k of ['person', 'personTool', 'soldier', 'flag', 'shadow', 'smoke', 'slot', 'marker']) r.upload(m[k]);
  }

  render(cam, t, dt) {
    const r = this.r, m = this.m;
    this.updateChunks(cam);
    this.buildNodes(t * 1000);
    this.buildParcels(t * 1000);
    this.dynamic(t, dt);
    if (r.shadows) {
      r.shadowBegin(cam, t);
      for (const k of this.casters) r.shadowDraw(m[k]);
      r.shadowEnd();
    }
    r.frame(cam, t);
    for (const ch of this.chunks.values()) r.draw(ch.ground, 4);
    r.draw(m.town);
    for (const k of this.buildingKeys) r.draw(m[k]);
    for (const k of [...ROCKS, 'stump', 'border', 'site', 'fort', 'ruin', 'person', 'personTool', 'soldier', 'slot', 'pebbles', 'mushroom']) r.draw(m[k]);
    for (const k of [...TREES.slice(0, -1), 'bush', 'bush2', 'flag', ...SOFT]) r.draw(m[k], 0, 1, false);
    r.draw(m.marker, 0, 0.9);
    r.draw(m.shadow, 2, 0.2);
    for (const ch of this.chunks.values()) if (ch.water) r.draw(ch.water, 1);
    r.draw(m.smoke, 0, 0.42);
  }
}
