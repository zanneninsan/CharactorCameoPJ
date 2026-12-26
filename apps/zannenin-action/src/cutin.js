// 必殺技のカットイン。静止画（帯／全画面）と、動画（全画面）に対応する。
// 動画は assets/video/cutins.json に { "special": "ファイル名.mp4", "ultimate": "ファイル名.mp4" } と書くと、
// その技のカットインが動画に置き換わる（ファイルは assets/video/ に置く）。
import { assets } from './assets.js';
import { fetchJson, QUICK } from './retry.js';
import { W, H } from './level.js';
import { MINCHO } from './fx.js';
import { drawWord, wordSize, tracking } from './fonts.js';

let videoMap = {};
export async function loadCutinVideos() {
  videoMap = (await fetchJson('assets/video/cutins.json', QUICK, { cache: 'no-cache' })) || {}; // 読めなければ、静止画のカットイン
}

export function createCutin(app) {
  const c = {
    active: false, t: 0, dur: 0, opt: null, video: null, videoReady: false, onDone: null, line: null,
    // opt: { kind: 'band' | 'full', image, title, sub, videoKey, dur }
    play(opt, onDone) {
      this.active = true; this.t = 0; this.opt = opt; this.onDone = onDone || null;
      this.dur = opt.dur || (opt.kind === 'full' ? 1.7 : 0.95);
      this.video = null; this.videoReady = false;
      // cutins.json の値は「ファイル名」か { file, title, volume }（title:false で技名の字を出さない）
      const ent = opt.videoKey && videoMap[opt.videoKey];
      const file = ent && (typeof ent === 'string' ? ent : ent.file);
      this.videoTitle = !(ent && typeof ent === 'object' && ent.title === false);
      if (file) {
        const v = document.createElement('video');
        v.src = `assets/video/${file}`;
        v.playsInline = true; v.preload = 'auto';
        const vol = ent && typeof ent === 'object' && typeof ent.volume === 'number' ? ent.volume : 1;
        // 動画の音は、ゲームの音の経路へつなぐ（つながないと、ゲームの音よりずっと小さく聞こえる。audio.media）。
        // つなげなかったときは、要素の volume で鳴らす
        if (this.line) { this.line.close(); this.line = null; }
        this.line = app.audio.media ? app.audio.media(v, 'sfx') : null;
        if (this.line) this.line.set(vol);
        else try { v.volume = Math.max(0, Math.min(1, vol * app.audio.getVolume('master') * app.audio.getVolume('sfx'))); } catch { /* 音量が取れなくても続ける */ }
        v.onended = () => { if (this.video === v) this.finish(); };
        // 途中で読めなくなったら、静止画のカットインとして短く終える
        v.onerror = () => { if (this.video === v) { this.video = null; this.dur = this.t + (opt.dur || 1.2); app.audio.duck(0.05, 1); } };
        v.oncanplay = () => { this.videoReady = true; };
        this.video = v;
        this.dur = 12; // 動画は終わるまで（最長12秒）
        v.play().catch(() => { v.muted = true; v.play().catch(() => { if (this.video === v) { this.video = null; this.dur = this.t + (opt.dur || 1.7); app.audio.duck(0.05, 1); } }); });
        app.audio.duck(8, 0.15);
      } else {
        app.audio.duck(this.dur + 0.3, 0.4);
      }
    },
    finish() {
      if (!this.active) return;
      this.active = false;
      if (this.video) { try { this.video.pause(); } catch { /* 何もしない */ } this.video = null; app.audio.duck(0.05, 1); /* 下げていたBGMをすぐ戻す */ }
      if (this.line) { this.line.close(); this.line = null; }
      const f = this.onDone; this.onDone = null;
      if (f) f();
    },
    update(dt, input) {
      if (!this.active) return;
      this.t += dt;
      if (this.video && this.t > 0.6 && input && (input.pressed('attack') || input.pressed('jump') || input.pressed('pause'))) { this.finish(); return; }
      if (this.t >= this.dur) this.finish();
    },
    draw(g) {
      if (!this.active) return;
      const o = this.opt;
      const t = this.t, d = this.dur;
      if (this.video) {
        g.save();
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        const v = this.video;
        if (this.videoReady && v.videoWidth) {
          const s = Math.max(W / v.videoWidth, H / v.videoHeight);
          const dw = v.videoWidth * s, dh = v.videoHeight * s;
          g.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh);
        }
        // 技名は出だしの2秒だけ重ねる（動画の絵を隠し続けない）
        if (this.videoTitle) drawTitle(g, o, Math.min(1, t / 0.3), Math.min(1, Math.max(0, (2.0 - t) / 0.4)), true);
        g.restore();
        return;
      }
      const img = assets.img(o.image) || (o.alt ? assets.img(o.alt) : null);
      const inK = Math.min(1, t / 0.14);
      const outK = Math.min(1, Math.max(0, (d - t) / 0.14));
      const k = Math.min(inK, outK);
      if (o.kind === 'band' && img && o.drawBand) { o.drawBand(g, img, o, t/d, k); return; }
      g.save();
      if (o.kind === 'full') {
        g.globalAlpha = k;
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        if (img) {
          const z = 1.12 - 0.1 * (t / d);
          const s = Math.max(W / img.width, H / img.height) * z;
          const dw = img.width * s, dh = img.height * s;
          // fullY：絵のどの高さを画面の中央へ寄せるか（0〜1。書かなければ絵の中央）。絵が画面からはみ出す分までしか寄せない。
          const lim = Math.max(0, (dh - H) / 2);
          const oy = typeof o.fullY === 'number' ? Math.max(-lim, Math.min(lim, (0.5 - o.fullY) * dh)) : 0;
          g.drawImage(img, (W - dw) / 2 + (1 - inK) * 80, (H - dh) / 2 + oy, dw, dh);
        } else {
          drawRays(g, W / 2, H / 2, t);
        }
        // 上下の黒帯と金の線
        g.fillStyle = '#000'; g.fillRect(0, 0, W, 56); g.fillRect(0, H - 56, W, 56);
        g.fillStyle = '#d4a72c'; g.fillRect(0, 56, W, 3); g.fillRect(0, H - 59, W, 3);
        speedLines(g, t, 0, 0, W, 56); speedLines(g, t, 0, H - 56, W, 56);
        g.globalAlpha = 1;
        drawTitle(g, o, Math.min(1, Math.max(0, (t - 0.15) / 0.25)), outK, true);
        if (t < 0.18) { g.globalAlpha = 1 - t / 0.18; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
      } else {
        // 帯：斜めに切った横長の窓
        g.fillStyle = `rgba(0,0,0,${0.6 * k})`; g.fillRect(0, 0, W, H);
        const bh = 250 * k, cy = 290, slant = 70;
        g.save();
        g.beginPath();
        g.moveTo(-10, cy - bh / 2 + slant * 0.25); g.lineTo(W + 10, cy - bh / 2 - slant * 0.25);
        g.lineTo(W + 10, cy + bh / 2 - slant * 0.25); g.lineTo(-10, cy + bh / 2 + slant * 0.25);
        g.closePath(); g.clip();
        g.fillStyle = '#0b090d'; g.fillRect(0, 0, W, H);
        if (img) {
          // 画像の上下中央 46% を切り取って、帯の窓に描く（窓が細いので、見えるのは横長 3:2 の絵で高さの約32%）。ゆっくり横へ流す。
          const sh = img.height * 0.46, sy = img.height * (typeof o.bandY === 'number' ? o.bandY : 0.25);
          const s = Math.max(W / img.width, 300 / sh) * 1.08;
          const dw = img.width * s, dh = sh * s;
          const pan = (1 - inK) * 260 - t * 26;
          g.drawImage(img, 0, sy, img.width, sh, (W - dw) / 2 + pan, cy - dh / 2, dw, dh);
        } else {
          drawRays(g, W * 0.6, cy, t);
        }
        speedLines(g, t, 0, cy - 140, W, 280);
        g.restore();
        // 帯の縁の金の線
        g.strokeStyle = '#ffd84a'; g.lineWidth = 4 * k;
        g.beginPath(); g.moveTo(-10, cy - bh / 2 + slant * 0.25); g.lineTo(W + 10, cy - bh / 2 - slant * 0.25); g.stroke();
        g.beginPath(); g.moveTo(-10, cy + bh / 2 + slant * 0.25); g.lineTo(W + 10, cy + bh / 2 - slant * 0.25); g.stroke();
        drawTitle(g, o, Math.min(1, Math.max(0, (t - 0.08) / 0.2)), outK, false);
        if (t < 0.1) { g.globalAlpha = (1 - t / 0.1) * 0.7; g.fillStyle = '#fff3c4'; g.fillRect(0, 0, W, H); }
      }
      g.restore();
    },
  };
  return c;
}

