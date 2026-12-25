// 話の前に流す小話。第一話の「はじまりの話」と、きりの良い話（TALES）の小話。
// 2026-12-25 追加・変更（ユーザー指定：「チュートリアル後にいきなり物語始まるの微妙だね。なんかストーリー入れたいね。」
// 「第一話クリア後でも、第一話をもう一度プレイする際には必ずストーリーを流す。きりの良い話数に１話のような小話を入れる。」）。
// ものがたりの話を始めるたびに、その話の前に流れる（startStory）。「はじまりの話」は、題名の「おたのしみ」からも見られる。
// 文と、話ごとの場所・張り紙・絵の割り当ては src/prologue-lines.js（すべてゲームの中だけの仮）。
// 決まり：
//   - 絵は、いまある物（舞台の背景・動きの絵・敵の絵・一枚絵）だけ。店の看板の字、張り紙、スタンプカードは、ここで描く。
//   - 決定・攻撃・タップで1コマずつ送る。放っておいても進む。戻る（PCは Esc）・右下の「とばす」で、全部とばす。
//     受けるのは、QUIET 秒なにも押していない所からの一押しだけ（対バンの掛け合いと同じ約束。連打で読まずに飛ばさないように）。
//   - 画面が隠れている間は進めない。
//   - うーぱと残念院さんの行には、声がある（panelsOf の voice）。その話の声だけを、入ったときに読む。読めない・ボイスの音量が0なら、文だけで進む。
//     コマを送ったら、前の声は止める。放っておいたときは、言い終わるまで次へ進まない。
import { W, H, THEMES } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, tracking, outlined } from './fonts.js';
import { btnEdge } from './ui.js';
import { warmEntryFor } from './entry.js';
import { charById, currentChar, hiddenChar } from './characters.js';
import { playerScale, idleFrame, runFrame } from './player.js';
import { panelsOf, panelTime, hasTale, TALES, SHOP } from './prologue-lines.js';
import { voiceOpt } from './voice.js';
import { save } from './save.js';
import { doctorDue, warmDoctor } from './dopa-doctor.js';

const QUIET = 0.5;
const COARSE = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const HINT = COARSE ? '決定・タップで つぎへ　／　戻るで とばす' : '決定・クリックで つぎへ　／　Escで とばす';
const FADE = 0.35;            // コマの替わり目（秒）
const LATE = 2.5;             // 声の読み込みを待つ秒数（コマが出てから、これより遅れたら、そのコマは文だけ）
const REST = 0.5;             // 言い終わってから、次のコマへ進むまで（放っておいたとき）
const HOLD = 9;               // 声を待つ上限（音が止まっている端末で、先へ進まなくならないように）
const BOX_Y = 520;            // 字を置く所の上の端（ここから下を暗くする）
const SKIP = { y: H - 52, w: 132, h: 36 };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp01(v)) ** 3;
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
// 右下の「とばす」。スマホでは、「決定」「戻る」の左へ寄せる
const skipBox = (app) => ({ ...SKIP, x: Math.min(W - 24, Math.round(btnEdge(app, SKIP.y, SKIP.y + SKIP.h))) - SKIP.w });

// 小話の場所。背景の絵（1536×1024）の x・y から、幅 w を画面いっぱいに切り出す。数は、背景の絵の中の位置
//   feet：立つ高さ。pin：張り紙を小さく張っておく所（無ければ張らない）。sign：店の看板（無地）のまん中と幅
const PLACES = {
  shop: { theme: 'shimokita', x: 676, y: 366, w: 860, feet: 716, pin: { x: 1160, y: 584 }, sign: { x: 1190, y: 419, w: 224 } },
  harbor: { theme: 'harbor', x: 300, y: 372, w: 900, feet: 738 },
  aquarium: { theme: 'aquarium', x: 330, y: 404, w: 900, feet: 772, pin: { x: 1036, y: 560 } },
  rooftop: { theme: 'neosaitama', x: 120, y: 324, w: 900, feet: 694, pin: { x: 640, y: 648 } },
};
const at = (q, x, y) => ({ x: (x - q.x) * (W / q.w), y: (y - q.y) * (W / q.w) });
const FROM = 60, TO = 500, WALK = 2.1;           // 歩いてくる所（画面の x）と、かかる秒数

