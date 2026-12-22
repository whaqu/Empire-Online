// Cloudflare Workers 진입점 + Durable Object(World).
// 정적 파일(public/)은 Assets가 직접 내보내므로 요청 한도에 들어가지 않는다.
// 웹소켓은 Hibernation API로 받아서, 조용할 때는 DO가 잠들어 시간 요금이 들지 않는다.
import { DurableObject } from 'cloudflare:workers';
import { Game } from './game.js';
import { WORLD_OP, openTables, runWorldOp } from './backup.js';

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.wrappers = new WeakMap();
    this.alarmAt = null;
    ctx.blockConcurrencyWhile(async () => {
      const sql = ctx.storage.sql;
      const db = { exec: (q, ...a) => sql.exec(q, ...a).toArray(), tx: (fn) => ctx.storage.transactionSync(fn) };
      openTables(db);
      const changed = runWorldOp(db, WORLD_OP, Date.now());   // 백업·초기화·복원 (한 번만)
      const rows = [];
      for (const r of sql.exec('SELECT k, v FROM kv')) rows.push([r.k, JSON.parse(r.v)]);
      const store = {
        put: (k, v) => sql.exec('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)),
        del: (k) => sql.exec('DELETE FROM kv WHERE k = ?', k),
      };
      this.game = new Game(store, rows);
      for (const ws of ctx.getWebSockets()) {
        if (changed) { try { ws.serializeAttachment({}); ws.close(4005, 'world changed'); } catch { /* 무시 */ } }   // 다시 접속해서 새 세상을 받는다
        else this.game.restore(this.wrap(ws));
      }
      this.alarmAt = await ctx.storage.getAlarm();
    });
  }

  wrap(ws) {
    let w = this.wrappers.get(ws);
    if (w) return w;
    w = {
      att: ws.deserializeAttachment() || {},
      send(obj) { try { ws.send(JSON.stringify(obj)); } catch { /* 닫힌 연결 */ } },
      saveAtt() { try { ws.serializeAttachment(w.att); } catch { /* 무시 */ } },
      close(code, reason) { try { ws.close(code, reason); } catch { /* 무시 */ } },
    };
    this.wrappers.set(ws, w);
    return w;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string') return;
    this.game.message(this.wrap(ws), msg, Date.now());
    await this.schedule();
  }

  async webSocketClose(ws) {
    this.game.close(this.wrap(ws), Date.now());
    await this.schedule();
  }

  async webSocketError(ws) {
    this.game.close(this.wrap(ws), Date.now());
  }

  async alarm() {
    this.alarmAt = null;
    this.game.alarm(Date.now());
    await this.schedule();
  }

  async schedule() {
    const t = this.game.nextWake();
    if (!Number.isFinite(t)) return;
    if (this.alarmAt !== null && this.alarmAt <= t) return;
    this.alarmAt = t;
    await this.ctx.storage.setAlarm(t);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const stub = env.WORLD.get(env.WORLD.idFromName('main'));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
