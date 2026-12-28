// 話のくわしい画面。話えらびで話を選ぶと、始める前に1枚はさまる（クリアの状況・ベスト・概要・ボスの有無）。文言はすべて仮。
// 話えらびのほかの入口（ホームのカード、結果の「つぎの話へ」「もう一度」、デバッグの行き先）からは、はさまずに始まる。
// 開くのに待たせないよう、読む絵は、小さな顔のアイコンと、その話の場面の絵1枚だけ（main.js の LIGHT）。どちらも、読めるのを待たずに出す。
import { W, H, THEMES } from '../level.js';
import { assets } from '../assets.js';
import { DISP, BODY, tracking } from '../fonts.js';
import { createMenu } from '../ui.js';
import { save } from '../save.js';
import { sealsOf, parTime, RANK_COLOR } from '../records.js';
import { drawSealPip } from '../seals.js';
import { STAGES, stagePar } from '../levels.js';
import { ALL_STAGES } from '../chapters.js';
import { charById } from '../characters.js';
import { drawFace, faceNote } from '../icons.js';
import { DIFF_NOTE, DIFF_COLOR } from '../quickmenu.js';
import { hasTale } from '../prologue-lines.js';
import { TOUCH_CAPABLE } from '../input.js';
import { startStory } from '../prologue.js';
import { storyParams } from '../story-params.js';
import { noteOf, storyState, othersDone, topOf, bossesOf, bossName } from '../story-notes.js';
import { fmtTime } from '../playtime.js';
import { backdrop, cover, heading } from '../ui/screen.js';

export const INFO_WAIT = 0.25; // 開いてから、押しを受けない秒数（話えらびの決定・同じ指で、そのまま始まらないように。仮）
const X = 90, R = 1190, GAP = 20, HALF = (R - X - GAP) / 2;
const shotOf = (id) => `story/${id}`; // 場面の絵の名前（assets/story/<話>.webp）
const PALE = '#fff3c4', DIM = 'rgba(255,243,196,0.72)', GOLD = '#d4a72c';

