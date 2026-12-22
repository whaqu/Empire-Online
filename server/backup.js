// 세상 전체 백업·초기화·복원. 서버(Durable Object)가 켜질 때, 저장된 줄을 읽기 전에 한 번만 실행한다.
// 백업은 같은 저장소의 backups 표에 압축 없이 나눠 담는다 (한 줄 최대 약 1MB). 새 세상이 덮어쓰지 않는다.
//
// 쓰는 법: 아래 WORLD_OP 를 바꾸고 배포한다. id 가 같은 작업은 다시 실행되지 않는다.
//   초기화: { id: 'reset-날짜', kind: 'reset' }                       → 지금 세상을 id 이름으로 백업한 뒤 비운다
//   복원:   { id: 'restore-날짜', kind: 'restore', from: 'reset-날짜' } → 지금 세상을 id 이름으로 백업한 뒤 from 백업을 되살린다
//   작업 없음: null
import { PLAYER, CATCHUP } from '../public/shared/data.js';
import { spawnPoint, initWorld } from '../public/shared/world.js';

export const WORLD_OP = { id: 'reset-20261222', kind: 'reset' };

const PART_CHARS = 300000;   // 한글이 3바이트라도 1MB 아래 (한 줄 한도 2MB)

// db = { exec(sql, ...값) → 줄 배열, tx(fn) → 전부 되거나 전부 안 되거나 }
export function openTables(db) {
  db.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
  db.exec('CREATE TABLE IF NOT EXISTS backups (id TEXT NOT NULL, part INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (id, part)) WITHOUT ROWID');
  db.exec('CREATE TABLE IF NOT EXISTS ops (id TEXT PRIMARY KEY, at INTEGER NOT NULL, info TEXT NOT NULL) WITHOUT ROWID');
}
const readKv = (db) => db.exec('SELECT k, v FROM kv ORDER BY k').map((r) => [r.k, r.v]);

function saveBackup(db, id, rows, now) {
  if (db.exec('SELECT part FROM backups WHERE id = ? LIMIT 1', id).length) throw new Error('같은 이름의 백업이 이미 있음: ' + id);
  let part = 0, buf = [], len = 0;
  const put = () => { if (buf.length) db.exec('INSERT INTO backups (id, part, v) VALUES (?, ?, ?)', id, part++, JSON.stringify(buf)); buf = []; len = 0; };
  for (const r of rows) {
    const n = r[0].length + r[1].length + 8;
    if (len + n > PART_CHARS) put();
    buf.push(r); len += n;
  }
  put();
  db.exec('INSERT INTO backups (id, part, v) VALUES (?, -1, ?)', id, JSON.stringify({ at: now, rows: rows.length, parts: part }));
  // 다시 읽어 한 글자까지 같은지 확인한 뒤에만 다음으로 (다르면 오류 → 전부 취소)
  const back = loadBackup(db, id).rows;
  if (back.length !== rows.length || back.some((r, i) => r[0] !== rows[i][0] || r[1] !== rows[i][1])) throw new Error('백업 확인 실패');
}
export function loadBackup(db, id) {
  const all = db.exec('SELECT part, v FROM backups WHERE id = ? ORDER BY part', id);
  if (!all.length || all[0].part !== -1) throw new Error('백업이 없음: ' + id);
  const head = JSON.parse(all[0].v), rows = all.slice(1).flatMap((r) => JSON.parse(r.v));
  if (all.length - 1 !== head.parts || rows.length !== head.rows) throw new Error('백업이 온전하지 않음: ' + id);
  return { ...head, rows };
}

// 계정(이름·비밀번호·자동 로그인)만 남기고 처음 상태로
function freshPlayer(p, k, now) {
  const sp = spawnPoint(k);
  return { id: p.id, name: p.name, salt: p.salt, pw: p.pw, tokens: p.tokens || [], ...(p.gifts ? { gifts: p.gifts } : {}), gold: PLAYER.startGold, bag: {}, fame: 0, nation: null, x: sp.x, y: sp.y, created: now, rest: CATCHUP.restNewSec };
}
// 저장된 시각(밀리초)을 모두 d 만큼 뒤로: 백업해 둔 동안은 시간이 멈춰 있던 것처럼
const isTime = (v) => v > 1.6e12 && v < 2.6e12;
export function shiftTimes(v, d) {
  if (typeof v === 'number') return isTime(v) ? v + d : v;
  if (Array.isArray(v)) return v.map((x) => shiftTimes(x, d));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shiftTimes(x, d)]));
  return v;
}

function writeKv(db, entries) {
  db.exec('DELETE FROM kv');
  for (const [k, v] of entries) db.exec('INSERT INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v));
}

// 돌려주는 값: 실행했으면 true, 할 일이 없거나 실패(이때 저장된 세상은 그대로)면 false
export function runWorldOp(db, op, now) {
  if (!op || db.exec('SELECT id FROM ops WHERE id = ?', op.id).length) return false;
  initWorld();
  try {
    db.tx(() => {
      const rows = readKv(db);
      if (rows.length) saveBackup(db, op.id, rows, now);
      const cur = rows.map(([k, v]) => [k, JSON.parse(v)]);
      const people = cur.filter(([k, v]) => k.startsWith('p:') && !v.ai && v.pw);
      const meta = cur.find(([k]) => k === 'meta:0');
      const m = (meta && meta[1]) || { seq: 1, usage: { day: 0, req: 0, msgs: 0, rows: 0 } };
      let out;
      if (op.kind === 'reset') {
        out = people.map(([k, v], i) => [k, freshPlayer(v, i, now)]);
      } else if (op.kind === 'restore') {
        const b = loadBackup(db, op.from), d = now - b.at;
        out = b.rows.filter(([k]) => k !== 'meta:0').map(([k, v]) => [k, shiftTimes(JSON.parse(v), d)]);
        // 백업 뒤에 새로 만든 계정은 새 사람으로 남긴다
        const names = new Set(out.filter(([k]) => k.startsWith('p:')).map(([, v]) => v.name.toLowerCase())), ids = new Set(out.map(([k]) => k));
        people.forEach(([k, v], i) => { if (!ids.has(k) && !names.has(v.name.toLowerCase())) out.push([k, freshPlayer(v, i, now)]); });
      } else throw new Error('모르는 작업: ' + op.kind);
      if (rows.length || op.kind === 'restore') writeKv(db, [...out, ['meta:0', m]]);   // 번호(seq)는 이어 가서 옛 번호와 안 겹친다
      db.exec('INSERT INTO ops (id, at, info) VALUES (?, ?, ?)', op.id, now, JSON.stringify({ kind: op.kind, from: op.from || null, before: rows.length, after: out.length }));
    });
    console.log('세상 작업 완료', op.id);
    return true;
  } catch (e) {
    console.error('세상 작업 실패 (저장된 세상은 그대로)', op.id, e);
    return false;
  }
}
