// 遊ぶ画面の、体力・ゲージ・点数などの表示（HUD）と、画面をおおう演出（まっくら・ピンチのふち・ゲームオーバー）。
import { W, H, THEMES } from '../level.js';
import { assets, drawFrame } from '../assets.js';
import { GAUGE_MAX } from '../player.js';
import { save, LV_MAX } from '../save.js';
import { drawSealPip } from '../seals.js';
import { DISP, POP, BODY, NUM, HIT, tracking, outlined, drawWord, wordSize } from '../fonts.js';
import { drawSurvivalHud } from '../survival-show.js';
import { Z, ITEM_FRAME, TURN_AT, TURN_LEN } from './const.js';

// まっくら：画面を暗くして、提灯・光の玉・自機のまわりだけ、丸く抜く。
let darkCv = null;
export function drawDark(g, w) {
  const d = w.dark;
  if (!d) return;
  const a = Math.max(0, Math.min(1, d.t / 0.5, (d.dur - d.t) / 0.6));
  if (a <= 0) return;
  if (!darkCv) { darkCv = document.createElement('canvas'); darkCv.width = W; darkCv.height = H; }
  const c = darkCv.getContext('2d');
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
  c.fillStyle = 'rgba(3,5,16,0.95)'; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'destination-out';
  const hole = (wx, wy, r) => {
    const x = (wx - w.camX) * Z, y = (wy - w.camY) * Z;
    const gr = c.createRadialGradient(x, y, r * 0.25, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  const p = w.player;
  hole(p.x, p.y - p.h * 0.5, 230);
  for (const e of w.enemies) if (e.lamp && !e.dead) hole(e.lamp.x, e.lamp.y, 330);
  for (const s of w.eshots) if (s.kind === 'orb') hole(s.x, s.y, 90);
  g.save(); g.globalAlpha = a; g.drawImage(darkCv, 0, 0); g.restore();
}

// ---- 体力とゲージを、自機のまわりで知らせる（2026-12-23。左上の表示を見なくても分かるように） ----
// 体力が残り少ないか（3割未満）。おけいこ（やられない）と、クリアの演出中は数えない。
export const isPinch = (w) => { const p = w.player; return !p.dead && !w.cleared && !w.tut && p.hp / p.maxHp < 0.3; };
// 鼓動の強さ（0〜1）。ドッ、ドッ の2回。
const beatPulse = (w) => { const a = w.beatAge; return Math.max(Math.exp(-a * 8), a >= 0.17 ? 0.7 * Math.exp(-(a - 0.17) * 8) : 0); };
// 画面のふちの赤い脈
export function drawPinchEdge(g, w) {
  if (w.pinchK < 0.02) return;
  const a = w.pinchK * (0.2 + 0.34 * beatPulse(w));
  const gr = g.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  gr.addColorStop(0, 'rgba(190,16,28,0)'); gr.addColorStop(0.7, `rgba(190,16,28,${a * 0.55})`); gr.addColorStop(1, `rgba(150,6,18,${a})`);
  g.save(); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
}
// 自機の後ろ：ピンチの赤い光、ゲージ満タンの金の光
export function drawPlayerUnder(g, w) {
  const p = w.player;
  if (p.dead) return;
  const cx = p.x, cy = p.y - 96 * p.k, r = 150 * p.k;
  const glow = (rgb, a) => {
    const gr = g.createRadialGradient(cx, cy, 8, cx, cy, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  };
  g.save();
  if (p.gauge >= GAUGE_MAX) { g.globalCompositeOperation = 'lighter'; glow('255,216,74', 0.5 + Math.sin(w.time * 6) * 0.14); g.globalCompositeOperation = 'source-over'; }
  if (w.pinchK > 0.02) glow('255,40,48', w.pinchK * (0.16 + 0.34 * beatPulse(w)));
  g.restore();
}
// 自機の頭の上：たまったゲージの本数（ひし形）と、体力の棒（傷を受けた直後と、残り少ない間）
export function drawPlayerOver(g, w) {
  const p = w.player;
  if (p.dead || w.cleared) return;
  const top = p.y - p.char.standH - 14;
  g.save();
  const n = Math.floor(p.gauge / 100);
  if (n > 0) {
    const full = p.gauge >= GAUGE_MAX, bl = full && Math.floor(w.time * 5) % 2 === 0;
    for (let i = 0; i < n; i += 1) {
      const x = p.x + (i - (n - 1) / 2) * 17, r = full ? 7 : 6;
      g.beginPath(); g.moveTo(x, top - r); g.lineTo(x + r * 0.8, top); g.lineTo(x, top + r); g.lineTo(x - r * 0.8, top); g.closePath();
      g.fillStyle = full ? (bl ? '#fff3c4' : '#ffd84a') : '#6fb7ff'; g.fill();
      g.strokeStyle = '#151217'; g.lineWidth = 2; g.stroke();
    }
  }
  const pinch = isPinch(w);
  if (pinch || p.hurtT > 0) {
    const bw = 78, bx = p.x - bw / 2, by = top - 24, hk = Math.max(0, p.hp / p.maxHp);
    g.globalAlpha = pinch ? 1 : Math.min(1, p.hurtT / 0.4);
    g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(bx - 2, by - 2, bw + 4, 11);
    g.fillStyle = hk > 0.3 ? '#ffd84a' : (beatPulse(w) > 0.35 ? '#ffb0a8' : '#ff4a4a'); g.fillRect(bx, by, bw * hk, 7);
    if (pinch) { g.strokeStyle = `rgba(255,80,80,${0.5 + 0.5 * beatPulse(w)})`; g.lineWidth = 2; g.strokeRect(bx - 3, by - 3, bw + 6, 13); }
    g.globalAlpha = 1;
  }
  g.restore();
}

// ゲームオーバーの演出：画面が青黒く沈み、自機へ向かって丸く閉じていく。
export function drawOver(g, w) {
  const p = w.player, t = w.over.t;
  const ease = (k) => 1 - (1 - k) ** 3;
  g.save();
  g.fillStyle = `rgba(10,12,28,${0.5 * Math.min(1, t / 0.5)})`; g.fillRect(0, 0, W, H);
  // 丸の半径：画面いっぱい → 自機のまわり（少し止める） → 閉じる
  const hold = 120, full = Math.hypot(W, H);
  const r = t < 0.4 ? full : (t < 1.8 ? full + (hold - full) * ease((t - 0.4) / 1.4) : (t < 2.3 ? hold : hold * Math.max(0, 1 - ease((t - 2.3) / 0.45))));
  const cx = Math.max(0, Math.min(W, (p.x - w.camX) * Z)), cy = Math.max(0, Math.min(H, (p.y - p.h * 0.5 - w.camY) * Z));
  g.fillStyle = '#05060c';
  g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2, true); g.fill('evenodd');
  g.restore();
}

// 体力の棒の長さ。チュートリアルでは、右に手引きの札を出すので、決めておく
const hpWide = (w) => (w.tut ? 300 : 300 + Math.min(200, (w.player.maxHp - 100) * 1.2));
const LIVES = { x: 336, y: 100 };                     // 残機の字と顔の置き場所
const timeY = (p) => (p.ammo > 0 ? 110 : 78);         // 右上の時間の字の下端。たらこ弾を持っている間は、1段下がる
const BUFF = { x: 116, w: 164, h: 24, step: 172 }, buffY = (w) => (w.tut ? 134 : 118); // しばらく続く効果の、名前と残り時間の札
// 左上（体力・ゲージ・残機）と右上（金貨・時間・金の印）の表示の四角（画面の座標）。立て札の吹き出しが、これをよける（draw-props.js）
// ゲージの段の右端は、残機5つ・「奥義 発動可」まで入る所で決めておく（減ったり出たりするたびに、吹き出しが動かないように）
export function hudBoxes(w) {
  const list = [{ x: 16, y: 16, w: 96 + hpWide(w) + 12, h: 47 }, { x: 16, y: 63, w: LIVES.x + 176 - 16, h: LIVES.y + 15 - 63 }];
  const n = w.player.sp?.list().length || 0;
  if (n) list.push({ x: BUFF.x, y: buffY(w), w: BUFF.step * (n - 1) + BUFF.w, h: BUFF.h });
  if (!w.tut) list.push({ x: 1084, y: 16, w: W - 1084, h: timeY(w.player) + (w.seals.length ? 33 : 6) - 16 });
  return list;
}

export function drawHud(g, w) {
  const p = w.player;
  g.save();
  // 顔
  const look = w.entry?.look || p.char; // 変身の前は、通常の姿の顔
  const faces = assets.img(`${look.key}hud-face`);
  const face = faces ? null : assets.img(`${look.key}cutin-special`);
  g.fillStyle = '#151217'; g.beginPath(); g.arc(62, 62, 46, 0, Math.PI * 2); g.fill();
  if (faces) {
    // 顔アイコン（4つの表情：ふだん／攻めている／痛い／あぶない）
    const cs = faces.width / 2;
    const fi = (p.dead || p.hp / p.maxHp < 0.3) ? 3 : p.state === 'hurt' ? 2 : (p.state === 'attack' || p.state === 'special' || w.combo >= 5) ? 1 : 0;
    g.save(); g.beginPath(); g.arc(62, 62, 42, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#3a2f4a'; g.fillRect(20, 20, 84, 84);
    g.drawImage(faces, (fi % 2) * cs + cs * 0.17, Math.floor(fi / 2) * cs + cs * 0.1, cs * 0.66, cs * 0.66, 20, 20, 84, 84);
    g.restore();
  }
  if (face) {
    g.save(); g.beginPath(); g.arc(62, 62, 42, 0, Math.PI * 2); g.clip();
    const s = 84 / (face.height * 0.62);
    g.drawImage(face, face.width * 0.5 - (42 / s), face.height * 0.2, 84 / s, 84 / s, 20, 20, 84, 84);
    g.restore();
  }
  g.strokeStyle = '#d4a72c'; g.lineWidth = 4; g.beginPath(); g.arc(62, 62, 44, 0, Math.PI * 2); g.stroke();
  // 体力
  const hw = hpWide(w);
  g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(112, 30, hw + 8, 30);
  g.fillStyle = '#3a1418'; g.fillRect(116, 34, hw, 22);
  const hk = Math.max(0, p.hp / p.maxHp);
  const hg = g.createLinearGradient(0, 34, 0, 56); hg.addColorStop(0, hk > 0.3 ? '#ffe9a0' : '#ff8a8a'); hg.addColorStop(1, hk > 0.3 ? '#d4a72c' : '#c0282d');
  g.fillStyle = hg; g.fillRect(116, 34, hw * hk, 22);
  g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(112, 30, hw + 8, 30);
  // 残り少ない間は、枠が鼓動に合わせて赤く光る
  if (w.pinchK > 0.02) { g.strokeStyle = `rgba(255,70,70,${w.pinchK * (0.35 + 0.65 * beatPulse(w))})`; g.lineWidth = 4; g.strokeRect(110, 28, hw + 12, 34); }
  g.font = `900 15px ${NUM}`; g.textAlign = 'right'; outlined(g, `${Math.ceil(p.hp)} / ${p.maxHp}`, 112 + hw, 51, '#fff', 3);
  // ゲージ（3本）
  for (let i = 0; i < 3; i += 1) {
    const x = 116 + i * 84, k = Math.max(0, Math.min(1, (p.gauge - i * 100) / 100));
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(x - 2, 64, 80, 16);
    g.fillStyle = k >= 1 ? (Math.floor(w.time * 6) % 2 ? '#bfe9ff' : '#6fb7ff') : '#3d6fa8'; g.fillRect(x, 66, 76 * k, 12);
    g.strokeStyle = k >= 1 ? '#fff' : '#5a6a80'; g.lineWidth = 1.5; g.strokeRect(x - 2, 64, 80, 16);
  }
  // （チュートリアルでは、右に手引きの札があるので、ゲージの下に出す）
  if (p.gauge >= GAUGE_MAX) { g.font = `400 20px ${POP}`; g.textAlign = 'left'; outlined(g, '奥義 発動可', w.tut ? 128 : 374, w.tut ? 124 : 80, Math.floor(w.time * 4) % 2 ? '#ffd84a' : '#fff', 4); }
  // レベル
  g.fillStyle = '#151217'; g.beginPath(); g.arc(98, 98, 17, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffd84a'; g.font = `900 ${save.data.lv >= 10 ? 14 : 17}px ${NUM}`; g.textAlign = 'center'; g.fillText(save.data.lv, 98, 104);
  g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(118, 86, 200, 7);
  g.fillStyle = '#9dffb0'; g.fillRect(118, 86, 200 * (save.data.lv >= LV_MAX ? 1 : Math.min(1, save.data.exp / save.expNext())), 7); // 上限まで育ったら、いっぱいのまま
  // しばらく続く効果（必殺技のあとに付く。specials.js）の名前と残り時間。残りが少なくなると点滅する。
  if (p.sp) {
    const bl = p.sp.list();
    const by = buffY(w), bw = BUFF.w;
    bl.forEach((b, i) => {
      const bx = BUFF.x + i * BUFF.step, k = Math.max(0, Math.min(1, b.t / b.max));
      if (!b.count && b.t < 3 && Math.floor(b.t * 6) % 2) g.globalAlpha = 0.55;
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(bx, by, bw, BUFF.h);
      g.fillStyle = b.color; g.globalAlpha *= 0.42; g.fillRect(bx + 2, by + 2, (bw - 4) * k, 20); g.globalAlpha /= 0.42;
      g.strokeStyle = b.color; g.lineWidth = 1.5; g.strokeRect(bx, by, bw, BUFF.h);
      g.textAlign = 'left'; g.font = `800 13px ${BODY}`; outlined(g, b.name, bx + 7, by + 17, '#fff', 3);
      g.textAlign = 'right'; g.font = `900 14px ${NUM}`; outlined(g, b.count || String(Math.ceil(b.t)), bx + bw - 6, by + 18, '#fff', 3);
      g.globalAlpha = 1;
    });
  }
  // 残機（やられても、中間地点からやり直せる回数）。小さな顔を並べる。減った直後は、減ったぶんを点滅させる。
  if (Number.isFinite(w.lives)) {
    const n = w.lives, lost = w.lifeFlash > 0 ? 1 : 0;
    const { x: x0, y: y0 } = LIVES;
    g.textAlign = 'left'; g.font = `800 15px ${DISP}`; outlined(g, '残機', x0, y0 + 5, n > 0 ? '#fff3c4' : '#ff9c8a', 4);
    const face = (x, alpha) => {
      g.save(); g.globalAlpha = alpha;
      g.fillStyle = '#151217'; g.beginPath(); g.arc(x, y0, 12, 0, Math.PI * 2); g.fill();
      if (faces) { const cs = faces.width / 2; g.save(); g.beginPath(); g.arc(x, y0, 10, 0, Math.PI * 2); g.clip(); g.fillStyle = '#3a2f4a'; g.fillRect(x - 10, y0 - 10, 20, 20); g.drawImage(faces, cs * 0.17, cs * 0.1, cs * 0.66, cs * 0.66, x - 10, y0 - 10, 20, 20); g.restore(); }
      else { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y0, 6, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.beginPath(); g.arc(x, y0, 11, 0, Math.PI * 2); g.stroke();
      g.restore();
    };
    if (n > 5) { face(x0 + 52, 1); g.font = `900 18px ${NUM}`; outlined(g, `×${n}`, x0 + 68, y0 + 7, '#fff', 4); }
    else {
      for (let i = 0; i < n; i += 1) face(x0 + 52 + i * 28, 1);
      if (lost && Math.floor(w.lifeFlash * 10) % 2) face(x0 + 52 + n * 28, 0.6);
      if (n <= 0 && !lost) { g.font = `900 16px ${NUM}`; outlined(g, '×0', x0 + 44, y0 + 6, '#ff9c8a', 4); }
    }
  }
  w.gim?.drawHud(g, outlined); // からくり：色の入・切と、持っている鍵（顔の下）
  // 右上：金貨、たらこ、時間
  // 数字は碑文の書体、品目は絵で示す
  const its = assets.sheet('items');
  const stat = (y, frame, label, color, px) => {
    g.textAlign = 'right'; g.font = `900 ${px}px ${NUM}`; outlined(g, label, W - 24, y, color, 5);
    const tw = g.measureText(label).width;
    if (its && frame != null) drawFrame(g, 'items', frame, W - 24 - tw - px * 0.7, y + 4, (px * 1.05) / its.bbox[frame].h);
  };
  // （チュートリアルでは出さない。そこに手引きの札が出る）
  if (!w.tut) stat(48, ITEM_FRAME.coin, String(save.data.coins), '#ffd84a', 30);
  if (!w.tut && p.ammo > 0) stat(82, ITEM_FRAME.tarako, `×${p.ammo}`, '#ff8fb0', 24);
  const tt = Math.floor(w.time); if (!w.tut) stat(timeY(p), null, `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`, '#fff3c4', 19);
  // 金の印（この話で持っている数）
  w.seals.forEach((s, i) => drawSealPip(g, W - 34 - (w.seals.length - 1 - i) * 26, timeY(p) + 22, 9, s.got));
  // レベルが上がった知らせ
  if (w.lvToast > 0) {
    const k = Math.min(1, w.lvToast / 0.3), pop = 1 + Math.max(0, w.lvToast - 2.0) * 3;
    g.globalAlpha = k; g.textAlign = 'left'; g.font = `400 ${Math.round(34 * pop)}px ${POP}`;
    outlined(g, `レベル ${save.data.lv}！`, 128, 138, '#ffd84a', 7);
    g.globalAlpha = 1;
  }
  // コンボ
  if (w.combo >= 2 && !w.dopa?.combo(g)) {
    const k = Math.min(1, w.comboT / 0.4);
    g.globalAlpha = k; g.textAlign = 'right';
    const pop = 1 + Math.max(0, w.comboT - 2.25) * 2.5;
    g.font = `400 ${Math.round(88 * pop)}px ${HIT}`; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#151217'; g.strokeText(String(w.combo), W - 120, 190);
    const cg = g.createLinearGradient(0, 130, 0, 190); cg.addColorStop(0, '#fff3c4'); cg.addColorStop(1, '#d4a72c');
    g.fillStyle = cg; g.fillText(String(w.combo), W - 120, 190);
    g.font = `400 30px ${POP}`; g.lineWidth = 6; g.strokeText('連撃', W - 44, 188); g.fillStyle = '#fff3c4'; g.fillText('連撃', W - 44, 188);
    g.fillStyle = 'rgba(21,18,23,0.7)'; g.fillRect(W - 220, 200, 196, 6); g.fillStyle = '#ffd84a'; g.fillRect(W - 220, 200, 196 * Math.min(1, w.comboT / 2.4), 6);
    g.globalAlpha = 1;
  }
  // ボスの体力
  if (w.boss && w.boss.awake && !w.boss.dead) {
    const bw = 760, x = (W - bw) / 2, y = H - 58;
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(x - 4, y - 4, bw + 8, 26);
    // ライバル：覚醒すると色が変わる。覚醒の境（半分）と、奥義の境（4分の1）に目印。
    const rv = w.boss.rv;
    const ratio = w.boss.hp / w.boss.maxHp;
    // rv.bar・rv.tag・rv.marksAt：その相手だけの色・段階の字・目印（段階が3つある うーぱ。boss-upa.js）
    g.fillStyle = (rv && rv.bar) || (rv && rv.phase === 2 ? '#ff9fd6' : (w.boss.def.color || '#7a3bd0')); g.fillRect(x, y, bw * (w.live ? w.live.ratio(ratio) : Math.max(0, ratio)), 18);
    if (rv && !w.live) { g.fillStyle = 'rgba(21,18,23,0.8)'; for (const m of rv.marksAt || [0.5, 0.25]) g.fillRect(x + bw * m - 1.5, y - 2, 3, 22); }
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - 4, y - 4, bw + 8, 26);
    g.font = `800 24px ${DISP}`; g.textAlign = 'left'; tracking(g, 4); outlined(g, w.boss.def.title || '大ぬるぬる', x, y - 12, '#fff3c4', 5); tracking(g, 0);
    // 段階の字（rv.tag）は、名前のすぐ右に出す（棒の右端は、スマホ横持ちで「攻」のボタンに掛かる）
    if (!w.live && rv && rv.tag) { tracking(g, 4); const nw = g.measureText(w.boss.def.title).width; tracking(g, 0); outlined(g, rv.tag, x + nw + 24, y - 12, '#ff9fd6', 5); }
    else if (w.live || (rv && rv.phase >= 2)) { g.textAlign = 'right'; outlined(g, w.live ? ['','01  FRAME011','02  薄明Refrain','03  ワガママナアンコール'][w.live.phase] : '覚醒', x + bw, y - 12, '#ff9fd6', 5); g.textAlign = 'left'; }
    // ぬるぬるの膜を張っている間：体力の棒をうす緑で囲み、割り方を書く
    if (w.boss.veil > 0) {
      g.strokeStyle = `rgba(159,240,216,${0.7 + Math.sin(w.time * 8) * 0.3})`; g.lineWidth = 4; g.strokeRect(x - 8, y - 8, bw + 16, 34);
      g.font = `800 20px ${DISP}`; g.textAlign = 'right'; outlined(g, `膜 のこり${w.boss.veil}　弾は効かない　打撃で割る`, x + bw, y - 12, '#9ff0d8', 5); g.textAlign = 'left';
    }
  }
  if (w.bossBanner > 0) {
    const k = Math.min(1, w.bossBanner / 0.3, (2.6 - w.bossBanner) / 0.3);
    g.globalAlpha = Math.max(0, k);
    if (w.bossRival) {
      // ゲストとの対決：水色の帯に「登場」。第一章のラスボスは、紫の帯
      const edge = w.bossLast ? '#2a0f36' : '#0a2a36';
      g.fillStyle = w.bossLast ? 'rgba(74,28,96,0.86)' : 'rgba(14,74,96,0.82)'; g.fillRect(0, 250, W, 110);
      g.fillStyle = 'rgba(255,159,214,0.9)'; g.fillRect(0, 250, W, 4); g.fillRect(0, 356, W, 4);
      g.textAlign = 'center';
      g.font = `800 24px ${DISP}`; tracking(g, 10); outlined(g, w.bossLast ? '第一章　最後の相手' : 'スペシャルステージ', W / 2, 288, '#ffd6ee', 5, edge); tracking(g, 0);
      g.font = `800 56px ${DISP}`; tracking(g, 4); outlined(g, `${w.bossName} 登場`, W / 2, 342, '#fff', 8, edge); tracking(g, 0);
    } else if (wordSize('警告', 100)) {
      g.fillStyle = 'rgba(122,20,30,0.75)'; g.fillRect(0, 250, W, 110);
      const sh = Math.sin(w.time * 40) * 3;
      drawWord(g, '警告', W / 2 - 400 + sh, 356, 100);
      g.font = `800 60px ${DISP}`; g.textAlign = 'left'; tracking(g, 4); outlined(g, `${w.bossName || '大ぬるぬる'} 出現`, W / 2 - 170, 330, '#fff', 8, '#3a0a10'); tracking(g, 0);
    } else { g.fillStyle = 'rgba(122,20,30,0.75)'; g.fillRect(0, 250, W, 110); g.fillStyle = '#fff'; g.font = `800 72px ${DISP}`; g.textAlign = 'center'; g.fillText(`警告　${w.bossName || '大ぬるぬる'} 出現`, W / 2, 330); }
    g.globalAlpha = 1;
  }
  if (w.survival) drawSurvivalHud(g, w); // 生き残り戦：いまの波、のこりの敵、ゴールまでの波
  // ステージ名
  if (w.introT > 0 && w.bossBanner <= 0 && !w.paused) {
    const k = Math.min(1, w.introT / 0.4, (2.4 - w.introT) / 0.3);
    g.globalAlpha = Math.max(0, k);
    g.fillStyle = 'rgba(21,18,23,0.8)'; g.fillRect(0, 270, W, 120);
    g.fillStyle = '#d4a72c'; g.fillRect(0, 270, W, 3); g.fillRect(0, 387, W, 3);
    g.textAlign = 'center'; g.font = `800 58px ${DISP}`; tracking(g, 8); g.fillStyle = '#fff3c4'; g.fillText(w.level.name, W / 2 + 4, 338);
    g.font = `800 20px ${DISP}`; tracking(g, 12); g.fillStyle = '#d4a72c';
    const tn = THEMES[w.level.theme].name, tnw = g.measureText(tn).width;
    g.fillText(tn, W / 2 + 6, 374); tracking(g, 0);
    g.fillRect(W / 2 - tnw / 2 - 120, 366, 96, 2); g.fillRect(W / 2 + tnw / 2 + 24, 366, 96, 2);
    if (w.byline) { g.font = `700 20px ${BODY}`; outlined(g, w.byline, W / 2, 418, '#fff3c4', 5); }
    g.globalAlpha = 1;
  }
  // 話のはじめのひとこと（題の帯が消えたあと、下のまん中に。スマホでは、スティックとボタンの間）
  if (w.turn && w.turnT > TURN_AT && w.turnT < TURN_AT + TURN_LEN && w.bossBanner <= 0 && !w.paused && !w.over) {
    const k = Math.max(0, Math.min(1, (w.turnT - TURN_AT) / 0.35, (TURN_AT + TURN_LEN - w.turnT) / 0.4));
    g.save(); g.globalAlpha = k;
    g.font = `700 23px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const tw = g.measureText(w.turn).width + 56, ty = H - 40 + (1 - k) * 8;
    g.fillStyle = 'rgba(21,18,23,0.82)'; g.fillRect(W / 2 - tw / 2, ty - 31, tw, 46);
    g.fillStyle = '#d4a72c'; g.fillRect(W / 2 - tw / 2, ty - 31, tw, 2); g.fillRect(W / 2 - tw / 2, ty + 13, tw, 2);
    g.fillStyle = '#fff3c4'; g.fillText(w.turn, W / 2, ty);
    g.restore();
  }
  if (w.msg && w.msg.t > 0) {
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(W / 2 - 200, 130, 400, 44);
    g.fillStyle = '#fff3c4'; g.font = `700 22px ${BODY}`; g.textAlign = 'center'; g.fillText(w.msg.text, W / 2, 160);
  }
  g.restore();
}
