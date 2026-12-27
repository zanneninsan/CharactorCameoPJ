// うでだめしの「からくりステージ」の一覧（2026-12-25、0.17.1）。ステージの中身は src/trick-levels.js。
// 左に3本の行、右に、選んでいるステージの全体図。記録（save.best の t1〜t3）は、ボス連戦と同じ作り。
import { createMenu, padEdge, btnTop } from './ui.js';
import { DISP, BODY } from './fonts.js';
import { save } from './save.js';
import { bestNote, shortNote } from './records.js';
import { backdrop, heading } from './ui/screen.js';
import { fmtTime } from './playtime.js';
import { normalizeLevel } from './level.js';
import { COLORS, SLOPES } from './stage-parts.js';
import { TRICKS, trickParams } from './trick-levels.js';
import { byline } from './credits.js';

const BOX = { x: 700, y: 122, w: 520, h: 486 };
const START = '#4fd1ff', GOAL = '#ffd84a';

// 全体図の色。小さく描くので、本物の絵ではなく、種類ごとの色で塗る
const INK = { '#': '#8d86a8', '=': '#d9c08a', '^': '#ff5a5a', B: '#b98a5a', '~': '#b48cff', C: '#ffb24a', G: '#ffd84a', K: '#ffd84a', t: '#7fe3c0', T: '#3f7a68' };
const inkOf = (ch) => INK[ch] || (COLORS[ch.toLowerCase()] ? COLORS[ch.toLowerCase()].hex + (ch === ch.toLowerCase() ? '' : '66') : '');
// 置いた物の丸印の色。書いてない物（金貨・立て札など）は描かない
const DOT = { checkpoint: '#fff3c4', spring: '#7fe37f', key: '#ffd84a', plate: '#ffffff', warp: '#e08cff' };

// 全体図。横に長いステージは、枠にいちばん大きく入る所で折り返す
export function overview(lv, bw, bh) {
  let n = 1, px = 0;
  for (let k = 1; k <= 6; k += 1) { const p = Math.min(bw / Math.ceil(lv.w / k), bh / (lv.h * k + (k - 1))); if (p > px) { px = p; n = k; } }
  const cw = Math.ceil(lv.w / n), c = document.createElement('canvas');
  c.width = Math.ceil(cw * px); c.height = Math.ceil((lv.h * n + n - 1) * px);
  const g = c.getContext('2d');
  const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r / px, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = 1.6 / px; g.strokeStyle = '#151217'; g.stroke(); };
  for (let i = 0; i < n; i += 1) {
    const x0 = i * cw, x1 = Math.min(lv.w, x0 + cw), here = (e) => e.x >= x0 && e.x < x1;
    g.save(); g.scale(px, px); g.translate(0, i * (lv.h + 1));
    g.beginPath(); g.rect(0, 0, x1 - x0, lv.h); g.clip();
    g.fillStyle = 'rgba(58,48,92,0.55)'; g.fillRect(0, 0, cw, lv.h); g.translate(-x0, 0);
    for (const e of lv.ents) if (e.t === 'wind') {
      g.fillStyle = 'rgba(150,225,255,0.22)';
      if (e.dir === 'up') g.fillRect(e.x, e.y + 1 - e.len, e.wid, e.len); else g.fillRect(e.dir === 'right' ? e.x : e.x + 1 - e.len, e.y + 1 - e.wid, e.len, e.wid);
    }
    for (let y = 0; y < lv.h; y += 1) for (let x = x0; x < x1; x += 1) {
      const ch = lv.tiles[y][x], sl = SLOPES[ch];
      if (sl) { g.fillStyle = lv.tiles[y + 1] && lv.tiles[y + 1][x] === '~' ? INK['~'] : INK['#']; g.beginPath(); g.moveTo(x, y + 1.02); g.lineTo(x, y + 1 - sl[0]); g.lineTo(x + 1.02, y + 1 - sl[1]); g.lineTo(x + 1.02, y + 1.02); g.fill(); continue; }
      const ink = ch === '.' ? '' : inkOf(ch);
      if (ink) { g.fillStyle = ink; g.fillRect(x, y, 1.02, ch === '=' ? 0.5 : 1.02); }
    }
    for (const e of lv.ents) if (e.t === 'mover' && here(e)) { g.fillStyle = '#d9c08a'; g.fillRect(e.x, e.y, e.wid, 0.6); }
    for (const e of lv.ents) if (here(e)) { const col = e.t === 'orb' ? COLORS[e.color] && COLORS[e.color].hex : DOT[e.t]; if (col) dot(e.x + 0.5, e.y + 0.5, 3.6, col); }
    for (const e of lv.ents) if ((e.t === 'start' || e.t === 'goal') && here(e)) dot(e.x + 0.5, e.y + 0.2, 8, e.t === 'start' ? START : GOAL);
    g.restore();
  }
  return c;
}

