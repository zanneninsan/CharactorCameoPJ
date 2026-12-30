// コレクションから流す、ムービーと曲（全画面）。2026-12-25 追加（ユーザー指定：ガチャの景品にムービーを入れて、ギャラリーから再生できるように）。
// 再生中に動かせる棒・一時停止・「YouTubeで応援する」は 2026-12-27 追加（ユーザー指定）。秒数・並び・文は仮。
// 呼ぶのは src/gacha-scene.js のコレクション。景品の data（src/gacha-prizes.js）を受け取る：
//   video …… 動画。audio …… 音が別のファイルのとき（対バンの MV は、絵と音が別。無ければ、動画の音を鳴らす）。video が無ければ、曲だけ
//   img …… 動画が無い・まだ映らないときの絵（assets の名前）。gain …… 音の大きさの倍率
//   youtube …… YouTube の URL（あるときだけ、下の帯に「YouTubeで応援する」が出る）
//   video も audio も無い物（YouTube にだけある景品）は、ここへは来ない（gacha-scene.js が、大きな札を出す）
// 決まり：
//   - ファイルは、選ばれたときに読みはじめる（はじめの読み込みに入れない）
//   - 人が押した直後でないと音を出せない端末がある。start() は押した流れの中で呼ぶ。それでも断られたら blocked になり、つぎに押したときに流す
//   - 音は、ゲームの音の経路の、曲の側へつなぐ（audio.media）。ゲームの曲を止める・戻すのは、呼ぶ側
//   - 読めない・長く進まないときは state が 'fail'（呼ぶ側が一覧へ戻す）。人が止めている間と、棒をなぞっている間は、数えない
//   - 絵と音が別の物は、いつも両方を同じ時刻へ動かし、両方がそろってから流す
import { W, H } from './level.js';
import { assets } from './assets.js';
import { DISP, BODY, NUM, outlined, tracking } from './fonts.js';
import { menuButton } from './ctltext.js';
import { extMark } from './ui.js';
import { coverImg } from './gacha-types.js';
import { youtubeOf } from './gacha-prizes.js';
import { drawVeil } from './movie-veil.js';

const STALL = 20;      // 進まないとき、あきらめるまでの秒数（回線が遅くても待てるように長め。いつでも閉じられる）
const DRIFT = 0.25;    // 絵と音のずれを直す、ずれの大きさ（秒）
const RESEEK = 2;      // ずれを直したあと、つぎに直すまでに空ける秒数
const BAR = 3.5;       // 下の帯を出しておく秒数（触る・マウスを動かす・キーを押すと、また出る）
const HUSH = 0.6;      // 絵を押して帯をしまった直後、マウスの小さな動きで また出さない秒数
const GUARD = 0.4;     // 流しはじめの一押しを、一時停止に数えない秒数
export const SEEK_STEP = 5; // 左右のキーで動く秒数
const HOLD = 0.45, REPEAT = 0.14; // 左右を押しつづけたとき：くり返しはじめるまでの秒数と、その間
const TAIL = 1;        // 棒で行けるのは、終わりのこの秒数だけ手前まで（なぞって端へ着いたとたんに、閉じてしまわないように）
const UNLOCK = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const real = () => typeof document !== 'undefined' && typeof HTMLMediaElement === 'function'; // 動画と音を扱えるか（点検は、代用品を後から差し込む）