// ものがたりの話の頭で、遊ぶ前に出す物。上から順に、当てはまる物だけを1つずつ出す。
//   due：この話で出すか。warm：順番を待つ間に読んでおく物（無くてもよい）。scene・params：出す場面。その場面は、終わったら（とばしたときも）params.onExit を1回だけ呼ぶ。
// 話の頭に出す物を足すときは、ここへ1行足す（順番も、ここの並びだけで決まる）。
const OPENERS = [
  { due: hasTale, scene: 'prologue', params: (stageId) => ({ stageId }) },
  { due: (stageId) => doctorDue(save.data, stageId), warm: warmDoctor, scene: 'doctor', params: () => ({}) }, // ドパモードをすすめる博士（1度だけ）
];
// ものがたりの話を始める。話えらび・「つぎの話へ」・「もう一度」・やり直し、どこから始めるときも、ここを通す。
// ものがたりでない遊び（stageId が無い）は、そのまま始まる。params.skipOpening：頭の物をぜんぶ飛ばす（デバッグの行き先。やり直しでも飛ばす）
// 場面へ渡す keep：見た印を記録に付けるか（デバッグの行き先からは付けない）
// 変身のムービー（src/entry.js）は、ステージに立ってから始まるので OPENERS には入れず、play.js が出す（skipOpening なら、これも出ない）。ここでは、読みはじめておくだけ。
export function startStory(app, stageId, params) {
  warmEntryFor(params);
  const queue = params.from === 'story' && !params.skipOpening ? OPENERS.filter((o) => o.due(stageId)) : [];
  for (const o of queue) if (o.warm) o.warm();
  const next = () => {
    const o = queue.shift();
    if (o) app.go(o.scene, { ...o.params(stageId), keep: !params.debug, onExit: next }); else app.go('play', params);
  };
  next();
}

// 張り紙。(0, 0) が紙のまん中、大きさは 380×400
function drawNotice(g, n) {
  const w = 380, h = 400;
  g.save();
  g.shadowColor = 'rgba(20,10,20,0.5)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
  const paper = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  paper.addColorStop(0, '#fffaf0'); paper.addColorStop(0.6, '#f6ecd6'); paper.addColorStop(1, '#e8d8b8');
  g.fillStyle = paper;
  // 下の右の角だけ、少しめくれている
  g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2 + 3); g.lineTo(w / 2 - 2, h / 2 - 34); g.lineTo(w / 2 - 38, h / 2); g.lineTo(-w / 2 + 3, h / 2 - 2); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = '#d3bf98'; g.beginPath(); g.moveTo(w / 2 - 2, h / 2 - 34); g.lineTo(w / 2 - 34, h / 2 - 30); g.lineTo(w / 2 - 38, h / 2); g.closePath(); g.fill();
  // 折り目
  g.strokeStyle = 'rgba(150,120,80,0.2)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-w / 2, 6); g.lineTo(w / 2, 2); g.moveTo(-2, -h / 2); g.lineTo(3, h / 2); g.stroke();
  // 四隅のうち、上の2か所をテープで留める
  g.fillStyle = 'rgba(236,214,150,0.78)';
  for (const [x, r] of [[-w / 2 + 14, -0.7], [w / 2 - 14, 0.72]]) { g.save(); g.translate(x, -h / 2 + 10); g.rotate(r); g.fillRect(-42, -13, 84, 26); g.restore(); }
  // 字（筆の書体。1行ずつ、ほんの少し傾ける）
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  // 幅に入りきらない行は、入るまで縮める
  const row = (text, y, size, rot, color = '#2a1f24', sp = 0) => {
    g.save(); g.translate(0, y); g.rotate(rot); g.font = `800 ${size}px ${DISP}`; tracking(g, sp); g.fillStyle = color;
    const k = Math.min(1, 344 / g.measureText(text).width); g.scale(k, k); g.fillText(text, sp / 2, 0); tracking(g, 0); g.restore();
  };
  row(n.head, -112, 50, -0.012, '#a3222b', 8);
  g.fillStyle = '#a3222b'; g.fillRect(-122, -92, 244, 4);
  if (n.rows.length > 2) n.rows.forEach((s, i) => row(s, -38 + i * 50, 34, i % 2 ? -0.008 : 0.01));
  else { row(n.rows[0], -20, 35, 0.01); row(n.rows[1], 44, 40, -0.008); }
  g.font = `800 28px ${DISP}`; g.textAlign = 'right'; g.fillStyle = '#2a1f24'; g.fillText(n.sign, 132, n.rows.length > 2 ? 150 : 142);
}

