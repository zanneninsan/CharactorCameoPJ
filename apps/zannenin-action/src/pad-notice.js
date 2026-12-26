// 「ゲームパッドが使えます」の小さな知らせ。2026-12-26 追加（文・場所・秒数は仮）。
//
// 決まり：
// - 出すのは、その端末で1回だけ。はじめてパッドのボタンが押されたあと（ブラウザは、ボタンを1つ押すまで、つないであることを教えない）。
// - 出す場所は、ホームだけ。遊んでいる最中・演出・掛け合いに重ねないため。ほかの画面で押されたら、つぎにホームへ来たときに出す。
//   設定とサブメニューを開いている間は、隠して待つ。
// - 数秒で消える。絵を描くだけで、入力は受けない・止めない。
// - 読めるだけの間（read 秒）出たら「見た」と覚える。その前に画面が替わったら、つぎにホームへ来たとき、はじめから出し直す。
// - 割り当てを変えたことのある人には出さない（場所を、もう知っている）。
// - 印は、パッドの割り当てと同じく、ブラウザの設定の側に置く。記録（save.js）・記録の引っこし・クラウドには入らない。
import { BODY, DISP } from './fonts.js';
import { padOpt } from './pad.js';

const STORE = 'zannenin-action-pad-told';
export const PAD_NOTICE = {
  life: 7, read: 2.5,                         // 出している秒数、「見た」と数える秒数
  // ホームの、キャラの右下の空き。吹き出し（キャラの背丈で上下する。home.js の bubbleAt）と、更新のお知らせ（css の .za-update.home）をよける
  box: { x: 476, y: 454, w: 322, h: 138 },
  title: 'パッドが 使えます',
  lines: ['ボタンの割り当ては、', '設定 → 操作の設定 →', '「パッドの割り当て」で。'],
};

export function createPadNotice(app) {
  const { life, read, box, title, lines } = PAD_NOTICE;
  let told = false, due = false, t = 0, shown = false;
  try { told = localStorage.getItem(STORE) === '1'; } catch { /* 読めなければ、まだ、として扱う */ }
  const tell = () => { told = true; try { localStorage.setItem(STORE, '1'); } catch { /* 保存できなくても、この回のうちは出し直さない */ } };
  return {
    get shown() { return shown; }, // 動作確認用
    // covered：サブメニューが上に開いている
    update(dt, covered) {
      if (!due) {
        if (told || !app.input.padHeld.length) return;
        if (!padOpt.isDefault()) { tell(); return; }
        due = true;
      }
      shown = app.sceneName === 'home' && !app.scene.busy && !covered;
      if (!shown) { t = 0; if (told) due = false; return; }
      t += dt;
      if (!told && t >= read) tell();
      if (t >= life) { due = false; shown = false; }
    },
    draw(g) {
      if (!shown || app.sceneName !== 'home') return;
      const a = Math.min(1, t / 0.25, (life - t) / 0.4), { x, y, w, h } = box;
      if (a <= 0) return;
      g.save(); g.globalAlpha = a; g.translate(0, 14 * (1 - Math.min(1, t / 0.25)));
      g.fillStyle = 'rgba(21,18,23,0.94)'; g.strokeStyle = '#ffd84a'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill(); g.stroke();
      padIcon(g, x + 40, y + 30);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.font = `800 25px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(title, x + 74, y + 31);
      g.font = `700 20px ${BODY}`; g.fillStyle = '#fff3c4';
      lines.forEach((s, i) => g.fillText(s, x + 20, y + 64 + i * 27));
      g.restore();
    },
  };
}

// パッドの形（まん中が cx, cy。幅 44）
function padIcon(g, cx, cy) {
  g.save(); g.translate(cx, cy); g.fillStyle = '#ffd84a';
  g.beginPath(); g.moveTo(-12, -11); g.lineTo(12, -11); g.quadraticCurveTo(20, -11, 22, 3); g.quadraticCurveTo(23, 14, 17, 13); g.lineTo(9, 5); g.lineTo(-9, 5); g.lineTo(-17, 13); g.quadraticCurveTo(-23, 14, -22, 3); g.quadraticCurveTo(-20, -11, -12, -11); g.fill();
  g.fillStyle = '#151217'; g.fillRect(-14, -4.5, 9, 3); g.fillRect(-11, -7.5, 3, 9);
  for (const [x, y] of [[8, -6], [12, -2.5]]) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
