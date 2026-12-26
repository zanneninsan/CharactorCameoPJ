// 確認用の静的サーバー。使い方: node tools/serve.mjs [port] [配るフォルダ（省くとこのゲームのフォルダ。make-site.mjs の出力先も書ける）]
// 読めないふり（README「読み込みの失敗」）：動かしたまま、ブラウザか curl で次を開くと、当てはまるファイルだけ失敗を返す。
//   /__fail?path=src/level.js&status=503&times=2 …… 道に「src/level.js」を含む物を、2回だけ 503 にする（times を省くと、ずっと。status=0 は、返事をせずに切る）
//   /__fail …… いまの決まりと、失敗を返した回数を見る　　/__fail?clear …… ぜんぶやめる
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[3] ? path.resolve(process.argv[3]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || process.env.PORT || 4821);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8',
};

let fails = []; // [{ path, status, times, hit }]
function failRule(url) {
  const q = new URL(url, 'http://localhost').searchParams;
  if (q.has('clear')) fails = [];
  if (q.get('path')) fails.push({ path: q.get('path'), status: Number(q.get('status') ?? 503), times: q.has('times') ? Number(q.get('times')) : null, hit: 0 });
  return JSON.stringify(fails, null, 1);
}

http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/__fail') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(failRule(req.url)); return; }
  if (p.endsWith('/')) p += 'index.html';
  const bad = fails.find((f) => p.includes(f.path) && (f.times == null || f.hit < f.times));
  if (bad) {
    bad.hit += 1;
    if (!bad.status) { req.socket.destroy(); return; }
    res.writeHead(bad.status, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('fail'); return;
  }
  const file = path.resolve(root, '.' + p);
  if (!file.startsWith(root)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Number(range[2]) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-store' });
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
}).listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${port}/`));
