// 紹介動画の撮影用：ブラウザから送られた画面（PNG）を、順に ffmpeg へ流して動画にする。
// 途中の画像ファイルは作らない（PNG のまま ffmpeg へ渡すので、圧縮は動画にするときの1回だけ）。
// 使い方: node tools/frame-receiver.mjs [出力フォルダ]   （既定は <リポジトリ>/outputs/zannenin-action-trailer）
//   POST /start?name=<名前>&fps=30   撮り始める（<出力フォルダ>/<名前>.mp4 を作る。同じ名前があれば断る）
//   POST /frame                      画面1枚（image/png）
//   POST /audio                      効果音（audio/wav。<出力フォルダ>/<名前>-se.wav に置く。撮り終える前に1回だけ）
//   POST /audio?kind=voice           声だけの音（<名前>-voice.wav に置く。効果音と分けて混ぜたいとき）
//   POST /end                        撮り終える
// このPCの中（127.0.0.1）からだけ受ける。送り元は、ゲームの確認用サーバー（既定 http://localhost:4821）に限る。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(here, '..', '..', '..', 'outputs', 'zannenin-action-trailer'));
const PORT = Number(process.env.PORT) || 4899;
const ORIGIN = process.env.TRAILER_ORIGIN || 'http://localhost:4821';
const MAX_FRAME = 16 * 1024 * 1024;
const MAX_AUDIO = 256 * 1024 * 1024;

let job = null; // { ff, file, frames, err, exited, done }

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}
function reply(res, code, obj) { cors(res); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
    // ほかのページからの送信は受けない
    if (req.method === 'POST' && req.headers.origin !== ORIGIN) { reply(res, 403, { error: 'origin' }); return; }
    if (req.method === 'GET') { reply(res, 200, { ok: true, out: OUT, recording: job ? { file: job.file, frames: job.frames } : null }); return; }
    if (req.method !== 'POST') { reply(res, 405, { error: 'method' }); return; }
    if (url.pathname === '/start') {
      if (job) { reply(res, 409, { error: 'すでに撮っている', file: job.file }); return; }
      const name = (url.searchParams.get('name') || 'trailer').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || 'trailer';
      const fps = Math.max(1, Math.min(60, Number(url.searchParams.get('fps')) || 30));
      fs.mkdirSync(OUT, { recursive: true });
      const file = path.join(OUT, `${name}.mp4`);
      if (fs.existsSync(file)) { reply(res, 409, { error: '同じ名前のファイルがある', file }); return; }
      // 画質を落とさないよう、低い CRF で1回だけ圧縮する。色は多くの再生環境で読める yuv420p（BT.709）。
      const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-',
        '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-movflags', '+faststart', '-n', file], { stdio: ['pipe', 'ignore', 'pipe'] });
      const j = { ff, file, frames: 0, err: '', exited: false };
      ff.stderr.on('data', (d) => { j.err += String(d); });
      j.done = new Promise((resolve) => {
        // 終わったことを覚えておく（終わったあとのコマは、書かずに断る）
        ff.on('close', (code) => { j.exited = true; resolve(code); });
        // ffmpeg が無い・起動できないとき（close が来ないことがある）
        ff.on('error', (e) => { j.exited = true; j.err += `ffmpeg を起動できない: ${e.message}`; resolve(-1); });
      });
      ff.stdin.on('error', () => {});
      job = j;
      reply(res, 200, { ok: true, file, fps });
      return;
    }
    if (url.pathname === '/frame') {
      if (!job) { reply(res, 409, { error: '撮り始めていない' }); return; }
      const buf = await readBody(req, MAX_FRAME);
      // PNG の頭の8バイトを確かめる
      if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) { reply(res, 400, { error: 'png ではない' }); return; }
      const j = job;
      // ffmpeg がもう終わっている（起動できなかった・途中で落ちた）なら、書かずに断る。
      // 終わったあとに書くと、drain も close も来ないので、返事が返らないままになる（送る側は返事を待つので、ゲームの画面ごと止まる）。
      const dead = () => j.exited || j.ff.stdin.destroyed || !j.ff.stdin.writable;
      const refuse = () => reply(res, 500, { error: 'ffmpeg が終わっている', frames: j.frames, err: j.err.slice(-400) });
      if (dead()) { refuse(); return; }
      // 詰まったら、流れるまで待つ。待っている間に ffmpeg が終わった・流し口が閉じた・失敗したときも、待ちを終える。
      if (!j.ff.stdin.write(buf)) {
        await Promise.race([
          new Promise((r) => { j.ff.stdin.once('drain', r); j.ff.stdin.once('close', r); j.ff.stdin.once('error', r); }),
          j.done,
        ]);
      }
      if (dead()) { refuse(); return; }
      j.frames += 1;
      reply(res, 200, { ok: true, frames: j.frames });
      return;
    }
    if (url.pathname === '/audio') {
      if (!job) { reply(res, 409, { error: '撮り始めていない' }); return; }
      const j = job;
      const buf = await readBody(req, MAX_AUDIO);
      // WAV の頭（RIFF … WAVE）を確かめる
      if (buf.length < 44 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') { reply(res, 400, { error: 'wav ではない' }); return; }
      const kind = url.searchParams.get('kind') === 'voice' ? 'voice' : 'se';
      const wav = j.file.replace(/\.mp4$/, `-${kind}.wav`);
      // 上書きしない（同じ名前があれば、書く所で断る）
      try { fs.writeFileSync(wav, buf, { flag: 'wx' }); } catch (e) {
        if (e && e.code === 'EEXIST') { reply(res, 409, { error: '同じ名前のファイルがある', file: wav }); return; }
        throw e;
      }
      if (kind === 'voice') j.voice = wav; else j.audio = wav;
      reply(res, 200, { ok: true, file: wav, size: buf.length });
      return;
    }
    if (url.pathname === '/end') {
      if (!job) { reply(res, 409, { error: '撮り始めていない' }); return; }
      const j = job; job = null;
      j.ff.stdin.end();
      const code = await j.done;
      const size = fs.existsSync(j.file) ? fs.statSync(j.file).size : 0;
      reply(res, code === 0 ? 200 : 500, { ok: code === 0, file: j.file, frames: j.frames, size, audio: j.audio || null, voice: j.voice || null, err: j.err.slice(-400) });
      return;
    }
    reply(res, 404, { error: 'not found' });
  } catch (e) {
    try { reply(res, 500, { error: String(e && e.message || e) }); } catch { /* 返せないときは何もしない */ }
  }
});
server.listen(PORT, '127.0.0.1', () => console.log(`frame receiver: http://127.0.0.1:${PORT}/  out=${OUT}  origin=${ORIGIN}`));
