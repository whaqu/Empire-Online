// 로컬 개발 서버: npm run dev → http://localhost:8787
// Cloudflare 없이 같은 Game 로직을 돌린다. 저장은 .dev-world.json 한 파일.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Game } from './game.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const saveFile = process.env.EMPIRE_SAVE || path.join(root, '.dev-world.json');
const PORT = Number(process.env.PORT || 8787);

let data = {};
try { data = JSON.parse(fs.readFileSync(saveFile, 'utf8')); } catch { data = {}; }
let saveTimer = null;
const store = {
  put(k, v) { data[k] = v; queueSave(); },
  del(k) { delete data[k]; queueSave(); },
};
function queueSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; fs.writeFileSync(saveFile, JSON.stringify(data)); }, 500);
}
const game = new Game(store, Object.entries(data), { dev: process.env.EMPIRE_DEV === '1' });

let alarmTimer = null;
function schedule() {
  const t = game.nextWake();
  clearTimeout(alarmTimer);
  if (Number.isFinite(t)) alarmTimer = setTimeout(() => { game.alarm(Date.now()); schedule(); }, Math.max(0, t - Date.now()) + 5);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(pub, path.normalize(p));
  if (!file.startsWith(pub)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

// ---- 최소 웹소켓 구현 (텍스트 프레임만) ----
server.on('upgrade', (req, socket) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  let open = true;
  const sendFrame = (op, payload) => {
    if (!open) return;
    const len = payload.length;
    const head = len < 126 ? Buffer.from([0x80 | op, len]) : len < 65536 ? Buffer.from([0x80 | op, 126, len >> 8, len & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(len), 2); return b; })();
    socket.write(Buffer.concat([head, payload]));
  };
  const conn = {
    att: {},
    send(obj) { sendFrame(1, Buffer.from(JSON.stringify(obj))); },
    saveAtt() {},
    close(code = 1000, reason = '') {
      const r = Buffer.from(reason);
      const b = Buffer.alloc(2 + r.length); b.writeUInt16BE(code, 0); r.copy(b, 2);
      sendFrame(8, b); open = false; socket.end();
    },
  };
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 15;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 128;
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = buf.subarray(off, off + 4); payload = Buffer.from(payload.map((v, i) => v ^ m[i & 3])); }
      buf = buf.subarray(need);
      if (op === 1) { game.message(conn, payload.toString('utf8'), Date.now()); schedule(); }
      else if (op === 8) { open = false; socket.end(); }
      else if (op === 9) sendFrame(10, payload);
    }
  });
  const onClose = () => { open = false; game.close(conn, Date.now()); };
  socket.on('close', onClose);
  socket.on('error', () => socket.destroy());
});

server.listen(PORT, () => console.log(`Empire Online 로컬 서버: http://localhost:${PORT}`));