export function createTrickScene(app) {
  let menu = null;
  const pics = {};
  const picOf = (t) => (pics[t.id] ??= overview(normalizeLevel(t.level()), BOX.w - 28, BOX.h - 62));
  const bestOf = (t) => bestNote(t.id, (b) => `${b.rank ? `ランク${b.rank}　` : ''}${fmtTime(b.time)}`); // いまのキャラの成績。無ければ、ほかのキャラの物
  const home = (id) => () => app.go('tricks', { at: id });
  return {
    quick: true,
    enter(p) {
      const back = () => app.go('challenge', { at: 'からくりステージ' });
      menu = createMenu(app, [
        ...TRICKS.map((t) => ({ label: t.name, sub: shortNote(bestOf(t)) || bestOf(t) || 'まだ', onPick: () => app.go('play', trickParams(t, home(t.id))) })),
        { label: 'もどる', onPick: back },
      ], { x: 90, y: 136, w: 560, lineH: 66, onCancel: back });
      menu.index = Math.max(0, TRICKS.findIndex((t) => p && t.id === p.at));
      app.audio.bgm('title');
    },
    exit() {},
    update() { menu.update(app.input); },
    draw(g) {
      backdrop(g);
      heading(g, 'からくり', `レベル ${save.data.lv}`);
      menu.draw(g);
      const t = TRICKS[menu.index];
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      // 説明の文は、横持ちのスマホで移動スティックに掛かるときは、右へ寄せる（行の頭はそろえる）
      const lines = t ? [t.one, ...t.note.split('\n'), `めやすの時間　${fmtTime(t.par)}${bestOf(t) ? `　　記録　${bestOf(t)}` : ''}`] : ['長めの、変わった作りのステージ。', 'どのキャラでも、技をおぼえていなくても、最後まで行ける。'];
      const maker = t && byline('stage', t.id); // 作った人（出してよい名前があるときだけ）
      if (maker) lines.push(maker);
      const nx = Math.max(96, Math.round(padEdge(app, 436, maker ? 612 : 580)));
      lines.forEach((ln, i) => {
        const head = !!t && i === 0;
        g.fillStyle = head ? '#ffd84a' : '#fff3c4'; g.font = head ? `800 24px ${DISP}` : `700 18px ${BODY}`;
        g.fillText(ln, nx, (t ? 458 : 466) + i * 32 + (head || !t ? 0 : 4), BOX.x - 20 - nx);
      });
      if (!t) return;
      // 右の枠。右下の「決定」「戻る」に掛かるときは、その分だけ低くする
      const h = Math.min(BOX.h, btnTop(app, BOX.x, BOX.x + BOX.w) - BOX.y);
      g.fillStyle = 'rgba(21,18,23,0.72)'; g.fillRect(BOX.x, BOX.y, BOX.w, h);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(BOX.x, BOX.y, BOX.w, h);
      const pic = picOf(t), k = Math.min(1, (h - 62) / pic.height), w = pic.width * k, ph = pic.height * k;
      g.drawImage(pic, BOX.x + (BOX.w - w) / 2, BOX.y + 14 + (h - 62 - ph) / 2, w, ph);
      g.font = `700 16px ${BODY}`;
      const by = BOX.y + h - 18, mark = (x, col, text) => {
        g.beginPath(); g.arc(x, by - 6, 7, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.fillStyle = '#fff3c4'; g.fillText(text, x + 14, by);
      };
      mark(BOX.x + 28, START, 'はじまり'); mark(BOX.x + 140, GOAL, 'ゴール'); mark(BOX.x + 236, DOT.checkpoint, '中間の鐘');
    },
  };
}
