// ゲームオーバーの画面。残機を使い切ってやられたときに出る（play.js）。文言はすべて仮。
// 絵はキャラごとの1枚（assets/ui/<key>result-over.jpg）。無いキャラは、ダウンのコマを大きく出す。
// 見出しの言葉もキャラごと（characters.js の fx.overWord。絵で持っている言葉は絵で、無い言葉は書体で描く）。
import { W, H } from './level.js';
import { assets, drawFrame } from './assets.js';
import { save, DIFFS } from './save.js';
import { createMenu, padEdge } from './ui.js';
import { DISP, BODY, NUM, tracking, outlined, drawWord, wordSize } from './fonts.js';
import { currentChar } from './characters.js';
import { say } from './voice.js';

// 画面の下に1つ出す手引き
const HINTS = [
  '布教所で、体力の上限を上げられる。',
  '難しさを下げると、残機が増えて、受ける傷が浅くなる。',
  'ダッシュの間は、敵の攻撃をすり抜ける。',
  'レベルが上がると、体力と攻撃力が増える。経験値は、やられても残る。',
  'ラーメンは体力を3割ほど、アイスティーはすべて回復する。',
  '中間の鐘を鳴らしておくと、やられたときにそこから続けられる。',
];
const HINT_LUNA = 'ルナティックでは、離れて倒した敵が撃ち返す。近くで倒せば撃ち返さない。';

