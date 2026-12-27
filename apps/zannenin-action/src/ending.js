// 第一章のエンディング。2026-12-24 追加（ユーザー指定：「あくまで第１章のエンディングで」）。
// 最後の話（第十九話）を終えた結果画面の「エンディングへ」と、話えらびの「エンディング」から開く。
// 流れ（中身・文言・長さは、どれも仮）：
//   1. 帰り道：選んでいるキャラが、ものがたりの舞台を順に走りぬける。道ばたに、ものがたりで出会った敵が名前つきで並ぶ（出演の紹介）。
//      上には、ものがたりの題名と自分の記録が、下から上へ流れる。
//   2. 下北沢へ戻って立ち止まり、「第一章　完」。
//   3. 一枚絵（assets/ui/<key>ending.jpg。無いキャラは残念院さんの絵、それも無ければクリアの絵）。
// 決まり：
//   - 物語の新しい設定は足さない（出すのは、ゲームの中に元からある名前と、遊んだ人の記録だけ）。
//   - 出演はキャラの名前だけ（作者名は書かない）。
//   - 決定を押している間は早送り。戻る・右下の「とばす」で、一枚絵まで飛ぶ。記録は書きかえない（見るだけの画面）。
import { W, H, TILE, THEMES, ZOOM, drawBackground, drawTileChar } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, NUM, tracking, outlined } from './fonts.js';
import { createMenu, btnEdge } from './ui.js';
import { save, whole } from './save.js';
import { STAGES, stageLevel } from './levels.js';
import { DEX, dexStagesOf, dexCount, MEDALS, medalCount, sealCount, SEAL_TOTAL, RANK_COLOR } from './records.js';
import { fmtPlay } from './playtime.js';
import { ENEMY_DEFS } from './enemies.js';
import { CHARACTERS, currentChar } from './characters.js';
import { playerScale, idleFrame, transFrame, runFrame } from './player-look.js';

