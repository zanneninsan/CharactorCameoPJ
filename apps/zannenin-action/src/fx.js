// 演出（斬撃の光、火花、数字、漢字、残像、画面の揺れ・光）。斬撃の弧・打撃の閃光・金の輪は絵（fx-anime）があれば絵で、無ければプログラムで描く。
import { drawFrame, assets } from './assets.js';
import { drawPhoto } from './niku-art.js';
import { drawCarrot, drawMissile } from './vanilla/art.js';
import { DISP, POP, HIT, drawGlow, hasGlow, drawWord, wordSize } from './fonts.js';

// 絵で持っているエフェクト（assets/ui/fx-anime。黒地の絵を光として足す）。無ければ null（線で描く）。
// rad は絵の中の半径（外接矩形の半分）、cx・cy は絵の中心。slash はコマの中心が円の中心。
function fxCell(name) {
  const img = assets.img('fx-anime'); const m = assets.data('fx-anime');
  const r = img && m && m[name];
  if (!r) return null;
  const slash = name === 'slash' || name === 'slash2';
  return {
    img, x: r.x, y: r.y, w: r.w, h: r.h,
    cx: slash ? r.w / 2 : r.bx + r.bw / 2, cy: slash ? r.h / 2 : r.by + r.bh / 2,
    rad: slash ? r.bh / 2 : Math.max(r.bw, r.bh) / 2,
  };
}

const GOLD = '#ffd84a';
const MINCHO = DISP; // 見出しの書体（以前の名前のまま使っている所がある）

