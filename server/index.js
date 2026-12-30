// VERSION: v8.4.0 — 2026-12-30 — 아이콘과 홈 화면 앱 파일 형식
// 정적 파일 + WebSocket 게임 서버.  PORT(기본 3000), LOG_LEVEL(DEBUG|INFO|WARN|ERROR|SILENT)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './room.js';
import { VERSION } from '../public/shared/data.js';
import { log, setLogLevel } from '../public/shared/log.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json; charset=utf-8' };
const MAX_ROOMS = 50;

export function createServer() {
  const rooms = new Map();
  const server = http.createServer(async (req, res) => {
    let url;
    try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (url === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, version: VERSION, rooms: rooms.size })); return; }
    if (url === '/sea') { res.writeHead(301, { location: '/sea/' }).end(); return; }   // 상대 경로 자원이 깨지지 않게
    const file = path.join(ROOT, url.endsWith('/') ? `${url}index.html` : url);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': file.endsWith('.woff2') ? 'max-age=604800' : 'no-cache' }).end(body);
    } catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
  const newCode = () => { let c; do c = String(Math.floor(1000 + Math.random() * 9000)); while (rooms.has(c)); return c; };
  wss.on('connection', (ws) => {
    ws.alive = true; ws.n = 0; ws.sec = 0;
    const err = (m) => m && ws.send(JSON.stringify({ t: 'err', m }));
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', (e) => log.warn('NET', { event: 'socket_error', error: e.message }));
    ws.on('close', () => ws.room?.leave(ws));
    ws.on('message', (raw) => {
      const s = Math.floor(Date.now() / 1000);
      if (s !== ws.sec) { ws.sec = s; ws.n = 0; }
      if (++ws.n > 150) return;                       // 초당 메시지 제한
      let m;
      try { m = JSON.parse(raw); } catch { log.warn('NET', { event: 'bad_json' }); return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'leave') return ws.room?.leave(ws, true);
      if (ws.room) return ws.room.handle(ws, m);
      if (m.t === 'create') {
        if (rooms.size >= MAX_ROOMS) return err('서버에 방이 가득합니다. 잠시 후 다시 시도하세요');
        const code = newCode(), room = new Room(code, m.diff, (c) => rooms.delete(c), m.hull);
        rooms.set(code, room); err(room.join(ws, m.name, m.cls));
      } else if (m.t === 'join' || m.t === 'resume') {
        const room = rooms.get(String(m.code));
        if (!room) return err('그런 번호의 방이 없습니다');
        err(m.t === 'join' ? room.join(ws, m.name, m.cls) : room.resume(ws, String(m.token)));
      }
    });
  });
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);
  server.on('close', () => { clearInterval(beat); for (const r of [...rooms.values()]) r.close('shutdown'); });
  return { server, wss, rooms };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  setLogLevel(process.env.LOG_LEVEL || 'INFO');
  const port = Number(process.env.PORT) || 3000, { server } = createServer();
  server.on('error', (e) => { log.error('SERVER', { event: 'listen_failed', port, error: e.message, next: 'PORT=다른번호 npm start' }); process.exit(1); });
  server.listen(port, () => log.info('SERVER', { version: VERSION, url: `http://localhost:${port}` }));
}