function drawTitle(g, o, inK, outK, full) {
  if (!o.title) return;
  g.save();
  g.globalAlpha = Math.min(inK, outK);
  const size = full ? 120 : 92;
  const x = W - 70 - (1 - inK) * -160;
  const y = full ? H - 120 : 500;
  // 技名は、画像で持っている筆文字があればそれを使う（無い技名は書体で描く）
  const wh = full ? 210 : 150;
  if (wordSize(o.title, wh)) {
    const pop = 1 + (1 - inK) * 0.35;
    drawWord(g, o.title, x + 14, y + 26, wh * pop, 'right');
    if (o.sub) {
      g.font = `800 28px ${MINCHO}`; g.textAlign = 'right'; g.lineJoin = 'round'; tracking(g, 6);
      g.lineWidth = 6; g.strokeStyle = '#151217'; g.strokeText(o.sub, x - 10, y + 62); g.fillStyle = '#fff3c4'; g.fillText(o.sub, x - 10, y + 62);
      tracking(g, 0);
    }
    g.restore();
    return;
  }
  // 絵で持っていない技名は書体で描く。長い技名は、画面の幅に収まる大きさまで縮める。
  let px = size;
  g.font = `900 ${px}px ${MINCHO}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  const tw = g.measureText(o.title).width;
  const maxW = Math.min(o.titleMaxW ?? W, W - 150);
  if (tw > maxW) { px = Math.floor(size * maxW / tw); g.font = `900 ${px}px ${MINCHO}`; }
  g.lineJoin = 'round';
  g.lineWidth = Math.max(8, 14 * px / size); g.strokeStyle = '#151217'; g.strokeText(o.title, x, y);
  const grad = g.createLinearGradient(0, y - px, 0, y);
  grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.55, '#ffd84a'); grad.addColorStop(1, '#b8860b');
  g.fillStyle = grad; g.fillText(o.title, x, y);
  if (o.sub) {
    g.font = `bold 26px ${MINCHO}`; g.lineWidth = 6; g.strokeText(o.sub, x - 6, y + 40); g.fillStyle = '#fff3c4'; g.fillText(o.sub, x - 6, y + 40);
  }
  g.restore();
}

function speedLines(g, t, x, y, w, h) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i += 1) {
    const sy = y + ((i * 97.3) % h);
    const len = 120 + ((i * 53) % 260);
    const sx = x + w - (((t * (900 + (i % 5) * 260)) + i * 171) % (w + len));
    g.fillStyle = `rgba(255,216,74,${0.10 + (i % 4) * 0.05})`;
    g.fillRect(sx, sy, len, 2 + (i % 3));
  }
  g.restore();
}

function drawRays(g, cx, cy, t) {
  g.save();
  g.translate(cx, cy); g.rotate(t * 0.6);
  for (let i = 0; i < 18; i += 1) {
    g.rotate((Math.PI * 2) / 18);
    g.fillStyle = i % 2 ? 'rgba(212,167,44,0.35)' : 'rgba(255,243,196,0.18)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(1200, -60); g.lineTo(1200, 60); g.fill();
  }
  g.restore();
}
