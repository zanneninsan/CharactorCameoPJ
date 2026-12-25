// コレクションから流す、ムービーと曲（全画面）。2026-12-25 追加（ユーザー指定：ガチャの景品にムービーを入れて、ギャラリーから再生できるように）。
// 呼ぶのは src/gacha-scene.js のコレクション。景品の data（src/gacha-prizes.js）を受け取る：
//   video …… 動画。audio …… 音が別のファイルのとき（対バンの MV は、絵と音が別。無ければ、動画の音を鳴らす）。video が無ければ、曲だけ
//   img …… 動画が無い・まだ映らないときの絵（assets の名前）。gain …… 音の大きさの倍率
// 決まり：
//   - ファイルは、選ばれたときに読みはじめる（はじめの読み込みに入れない）
//   - 人が押した直後でないと音を出せない端末がある。start() は押した流れの中で呼ぶ。それでも断られたら blocked になり、つぎに押したときに流す
//   - 音は、ゲームの音の経路の、曲の側へつなぐ（audio.media）。ゲームの曲を止める・戻すのは、呼ぶ側
//   - 読めない・長く進まないときは state が 'fail'（呼ぶ側が一覧へ戻す）
import { W, H } from './level.js';
import { assets } from './assets.js';
import { DISP, BODY, outlined, tracking } from './fonts.js';
import { coverImg } from './gacha-types.js';

const STALL = 20;      // 進まないとき、あきらめるまでの秒数（回線が遅くても待てるように長め。いつでも閉じられる）
const DRIFT = 0.25;    // 絵と音のずれを直す、ずれの大きさ（秒）
const RESEEK = 2;      // ずれを直したあと、つぎに直すまでに空ける秒数
const BAR = 3.5;       // 題名と案内を出しておく秒数（マウスを動かすと、また出る）
const UNLOCK = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const REAL = typeof document !== 'undefined' && typeof HTMLMediaElement === 'function';