export function createStoryInfoScene(app) {
  let menu = null, wait = 0, scroll, st = null, info = null, seen = 0; // seen：場面の絵の、出てきた割合
  const right = () => (TOUCH_CAPABLE && !app.portrait ? 1140 : R); // スマホの横持ちでは、右上の全画面のボタンをよける
  const back = () => app.go('select', { at: st.id, scroll });
  // うしろ：その話の場面の絵（遊ぶ画面から写した物。tools/make-story-shots.mjs）を、暗くして敷く。
  // まだ読めていない・読めなかったときは、舞台の背景（はじめの読み込みの分）。それも無ければ、ほかの画面と同じ背景
  function ground(g) {
    const shot = assets.img(shotOf(st.id)), stage = assets.img(info.bg);
    if (!shot && !stage) { backdrop(g); return; }
    g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
    if (stage && (!shot || seen < 1)) cover(g, stage, 0.75);
    if (shot) cover(g, shot, stage && seen < 1 ? seen : 0.75); // 途中で読めたら、すっと替える
    const dark = g.createLinearGradient(0, 0, W, 0); // 字の多い左を、濃くする
    dark.addColorStop(0, 'rgba(21,18,23,0.62)'); dark.addColorStop(0.55, 'rgba(21,18,23,0.45)'); dark.addColorStop(1, 'rgba(21,18,23,0.18)');
    g.fillStyle = dark; g.fillRect(0, 0, W, H);
    g.fillStyle = '#d4a72c'; g.fillRect(0, 96, W, 2);
  }
  // その話の、記録で変わらない物
  function read(s) {
    const lv = s.make(), bosses = bossesOf(lv);
    return { name: lv.name, theme: THEMES[lv.theme].name, bg: THEMES[lv.theme].bg, bosses, par: stagePar(s.id) || parTime(lv, bosses.length), tale: hasTale(s.id), tough: s.tough > 1, note: noteOf(s) };
  }
  const text = (g, s, x, y, size, color = PALE, { font = BODY, w = 700, align = 'left', max } = {}) => {
    g.font = `${w} ${size}px ${font}`; g.textAlign = align; g.fillStyle = color; if (max) g.fillText(s, x, y, max); else g.fillText(s, x, y);
  };
  // 箱の外の字。うしろの絵が明るくても読めるように、ふちを付ける
  const over = (g, s, x, y, size, color, o) => { g.save(); g.shadowColor = 'rgba(15,12,20,0.95)'; g.shadowBlur = 6; text(g, s, x, y, size, color, o); text(g, s, x, y, size, color, o); g.restore(); };
  const box = (g, x, y, w, h) => { g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.strokeStyle = 'rgba(212,167,44,0.7)'; g.lineWidth = 2; g.stroke(); };
  // 小さな札。右端 x から左へ置き、つぎの札の右端を返す
  const tag = (g, s, x, y, color) => {
    g.font = `700 18px ${BODY}`; const w = g.measureText(s).width + 28;
    g.fillStyle = 'rgba(21,18,23,0.82)'; g.beginPath(); g.roundRect(x - w, y, w, 32, 16); g.fill(); g.strokeStyle = color; g.lineWidth = 2; g.stroke();
    text(g, s, x - w / 2, y + 23, 18, color, { align: 'center' });
    return x - w - 10;
  };
  // 見出しつきの値（ランク・ベストタイムなど）
  const cell = (g, label, value, x, y, color = PALE, size = 34) => { text(g, label, x, y, 17, DIM); text(g, value, x, y + 40, size, color, { font: DISP, w: 800 }); };

  return {
    quick: () => ({ params: { id: st.id, scroll } }), // サブメニュー。キャラクターの画面から戻るとき、この話のまま入り直す
    touchHide: () => 'pad', // 行は2つだけで、じかに押せる。「決定」「戻る」は残す
    // id：話のID。scroll：話えらびの送りの位置（戻ったときに、元の見え方へ戻す）
    enter(p = {}) {
      st = ALL_STAGES.find((s) => s.id === p.id) || STAGES[0]; scroll = p.scroll; info = read(st); wait = INFO_WAIT;
      seen = assets.img(shotOf(st.id)) ? 1 : 0;
      assets.loadLazy(shotOf(st.id), `assets/${shotOf(st.id)}.webp`); // その話の1枚だけ読む（やり直しつき）
      menu = createMenu(app, [
        { label: 'はじめる', onPick: () => startStory(app, st.id, storyParams(app, st.id)) },
        { label: 'もどる', onPick: back },
      ], { x: X, y: 566, w: 720, lineH: 62, onCancel: back });
      app.audio.bgm('title');
    },
    exit() {},
    update(dt) { if (seen < 1 && assets.img(shotOf(st.id))) seen = Math.min(1, seen + dt / 0.3); if (wait > 0) { wait -= dt; return; } menu.update(app.input); },
    draw(g) {
      ground(g); heading(g, 'ものがたり', '');
      g.save(); g.textBaseline = 'alphabetic'; tracking(g, 0);
      const id = st.id, me = charById(save.data.char), state = storyState(id), b = (state === 'mine' && save.data.best[id]) || {}, others = othersDone(id), top = topOf(id);
      // 題・舞台・概要
      tracking(g, 2); over(g, info.name, X, 154, 38, '#ffd84a', { font: DISP, w: 800, max: 760 }); tracking(g, 0);
      over(g, `舞台　${info.theme}`, right(), 142, 18, DIM, { align: 'right' });
      let tx = right(); if (info.tale) tx = tag(g, '小話あり', tx, 160, '#9df0c4'); if (info.tough) tag(g, '敵が手ごわい', tx, 160, '#ffa07a');
      info.note.forEach((ln, i) => over(g, ln, X, 198 + i * 32, 22, PALE));
      // 左：選んでいるキャラ
      const Y = 254, H = 190, x2 = X + HALF + GAP;
      box(g, X, Y, HALF, H);
      drawFace(g, me.id, X + 48, Y + 46, 60);
      text(g, me.name, X + 90, Y + 34, 18, DIM, { max: HALF - 200 });
      text(g, state === 'mine' ? 'クリア済' : '未クリア', X + 90, Y + 68, 28, state === 'mine' ? '#ffd84a' : PALE, { font: DISP, w: 800 });
      if (b.luna || b.hard) tag(g, b.luna ? '荒行' : '苦行', X + HALF - 18, Y + 20, b.luna ? DIFF_COLOR.lunatic : DIFF_COLOR.hard);
      // 終えたのに成績が無い人もいる（実績から済の印だけを起こした人など。save.js の raiseCleared）。まだの人の「―」と分けて、残し方を添える
      const none = state === 'mine' ? ['記録なし', PALE, 22] : ['―', DIM];
      cell(g, 'ランク', ...(b.rank ? [b.rank, X + 30, Y + 122, RANK_COLOR[b.rank]] : [none[0], X + 30, Y + 122, ...none.slice(1)]));
      cell(g, 'ベストタイム', ...(b.time ? [fmtTime(b.time), X + 170, Y + 122] : [none[0], X + 170, Y + 122, ...none.slice(1)]));
      if (state === 'mine' && !(b.rank && b.time)) text(g, 'もう一度クリアすると 記録が残る', X + 216, Y + 66, 18, '#9df0c4', { max: HALF - 236 });
      text(g, '金の印', X + 360, Y + 122, 17, DIM);
      for (let k = 0; k < 3; k += 1) drawSealPip(g, X + 374 + k * 40, Y + 150, 14, k < sealsOf(id));
      // 右：ほかのキャラと、全員の中でいちばんの記録
      box(g, x2, Y, HALF, H);
      text(g, others.length ? '他キャラでクリア済' : '他キャラは まだ未クリア', x2 + 24, Y + 38, 24, others.length ? '#ffd84a' : PALE, { font: DISP, w: 800 });
      const n = others.length, pitch = Math.min(58, (HALF - 40) / Math.max(1, n));
      others.forEach((c, i) => drawFace(g, c.id, x2 + 24 + pitch * (i + 0.5) - 3, Y + 80, pitch - 6));
      const best = (label, t, show, y) => text(g, `${label}：${t ? `${show(t.v)}（${t.c.name}）` : (state ? '記録なし' : '―')}`, x2 + 24, y, 20, t ? PALE : DIM, { max: HALF - 48 });
      best('最速記録', top.time, fmtTime, Y + 140); best('最高ランク', top.rank, (v) => v, Y + 172);
      // 下：ボス・難しさ・めやす
      const y3 = Y + H + 12, d = save.diff();
      box(g, X, y3, R - X, 52);
      const pair = (label, value, x, color, max) => { text(g, label, x, y3 + 33, 17, DIM); const w = g.measureText(label).width; text(g, value, x + w + 14, y3 + 34, 21, color, { max: max - w - 14 }); };
      const names = info.bosses.map((t) => bossName(t, id) || '？？？').join('・');
      pair('ボス', info.bosses.length ? `あり　${names}` : 'なし', X + 24, info.bosses.length ? '#ffa07a' : PALE, 370);
      pair('難しさ', `${d.name}（${DIFF_NOTE[d.id]}）`, X + 420, DIFF_COLOR[d.id], 400);
      pair('めやす', fmtTime(info.par), X + 860, PALE, 220);
      // 公式の決まりで明記が要るゲストの顔を出しているとき（src/icons.js の note）
      const notes = [...new Set([me, ...others].map((c) => faceNote(c.id)).filter(Boolean))];
      if (notes.length) over(g, notes.join('・'), X, 708, 14, DIM);
      g.restore();
      menu.draw(g);
    },
  };
}