export function createFx() {
  const list = [];
  const fx = {
    list,
    shakeT: 0, shakeMag: 0, flashT: 0, flashDur: 0, flashColor: '#fff', flashAlpha: 0,
    punch: 0, dim: 0, dimTarget: 0,
    shake(mag, dur = 0.2) { if (mag >= this.shakeMag || this.shakeT <= 0) { this.shakeMag = mag; this.shakeT = dur; } },
    flash(color = '#fff', alpha = 0.6, dur = 0.2) { this.flashColor = color; this.flashAlpha = alpha; this.flashT = dur; this.flashDur = dur; },
    add(e) { e.t = 0; list.push(e); return e; },
    clear() { list.length = 0; this.shakeT = 0; this.flashT = 0; },

    // 火花：放射状の短い線。
    spark(x, y, color = GOLD, n = 8, speed = 420) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random() * 0.8);
        this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.18 + Math.random() * 0.18, color, size: 2 + Math.random() * 3 });
      }
    },
    // 粒（重力つき）：破片、しずく。
    debris(x, y, color, n = 8, speed = 360) {
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
        const v = speed * (0.4 + Math.random() * 0.9);
        this.add({ kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, color, size: 4 + Math.random() * 6, rot: Math.random() * 6 });
      }
    },
    // 光の粒（ゆっくり上へ）。
    mote(x, y, color = GOLD) {
      this.add({ kind: 'mote', x, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 80, life: 0.6 + Math.random() * 0.6, color, size: 2 + Math.random() * 3 });
    },
    // 斬撃の弧。dir は向き（1 / -1）。a0→a1 の角度（ラジアン、右向き基準）を振り抜く。
    slash(x, y, dir, opt = {}) {
      this.add({ kind: 'slash', x, y, dir, r: opt.r || 110, a0: opt.a0 ?? -1.1, a1: opt.a1 ?? 1.0, life: opt.life || 0.16, color: opt.color || GOLD, width: opt.width || 26, squash: opt.squash || 0.55 });
    },
    // 広がる輪。
    ring(x, y, opt = {}) {
      this.add({ kind: 'ring', x, y, r0: opt.r0 || 10, r1: opt.r1 || 140, life: opt.life || 0.3, color: opt.color || GOLD, width: opt.width || 10 });
    },
    // 当たりの閃光（十字の光）。
    hit(x, y, big = false) {
      this.add({ kind: 'hit', x, y, life: big ? 0.2 : 0.13, size: big ? 120 : 70, rot: Math.random() * Math.PI });
      this.spark(x, y, big ? '#fff3c4' : GOLD, big ? 14 : 7, big ? 620 : 420);
    },
    // 数字や短い文字が浮かんで消える。
    text(x, y, str, opt = {}) {
      this.add({ kind: 'text', x, y, str: String(str), vy: opt.vy ?? -90, life: opt.life || 0.7, color: opt.color || '#fff', size: opt.size || 26, font: opt.font || 'bold', outline: opt.outline || '#151217' });
    },
    // 大きな漢字が広がって消える（概念兵器）。
    word(x, y, name, opt = {}) {
      this.add({ kind: 'word', screen: true, x, y, name, h: opt.h || 200, life: opt.life || 1.4, grow: opt.grow, color: opt.color || GOLD });
    },
    kanji(x, y, ch, opt = {}) {
      this.add({ kind: 'kanji', x, y, ch, life: opt.life || 0.6, size: opt.size || 160, color: opt.color || GOLD, grow: opt.grow ?? 0.6, screen: !!opt.screen });
    },
    // 残像（自機のダッシュなど）。
    // 音符を散らす（字の代わりの飾り）。dir は前の向き。
    notes(x, y, n = 5, color = GOLD, dir = 1, color2 = '#ff9fd6') {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3;
        const v = 260 + Math.random() * 220;
        this.add({ kind: 'note', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45 + Math.random() * 0.2, size: 34 + Math.random() * 16, color: i % 2 ? color2 : (color || GOLD), variant: i % 3, rot: (Math.random() - 0.5) * 0.6 });
      }
    },
    // 結晶（ひし形）を散らす（字の代わりの飾り）。dir は前の向き。
    gems(x, y, n = 5, color = '#bfe4ff', dir = 1, color2 = '#ffffff') {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3;
        const v = 260 + Math.random() * 240;
        this.add({ kind: 'gem', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.42 + Math.random() * 0.2, size: 26 + Math.random() * 16, color: i % 2 ? color2 : color, rot: (Math.random() - 0.5) * 1.2, spin: (Math.random() - 0.5) * 6 });
      }
    },
    // カードを散らす（字の代わりの飾り）。dir は前の向き。
    cards(x, y, n = 5, color = '#a3203a', dir = 1, color2 = '#ffffff') {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3;
        const v = 260 + Math.random() * 240;
        this.add({ kind: 'card', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45 + Math.random() * 0.2, size: 30 + Math.random() * 14, color: i % 2 ? color2 : color, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14 });
      }
    },
    // お知らせの小窓を散らす（字の代わりの飾り）。dir は前の向き。
    windows(x, y, n = 5, color = '#8f7fe0', dir = 1) {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3;
        const v = 240 + Math.random() * 260;
        this.add({ kind: 'window', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45 + Math.random() * 0.25, size: 34 + Math.random() * 16, color, rot: (Math.random() - 0.5) * 0.7, spin: (Math.random() - 0.5) * 5, icon: i % 3 });
      }
    },
    // 本人の写真を散らす（字の代わりの飾り。大鹿ニク）。dir は前の向き。
    photos(x, y, n = 5, dir = 1) {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3, v = 240 + Math.random() * 260;
        this.add({ kind: 'photo', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.25, size: 44 + Math.random() * 18, rot: (Math.random() - 0.5) * 0.9, spin: (Math.random() - 0.5) * 6, icon: i % 4 });
      }
    },
    // 人参を散らす（バニラ。字の代わりの飾り）
    carrots(x, y, n = 5, dir = 1) {
      for (let i = 0; i < n; i += 1) {
        const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (Math.random() - 0.5) * 0.3, v = 260 + Math.random() * 240;
        this.add({ kind: 'carrot', x, y, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.45 + Math.random() * 0.2, size: 34 + Math.random() * 14, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12 });
      }
    },
    // 爆発のけむり。r は届く半径。
    boom(x, y, r = 300) {
      for (let i = 0; i < 14; i += 1) {
        const a = i / 14 * Math.PI * 2 + Math.random() * 0.3, v = r * (1.1 + Math.random() * 0.7);
        this.add({ kind: 'puff', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: 0.5 + Math.random() * 0.35, size: 46 + Math.random() * 44, rgb: ['255,180,94', '255,226,150', '110,98,130'][i % 3] });
      }
    },
    // 頭から上がる、すすの煙
    smoke(x, y) { this.add({ kind: 'puff', x, y, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 40, life: 0.8, size: 13 + Math.random() * 9, rgb: '70,64,84' }); },
    // 打ち上げ花火が開く。r は開ききったときの半径、colors は火の色（外の輪・内の輪）。
    firework(x, y, opt = {}) {
      this.add({ kind: 'firework', x, y, r: opt.r || 300, life: opt.life || 1.1, colors: opt.colors || ['#ffb7d5', GOLD], n: opt.n || 22, seed: Math.random() * 6.28 });
    },
    ghost(sheet, frame, x, y, scale, flip, color = 'rgba(255,216,74,0.55)') {
      this.add({ kind: 'ghost', sheet, frame, x, y, scale, flip, life: 0.22, color });
    },
    // 光の柱。色（rgb・core は "r,g,b"）と、十字を出すかどうか（cross）はキャラごと。既定は金の十字の柱（昇天十字）。
    pillar(x, y, opt = {}) {
      this.add({ kind: 'pillar', x, y, life: opt.life || 0.7, w: opt.w || 90, h: opt.h || 620, rgb: opt.rgb || '255,216,74', core: opt.core || '255,243,196', cross: opt.cross !== false });
    },
    // 横に走る光の帯。色（rgb）はキャラごと。既定は金（満足波）。
    beam(x, y, dir, opt = {}) {
      this.add({ kind: 'beam', x, y, dir, life: opt.life || 0.7, len: opt.len || 1400, h: opt.h || 130, rgb: opt.rgb || '255,216,74' });
    },

    update(dt) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const e = list[i];
        e.t += dt;
        if (e.vx != null) { e.x += e.vx * dt; e.y += e.vy * dt; }
        if (e.kind === 'debris') e.vy += 1500 * dt;
        if (e.kind === 'spark') { e.vx *= 0.9; e.vy *= 0.9; }
        if (e.t >= e.life) list.splice(i, 1);
      }
      if (this.shakeT > 0) { this.shakeT -= dt; if (this.shakeT <= 0) this.shakeMag = 0; }
      if (this.flashT > 0) this.flashT -= dt;
      this.punch *= Math.pow(0.0005, dt);
      this.dim += (this.dimTarget - this.dim) * Math.min(1, dt * 10);
    },
    shakeOffset() {
      if (this.shakeT <= 0) return [0, 0];
      const m = this.shakeMag * Math.min(1, this.shakeT * 8);
      return [(Math.random() * 2 - 1) * m, (Math.random() * 2 - 1) * m];
    },

    // ワールド座標の演出を描く（カメラ移動後に呼ぶ）。
    drawWorld(g) {
      for (const e of list) {
        if (e.screen) continue;
        const k = e.t / e.life;
        g.save();
        switch (e.kind) {
          case 'spark': {
            g.globalCompositeOperation = 'lighter';
            g.strokeStyle = e.color; g.lineWidth = e.size * (1 - k); g.lineCap = 'round';
            g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(e.x - e.vx * 0.04, e.y - e.vy * 0.04); g.stroke();
            break;
          }
          case 'debris': {
            g.globalAlpha = 1 - k * k;
            g.translate(e.x, e.y); g.rotate(e.rot + e.t * 8);
            g.fillStyle = e.color; g.fillRect(-e.size / 2, -e.size / 2, e.size, e.size);
            break;
          }
          case 'mote': {
            g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
            g.fillStyle = e.color; g.beginPath(); g.arc(e.x, e.y, e.size, 0, Math.PI * 2); g.fill();
            break;
          }
          case 'slash': {
            g.globalCompositeOperation = 'lighter';
            g.translate(e.x, e.y); g.scale(e.dir, e.squash);
            const sm = e.color === GOLD ? fxCell(e.width >= 30 ? 'slash2' : 'slash') : null;
            if (sm) {
              // 絵の弧（コマの中心が円の中心、右へふくらむ三日月）を、振る向きへ少し回しながら出して消す
              const sgn = e.a1 >= e.a0 ? 1 : -1;
              const pp = Math.min(1, k * 1.6);
              g.rotate((e.a0 + e.a1) / 2 + sgn * (pp - 0.6) * 0.7);
              if (sgn < 0) g.scale(1, -1);
              const sc = (e.r * 1.12) / sm.rad * (0.9 + pp * 0.15);
              g.globalAlpha = Math.min(1, k * 8) * (1 - k * k);
              g.drawImage(sm.img, sm.x, sm.y, sm.w, sm.h, -sm.w / 2 * sc, -sm.h / 2 * sc, sm.w * sc, sm.h * sc);
              break;
            }
            const p = Math.min(1, k * 1.8); // 振り抜きの進み
            const head = e.a0 + (e.a1 - e.a0) * p;
            const tail = e.a0 + (e.a1 - e.a0) * Math.max(0, p - 0.75 + k * 0.6);
            const lo = Math.min(head, tail), hi = Math.max(head, tail);
            const fade = 1 - k;
            for (let j = 0; j < 3; j += 1) {
              g.strokeStyle = j === 2 ? `rgba(255,255,255,${fade})` : e.color;
              g.globalAlpha = j === 2 ? 1 : fade * (j === 0 ? 0.35 : 0.8);
              g.lineWidth = e.width * [1.6, 1, 0.35][j] * (0.4 + fade * 0.6);
              g.lineCap = 'round';
              g.beginPath(); g.arc(0, 0, e.r, lo, hi); g.stroke();
            }
            break;
          }
          case 'ring': {
            g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
            const rm = e.color === GOLD ? fxCell('ring') : null;
            if (rm) {
              const rr = e.r0 + (e.r1 - e.r0) * (1 - (1 - k) * (1 - k));
              const sc = rr / rm.rad;
              g.translate(e.x, e.y); g.rotate(e.x * 0.37 + k * 0.8);
              g.drawImage(rm.img, rm.x, rm.y, rm.w, rm.h, -rm.cx * sc, -rm.cy * sc, rm.w * sc, rm.h * sc);
              break;
            }
            g.strokeStyle = e.color; g.lineWidth = e.width * (1 - k) + 1;
            g.beginPath(); g.arc(e.x, e.y, e.r0 + (e.r1 - e.r0) * (1 - (1 - k) * (1 - k)), 0, Math.PI * 2); g.stroke();
            break;
          }
          case 'hit': {
            g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k;
            g.translate(e.x, e.y); g.rotate(e.rot);
            const hm = fxCell('hit');
            if (hm) {
              const sc = (e.size * (0.75 + k * 0.9)) / hm.rad;
              g.drawImage(hm.img, hm.x, hm.y, hm.w, hm.h, -hm.cx * sc, -hm.cy * sc, hm.w * sc, hm.h * sc);
              break;
            }
            const s = e.size * (0.5 + k * 0.8);
            g.fillStyle = '#fff';
            for (let j = 0; j < 2; j += 1) {
              g.rotate(Math.PI / 2 * j);
              g.beginPath(); g.moveTo(-s, 0); g.lineTo(0, -s * 0.12); g.lineTo(s, 0); g.lineTo(0, s * 0.12); g.fill();
            }
            g.fillStyle = GOLD; g.beginPath(); g.arc(0, 0, s * 0.28 * (1 - k), 0, Math.PI * 2); g.fill();
            break;
          }
          case 'text': {
            g.globalAlpha = Math.min(1, (1 - k) * 2.5);
            const pop = 1 + Math.max(0, 0.25 - e.t) * 2;
            // 数字は前のめりの数字の書体、言葉は描き文字の書体
            const isNum = /^[-+×\d]/.test(e.str);
            g.font = `400 ${Math.round(e.size * pop * (isNum ? 1.25 : 1.1))}px ${isNum ? HIT : POP}`; g.textAlign = 'center'; g.lineJoin = 'round';
            g.lineWidth = Math.max(5, e.size * 0.22); g.strokeStyle = e.outline; g.strokeText(e.str, e.x, e.y);
            g.fillStyle = e.color; g.fillText(e.str, e.x, e.y);
            break;
          }
          case 'kanji': drawKanji(g, e, k); break;
          case 'note': drawNote(g, e.x, e.y, e.size * (1 + k * 0.25), e.color, e.variant, e.rot, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9); break;
          case 'gem': drawGem(g, e.x, e.y, e.size * (1 + k * 0.2), e.color, e.rot + (e.spin || 0) * e.t, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9); break;
          case 'card': drawCard(g, e.x, e.y, e.size * (1 + k * 0.2), e.color, e.rot + (e.spin || 0) * e.t, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9); break;
          case 'photo': drawPhoto(g, e.x, e.y, e.size * (1 + k * 0.2), e.rot + (e.spin || 0) * e.t, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9, e.icon); break;
          case 'carrot': drawCarrot(g, e.x, e.y, e.size * (1 + k * 0.2), e.rot + e.spin * e.t, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9); break;
          case 'missile': drawMissile(g, e.x, e.y, e.size, Math.atan2(e.vy, e.vx), e.color, e.t, Math.min(1, (1 - k) * 5)); break;
          case 'window': drawWindow(g, e.x, e.y, e.size * (1 + k * 0.2), e.color, e.rot + (e.spin || 0) * e.t, k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9, e.icon); break;
          case 'puff': {
            const r = e.size * (0.6 + k * 0.9), a = 0.75 * (1 - k);
            const gr = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, r);
            gr.addColorStop(0, `rgba(${e.rgb},${a})`); gr.addColorStop(0.6, `rgba(${e.rgb},${a * 0.6})`); gr.addColorStop(1, `rgba(${e.rgb},0)`);
            g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, r, 0, Math.PI * 2); g.fill();
            break;
          }
          case 'firework': drawFirework(g, e, k); break;
          case 'ghost': {
            g.globalCompositeOperation = 'lighter';
            drawFrame(g, e.sheet, e.frame, e.x, e.y, e.scale, e.flip, (1 - k) * 0.45);
            break;
          }
          case 'pillar': {
            g.globalCompositeOperation = 'lighter';
            const a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
            const w = e.w * (0.6 + 0.4 * a);
            const grad = g.createLinearGradient(e.x - w, 0, e.x + w, 0);
            grad.addColorStop(0, `rgba(${e.rgb},0)`); grad.addColorStop(0.5, `rgba(${e.core},${a})`); grad.addColorStop(1, `rgba(${e.rgb},0)`);
            g.fillStyle = grad; g.fillRect(e.x - w, e.y - e.h, w * 2, e.h);
            if (e.cross) {
              // 十字
              g.globalAlpha = a; g.fillStyle = '#fff3c4';
              const cy = e.y - 150 - k * 160;
              g.fillRect(e.x - 9, cy - 80, 18, 190); g.fillRect(e.x - 46, cy - 22, 92, 18);
            } else {
              // 十字を持たないキャラは、足もとに光の輪（スポットライトの当たる床）
              g.globalAlpha = a * 0.8; g.strokeStyle = `rgba(${e.core},1)`; g.lineWidth = 5;
              g.beginPath(); g.ellipse(e.x, e.y - 44, w * (1.1 + k * 0.5), 14 + k * 6, 0, 0, Math.PI * 2); g.stroke();
            }
            break;
          }
          case 'beam': {
            g.globalCompositeOperation = 'lighter';
            const a = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9;
            const hh = e.h * (0.5 + a * 0.5) * (1 + Math.sin(e.t * 60) * 0.06);
            const x0 = e.dir > 0 ? e.x : e.x - e.len;
            const grad = g.createLinearGradient(0, e.y - hh / 2, 0, e.y + hh / 2);
            grad.addColorStop(0, `rgba(${e.rgb},0)`); grad.addColorStop(0.3, `rgba(${e.rgb},${a * 0.8})`);
            grad.addColorStop(0.5, `rgba(255,255,255,${a})`); grad.addColorStop(0.7, `rgba(${e.rgb},${a * 0.8})`); grad.addColorStop(1, `rgba(${e.rgb},0)`);
            g.fillStyle = grad; g.fillRect(x0, e.y - hh / 2, e.len, hh);
            g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(e.x, e.y, hh * 0.3, 0, Math.PI * 2); g.fill();
            break;
          }
          default: break;
        }
        g.restore();
      }
    },
    // 画面座標の演出（HUD の上）。
    drawScreen(g, W, H) {
      for (const e of list) {
        if (!e.screen) continue;
        g.save();
        if (e.kind === 'kanji') drawKanji(g, e, e.t / e.life);
        if (e.kind === 'word') {
          // 画像で持っている筆文字を、どんと出して少しずつ広げ、最後に消す
          const k = e.t / e.life;
          const pop = k < 0.1 ? 1.5 - (k / 0.1) * 0.5 : 1 + (k - 0.1) * (e.grow ?? 0.12);
          const a = k < 0.06 ? k / 0.06 : k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1;
          const sz = wordSize(e.name, e.h * pop);
          if (sz) drawWord(g, e.name, e.x - sz.w / 2, e.y + sz.h / 2, sz.h, 'left', a);
          else {
            // 絵で持っていない言葉は、掛け声の書体で描く。長い言葉は画面の幅に収まる大きさまで縮める。
            g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
            let px = e.h * 0.62 * pop;
            g.font = `400 ${Math.round(px)}px ${POP}`;
            const tw = g.measureText(e.name).width;
            if (tw > W * 0.9) { px *= (W * 0.9) / tw; g.font = `400 ${Math.round(px)}px ${POP}`; }
            g.lineWidth = px * 0.16; g.strokeStyle = '#151217'; g.strokeText(e.name, e.x, e.y);
            g.shadowColor = e.color; g.shadowBlur = 26; g.fillStyle = e.color; g.fillText(e.name, e.x, e.y);
            g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(e.name, e.x, e.y - px * 0.03);
          }
        }
        g.restore();
      }
      if (this.flashT > 0) {
        g.save();
        g.globalAlpha = this.flashAlpha * Math.max(0, this.flashT / this.flashDur);
        g.fillStyle = this.flashColor; g.fillRect(0, 0, W, H);
        g.restore();
      }
    },
  };
  return fx;
}

