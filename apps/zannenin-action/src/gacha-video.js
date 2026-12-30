// ガチャの演出を、動画に差し替える（カットインの動画と同じ考え方。src/cutin.js）。2026-12-25 追加（ユーザー指定：前に作った動画を使いたい）。
// 動画を assets/gacha/ に置き、assets/gacha/videos.json に書くと、機械の絵の演出（gacha-scene.js の drawTurn）の代わりに流れる。いまの動画の作り方は README「ガチャの演出の動画」と tools/make-gacha-video.py。
//   { "r1": "ファイル名.mp4", "r4": { "file": "…", "at": 3.2, "volume": 0.8, "se": false, "hot": [2.4, 3.3] }, "many": "…", "all": "…" }
//   鍵   r1〜r4：そのレア度（★の数）が出るとき。many：10回まとめて。all：書いていない所ぜんぶ。どれも無ければ、機械の絵の演出
//   値   ファイル名だけか、{ file, at：景品を出す時刻（秒。省くと、動画の終わり）, volume：音量（0〜1）, se：false で、景品が出た瞬間の効果音を鳴らさない, hot：[出す, 消す]（秒）。機械の両わきに、ゲームの側で「激熱」の字を出す（字は gacha-scene.js の drawHot）, cues：[[秒, 効果音の名前], …]。動画の動き（つまみ・カプセル）に合わせて、ゲームの効果音を鳴らす }
import { W, H } from './level.js';
import { fetchJson } from './retry.js';
import { drawVeil } from './movie-veil.js';

let map = {};
export async function loadGachaVideos() {
  const m = await fetchJson('assets/gacha/videos.json', undefined, { cache: 'no-cache' }); // 読めなければ、機械の絵の演出
  map = m && typeof m === 'object' ? m : {};
}
// 流す動画を選ぶ（top：出た中でいちばん上のレア度 0〜3、many：まとめて引いたか）。無ければ null
export function pickGachaVideo(top, many, m = map) {
  const ent = (many && m.many) || m[`r${top + 1}`] || m.all;
  const e = typeof ent === 'string' ? { file: ent } : ent;
  if (!e || typeof e.file !== 'string' || !e.file) return null;
  const n = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  return { file: e.file, at: Math.max(0, n(e.at, 0)), volume: Math.max(0, Math.min(1, n(e.volume, 1))), se: e.se !== false, hot: Array.isArray(e.hot) && n(e.hot[0], -1) >= 0 && n(e.hot[1], -1) > e.hot[0] ? [e.hot[0], e.hot[1]] : null,
    cues: (Array.isArray(e.cues) ? e.cues : []).filter((q) => Array.isArray(q) && n(q[0], -1) >= 0 && typeof q[1] === 'string').sort((a, b) => a[0] - b[0]) };
}

// 先に読みはじめておく（クリアの演出の間に届くように。引いた物が決まったところで呼ぶ）。つぎに同じファイルを流すときに使う
let warm = null;
export function warmGachaVideo(top, many = false) {
  const ent = typeof document === 'undefined' ? null : pickGachaVideo(top, many);
  if (!ent || (warm && warm.file === ent.file)) return;
  dropWarm();
  const el = document.createElement('video');
  el.playsInline = true; el.preload = 'auto'; el.src = `assets/gacha/${ent.file}`; if (el.load) el.load();
  warm = { file: ent.file, el };
}
function dropWarm() { if (warm) { warm.el.removeAttribute('src'); try { warm.el.load(); } catch { /* 何もしない */ } warm = null; } }

const STALL = 4;    // 止まったまま進まないとき、あきらめるまでの秒数
const FADE = 0.4;   // 景品を出したあと、残りの音を小さくしていく秒数

