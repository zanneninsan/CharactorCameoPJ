// 題名の画面（ゲームを開いて、はじめに出る）。文言はすべて仮。
import { W, H } from '../level.js';
import { assets } from '../assets.js';
import { DISP, BODY, NUM, tracking, outlined } from '../fonts.js';
import { save } from '../save.js';
import { VERSION } from '../version.js';
import { CHARACTERS, charById } from '../characters.js';
import { cover } from '../ui/screen.js';

export const GAME_TITLE = '残念院さんアクション';

export function createTitleScene(app) {
  // 「はじめる」のボタン（見た目の置き場所。押すのは、画面のどこでもよい）
  const START = { x: 92, y: 420, w: 380, h: 92 };
  let t = 0;
  const start = () => { app.audio.sfx('ui_ok'); app.go('home', { hello: true }); };
  return {
    // どこを押しても始まるので、タッチのボタンは出さない（縦持ちは、画面の下に並ぶので、そのまま）
    touchHide: () => (app.portrait ? '' : 'cine'),
    enter() { t = 0; app.audio.bgm('title'); },
    exit() {},
    update(dt) {
      t += dt;
      const p = app.pointer;
      if (p.clicked || app.input.pressed('ok') || app.input.pressed('attack')) { p.clicked = false; start(); }
    },
    draw(g) {
      g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
      // 後ろの絵は、いま選んでいるキャラのもの（assets/ui/<key>title-kv.jpg。characters.js の stills に 'title-kv' を書いたキャラだけ。無ければ残念院さんの絵）
      // キャラ別の絵は、頭が切れないよう上端をそろえて置く
      // 題名は、動きの絵がそろう前に出る（0.13.3）。currentChar は絵がそろうまで残念院さんを返すので、ここでは選んであるキャラをじかに見る
      const own = assets.img(`${charById(save.data.char).key}title-kv`);
      cover(g, own || assets.img('title-kv'), 1, Math.sin(t * 0.3) * 6, !!own);
      const grad = g.createLinearGradient(0, 0, W * 0.7, 0);
      grad.addColorStop(0, 'rgba(21,18,23,0.92)'); grad.addColorStop(0.6, 'rgba(21,18,23,0.45)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      // 題字
      g.save();
      g.textAlign = 'left'; g.lineJoin = 'round';
      const logo = assets.img('logo-title');
      if (logo) {
        // 題名ロゴ（画像）。出だしは大きく現れて収まり、そのあとはゆっくり光が脈打つ。
        const k = Math.min(1, t / 0.4), e = 1 - (1 - k) * (1 - k);
        const lw = 520 * (1.5 - 0.5 * e), lh = lw * logo.height / logo.width;
        const cx = 64 + 260, cy = 20 + 124;
        g.globalAlpha = e;
        g.shadowColor = 'rgba(255,216,74,0.6)'; g.shadowBlur = 22 + Math.sin(t * 2.2) * 10;
        g.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh);
        g.shadowBlur = 0; g.globalAlpha = Math.min(1, Math.max(0, (t - 0.35) / 0.3));
        g.font = `800 22px ${DISP}`; tracking(g, 7); outlined(g, '満足教 開祖の 概念兵器活劇', 92, 296, '#ffd84a', 6); tracking(g, 0);
        g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)'; g.fillText('（仮題・開発中）', 470, 296);
        g.restore();
        g.save();
      }
      if (!logo) {
      g.font = `800 30px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText('満足教 開祖の 概念兵器活劇', 94, 108);
      g.font = `800 84px ${DISP}`;
      g.lineWidth = 12; g.strokeStyle = '#151217'; g.strokeText(GAME_TITLE, 86, 200);
      const tg = g.createLinearGradient(0, 130, 0, 205); tg.addColorStop(0, '#fff3c4'); tg.addColorStop(0.55, '#ffd84a'); tg.addColorStop(1, '#b8860b');
      g.fillStyle = tg; g.fillText(GAME_TITLE, 86, 200);
      g.font = `700 18px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText('（仮題・開発中）', 96, 236);
      }
      g.restore();
      // 「はじめる」。押せる物と分かるように、ゆっくり光る
      {
        const { x, y, w, h } = START, k = Math.min(1, Math.max(0, (t - 0.45) / 0.35)), glow = 0.5 + 0.5 * Math.sin(t * 2.4);
        g.save(); g.globalAlpha = k; g.translate(0, (1 - k) * 14);
        g.shadowColor = `rgba(255,216,74,${0.35 + glow * 0.35})`; g.shadowBlur = 18 + glow * 14;
        const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, '#ffe27a'); f.addColorStop(0.5, '#e2b53a'); f.addColorStop(1, '#b8860b');
        g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
        g.shadowBlur = 0; g.strokeStyle = 'rgba(21,18,23,0.55)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x + 6, y + 6, w - 12, h - 12, 6); g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#151217';
        g.font = `800 42px ${DISP}`; tracking(g, 12); g.fillText('はじめる', x + w / 2 + 6, y + h / 2 + 2); tracking(g, 0);
        g.restore();
      }
      // 左下：権利の一言（キャラの定義の fanwork。ゲストの公式の決まりで、公開ページに明記が要る。消さない）。
      // 題名の絵の人物から離して、左下に置く
      const fan = CHARACTERS.filter((c) => c.fanwork).map((c) => c.fanwork).join('・');
      if (fan) {
        g.save(); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 16px ${BODY}`;
        outlined(g, `${fan}を含みます`, 94, 709, 'rgba(255,243,196,0.95)', 4); g.restore();
      }
      // 右上：バージョン番号（src/version.js）
      g.save();
      g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.font = `900 15px ${NUM}`; tracking(g, 1);
      outlined(g, `VER ${VERSION}`, W - 22, 30, 'rgba(255,243,196,0.9)', 4);
      tracking(g, 0);
      g.restore();
    },
  };
}