export function createGalleryMovie(app, prize) {
  const d = prize.data;
  const v = REAL && d.video ? document.createElement('video') : null, a = REAL && d.audio ? new Audio() : null;
  const main = a || v, els = [v, a].filter(Boolean); // main：音のあるほう。時刻はこれに合わせる
  let line = null, lineTried = false, dead = false, held = false, wait = 0, still = 0, last = -1, seekAt = -RESEEK, clock = 0, bar = BAR;
  const o = {
    state: main ? 'play' : 'fail', // 'play' → 'end'（終わりまで流れた）／'fail'
    blocked: false,                // 再生を断られて、押されるのを待っている
    t: 0,                          // 流しはじめてから（断られていたら、押されてから）の秒数
    main, video: v,
    start() {
      if (!main || dead) return;
      for (const e of els) { e.preload = 'auto'; e.onerror = () => { if (!dead) o.state = 'fail'; }; }
      if (v) { v.playsInline = true; v.muted = !!a; v.src = d.video; }
      if (a) a.src = d.audio;
      run();
    },
    update(dt) {
      if (dead || o.state !== 'play' || document.hidden) return;
      o.t += dt; clock += dt; bar = app.pointer.moved ? BAR : Math.max(0, bar - dt);
      volume();
      if (main.ended) { o.state = 'end'; return; }
      if (o.blocked) return;
      // 絵か音の、片方だけが届いていないとき：届くまで、もう片方も止めて待つ
      const hungry = els.some((e) => e.readyState < 3 && !e.ended && !e.seeking);
      if (hungry) { for (const e of els) if (e.readyState >= 3 && !e.paused) { e.pause(); held = true; } } else if (held) { held = false; run(); }
      wait = hungry ? wait + dt : 0;
      if (main.currentTime !== last) { last = main.currentTime; still = 0; } else if ((still += dt) > STALL) o.state = 'fail';
      if (v && a && !hungry && !v.seeking && !v.ended && clock - seekAt > RESEEK && Math.abs(v.currentTime - a.currentTime) > DRIFT) { v.currentTime = a.currentTime; seekAt = clock; }
    },
    stop() {
      if (dead) return;
      dead = true;
      document.removeEventListener('visibilitychange', onVis);
      for (const ev of UNLOCK) window.removeEventListener(ev, unlock);
      for (const e of els) { e.onerror = null; try { e.pause(); e.removeAttribute('src'); e.load(); } catch { /* 何もしない */ } } // 読みかけを止める
      if (line) { line.close(); line = null; }
    },
    draw(g) {
      const im = assets.img(d.img), k = clamp01(o.t / 0.3);
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = k;
      if (v && v.readyState >= 2 && v.videoWidth) drawVideo(g, v);
      else if (!v && im) drawSong(g, im, clock);
      g.restore();
      if (o.blocked) { g.font = `800 34px ${DISP}`; g.textAlign = 'center'; outlined(g, '▶ 決定・タップで再生', W / 2, H / 2 + 12, '#ffd84a', 6); } else if (wait > 0.5) { g.font = `700 20px ${BODY}`; g.textAlign = 'center'; outlined(g, 'よみこみ中', W / 2, H / 2 + 8, '#fff3c4', 4); }
      drawBar(g, o.blocked ? 1 : (v ? clamp01(bar / 0.5) : 1) * k); // 曲だけの物は、題名を出したままにする
    },
  };
  function run() {
    if (dead || o.state !== 'play' || document.hidden) return;
    // つなぐのは1回だけ。つなげないときは、要素の音量で鳴らす
    if (!lineTried) { lineTried = true; line = app.audio.media ? app.audio.media(main, 'bgm') : null; volume(); }
    for (const e of els) {
      if (e.ended) continue;
      e.play().catch((err) => {
        if (dead || document.hidden || err.name === 'AbortError') return; // AbortError：待つために止めた
        if (err.name === 'NotAllowedError') { o.blocked = true; for (const x of els) x.pause(); } else o.state = 'fail';
      });
    }
  }
  function volume() {
    if (line) line.set(d.gain || 1);
    else try { main.volume = clamp01((d.gain || 1) * app.audio.getVolume('master') * app.audio.getVolume('bgm')); } catch { /* 音量を変えられない端末は、そのまま */ }
  }
  // 断られたあとの、つぎの一押し。同じ一押しで閉じてしまわないように、t を 0 へ戻す（閉じる操作は、呼ぶ側が t を見て受ける）
  function unlock() { if (o.blocked && !dead) { o.blocked = false; o.t = 0; still = 0; run(); } }
  // 画面が隠れている間は止める
  function onVis() { if (dead || o.blocked) return; if (document.hidden) for (const e of els) e.pause(); else run(); }
  if (main) {
    document.addEventListener('visibilitychange', onVis);
    for (const ev of UNLOCK) window.addEventListener(ev, unlock);
  }
  function drawBar(g, alpha) {
    if (alpha <= 0) return;
    const len = main && Number.isFinite(main.duration) ? main.duration : 0;
    g.save(); g.globalAlpha = alpha;
    const gr = g.createLinearGradient(0, H - 110, 0, H); gr.addColorStop(0, 'rgba(8,5,10,0)'); gr.addColorStop(1, 'rgba(8,5,10,0.85)');
    g.fillStyle = gr; g.fillRect(0, H - 110, W, 110);
    g.textAlign = 'left'; g.font = `800 26px ${DISP}`; tracking(g, 1); outlined(g, v ? prize.name : `♪ ${prize.name}`, 40, H - 32, '#ffd84a', 5); tracking(g, 0);
    g.textAlign = 'right'; g.font = `700 17px ${BODY}`; outlined(g, '決定・戻る・タップで とじる', W - 40, H - 34, '#fff3c4', 4);
    g.fillStyle = 'rgba(255,243,196,0.25)'; g.fillRect(40, H - 16, W - 80, 4);
    if (len) { g.fillStyle = '#d4a72c'; g.fillRect(40, H - 16, (W - 80) * clamp01(main.currentTime / len), 4); }
    g.restore();
  }
  return o;
}

// 動画を、切らずに全体を入れる。縦の動画の左右の空きは、同じ動画を小さく描いて引きのばし（ぼけて見える）、暗くして敷く
let blur = null;
function drawVideo(g, v) {
  const s = Math.min(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s;
  if (w < W - 2) {
    // 一度に縮める・のばすと四角いむらが出るので、段をふむ（Safari の Canvas には、ぼかしの filter が無い）
    blur ||= [160, 40, 20].map((n) => { const c = document.createElement('canvas'); c.width = n; c.height = Math.round((n * H) / W); const b = c.getContext('2d'); b.imageSmoothingEnabled = true; b.imageSmoothingQuality = 'high'; return { c, b }; });
    const [m, n, l] = blur, vh = (m.c.width * v.videoHeight) / v.videoWidth, put = (to, from) => to.b.drawImage(from.c, 0, 0, to.c.width, to.c.height);
    m.b.drawImage(v, 0, (m.c.height - vh) / 2, m.c.width, vh);
    put(n, m); put(l, n); put(n, l); put(m, n);
    g.drawImage(m.c, 0, 0, W, H);
    g.fillStyle = 'rgba(8,5,10,0.6)'; g.fillRect(0, 0, W, H);
  }
  g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h);
}
// 曲だけの物：絵を、ゆっくり寄せながら見せる
function drawSong(g, im, t) {
  const z = 1.06 + 0.05 * Math.sin(t * 0.12);
  g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
  coverImg(g, im, 0, 0, W, H); g.restore();
}