// スタンプカード（10個のうち9個）。(0, 0) がまん中、大きさは 340×200
function drawStampCard(g) {
  g.save();
  g.shadowColor = 'rgba(20,10,20,0.55)'; g.shadowBlur = 20; g.shadowOffsetY = 9;
  g.fillStyle = '#fff6e2'; g.beginPath(); g.roundRect(-170, -100, 340, 200, 14); g.fill();
  g.restore();
  g.fillStyle = '#b3303a'; g.beginPath(); g.roundRect(-170, -100, 340, 46, [14, 14, 0, 0]); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 23px ${DISP}`; tracking(g, 4); g.fillStyle = '#fff6e2'; g.fillText('スタンプカード', 2, -76); tracking(g, 0);
  for (let i = 0; i < 10; i += 1) {
    const x = -124 + (i % 5) * 62, y = -20 + Math.floor(i / 5) * 58;
    g.strokeStyle = 'rgba(179,48,58,0.45)'; g.lineWidth = 2; g.setLineDash(i === 9 ? [5, 5] : []);
    g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    if (i === 9) { g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(120,40,50,0.8)'; g.fillText('替え玉', x, y - 7); g.fillText('無料', x, y + 9); continue; }
    g.save(); g.translate(x, y); g.rotate(((i * 37) % 11 - 5) * 0.05);
    g.fillStyle = 'rgba(200,46,58,0.88)'; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill();
    g.font = `800 23px ${DISP}`; g.fillStyle = '#fff6e2'; g.fillText('麺', 0, 1);
    g.restore();
  }
}

// 足もとのふた（うーぱの声が、ここから聞こえる）。(x, y) がまん中。t：出てからの秒
const PINK = '255,183,213';
function drawDrain(g, x, y, t) {
  const rx = 118, ry = 25, beat = 0.5 + 0.5 * Math.sin(t * 7);
  g.save(); g.translate(x, y);
  const disc = (dy, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(0, dy, a, b, 0, 0, Math.PI * 2); g.fill(); };
  disc(3, rx + 9, ry + 5, 'rgba(12,8,18,0.55)'); disc(0, rx, ry, '#59505f'); disc(1.5, rx - 7, ry - 3, '#2c2633');
  // すきま（中が、声に合わせて ほんのり光る）
  g.save(); g.beginPath(); g.ellipse(0, 1.5, rx - 12, ry - 5, 0, 0, Math.PI * 2); g.clip();
  g.fillStyle = `rgba(${PINK},${0.35 + beat * 0.4})`; g.fillRect(-rx, -ry, rx * 2, ry * 2);
  g.fillStyle = '#4a4252';
  for (let n = -5; n <= 5; n += 1) g.fillRect(n * 21 - 6, -ry, 12, ry * 2);
  g.fillRect(-rx, -2, rx * 2, 5);
  g.restore();
  // 声の輪
  g.lineCap = 'round';
  for (let n = 0; n < 3; n += 1) {
    const k = (t * 0.55 + n / 3) % 1;
    g.strokeStyle = `rgba(${PINK},${0.75 * (1 - k) * clamp01(t * 3)})`; g.lineWidth = 5 - k * 2;
    g.beginPath(); g.arc(0, 6, 46 + k * 120, Math.PI * 1.24, Math.PI * 1.76); g.stroke();
  }
  g.restore();
}
// 動きの絵の1コマを、影（1色）にする。前に作った物があれば、それを使う
let cast = null;
function shadowOf(name, frame, color) {
  const s = assets.sheet(name);
  if (!s || typeof document === 'undefined') return null;
  const key = `${name}:${frame}:${color}`;
  if (cast && cast.key === key) return cast;
  const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = s.cw; c.height = s.ch;
  q.drawImage(s.img, (frame % s.cols) * s.cw, Math.floor(frame / s.cols) * s.ch, s.cw, s.ch, 0, 0, s.cw, s.ch);
  q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, s.cw, s.ch);
  cast = { key, c, ax: s.ax, ay: s.ay };
  return cast;
}

export function createPrologueScene(app) {
  let me = null, tale = null, spot = null, panels = [], i = 0, t = 0, all = 0, quiet = 0, onExit = null, done = false, prev = null;
  let want = '', said = false; // want：このコマで、まだ言っていない声。said：言いはじめた

  const charOf = (p) => (p.by ? hiddenChar(p.by) : p.as ? charById(p.as) : me);
  const selfOf = (p) => (p.as ? charById(p.as) : me); // 相づちのコマで、いっしょに映る自機（魔法少女の第一話は、まだ変身する前の姿）
  const speak = () => { app.audio.stopVoice(); said = false; want = panels[i].voice && voiceOpt.on ? panels[i].voice : ''; };
  const voices = () => panels.map((p) => p.voice).filter(Boolean);
  const leave = () => {
    if (done) return;
    done = true;
    onExit();
  };
  const next = () => {
    if (i >= panels.length - 1) { leave(); return; }
    prev = { p: panels[i], t };
    i += 1; t = 0; speak();
    if (panels[i].flash) app.audio.sfx('special_start');
  };

  // その話の場所（背景の絵に、店なら看板の字、張る所があれば張り紙を足す）
  function drawSpot(g, q = spot) {
    const img = assets.img(THEMES[q.theme].bg), k = W / q.w, big = spot.w / q.w;
    if (!img) { g.fillStyle = '#4a3550'; g.fillRect(0, 0, W, H); return; }
    g.drawImage(img, q.x, q.y, q.w, H / k, 0, 0, W, H);
    if (q.sign) {
      const s = at(q, q.sign.x, q.sign.y);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 58px ${DISP}`; tracking(g, 12); g.fillStyle = '#ffe9bd';
      g.shadowColor = 'rgba(255,206,120,0.55)'; g.shadowBlur = 12;
      g.fillText(SHOP, s.x + 6, s.y + 2, q.sign.w * k - 30);
      g.shadowBlur = 0; tracking(g, 0);
    }
    if (q.pin) { const p = at(q, q.pin.x, q.pin.y); g.save(); g.translate(p.x, p.y); g.rotate(-0.03); g.scale(0.3 * big, 0.3 * big); drawNotice(g, tale.notice); g.restore(); }
  }

  function drawPlace(g, p, pt) {
    // 'meet'：歩かずに、ほかの人（by）と向き合って立つ
    const pal = p.view === 'meet' ? charOf(p) : null, c = pal ? selfOf(p) : charOf(p), k = pal ? 1 : clamp01(pt / WALK), x = pal ? 300 : FROM + (TO - FROM) * k, y = at(spot, 0, spot.feet).y;
    // 歩いている間、少しだけ寄っていく
    const z = 1 + ease(pt / 6) * 0.05;
    const shade = (sx, rx) => { g.fillStyle = 'rgba(20,10,24,0.35)'; g.beginPath(); g.ellipse(sx, y + 2, rx, 9, 0, 0, Math.PI * 2); g.fill(); };
    g.save(); g.translate(760, 300); g.scale(z, z); g.translate(-760, -300);
    drawSpot(g);
    for (const e of tale.foes || []) { const sh = assets.sheet(e.sheet); if (sh) { shade(e.x, e.h * 0.4); drawFrame(g, e.sheet, e.frame, e.x, y + 4 + (e.dy || 0), e.h / sh.ch); } }
    const f = k < 1 ? runFrame(c, (TO - FROM) * k * 0.92) : idleFrame(c, pt - WALK);
    shade(x, 62);
    drawFrame(g, c.skey + f.sheet, f.frame, x, y + 4, playerScale(f.sheet, c) * 1.22, false);
    if (pal) { const b = idleFrame(pal, pt); shade(560, 62); drawFrame(g, pal.skey + b.sheet, b.frame, 560, y + 4, playerScale(b.sheet, pal) * 1.22, true); }
    g.restore();
    if (p.card) {
      const a = ease((pt - 0.7) / 0.5);
      g.save(); g.globalAlpha *= a; g.translate(230, 214 + (1 - a) * 26); g.rotate(-0.07); drawStampCard(g); g.restore();
    }
  }

  // 足もとのふたの下から、声だけがする（うーぱ）。地面が字の上に来るよう、その場所を大きめに切り出す
  function drawBelow(g, p, pt) {
    const w = 760, ground = 408, q = { ...spot, w, x: spot.x + (spot.w - w) * 0.45, y: spot.feet - ground * (w / W) }, big = spot.w / w;
    const who = selfOf(p), f = idleFrame(who, pt), z = 1 + ease(pt / 6) * 0.05;
    g.save(); g.translate(800, 380); g.scale(z, z); g.translate(-800, -380);
    drawSpot(g, q);
    g.fillStyle = 'rgba(20,10,30,0.34)'; g.fillRect(-80, -80, W + 160, H + 160);
    g.fillStyle = 'rgba(20,10,24,0.4)'; g.beginPath(); g.ellipse(430, ground + 3, 84, 12, 0, 0, Math.PI * 2); g.fill();
    drawFrame(g, who.skey + f.sheet, f.frame, 430, ground + 5, playerScale(f.sheet, who) * 1.22 * big, false);
    drawDrain(g, 800, ground + 12, pt);
    g.restore();
  }

  // 地下の影（うーぱ。まだ姿は見せない）
  function drawDen(g, p, pt) {
    const img = assets.img(THEMES.waterway.bg), c = charOf(p), z = 1.12 + ease(pt / 7) * 0.05;
    g.fillStyle = '#120a24'; g.fillRect(0, 0, W, H);
    if (img) { const s = (W / img.width) * z; g.drawImage(img, (W - img.width * s) / 2, 470 - img.height * 0.66 * s, img.width * s, img.height * s); }
    g.fillStyle = 'rgba(12,6,26,0.42)'; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 270, 30, W / 2, 270, 340);
    glow.addColorStop(0, `rgba(${PINK},0.5)`); glow.addColorStop(1, `rgba(${PINK},0)`);
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const s = shadowOf(`${c.key}p-idle`, 0, '#170d24');
    if (s) { const k = 0.98, y = 512 + Math.sin(pt * 1.3) * 3; g.drawImage(s.c, W / 2 - s.ax * k, y - s.ay * k, s.c.width * k, s.c.height * k); }
  }

  function drawPaper(g, p, pt) {
    g.save();
    const pin = spot.pin || { x: spot.x + spot.w / 2, y: spot.y + spot.w / 4 }, z = 2.3 + ease(pt / 5) * 0.12, c = at(spot, pin.x, pin.y);
    g.translate(W / 2, 250); g.scale(z, z); g.translate(-c.x, -c.y); drawSpot(g);
    g.restore();
    g.fillStyle = 'rgba(24,14,26,0.62)'; g.fillRect(0, 0, W, H);
    const a = ease(pt / 0.55);
    g.save(); g.translate(W / 2, 268 + (1 - a) * 18); g.rotate(-0.025); g.scale(1.12 * (0.94 + a * 0.06), 1.12 * (0.94 + a * 0.06)); drawNotice(g, tale.notice); g.restore();
  }

  function drawStill(g, p, pt) {
    const c = charOf(p);
    // その名前の絵を持たないキャラは、どのキャラも持っているカットインの絵で出す（ほかのキャラの絵は出さない）
    const img = assets.img(c.key + p.img) || assets.img(`${c.key}cutin-special`);
    g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
    if (img && p.side) {
      // 小さめにして右へ。左の端と下の端は、暗くとかす
      const h = 680 * (1 + ease(pt / 7) * 0.03), w = (img.width / img.height) * h, x = W - w + 20;
      g.drawImage(img, x, -64, w, h);
      const left = g.createLinearGradient(x, 0, x + 270, 0);
      left.addColorStop(0, 'rgba(21,18,23,1)'); left.addColorStop(0.35, 'rgba(21,18,23,0.72)'); left.addColorStop(1, 'rgba(21,18,23,0)');
      g.fillStyle = left; g.fillRect(x - 2, 0, 272, H);
      const low = g.createLinearGradient(0, h - 64 - 150, 0, h - 64);
      low.addColorStop(0, 'rgba(21,18,23,0)'); low.addColorStop(1, 'rgba(21,18,23,1)');
      g.fillStyle = low; g.fillRect(x - 2, h - 64 - 150, W - x + 2, 152);
    } else if (img) {
      const s = Math.max(W / img.width, H / img.height) * (1.02 + ease(pt / 7) * 0.04);
      const w = img.width * s, h = img.height * s;
      g.drawImage(img, (W - w) / 2, (H - h) * 0.28, w, h);
    }
    if (p.flash) { g.fillStyle = `rgba(255,255,255,${0.95 * (1 - clamp01(pt / 0.9))})`; g.fillRect(0, 0, W, H); }
  }

  function drawPanel(g, p, pt) {
    if (p.view === 'place' || p.view === 'meet') drawPlace(g, p, pt);
    else if (p.view === 'drain') drawBelow(g, p, pt);
    else if (p.view === 'den' || (p.by && !assets.img(charOf(p).key + p.img))) drawDen(g, p, pt); // うーぱの絵がまだ読めていないときも、影で出す
    else if (p.view === 'paper') drawPaper(g, p, pt);
    else drawStill(g, p, pt);
  }

  // 下の字。名前と、1〜2行
  function drawText(g, p, pt) {
    const grad = g.createLinearGradient(0, BOX_Y - 90, 0, H);
    grad.addColorStop(0, 'rgba(14,10,20,0)'); grad.addColorStop(0.42, 'rgba(14,10,20,0.84)'); grad.addColorStop(1, 'rgba(14,10,20,0.97)');
    g.fillStyle = grad; g.fillRect(0, BOX_Y - 90, W, H - BOX_Y + 90);
    const x = 92, ink = 'rgba(14,10,20,0.95)';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#d4a72c'; g.fillRect(66, BOX_Y + 6, 4, 126);
    g.font = `800 23px ${DISP}`; tracking(g, 3); outlined(g, p.name || charOf(p).name, x, BOX_Y + 26, p.color || '#ffd84a', 5, ink); tracking(g, 0);
    g.font = `700 38px ${BODY}`;
    p.text.forEach((s, n) => {
      const a = ease((pt - 0.15 - n * 0.55) / 0.4), y = BOX_Y + 78 + n * 54;
      if (a <= 0) return;
      g.save(); g.globalAlpha *= a;
      // スマホの「戻る」「決定」に掛かる長さなら、入るまで縮める
      const k = Math.min(1, (Math.min(W - 40, btnEdge(app, y - 34, y + 8)) - x) / g.measureText(s).width);
      g.translate(x + (1 - a) * 14, y); g.scale(k, k);
      outlined(g, s, 0, 0, '#fff', 7, ink);
      g.restore();
    });
  }

  function drawFoot(g) {
    const box = skipBox(app), on = inside(app.pointer, box), cy = box.y + box.h / 2;
    // 左下：いま何コマめか
    panels.forEach((_, n) => { g.fillStyle = n === i ? '#ffd84a' : n < i ? 'rgba(212,167,44,0.8)' : 'rgba(255,243,196,0.28)'; g.save(); g.translate(100 + n * 24, cy); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); });
    g.save();
    g.textBaseline = 'middle';
    // 押しても受けない間は、薄く出す
    g.globalAlpha = quiet >= QUIET ? 0.92 : 0.4;
    g.font = `700 16px ${BODY}`; g.textAlign = 'right';
    outlined(g, HINT, box.x - 20, cy + 1, '#fff3c4', 4, 'rgba(14,10,20,0.9)');
    g.fillStyle = on ? 'rgba(74,58,30,0.92)' : 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 6); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#fff3c4'; g.font = `800 17px ${DISP}`; g.textAlign = 'left'; tracking(g, 2); g.fillText('とばす', box.x + 20, cy + 1); tracking(g, 0);
    for (const dx of [0, 14]) { const x = box.x + 88 + dx; g.beginPath(); g.moveTo(x, cy - 7); g.lineTo(x + 11, cy); g.lineTo(x, cy + 7); g.closePath(); g.fill(); }
    g.restore();
  }

  return {
    // p.stageId：どの話の小話か（無ければ、第一話の「はじまりの話」）。p.onExit：終わったあと（とばしたときも）に行く所。その話か、おたのしみ
    enter(p = {}) {
      const id = hasTale(p.stageId) ? p.stageId : 's1';
      me = currentChar(assets); tale = TALES[id]; spot = PLACES[tale.place]; panels = panelsOf(me.id, id);
      onExit = p.onExit || (() => app.go('title'));
      i = 0; t = 0; all = 0; quiet = 0; done = false; prev = null;
      // その話の声と、うーぱの絵（ふだんは読んでいない物だけ）を、ここから読む
      app.audio.warmVoices(voiceOpt.on ? voices() : []); speak();
      for (const q of panels) {
        if (!q.by || q.by === 'zannenin') continue;
        const key = charOf(q).key;
        if (q.view === 'den') assets.loadSheet(`${key}p-idle`);
        if (q.view === 'still') assets.loadLazy(key + q.img, `assets/ui/${key}${q.img}.jpg`);
      }
      app.audio.bgm(THEMES[spot.theme].bgm); // その話の曲（そのまま、話へつながる）
    },
    exit() { want = ''; app.audio.stopVoice(); app.audio.dropVoices(voices()); },
    // スティックは使わない。「決定」「戻る」は残す（'cine' にすると、メニューの扱いの画面では、その2つも消える）
    touchHide: () => 'pad',
    update(dt) {
      if (done || (typeof document !== 'undefined' && document.hidden)) return;
      const input = app.input, p = app.pointer;
      t += dt; all += dt;
      if (prev) prev.t += dt;
      if (want) { if (t > LATE) want = ''; else if (app.audio.voiceReady(want)) { said = app.audio.voice(want, { pri: 6 }); want = ''; } }
      // 攻撃と「戻る」が同じキー・ボタンのとき（はじめの割り当ての X など）は、1コマ送るほうにする（まちがって全部とばさないように）
      const back = input.pressed('cancel') && !input.pressed('attack');
      const tap = p.clicked, skip = back || (tap && inside(p, skipBox(app)));
      const go = tap || input.pressed('ok') || input.pressed('attack');
      const armed = quiet >= QUIET;
      if (skip || go || p.down || input.down('ok') || input.down('attack') || input.down('cancel')) quiet = 0; else quiet += dt;
      if (tap) p.clicked = false;
      if (armed && skip) { app.audio.sfx('ui_ok'); leave(); return; }
      if (armed && go) { app.audio.sfx('ui_ok'); next(); return; }
      const len = panelTime(panels[i]);
      if (t >= len && !(said && t < len + HOLD && app.audio.voiceLeft() > -REST)) next();
    },
    draw(g) {
      if (!me) return;
      const p = panels[i], a = clamp01(t / FADE);
      g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
      if (prev && a < 1 && !p.flash) drawPanel(g, prev.p, prev.t);
      g.save(); g.globalAlpha = p.flash || !prev ? 1 : a; drawPanel(g, p, t); g.restore();
      drawText(g, p, t);
      drawFoot(g);
      // 始まりは、暗い所から
      if (all < 0.5) { g.fillStyle = `rgba(12,9,18,${1 - all / 0.5})`; g.fillRect(0, 0, W, H); }
    },
  };
}
