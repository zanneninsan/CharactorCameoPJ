// 称号の一覧の画面。文言はすべて仮。
import { DISP, BODY } from '../fonts.js';
import { createMenu, padFit, HEAD_DODGE } from '../ui.js';
import { save, whole } from '../save.js';
import { talkName } from '../talk.js';
import { fmtPlay } from '../playtime.js';
import { MEDALS, medalCount, checkMedals, DEX, dexCount, sealCount, sealTotal, completion, charCompletion } from '../records.js';
import { charById } from '../characters.js';
import { backdrop, heading } from '../ui/screen.js';

// 称号の一覧。取れたものは金、まだのものは薄く出す（条件はいつでも読める）。
export function createMedalsScene(app) {
  let menu = null;
  const back = () => app.go('home', { at: 'medals' });
  return {
    enter() {
      if (checkMedals().length) save.store(); // プレイ時間の称号は、メニューにいる間にも届く
      menu = createMenu(app, [{ label: '図鑑を見る', sub: `${dexCount()}/${DEX.length}`, onPick: () => app.go('dex') }, { label: 'もどる', onPick: back }], { x: 960, y: 634, w: 260, lineH: 42, onCancel: back, fit: () => padFit(app, 100, 60), dodge: HEAD_DODGE });
      app.audio.bgm('title');
    },
    exit() {},
    // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）
    update() { padFit(app, 100, 60).point(() => menu.update(app.input)); },
    draw(g) {
      backdrop(g);
      heading(g, '称号', `${medalCount()} / ${MEDALS.length}`);
      g.save(); padFit(app, 100, 60).apply(g);
      const rows = Math.ceil(MEDALS.length / 2), rh = Math.min(50, 500 / rows), colW = 580, ck = Math.min(1, (rh - 4) / 28), fs = Math.min(21, rh - 5); // ck：印の大きさ、fs：名前の字の大きさ。称号が増えて行が細くなっても、上下がつながらないように
      MEDALS.forEach((m, i) => {
        const x = 60 + Math.floor(i / rows) * colW, y = 124 + (i % rows) * rh, have = !!save.data.medals[m.id];
        g.fillStyle = have ? 'rgba(212,167,44,0.16)' : 'rgba(21,18,23,0.6)'; g.fillRect(x, y, colW - 20, rh - 6);
        // 印：取れたら金の十字、まだなら枠だけ
        if (have) { g.fillStyle = '#ffd84a'; g.fillRect(x + 21, y + rh / 2 - 3 - 14 * ck, 5, 28 * ck); g.fillRect(x + 23.5 - 11.5 * ck, y + rh / 2 - 3 - 6 * ck, 23 * ck, 5 * ck); }
        else { g.strokeStyle = 'rgba(255,243,196,0.35)'; g.lineWidth = 2; g.strokeRect(x + 14, y + rh / 2 - 12, 18, 18); }
        g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.font = `800 ${fs}px ${DISP}`; g.fillStyle = have ? '#ffd84a' : 'rgba(255,243,196,0.55)'; g.fillText(m.name, x + 48, y + rh / 2 + 4);
        g.font = `700 15px ${BODY}`; g.fillStyle = have ? '#fff3c4' : 'rgba(255,243,196,0.5)'; g.fillText(m.desc, x + 214, y + rh / 2 + 3, colW - 238);
      });
      const tt = save.data.total;
      g.textAlign = 'left'; g.font = `800 20px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText('プレイ時間', 64, 650);
      g.font = `900 26px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(fmtPlay(save.data.time.all), 178, 651);
      g.font = `700 17px ${BODY}`; g.fillStyle = '#fff3c4';
      g.fillText(`倒した敵の合計 ${tt.kills}　　ひろった金貨の合計 ${tt.coins}　　話を終えた回数 ${tt.clears}`, 64, 680, 880);
      g.fillText(`達成率 全体 ${completion().pct}%・${talkName(charById(save.data.char))} ${charCompletion(charById(save.data.char).id).pct}%　　金の印（全員で） ${sealCount(whole(save.data))}/${sealTotal()}`, 400, 650, 544);
      menu.draw(g);
      g.restore();
    },
  };
}