function fmtTime(sec) { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export function createGameOverScene(app) {
  let menu = null, p = null, t = 0, stamped = false, bgmOn = false, C = null, hint = '', dust = [];
  const diffLabel = () => `難しさ：${save.diff().name}`;
  const diffSub = () => `残機 ${save.diff().lives}`;
  return {
    enter(params) {
      p = params; t = 0; stamped = false; bgmOn = false; C = currentChar(assets);
      const items = [
        { label: 'もう一度いどむ', sub: '最初から', onPick: () => p.retry() },
        // 難しさは、この場で変えられる（つぎの挑戦から効く）
        { label: diffLabel(), sub: diffSub(), onPick: (it) => {
          const i = DIFFS.findIndex((x) => x.id === save.diff().id);
          save.data.diff = DIFFS[(i + 1) % DIFFS.length].id; save.store();
          it.label = diffLabel(); it.sub = diffSub();
        } },
      ];
      if (p.from === 'story') items.push({ label: '布教所（強化）', sub: `金貨 ${save.data.coins}`, onPick: () => app.go('shop', { back: 'select' }) });
      items.push({ label: p.from === 'editor' ? 'エディタへ戻る' : 'やめる', onPick: () => (p.onExit ? p.onExit() : app.go('title')) });
      menu = createMenu(app, items, { x: 90, y: 404, w: 440, lineH: 56, cancelTo: items[items.length - 1].label });
      const pool = save.diff().luna ? [...HINTS, HINT_LUNA, HINT_LUNA] : HINTS;
      hint = pool[Math.floor(Math.random() * pool.length)];
      // 光の中を落ちる、ほこり
      dust = [];
      for (let i = 0; i < 26; i += 1) dust.push({ x: 640 + Math.random() * 620, y: Math.random() * H, v: 6 + Math.random() * 14, r: 0.8 + Math.random() * 1.6, ph: Math.random() * 6 });
    },
    exit() {},
    update(dt) {
      t += dt;
      for (const d of dust) { d.y += d.v * dt; if (d.y > H + 4) { d.y = -4; d.x = 640 + Math.random() * 620; } }
      // 見出しが押される音 → 少しして、静かな曲
      if (!stamped && t > 0.7) { stamped = true; app.audio.sfx('over_stamp'); say(C, 'over'); }
      if (!bgmOn && t > 1.3 && app.sceneName === 'gameover') { bgmOn = true; app.audio.bgm('gameover'); }
      // 押しっぱなしのボタンで、出たとたんに選んでしまわないよう、少し待ってから受ける
      if (t > 1.4) menu.update(app.input);
    },
    draw(g) {
      g.fillStyle = '#05060c'; g.fillRect(0, 0, W, H);
      const img = assets.img(`${C.key}result-over`);
      const fade = Math.min(1, t / 0.9);
      if (img) {
        // 絵は高さに合わせて右へ寄せ、全身を見せる（横長3:2の絵。左は暗いので、画面の左とつながる）。ゆっくり引いていく。
        const zk = Math.min(1, t / 2.6), z = 1.05 - 0.05 * (1 - (1 - zk) ** 3);
        const s = (H / img.height) * z;
        const dw = img.width * s, dh = img.height * s;
        const dx = W - dw + (dw - (H / img.height) * img.width) * 0.3, dy = (H - dh) * 0.5;
        g.save(); g.globalAlpha = fade;
        g.drawImage(img, dx, dy, dw, dh);
        g.restore();
        // 絵の左の端を、地の色へなじませる
        const eg = g.createLinearGradient(dx, 0, dx + 200, 0);
        eg.addColorStop(0, 'rgba(5,6,12,1)'); eg.addColorStop(1, 'rgba(5,6,12,0)');
        g.fillStyle = eg; g.fillRect(0, 0, dx + 200, H);
      } else {
        // 絵の無いキャラ：上からの弱い光の中に、ダウンのコマ
        g.save(); g.globalAlpha = fade;
        const gr = g.createRadialGradient(930, 300, 40, 930, 420, 460);
        gr.addColorStop(0, 'rgba(96,118,180,0.55)'); gr.addColorStop(1, 'rgba(5,6,12,0)');
        g.fillStyle = gr; g.fillRect(480, 0, 800, H);
        g.fillStyle = 'rgba(120,140,200,0.16)'; g.beginPath(); g.ellipse(930, 632, 250, 26, 0, 0, Math.PI * 2); g.fill();
        const sh = assets.sheet(`${C.skey}p-move`);
        if (sh) drawFrame(g, `${C.skey}p-move`, 7, 930, 632, 500 / sh.ch);
        g.restore();
      }
      // ほこり
      g.save();
      for (const d of dust) { g.globalAlpha = fade * (0.18 + 0.14 * Math.sin(t * 1.3 + d.ph)); g.fillStyle = '#cfe0ff'; g.beginPath(); g.arc(d.x + Math.sin(t * 0.6 + d.ph) * 8, d.y, d.r, 0, Math.PI * 2); g.fill(); }
      g.restore();
      // 左を暗く落として、字を載せる
      const grad = g.createLinearGradient(0, 0, W * 0.72, 0);
      grad.addColorStop(0, 'rgba(5,6,12,0.96)'); grad.addColorStop(0.62, 'rgba(5,6,12,0.62)'); grad.addColorStop(1, 'rgba(5,6,12,0)');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      // 見出し：大きく出て、押しつけるように収まる
      const word = (C.fx && C.fx.overWord) || 'ゲームオーバー';
      if (t > 0.7) {
        const pk = Math.min(1, (t - 0.7) / 0.16);
        if (wordSize(word, 120)) drawWord(g, word, 74, 152, 120 * (1.45 - 0.45 * pk), 'left', pk);
        else { g.save(); g.globalAlpha = pk; g.font = `800 ${word.length > 4 ? 60 : 84}px ${DISP}`; tracking(g, 3); outlined(g, word, 86, 132, '#dfe6f5', 9); tracking(g, 0); g.restore(); }
      }
      if (t > 1.0) {
        const k = Math.min(1, (t - 1.0) / 0.3);
        g.save(); g.globalAlpha = k;
        g.font = `800 17px ${DISP}`; tracking(g, 9); g.fillStyle = '#8fa0c0'; g.fillText('GAME OVER', 94, 190);
        const gw = g.measureText('GAME OVER').width; tracking(g, 0);
        g.fillStyle = 'rgba(143,160,192,0.5)'; g.fillRect(94 + gw + 14, 184, Math.max(0, 470 - (94 + gw + 14)), 1);
        g.fillStyle = '#dfe6f5'; g.font = `800 26px ${DISP}`; tracking(g, 3); g.fillText(p.stats.name, 92, 228); tracking(g, 0);
        const s = p.stats;
        const rows = [['進んだ時間', fmtTime(s.time)], ['倒した数', s.kills], ['金貨', s.coins]];
        rows.forEach((r, i) => {
          const y = 272 + i * 34;
          g.font = `800 20px ${DISP}`; g.fillStyle = '#8fa0c0'; g.textAlign = 'left'; tracking(g, 2); g.fillText(r[0], 96, y); tracking(g, 0);
          g.fillStyle = 'rgba(143,160,192,0.3)'; g.fillRect(96, y + 9, 374, 1);
          g.font = `900 25px ${NUM}`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(String(r[1]), 470, y + 1);
        });
        g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(223,230,245,0.78)';
        // 横持ちのスマホで、移動スティックに掛かる文は、その分だけ右から書く（下の手引きも）
        g.fillText('経験値と金貨は、そのまま持ち帰れる。', Math.max(96, Math.round(padEdge(app, 366, 388))), 382);
        g.restore();
      }
      if (t > 1.4) {
        menu.draw(g);
        g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 16px ${BODY}`;
        const hx = Math.max(92, Math.round(padEdge(app, 652, 674)));
        g.fillStyle = '#8fa0c0'; g.fillText('手引き', hx, 668);
        g.fillStyle = '#dfe6f5'; g.fillText(hint, hx + 58, 668);
      }
    },
  };
}