// 動画1本。state：'load'（読んでいる）→ 'ready' →（start）→ 'play' → 'done'（景品を出す時刻・終わり）。読めない・流せないと 'fail'
export function createGachaVideo(app, ent) {
  const hot = warm && warm.file === ent.file && !warm.el.error ? warm.el : null;
  if (hot) warm = null; else dropWarm();
  const v = hot || document.createElement('video');
  let line = null, wait = 0, still = 0, last = 0, fade = -1, dead = false;
  const o = {
    state: 'load', ent, el: v,
    setVol(k) {
      const vol = ent.volume * k;
      if (line) line.set(vol);
      else try { v.volume = Math.max(0, Math.min(1, vol * app.audio.getVolume('master') * app.audio.getVolume('sfx'))); } catch { /* 音量を変えられない端末は、そのまま */ }
    },
    start() {
      // 音は、ゲームの音の経路（効果音の側）へつなぐ（audio.media）。つなげなければ、要素の音量で鳴らす
      line = app.audio.media ? app.audio.media(v, 'sfx') : null;
      this.setVol(1); this.state = 'play'; still = 0;
      app.audio.duck((Number.isFinite(v.duration) ? Math.min(60, v.duration) : 8) + 0.3, 0.15);
      this.run();
    },
    // 音つきで流せない（画面を押した直後でないと断る端末がある）ときは、音なしで流す。それもだめなら 'fail'
    run() { v.play().catch(() => { if (dead || document.hidden) return; v.muted = true; v.play().catch(() => { if (!dead && !document.hidden) this.fail(); }); }); },
    fail() { if (this.state !== 'done') this.state = 'fail'; },
    update(dt) {
      if (dead) return;
      if (fade >= 0) { fade += dt; if (fade >= FADE) this.stop(); else this.setVol(1 - fade / FADE); return; }
      // 流し始めるまで中身を読まない端末がある（canplay が来ない）。長さ・大きさが分かっていれば、2.5秒で流してみる
      if (this.state === 'load' && (wait += dt) > 2.5 && v.readyState >= 1) this.state = 'ready';
      if (this.state !== 'play') return;
      if (v.ended || (ent.at > 0 && v.currentTime >= ent.at)) { this.state = 'done'; return; }
      if (v.currentTime !== last) { last = v.currentTime; still = 0; } else if ((still += dt) > STALL) this.fail();
    },
    // 景品を出した：BGM を戻し、残りの音は小さくして消す
    end() { if (!dead && fade < 0) { fade = 0; app.audio.duck(0.05, 1); } },
    stop() {
      if (dead) return;
      dead = true; document.removeEventListener('visibilitychange', onVis);
      if (this.state === 'play') app.audio.duck(0.05, 1);
      try { v.pause(); } catch { /* 何もしない */ }
      if (line) { line.close(); line = null; }
      v.removeAttribute('src'); try { v.load(); } catch { /* 何もしない */ } // 読みかけを止める
    },
    draw(g) {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (dead || !v.videoWidth || v.readyState < 2) return;
      // 横長の動画は画面いっぱいに。縦長・正方形の動画は、切れないように全体を入れる
      const a = W / v.videoWidth, b = H / v.videoHeight, s = v.videoWidth / v.videoHeight < 1.3 ? Math.min(a, b) : Math.max(a, b);
      const w = v.videoWidth * s, h = v.videoHeight * s;
      g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); drawVeil(g, `assets/gacha/${ent.file}`, v.currentTime);
    },
  };
  // 画面が隠れている間は止める（ゲームの側も止まっているので、見ないうちに終わらないように）
  function onVis() { if (dead || o.state !== 'play' || fade >= 0) return; if (document.hidden) { try { v.pause(); } catch { /* 何もしない */ } } else o.run(); }
  document.addEventListener('visibilitychange', onVis);
  v.playsInline = true; v.preload = 'auto';
  v.oncanplay = () => { if (o.state === 'load') o.state = 'ready'; };
  v.onerror = () => { if (!dead) o.fail(); };
  if (!hot) { v.src = `assets/gacha/${ent.file}`; v.load(); } else if (v.readyState >= 3) o.state = 'ready';
  return o;
}