// ---- 下の帯の置き場所（ゲーム画面の座標）。hit は指を受ける範囲で、高さは 88 以上（src/ui.js の NAV と同じ考え方） ----
const box = (x, w, y = 648, h = 52) => ({ x, y, w, h, hit: { x: x - 6, y: 628, w: w + 12, h: 90 } });
export const UI = {
  top: 520,                                                     // ここより下を押しても、帯をしまわない
  seek: { x0: 56, x1: W - 56, y: 586, hit: { x: 20, y: 538, w: W - 40, h: 88 } },
  play: box(40, 172), close: box(W - 40 - 150, 150), tube: box(W - 40 - 150 - 18 - 352, 352),
};
// YouTube を開くボタンの字（ユーザー指定、2026-12-27）。ゲームの中でも流せる物は、チャンネルを応援してくれる人へ向けた「応援する」。YouTube にだけある物は「見る」
export const TUBE_LABEL = 'YouTubeで応援する', WATCH_LABEL = 'YouTubeで見る';
// 札に出す、ボタンの名前（「A（下）」は「A」だけに）。呼ぶ画面が、毎コマ watchDevice を呼ぶ
export const capName = (a) => menuButton(a).replace(/（.*$/, '');
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
// 棒の上の x → 時刻（秒）
export const timeAt = (x, len) => clamp01((x - UI.seek.x0) / (UI.seek.x1 - UI.seek.x0)) * len;
// 行ける時刻におさめる（長さがまだ分からないときは 0）
export const clampTime = (t, len) => (len > 0 && Number.isFinite(t) ? Math.max(0, Math.min(Math.max(0, len - TAIL), t)) : 0);
export const clockText = (s) => { const n = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

export function createGalleryMovie(app, prize) {
  const d = prize.data, tube = youtubeOf(prize);
  const v = real() && d.video ? document.createElement('video') : null, a = real() && d.audio ? new Audio() : null;
  const main = a || v, els = [v, a].filter(Boolean); // main：音のあるほう。時刻はこれに合わせる
  let line = null, lineTried = false, dead = false, held = false, wait = 0, still = 0, last = -1, seekAt = -RESEEK, clock = 0, bar = BAR;
  let settle = false; // 時刻を動かしたあと、絵と音の両方がそろうのを待っている
  let grab = null;    // 棒をなぞっている間の、指の下の時刻（秒）。離すまで、音も絵も止めておく
  let hush = 0, hold = 0, note = '', noteT = 0;
  const len = () => (main && Number.isFinite(main.duration) ? main.duration : 0);
  const o = {
    state: main ? 'play' : 'fail', // 'play' → 'end'（終わりまで流れた）／'fail'
    blocked: false,                // 再生を断られて、押されるのを待っている
    paused: false,                 // 人が止めた
    t: 0,                          // 流しはじめてから（断られていたら、押されてから）の秒数
    main, video: v, tube,
    get grab() { return grab; }, get bar() { return bar; }, // 動作確認用
    start() {
      if (!main || dead) return;
      for (const e of els) { e.preload = 'auto'; e.onerror = () => { if (!dead) o.state = 'fail'; }; }
      if (v) { v.playsInline = true; v.muted = !!a; v.src = d.video; }
      if (a) a.src = d.audio;
      run();
    },
    update(dt) {
      if (dead || o.state !== 'play' || document.hidden) return;
      o.t += dt; clock += dt; hush = Math.max(0, hush - dt); noteT = Math.max(0, noteT - dt);
      if (app.pointer.moved && !app.pointer.down && !app.pointer.clicked && !hush) bar = Math.max(bar, BAR);
      else if (!o.paused && !o.blocked && grab == null) bar = Math.max(0, bar - dt);
      volume();
      // なぞっている間：絵だけを、指の下の時刻へ動かして見せる（前の1枚が出てから、つぎへ）。止まっていても、失敗に数えない
      if (grab != null) { wait = 0; if (v && !v.seeking && Math.abs(v.currentTime - vt(grab)) > 0.1) v.currentTime = vt(grab); return; }
      if (o.blocked || o.paused) { wait = 0; still = 0; return; }
      if (main.ended) { o.state = 'end'; return; }
      // 絵か音の、片方だけが届いていないとき：届くまで、もう片方も止めて待つ。時刻を動かした直後は、両方が動き終わるまで
      const hungry = els.some((e) => !e.ended && (e.seeking ? settle : e.readyState < 3));
      if (hungry) { for (const e of els) if (e.readyState >= 3 && !e.seeking && !e.paused) { e.pause(); held = true; } } else { settle = false; if (held) { held = false; run(); } }
      wait = hungry ? wait + dt : 0;
      if (main.currentTime !== last) { last = main.currentTime; still = 0; } else if ((still += dt) > STALL) o.state = 'fail';
      if (v && a && !hungry && !v.seeking && !v.ended && clock - seekAt > RESEEK && Math.abs(v.currentTime - a.currentTime) > DRIFT) { v.currentTime = a.currentTime; seekAt = clock; }
    },
    // 好きな時刻へ（秒）。絵と音が別の物は、両方を動かす。止めてあれば、止めたまま動く
    seek(to) {
      if (dead || o.state !== 'play' || !len()) return;
      to = clampTime(to, len());
      for (const e of els) { try { e.currentTime = e === v ? vt(to) : to; } catch { /* まだ動かせない */ } }
      settle = true; seekAt = clock; still = 0; wait = 0; last = -1;
      if (!o.paused && !o.blocked) run();
    },
    pause() { if (dead || o.paused) return; o.paused = true; held = false; for (const e of els) e.pause(); },
    resume() { if (dead || !o.paused) return; o.paused = false; still = 0; settle = true; run(); },
    say(text) { note = text; noteT = text ? 5 : 0; bar = Math.max(bar, 5); },
    // 操作を受ける（呼ぶ側が毎コマ、update のあとに呼ぶ）。返り値：'close'（とじる）／'youtube'（YouTube を開く）／''
    control(input, p, dt) {
      if (dead || o.state !== 'play') return '';
      if (input.pressed('cancel')) return 'close';
      if (p.clicked) {
        p.clicked = false;
        const shown = bar > 0;
        if (shown && inside(p, UI.close.hit)) return 'close'; // 再生を断られつづける端末でも、必ず出られるように、いちばん先に見る
        if (o.t < GUARD) bar = BAR; // 断られたあとの、流すための一押し
        else if (shown && tube && inside(p, UI.tube.hit)) { bar = BAR; return 'youtube'; } else if (shown && inside(p, UI.play.hit)) toggle();
        else if (shown && inside(p, UI.seek.hit) && len()) { grab = 0; for (const e of els) e.pause(); held = false; } else if (shown && p.y < UI.top) { bar = 0; hush = HUSH; } else bar = BAR; // 絵を押すと、帯の出し入れ
      }
      if (grab != null) {
        grab = clampTime(timeAt(p.x, len()), len()); bar = BAR;
        if (!p.down) { const to = grab; grab = null; o.seek(to); } // 離した所から流す
        return '';
      }
      if (o.blocked || o.t < GUARD) return '';
      if (input.pressed('ok')) { toggle(); return ''; }
      if (tube && input.pressed('special')) { bar = BAR; return 'youtube'; }
      // 左右で、少しずつ。押しつづけると、くり返す
      const dir = input.axisX(), hit = input.pressed(dir < 0 ? 'left' : 'right');
      if (!dir) hold = 0;
      else if (hit || (hold += dt) > HOLD) { hold = hit ? 0 : HOLD - REPEAT; bar = BAR; o.seek(main.currentTime + dir * SEEK_STEP); }
      return '';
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
      g.save(); g.globalAlpha = o.blocked || o.paused ? 1 : k;
      if (v && v.readyState >= 2 && v.videoWidth) { drawVideo(g, v); drawVeil(g, d.video, v.currentTime); }
      else if (!v && im) drawSong(g, im, clock);
      g.restore();
      if (o.blocked) { g.font = `800 34px ${DISP}`; g.textAlign = 'center'; outlined(g, '▶ 決定・タップで再生', W / 2, H / 2 + 12, '#ffd84a', 6); } else if (wait > 0.5) { g.font = `700 20px ${BODY}`; g.textAlign = 'center'; outlined(g, 'よみこみ中', W / 2, H / 2 + 8, '#fff3c4', 4); }
      const al = o.blocked ? 1 : clamp01(bar / 0.4);
      if (!v && al < 1) drawTitle(g, 1 - al); // 曲だけの物は、帯をしまっている間も、題名と進みを出しておく
      drawBar(g, al);
    },
  };
  // 絵の側の時刻（動画のほうが短いときは、動画の終わりまで）
  const vt = (t) => (v && Number.isFinite(v.duration) ? Math.min(t, v.duration) : t);
  function toggle() { bar = BAR; if (o.paused) o.resume(); else o.pause(); app.audio.sfx('ui_move'); }
  function run() {
    if (dead || o.state !== 'play' || o.paused || grab != null || document.hidden) return;
    // つなぐのは1回だけ。つなげないときは、要素の音量で鳴らす
    if (!lineTried) { lineTried = true; line = app.audio.media ? app.audio.media(main, 'bgm') : null; volume(); }
    for (const e of els) {
      if (e.ended) continue;
      e.play().catch((err) => {
        if (dead || document.hidden || err.name === 'AbortError') return; // AbortError：待つために止めた
        if (err.name === 'NotAllowedError') { if (o.paused || grab != null) return; o.blocked = true; for (const x of els) x.pause(); } else o.state = 'fail';
      });
    }
  }
  function volume() {
    if (line) line.set(d.gain || 1);
    else try { main.volume = clamp01((d.gain || 1) * app.audio.getVolume('master') * app.audio.getVolume('bgm')); } catch { /* 音量を変えられない端末は、そのまま */ }
  }
  // 断られたあとの、つぎの一押し。同じ一押しで止めてしまわないように、t を 0 へ戻す（control が t を見て受ける）
  function unlock() { if (o.blocked && !dead) { o.blocked = false; o.t = 0; still = 0; run(); } }
  // 画面が隠れている間は止める（人が止めた物は、戻ってきても止めたまま）
  function onVis() { if (dead || o.blocked) return; if (document.hidden) for (const e of els) e.pause(); else run(); }
  if (main) {
    document.addEventListener('visibilitychange', onVis);
    for (const ev of UNLOCK) window.addEventListener(ev, unlock);
  }
  const title = v ? prize.name : `♪ ${prize.name}`;
  const now = () => (grab != null ? grab : main ? main.currentTime : 0);
  function drawTitle(g, alpha) {
    g.save(); g.globalAlpha = alpha;
    g.textAlign = 'left'; g.font = `800 26px ${DISP}`; tracking(g, 1); outlined(g, title, 40, H - 32, '#ffd84a', 5); tracking(g, 0);
    g.fillStyle = 'rgba(255,243,196,0.25)'; g.fillRect(40, H - 16, W - 80, 4);
    if (len()) { g.fillStyle = '#d4a72c'; g.fillRect(40, H - 16, (W - 80) * clamp01(now() / len()), 4); }
    g.restore();
  }
  function drawBar(g, alpha) {
    if (alpha <= 0) return;
    const L = len(), t = now(), { x0, x1, y } = UI.seek, x = x0 + (x1 - x0) * (L ? clamp01(t / L) : 0), hold = grab != null;
    g.save(); g.globalAlpha = alpha; g.textBaseline = 'alphabetic';
    const gr = g.createLinearGradient(0, 470, 0, H); gr.addColorStop(0, 'rgba(8,5,10,0)'); gr.addColorStop(0.45, 'rgba(8,5,10,0.72)'); gr.addColorStop(1, 'rgba(8,5,10,0.92)');
    g.fillStyle = gr; g.fillRect(0, 470, W, H - 470);
    // 棒
    const bh = hold ? 14 : 10;
    g.fillStyle = 'rgba(255,243,196,0.28)'; g.beginPath(); g.roundRect(x0, y - bh / 2, x1 - x0, bh, bh / 2); g.fill();
    if (L) {
      if (x > x0 + 1) { g.fillStyle = '#d4a72c'; g.beginPath(); g.roundRect(x0, y - bh / 2, x - x0, bh, bh / 2); g.fill(); }
      g.beginPath(); g.arc(x, y, hold ? 20 : 14, 0, Math.PI * 2); g.fillStyle = '#ffd84a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2a1812'; g.stroke();
      // なぞっている間は、指の上に、行き先の時刻
      if (hold) { const s = clockText(t), bx = Math.max(76, Math.min(W - 76, x)); g.fillStyle = 'rgba(15,9,13,0.92)'; g.beginPath(); g.roundRect(bx - 58, y - 88, 116, 50, 8); g.fill(); g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.stroke(); g.textAlign = 'center'; g.font = `900 30px ${NUM}`; g.fillStyle = '#fff'; g.fillText(s, bx, y - 52); }
    }
    // 札
    button(g, UI.play, o.paused || o.blocked ? '再生' : '一時停止', o.paused || o.blocked ? 'play' : 'pause');
    button(g, UI.close, 'とじる');
    if (tube) button(g, UI.tube, TUBE_LABEL, '', capName('special'), tube);
    // 時刻と、題名（題名は、右の札の手前まで）
    const tx = UI.play.x + UI.play.w + 24, end = (tube ? UI.tube.x : UI.close.x) - 22;
    g.textAlign = 'left'; g.font = `800 24px ${NUM}`; const time = `${clockText(t)} / ${L ? clockText(L) : '-:--'}`; g.fillStyle = '#fff'; g.fillText(time, tx, 683);
    const nx = tx + Math.max(150, g.measureText(time).width) + 24;
    if (end - nx > 60) { g.font = `800 24px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(title, nx, 683, end - nx); }
    if (noteT > 0) { g.textAlign = 'right'; g.font = `700 18px ${BODY}`; outlined(g, note, W - 44, 556, '#ff9f8a', 4); }
    g.restore();
  }
  return o;
}

// 札を1つ描く。icon：'play'・'pause'（字の左の印）。key：右上に出す、押すキーの名前。url：外のページを開く札（右に、外部サイトの印）
export function button(g, b, text, icon = '', key = '', url = '') {
  g.fillStyle = 'rgba(21,18,23,0.88)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
  const cy = b.y + b.h / 2, ix = b.x + 26;
  g.fillStyle = '#ffd84a';
  if (icon === 'play') { g.beginPath(); g.moveTo(ix - 7, cy - 11); g.lineTo(ix + 12, cy); g.lineTo(ix - 7, cy + 11); g.closePath(); g.fill(); }
  if (icon === 'pause') { g.fillRect(ix - 7, cy - 10, 6, 20); g.fillRect(ix + 4, cy - 10, 6, 20); }
  const x0 = b.x + (icon ? 44 : 0);
  g.font = `800 21px ${DISP}`; const mark = url ? extMark(g, b.x + b.w - 16, cy, { url, align: 'right', room: b.w - g.measureText(text).width - 48 }) + 12 : 0;
  g.textAlign = 'center'; g.fillStyle = '#fff3c4'; g.fillText(text, (x0 + b.x + b.w - mark) / 2, cy + 8, b.w - mark - (icon ? 56 : 24));
  if (key) keyCap(g, key, b.x + b.w - 8, b.y);
}
// 押すキーの名前の、小さな札（右端 x・中央 y）。返り値：幅
export function keyCap(g, key, x, y) {
  g.font = `800 15px ${NUM}`; const w = Math.max(24, g.measureText(key).width + 14);
  g.fillStyle = '#ffd84a'; g.beginPath(); g.roundRect(x - w, y - 12, w, 24, 5); g.fill();
  g.textAlign = 'center'; g.fillStyle = '#1a1216'; g.fillText(key, x - w / 2, y + 5.5);
  return w;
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