function drawKanji(g, e, k) {
  g.globalCompositeOperation = 'lighter';
  const a = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
  const s = e.size * (1 + k * e.grow);
  if (hasGlow(e.ch)) { drawGlow(g, e.ch, e.x, e.y, s, Math.max(0, a)); return; }
  g.globalAlpha = Math.max(0, a);
  g.font = `900 ${Math.round(s)}px ${MINCHO}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = e.color; g.shadowBlur = 30;
  g.fillStyle = e.color; g.fillText(e.ch, e.x, e.y);
  g.shadowBlur = 0; g.globalAlpha = Math.max(0, a) * 0.9;
  g.fillStyle = '#fff'; g.font = `900 ${Math.round(s * 0.985)}px ${MINCHO}`; g.fillText(e.ch, e.x, e.y);
}

// 音符（絵を持たず、図形で描く）。(x, y) は音符の中心、size は全体の高さ。
// variant: 0 八分音符（旗つき） / 1 連桁でつないだ2つ / 2 四分音符
function notePath(g, variant, u) {
  const head = (cx, cy) => { g.moveTo(cx + 2.4 * u, cy); g.ellipse(cx, cy, 2.4 * u, 1.75 * u, -0.38, 0, Math.PI * 2); };
  const stem = (x, y0, y1) => { g.rect(x, y0, 0.95 * u, y1 - y0); };
  g.beginPath();
  if (variant === 1) {
    head(-3.3 * u, 3.6 * u); head(2.4 * u, 2.7 * u);
    stem(-1.75 * u, -4.2 * u, 3.4 * u); stem(3.95 * u, -5.1 * u, 2.5 * u);
    g.moveTo(-1.75 * u, -4.2 * u); g.lineTo(4.9 * u, -5.25 * u); g.lineTo(4.9 * u, -3.55 * u); g.lineTo(-1.75 * u, -2.5 * u); g.closePath();
    return;
  }
  head(-1.4 * u, 3.5 * u);
  stem(0.15 * u, -4.6 * u, 3.3 * u);
  if (variant === 0) {
    g.moveTo(1.1 * u, -4.6 * u); g.quadraticCurveTo(4.9 * u, -3.5 * u, 3.7 * u, -0.3 * u);
    g.quadraticCurveTo(3.5 * u, -2.3 * u, 1.1 * u, -2.6 * u); g.closePath();
  }
}
export function drawNote(g, x, y, size, color, variant = 0, rot = 0, alpha = 1) {
  const u = size / 10;
  g.save();
  g.translate(x, y); g.rotate(rot); g.globalAlpha *= Math.max(0, Math.min(1, alpha));
  g.lineJoin = 'round';
  notePath(g, variant, u);
  g.lineWidth = u * 1.5; g.strokeStyle = '#151217'; g.stroke();
  g.shadowColor = color; g.shadowBlur = size * 0.35;
  g.fillStyle = color; g.fill();
  g.shadowBlur = 0;
  // 上半分に白い照り
  g.globalAlpha *= 0.55; g.fillStyle = '#fff';
  g.save(); g.clip(); g.fillRect(-6 * u, -6 * u, 12 * u, 6.5 * u); g.restore();
  g.restore();
}

// ひし形の結晶（魔法少女の弾・飾り）。size は縦の長さ。
export function drawGem(g, x, y, size, color, rot = 0, alpha = 1) {
  const h = size / 2, w = size * 0.3;
  g.save();
  g.translate(x, y); g.rotate(rot); g.globalAlpha *= Math.max(0, Math.min(1, alpha));
  g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -h * 0.2); g.lineTo(0, h); g.lineTo(-w, -h * 0.2); g.closePath();
  g.lineWidth = Math.max(2, size * 0.09); g.strokeStyle = '#1a2233'; g.stroke();
  g.shadowColor = color; g.shadowBlur = size * 0.4;
  g.fillStyle = color; g.fill();
  g.shadowBlur = 0;
  // 面取り：左の上の面を白く、右の下の面を少し暗く
  g.globalAlpha *= 0.75; g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(0, -h); g.lineTo(0, -h * 0.2); g.lineTo(-w, -h * 0.2); g.closePath(); g.fill();
  g.fillStyle = 'rgba(60,90,140,0.35)';
  g.beginPath(); g.moveTo(0, -h * 0.2); g.lineTo(w, -h * 0.2); g.lineTo(0, h); g.closePath(); g.fill();
  g.restore();
}

// カード（夜桜はなびの弾・飾り）。size は縦の長さ。color は地の色（裏はえんじ、表は白）。金の細い縁。
export function drawCard(g, x, y, size, color, rot = 0, alpha = 1) {
  const h = size, w = size * 0.7, r = size * 0.12;
  g.save();
  g.translate(x, y); g.rotate(rot); g.globalAlpha *= Math.max(0, Math.min(1, alpha));
  g.lineJoin = 'round';
  const box = (ww, hh, rr) => {
    g.beginPath();
    g.moveTo(-ww / 2 + rr, -hh / 2); g.lineTo(ww / 2 - rr, -hh / 2); g.quadraticCurveTo(ww / 2, -hh / 2, ww / 2, -hh / 2 + rr);
    g.lineTo(ww / 2, hh / 2 - rr); g.quadraticCurveTo(ww / 2, hh / 2, ww / 2 - rr, hh / 2);
    g.lineTo(-ww / 2 + rr, hh / 2); g.quadraticCurveTo(-ww / 2, hh / 2, -ww / 2, hh / 2 - rr);
    g.lineTo(-ww / 2, -hh / 2 + rr); g.quadraticCurveTo(-ww / 2, -hh / 2, -ww / 2 + rr, -hh / 2); g.closePath();
  };
  box(w, h, r);
  g.lineWidth = Math.max(2, size * 0.1); g.strokeStyle = '#2a1016'; g.stroke();
  g.shadowColor = color; g.shadowBlur = size * 0.35;
  g.fillStyle = color; g.fill();
  g.shadowBlur = 0;
  // 金の縁と、まん中のひし形
  box(w * 0.74, h * 0.8, r * 0.6);
  g.lineWidth = Math.max(1, size * 0.045); g.strokeStyle = '#e8c35a'; g.stroke();
  g.fillStyle = '#e8c35a';
  g.beginPath(); g.moveTo(0, -h * 0.16); g.lineTo(w * 0.16, 0); g.lineTo(0, h * 0.16); g.lineTo(-w * 0.16, 0); g.closePath(); g.fill();
  // 左上に白い照り
  g.globalAlpha *= 0.35; g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(-w / 2, -h / 2 + r); g.lineTo(-w / 2 + r, -h / 2); g.lineTo(w * 0.2, -h / 2); g.lineTo(-w / 2, h * 0.1); g.closePath(); g.fill();
  g.restore();
}

// お知らせの小窓（パソコンの画面に出る、あの板）。size は横幅。icon：0 びっくり、1 ばつ、2 砂時計の点々。字は使わない。
export function drawWindow(g, x, y, size, color, rot = 0, alpha = 1, icon = 0) {
  const w = size, h = size * 0.7, bar = h * 0.24;
  g.save();
  g.translate(x, y); g.rotate(rot); g.globalAlpha *= Math.max(0, Math.min(1, alpha));
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = Math.max(2.5, size * 0.09); g.strokeStyle = '#241a3a'; g.strokeRect(-w / 2, -h / 2, w, h);
  g.shadowColor = color; g.shadowBlur = size * 0.3;
  g.fillStyle = '#ffffff'; g.fillRect(-w / 2, -h / 2, w, h);
  g.shadowBlur = 0;
  g.fillStyle = color; g.fillRect(-w / 2, -h / 2, w, bar);
  // 右上の閉じるボタン
  g.fillStyle = '#ff7f9f'; g.fillRect(w / 2 - bar * 1.15, -h / 2 + bar * 0.15, bar * 0.95, bar * 0.7);
  const cx = -w * 0.26, cy = bar * 0.35, r = h * 0.19;
  if (icon === 1) {
    g.fillStyle = '#f0526e'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.4, r * 0.34); g.beginPath(); g.moveTo(cx - r * 0.42, cy - r * 0.42); g.lineTo(cx + r * 0.42, cy + r * 0.42); g.moveTo(cx + r * 0.42, cy - r * 0.42); g.lineTo(cx - r * 0.42, cy + r * 0.42); g.stroke();
  } else if (icon === 2) {
    g.fillStyle = color; for (let i = 0; i < 3; i += 1) { g.beginPath(); g.arc(cx + (i - 1) * r * 0.85, cy, r * 0.28, 0, Math.PI * 2); g.fill(); }
  } else {
    g.fillStyle = '#ffc93c'; g.beginPath(); g.moveTo(cx, cy - r * 1.1); g.lineTo(cx + r * 1.15, cy + r * 0.9); g.lineTo(cx - r * 1.15, cy + r * 0.9); g.closePath(); g.fill();
    g.fillStyle = '#241a3a'; g.fillRect(cx - r * 0.13, cy - r * 0.45, r * 0.26, r * 0.7); g.fillRect(cx - r * 0.13, cy + r * 0.45, r * 0.26, r * 0.24);
  }
  // 本文の線と、ボタン
  g.fillStyle = '#b9b3cc'; g.fillRect(-w * 0.06, -h * 0.13, w * 0.46, h * 0.08); g.fillRect(-w * 0.06, h * 0.03, w * 0.32, h * 0.08);
  g.fillStyle = color; g.fillRect(w * 0.12, h * 0.24, w * 0.28, h * 0.16);
  g.restore();
}

// 打ち上げ花火（開いて、先が垂れて、消える）。k は 0→1。
function drawFirework(g, e, k) {
  const open = 1 - (1 - Math.min(1, k * 2.2)) ** 3;      // 開く速さ（はじめが速い）
  const fade = k < 0.35 ? 1 : Math.max(0, 1 - (k - 0.35) / 0.65);
  const droop = k * k * e.r * 0.35;                     // 火の先が、重さで垂れる
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let ring = 0; ring < 2; ring += 1) {
    const n = ring ? Math.round(e.n * 0.6) : e.n;
    const R = e.r * (ring ? 0.56 : 1) * open;
    g.strokeStyle = e.colors[ring % e.colors.length];
    for (let i = 0; i < n; i += 1) {
      const a = e.seed + (i / n) * Math.PI * 2 + ring * 0.2;
      const cx = Math.cos(a), sy = Math.sin(a);
      const x1 = e.x + cx * R, y1 = e.y + sy * R + droop * (0.4 + 0.6 * Math.abs(cx));
      const x0 = e.x + cx * R * (0.45 + 0.4 * k), y0 = e.y + sy * R * (0.45 + 0.4 * k) + droop * 0.5 * (0.45 + 0.4 * k);
      g.globalAlpha = fade * 0.85; g.lineWidth = (ring ? 3 : 4) * (1 - k * 0.5);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      // 先の光の玉（ちらつく）
      g.globalAlpha = fade * (0.6 + 0.4 * Math.sin(e.t * 40 + i * 1.7));
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x1, y1, (ring ? 3 : 4.5) * (1 - k * 0.4), 0, Math.PI * 2); g.fill();
    }
  }
  // 開いた瞬間の、まん中の光
  if (k < 0.25) {
    const a = 1 - k / 0.25;
    const gr = g.createRadialGradient(e.x, e.y, 4, e.x, e.y, e.r * 0.5);
    gr.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); gr.addColorStop(1, 'rgba(255,220,235,0)');
    g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, e.r * 0.5, 0, Math.PI * 2); g.fill();
  }
}

export { GOLD, MINCHO };