const Z = ZOOM;            // プレイ画面と同じ拡大率（キャラと敵が、遊んでいるときと同じ大きさで出る）
const GY = 596;            // 地面の上の辺（画面の座標）
const PX = 330;            // 自機の立ち位置（画面の座標）
const SPEED = 250;         // 走る速さ（世界の画素／秒）
// 帰り道の舞台の順（ものがたりに出てくる順）。最後に、もう一度 下北沢（帰ってくる所）。
const ORDER = ['shimokita', 'neosaitama', 'cathedral', 'harbor', 'aquarium'];
const LEAD = 700, GAP = 330, GAP_BIG = 430, GAP_BOSS = 620, TAIL = 260, HOME = 900;
const BOSS_FIT = 0.62;     // ボスは、上の文字にかからないように、少し小さく出す
const BAND = { top: 26, bottom: 384 };   // 流れる文字を出す帯（画面の座標）
const SKIP = { x: W - 168, y: H - 56, w: 148, h: 38 };
// スマホの横持ちでは、右下の「決定」「戻る」の左へ寄せる（ボタンの下に入らないように）
const skipBox = (app) => ({ ...SKIP, x: Math.min(SKIP.x, Math.round(btnEdge(app, SKIP.y, SKIP.y + SKIP.h)) - SKIP.w) });
const STOP_T = 0.6, DONE_AT = 1.2, STILL_AT = 5.0, STILL_FADE = 1.2;
const inside = (p, q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const fmtTime = (sec) => { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 道ばたに並べる敵と、舞台の区切りを作る。敵は、はじめて出てくる話の舞台に並べる（ボスは、その舞台の最後）。
function buildParade() {
  const groups = new Map(ORDER.map((t) => [t, []]));
  for (const e of DEX) {
    const st = dexStagesOf(e.id);
    if (!st.length) continue; // ものがたりに出ない敵は、並べない
    const th = stageLevel(STAGES[st[0] - 1].id).theme;
    (groups.get(th) || groups.get(ORDER[0])).push({ e, first: st[0] });
  }
  const segs = [], cast = [];
  let x = 0;
  for (const theme of ORDER) {
    const list = groups.get(theme).sort((a, b) => (Number(a.e.boss) - Number(b.e.boss)) || (a.first - b.first));
    const x0 = x;
    x += LEAD;
    for (const { e } of list) {
      const def = ENEMY_DEFS[e.id] || {}, sh = assets.sheet(e.sheet);
      const ref = sh && sh.bbox ? sh.bbox[def.ref || 0] : null;
      const gap = e.boss ? GAP_BOSS : e.big ? GAP_BIG : GAP;
      x += gap / 2;
      cast.push({ e, x, fly: !!def.fly, sc: (ref && def.th ? def.th / ref.h : 0.5) * (e.boss ? BOSS_FIT : 1), ph: cast.length * 1.7, passT: -1 });
      x += gap / 2;
    }
    x += TAIL;
    segs.push({ theme, x0, x1: x });
  }
  segs.push({ theme: ORDER[0], x0: x, x1: x + HOME + 4000, home: true });
  return { segs, cast, endX: x + HOME * 0.5 };
}

// 上を流れる文字の並び。kind ごとに高さが決まっている（字の幅を測らなくて済むように）。
function buildRoll(C) {
  const d = save.data, rows = [];
  const add = (kind, h, o = {}) => rows.push({ kind, h, ...o });
  add('title', 78, { text: '第一章' });
  add('head', 54, { text: 'ものがたり' });
  for (const s of STAGES) {
    const b = d.best[s.id];
    add('story', 33, { text: s.make().name, rank: b && b.rank ? b.rank : '', time: b ? fmtTime(b.time) : '' });
  }
  add('gap', 34);
  add('head', 54, { text: '出演' });
  for (const c of CHARACTERS) add('name', 36, { text: c.name, me: c.id === C.id });
  add('note', 40, { text: 'と、道で出会った みなさん' });
  add('gap', 34);
  add('head', 54, { text: 'あなたの記録' });
  add('stat', 33, { text: 'プレイ時間', value: fmtPlay(d.time.all) });
  add('stat', 33, { text: '倒した数', value: String(d.total.kills) });
  add('stat', 33, { text: '集めた金貨', value: String(d.total.coins) });
  add('stat', 33, { text: '金の印', value: `${sealCount(whole(d), STAGES)} / ${SEAL_TOTAL}` });
  add('stat', 33, { text: '称号', value: `${medalCount()} / ${MEDALS.length}` });
  add('stat', 33, { text: '図鑑', value: `${dexCount()} / ${DEX.length}` });
  add('gap', 44);
  add('big', 60, { text: '遊んでくれて、ありがとうございました' });
  let y = 0;
  for (const r of rows) { r.y = y; y += r.h; }
  return { rows, total: y };
}

export function createEndingScene(app) {
  let C = null, par = null, roll = null, menu = null, back = 'select';
  let phase = 'run';      // 'run'（帰り道）→ 'home'（立ち止まって「完」）→ 'still'（一枚絵）
  let t = 0, px = 0, homeT = 0, stillT = 0, idleT = 0, fast = 1;
  let sheet = 'p-run', frame = 0;

  const leave = () => app.go(back);
  const toStill = () => { if (phase !== 'still') { phase = 'still'; stillT = 0; app.audio.sfx('ui_ok'); } };
  const stillImg = () => assets.img(`${C.key}ending`) || assets.img('ending') || assets.img(`${C.key}result-clear`) || assets.img('result-clear');
  const segAt = (x) => par.segs.find((s) => x < s.x1) || par.segs[par.segs.length - 1];
  const centerX = () => px + (W / 2 - PX) / Z; // 画面のまん中にある、世界の位置（舞台は、ここが区切りを越えたら替える）

  function drawGround(g, theme, camX) {
    g.save();
    g.translate(0, GY); g.scale(Z, Z);
    const first = Math.floor(camX / TILE);
    for (let i = first; i <= first + Math.ceil(W / Z / TILE) + 1; i += 1) {
      const x = i * TILE - camX;
      drawTileChar(g, theme, '#', x, 0, true, ((i * 7) % 5 + 5) % 5 === 0);
      drawTileChar(g, theme, '#', x, TILE, false);
    }
    g.restore();
  }

  function drawCast(g, c, sx) {
    const s = assets.sheet(c.e.sheet);
    if (!s) return;
    const bb = (s.bbox && s.bbox[c.e.frame]) || { x: 0, y: 0, w: s.cw, h: s.ch };
    const sc = c.sc * Z;
    // 通りすぎるときに、ひと跳ねして、見送る向き（右）へ振り向く。絵は左向き。
    const k = c.passT >= 0 ? (t - c.passT) / 0.42 : -1;
    const hop = k >= 0 && k < 1 ? -Math.sin(Math.PI * k) * 24 : 0;
    const bob = c.fly ? Math.sin(t * 2.2 + c.ph) * 9 : 0;
    const by = GY + 2 - (c.fly ? 92 : 0) + bob + hop;
    const flip = c.passT >= 0;
    const off = (s.ax - (bb.x + bb.w / 2)) * sc; // 絵の見えている部分のまん中を、sx に合わせる
    drawFrame(g, c.e.sheet, c.e.frame, sx + (flip ? -off : off), by + (s.ay - (bb.y + bb.h)) * sc, sc, flip);
    // 名前の札（地面の帯の中）
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 ${c.e.boss ? 21 : 17}px ${DISP}`; tracking(g, 1);
    outlined(g, c.e.name, sx, GY + 46, c.e.boss ? '#ffd84a' : '#fff3c4', 5, 'rgba(15,12,20,0.92)');
    tracking(g, 0);
  }

  function drawRoll(g) {
    // 文字の後ろを、上から少し暗くする
    const veil = g.createLinearGradient(0, 0, 0, BAND.bottom + 70);
    veil.addColorStop(0, 'rgba(12,9,18,0.74)'); veil.addColorStop(0.75, 'rgba(12,9,18,0.42)'); veil.addColorStop(1, 'rgba(12,9,18,0)');
    g.fillStyle = veil; g.fillRect(0, 0, W, BAND.bottom + 70);
    const span = BAND.bottom - BAND.top;
    const prog = clamp01(px / par.endX);
    const scroll = prog * (roll.total + span + 40); // 帰り道が終わるまでに、最後の行まで流れきる（「第一章　完」と重ねない）
    g.save();
    g.beginPath(); g.rect(0, BAND.top, W, span); g.clip();
    g.textBaseline = 'alphabetic';
    for (const r of roll.rows) {
      const y = BAND.bottom + r.y - scroll + r.h * 0.7;
      if (y < BAND.top - 10 || y > BAND.bottom + 60 || r.kind === 'gap') continue;
      g.globalAlpha = clamp01((y - BAND.top - 8) / 46) * clamp01((BAND.bottom + 6 - y) / 46);
      const ink = 'rgba(15,12,20,0.9)';
      if (r.kind === 'title') {
        g.textAlign = 'center'; g.font = `800 50px ${DISP}`; tracking(g, 10); outlined(g, r.text, W / 2 + 5, y, '#ffd84a', 8, ink); tracking(g, 0);
      } else if (r.kind === 'head') {
        g.textAlign = 'center'; g.font = `800 24px ${DISP}`; tracking(g, 6); outlined(g, r.text, W / 2 + 3, y, '#d4a72c', 6, ink); tracking(g, 0);
        g.fillStyle = 'rgba(212,167,44,0.75)'; g.fillRect(W / 2 - 150, y + 10, 300, 1.5);
      } else if (r.kind === 'story') {
        g.textAlign = 'left'; g.font = `700 21px ${BODY}`; outlined(g, r.text, 392, y, '#fff3c4', 5, ink);
        if (r.rank) { g.textAlign = 'center'; g.font = `900 24px ${NUM}`; outlined(g, r.rank, 812, y + 1, RANK_COLOR[r.rank] || '#fff', 5, ink); }
        if (r.time) { g.textAlign = 'right'; g.font = `900 20px ${NUM}`; outlined(g, r.time, 892, y, '#fff', 5, ink); }
      } else if (r.kind === 'name') {
        g.textAlign = 'center'; g.font = `800 25px ${DISP}`; tracking(g, 2); outlined(g, r.text, W / 2, y, r.me ? '#ffd84a' : '#fff3c4', 6, ink); tracking(g, 0);
      } else if (r.kind === 'note') {
        g.textAlign = 'center'; g.font = `700 19px ${BODY}`; outlined(g, r.text, W / 2, y, 'rgba(255,243,196,0.92)', 5, ink);
      } else if (r.kind === 'stat') {
        g.textAlign = 'left'; g.font = `800 20px ${DISP}`; tracking(g, 2); outlined(g, r.text, 470, y, '#d4a72c', 5, ink); tracking(g, 0);
        g.textAlign = 'right'; g.font = `900 23px ${NUM}`; outlined(g, r.value, 812, y + 1, '#fff', 5, ink);
      } else if (r.kind === 'big') {
        g.textAlign = 'center'; g.font = `800 30px ${DISP}`; tracking(g, 3); outlined(g, r.text, W / 2, y, '#fff3c4', 7, ink); tracking(g, 0);
      }
    }
    g.restore();
  }

  function drawWalk(g) {
    const camX = px - PX / Z;
    const seg = segAt(centerX());
    drawBackground(g, seg.theme, camX * Z, 0);
    drawGround(g, seg.theme, camX);
    for (const c of par.cast) {
      const sx = PX + (c.x - px) * Z;
      if (sx > -260 && sx < W + 260) drawCast(g, c, sx);
    }
    drawFrame(g, C.skey + sheet, frame, PX, GY + 2, playerScale(sheet, C, frame) * Z, false);
    // 舞台の変わり目は、いちど暗くして替える
    const edge = Math.min(...par.segs.filter((s) => !s.home).map((s) => Math.abs(centerX() - s.x1)));
    const dark = clamp01(1 - edge / 150);
    if (dark > 0) { g.fillStyle = `rgba(12,9,18,${dark * 0.92})`; g.fillRect(0, 0, W, H); }
    drawRoll(g);
    // 左上：いまの舞台の名前
    const into = Math.min(centerX() - seg.x0, seg.home ? 9999 : seg.x1 - centerX());
    g.globalAlpha = clamp01((into - 150) / 160) * (seg.home ? clamp01(1 - (homeT - DONE_AT) / 0.5) : 1);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `800 19px ${DISP}`; tracking(g, 3);
    outlined(g, (THEMES[seg.theme] || THEMES.shimokita).name, 34, 54, '#fff3c4', 5, 'rgba(15,12,20,0.9)');
    tracking(g, 0); g.globalAlpha = 1;
    // 「第一章　完」
    if (phase !== 'run' && homeT > DONE_AT) {
      const k = clamp01((homeT - DONE_AT) / 0.6);
      g.save(); g.globalAlpha = k; g.textAlign = 'center';
      g.font = `800 84px ${DISP}`; tracking(g, 14);
      g.shadowColor = 'rgba(255,216,74,0.55)'; g.shadowBlur = 24;
      outlined(g, '第一章　完', W / 2 + 7, 236 + (1 - k) * 14, '#ffd84a', 12, 'rgba(15,12,20,0.95)');
      g.restore(); tracking(g, 0);
    }
  }

  function drawStill(g, alpha) {
    const img = stillImg();
    g.save(); g.globalAlpha = alpha;
    g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
    if (img) {
      const s = Math.max(W / img.width, H / img.height) * 1.02;
      g.drawImage(img, (W - img.width * s) / 2 + Math.sin(stillT * 0.25) * 6, 0, img.width * s, img.height * s);
    }
    const grad = g.createLinearGradient(0, 0, W * 0.66, 0);
    grad.addColorStop(0, 'rgba(21,18,23,0.86)'); grad.addColorStop(0.6, 'rgba(21,18,23,0.42)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    const k = clamp01((stillT - 0.5) / 0.8);
    g.globalAlpha = alpha * k; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 72px ${DISP}`; tracking(g, 10); outlined(g, '第一章　完', 92, 250 + (1 - k) * 10, '#ffd84a', 10); tracking(g, 0);
    g.fillStyle = 'rgba(212,167,44,0.8)'; g.fillRect(96, 278, 420, 2);
    g.font = `700 24px ${BODY}`; outlined(g, '遊んでくれて、ありがとうございました。', 96, 330, '#fff3c4', 6);
    g.font = `700 18px ${BODY}`; outlined(g, 'つづきは、できたら お知らせします。', 96, 366, 'rgba(255,243,196,0.85)', 5);
    g.restore();
    if (stillT > 1.4) menu.draw(g);
  }

  return {
    enter(params = {}) {
      // 見た記録（話えらびの「エンディング」の行が、このあとも残る）。keep: false なら付けない（デバッグの行き先・記録しない回のあと）
      if (params.keep !== false && !save.data.ending) { save.data.ending = true; save.store(); }
      C = currentChar(assets);
      back = params.back || 'select';
      par = buildParade(); roll = buildRoll(C);
      // 一枚絵は、ここで読みはじめる（帰り道の間に読み終わる。自分の絵が無いキャラは、残念院さんの絵で出る）
      if (C.key && (C.lateStills || []).includes('ending')) assets.loadLazy(`${C.key}ending`, `assets/ui/${C.key}ending.jpg`);
      assets.loadLazy('ending', 'assets/ui/ending.jpg');
      phase = 'run'; t = 0; px = 0; homeT = 0; stillT = 0; idleT = 0; fast = 1;
      sheet = 'p-run'; frame = 0;
      menu = createMenu(app, [{ label: 'もどる', onPick: leave }], { x: 92, y: 560, w: 300, lineH: 58, onCancel: leave });
      app.audio.bgm(app.audio.hasBgm && app.audio.hasBgm('ending') ? 'ending' : 'result');
    },
    exit() {},
    // スティックは使わない（「戻る」で飛ばす、「決定」を押しつづけて早送り、最後は「もどる」の1行だけ）。絵に重ならないよう消す
    touchHide: () => 'pad',
    update(dt) {
      const input = app.input, p = app.pointer;
      if (phase === 'still') {
        stillT += dt;
        if (stillT > 1.4) menu.update(input);
        return;
      }
      if (input.pressed('cancel') || (p.clicked && inside(p, skipBox(app)))) { p.clicked = false; toStill(); return; }
      fast = phase === 'run' && input.down('ok') ? 4 : 1;
      const d = dt * fast;
      t += d;
      let v = SPEED;
      if (phase === 'run') {
        if (px >= par.endX) { phase = 'home'; homeT = 0; }
      } else {
        homeT += dt;
        v = SPEED * Math.max(0, 1 - homeT / STOP_T);
        if (homeT > STILL_AT) { phase = 'still'; stillT = 0; }
      }
      px += v * d;
      // 自機の絵：走り → ブレーキ → 立ち直り → 待機（つなぎの絵が無いキャラは、走りからそのまま待機）
      let f = runFrame(C, px);
      if (phase !== 'run') { // 一枚絵へ替わるコマ（'still' になった所）も、ここで選ぶ。溶けかわる間、この姿のまま残る
        if (homeT > STOP_T * 0.5 && homeT <= STOP_T) f = transFrame(C, 'skid') || f;
        else if (homeT > STOP_T && homeT <= STOP_T + 0.16) f = transFrame(C, 'recover') || idleFrame(C, 0);
        else if (homeT > STOP_T) { idleT += dt; f = idleFrame(C, idleT); }
      }
      sheet = f.sheet; frame = f.frame;
      for (const c of par.cast) if (c.passT < 0 && px > c.x + 30) c.passT = t;
    },
    draw(g) {
      if (phase === 'still') {
        const a = clamp01(stillT / STILL_FADE);
        if (a < 1) drawWalk(g);
        drawStill(g, a);
        return;
      }
      drawWalk(g);
      // 右下：とばす
      g.save();
      const SKIP = skipBox(app);
      const on = inside(app.pointer, SKIP);
      g.globalAlpha = on ? 0.95 : 0.6;
      g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(SKIP.x, SKIP.y, SKIP.w, SKIP.h, 6); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = '#fff3c4'; g.font = `800 17px ${DISP}`; g.textAlign = 'left'; g.textBaseline = 'middle'; tracking(g, 2);
      g.fillText('とばす', SKIP.x + 30, SKIP.y + SKIP.h / 2 + 1); tracking(g, 0);
      for (const dx of [0, 14]) { const x = SKIP.x + 100 + dx, y = SKIP.y + SKIP.h / 2; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 11, y); g.lineTo(x, y + 7); g.closePath(); g.fill(); }
      g.restore();
      if (t < 7) {
        g.save(); g.globalAlpha = clamp01(t / 0.6) * clamp01((7 - t) / 1) * 0.9;
        g.font = `700 15px ${BODY}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
        outlined(g, '決定を押している間は早送り　／　戻るで とばす', SKIP.x - 16, SKIP.y + 25, '#fff3c4', 4, 'rgba(15,12,20,0.9)');
        g.restore();
      }
      if (fast > 1) {
        g.save(); g.font = `800 16px ${DISP}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; tracking(g, 2);
        outlined(g, '早送り', W - 30, 54, '#ffd84a', 5, 'rgba(15,12,20,0.9)'); tracking(g, 0);
        g.restore();
      }
    },
  };
}
