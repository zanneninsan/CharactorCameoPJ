// キャラ紹介PVを撮る。表示なしの Edge（か Chrome）で撮影台（index.html）を開き、ショットごとに ffmpeg へ流す。
// 先にゲームのサーバーを立てておく（tools/serve.mjs）。依存パッケージは無い（Node 22 以上・ffmpeg・Edge か Chrome）。
//   node tools/char-pv/shoot.mjs --char vanilla --out <フォルダ> [--base http://localhost:4998] [--jobs 1] [--only a,b]
//     --jobs は同時に撮る数。書かなければ1本ずつ。3にすると PC の CPU を使い切るので、ふやすのは負荷を見てから人が決める
//     → <フォルダ>/shots/<ショット>.mkv（H.264 の高画質。色は間引かない。30秒ぶんで約0.2GB。--lossless で画素を落とさない RGB＝約3GB）、<ショット>.json（鳴った効果音）。すでにある物は撮らない（撮り直すときは --only で名指しすると、前の物を -old へよけて撮る）
//   --stride 15 --stills <フォルダ>   15コマに1枚だけ JPEG で出す（下見。動画は作らない）
//   --sound                          全ショットの効果音を、<フォルダ>/se.wav に組み立てる（ショットを撮り終えてから）
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);
const char = arg('char', 'vanilla'), out = path.resolve(arg('out', '.')), base = arg('base', 'http://localhost:4998');
const jobs = Number(arg('jobs', '1')), only = arg('only')?.split(','), stride = Number(arg('stride', '1')), stills = arg('stills');
const exe = arg('browser') || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => fs.existsSync(p));
if (!exe) { console.error('Edge か Chrome が見つからない（--browser）'); process.exit(2); }
const ENC = flag('lossless') ? ['-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast'] : ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv444p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '8', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FF = ['-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-framerate', '60', '-i', '-'];

// コマの受け口（このPCの中だけ）
const sinks = new Map();
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', base); res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method !== 'POST') { res.writeHead(204); res.end(); return; }
  if (req.headers.origin !== base) { res.writeHead(403); res.end(); return; }
  const [, id] = req.url.split(/[/?]/), sink = sinks.get(id), chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => { try { await sink(Buffer.concat(chunks), Number(/f=(\d+)/.exec(req.url)?.[1])); res.writeHead(200); res.end(); } catch (e) { console.error(String(e)); res.writeHead(500); res.end(); } });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const recv = `http://127.0.0.1:${server.address().port}`;

async function open() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zanact-cpv-'));
  const br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1300,760', 'about:blank'], { stdio: 'ignore' });
  const pf = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(pf); i += 1) await sleep(100);
  await sleep(200);
  const port = fs.readFileSync(pf, 'utf8').split('\n')[0];
  const pg = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const wait = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); } else if (m.method === 'Runtime.exceptionThrown') console.error('[page]', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.error('[page]', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); });
  const send = (method, params = {}) => new Promise((ok, ng) => { seq += 1; wait.set(seq, [ok, ng]); ws.send(JSON.stringify({ id: seq, method, params })); });
  const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: `${base}/tools/char-pv/index.html?char=${char}` });
  for (let i = 0; i < 300; i += 1) { if (await ev('!!window.pvReady').catch(() => false)) break; await sleep(100); }
  return { ev, close: async () => { send('Browser.close').catch(() => {}); // 返事が来る前に切れることがあるので、待ちつづけない
    for (let i = 0; i < 30 && br.exitCode === null; i += 1) await sleep(100); if (br.exitCode === null) br.kill(); await sleep(300); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* 使用中なら残す */ } } };
}

const first = await open();
const info = await first.ev('window.pvInfo');
const dir = path.join(out, 'shots');
fs.mkdirSync(stills || dir, { recursive: true });
let todo = info.shots.filter((s) => !only || only.includes(s.id));
let bad = 0;
if (flag('sound')) {
  const ev = todo.flatMap((s) => JSON.parse(fs.readFileSync(path.join(dir, `${s.id}.json`), 'utf8')).events);
  const pcm = path.join(out, 'se.f32'); sinks.set('snd', (b) => fs.writeFileSync(pcm, b));
  console.log(JSON.stringify(await first.ev(`window.pvSound(${JSON.stringify(ev)}, '${recv}/snd')`)), 'ゲームの音', ev.length);
  await new Promise((r) => spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', pcm, '-c:a', 'pcm_f32le', path.join(out, 'se.wav')], { stdio: 'inherit' }).on('close', r)); fs.unlinkSync(pcm);
  await first.close();
} else {
  if (!stills && !only) todo = todo.filter((s) => !fs.existsSync(path.join(dir, `${s.id}.json`)));
  const work = async (b) => {
    for (let s = todo.shift(); s; s = todo.shift()) {
      const t0 = Date.now();
      try {
        const file = path.join(dir, `${s.id}.mkv`); let ff = null, done = null;
        if (stills) sinks.set(s.id, (buf, f) => new Promise((r) => { const p = spawn('ffmpeg', [...FF, '-frames:v', '1', '-vf', 'scale=960:540', '-q:v', '3', '-y', path.join(stills, `${String(f).padStart(4, '0')}-${s.id}.jpg`)], { stdio: ['pipe', 'inherit', 'inherit'] }); p.on('close', r); p.stdin.end(buf); }));
        else {
          for (const e of ['mkv', 'json']) { const p = path.join(dir, `${s.id}.${e}`); if (fs.existsSync(p)) fs.renameSync(p, path.join(dir, `${s.id}-old-${Math.round(fs.statSync(p).mtimeMs / 1000)}.${e}`)); }
          ff = spawn('ffmpeg', [...FF, ...ENC, '-g', '60', '-n', file], { stdio: ['pipe', 'inherit', 'inherit'] });
          done = new Promise((r) => ff.on('close', r));
          sinks.set(s.id, (buf) => new Promise((ok) => { if (ff.stdin.write(buf)) ok(); else ff.stdin.once('drain', ok); }));
        }
        const r = await b.ev(`window.pvShoot('${s.id}', '${recv}/${s.id}', ${stride})`);
        if (ff) { ff.stdin.end(); if (await done) throw new Error('ffmpeg が失敗'); fs.writeFileSync(path.join(dir, `${s.id}.json`), JSON.stringify({ ...s, ...r }, null, 1)); }
        console.log(`${s.id} ${r.frames}コマ 音${r.events.length} ${((Date.now() - t0) / 1000).toFixed(1)}秒`);
      } catch (e) { bad += 1; console.error(`${s.id} 失敗: ${e.message}`); }
    }
    await b.close();
  };
  await Promise.all([work(first), ...Array.from({ length: Math.min(jobs, todo.length) - 1 }, async () => work(await open()))]);
}
server.close(); process.exit(bad ? 1 : 0);
