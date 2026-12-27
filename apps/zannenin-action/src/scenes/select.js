// ものがたりの話えらび。文言はすべて仮。
import { THEMES } from '../level.js';
import { assets, drawFrame } from '../assets.js';
import { createMenu } from '../ui.js';
import { save, whole } from '../save.js';
import { sealsOf, sealCount, SEAL_TOTAL, storiesOf, storiesWhole } from '../records.js';
import { drawSealPip } from '../seals.js';
import { STAGES, trainingLevel } from '../levels.js';
import { playerScale, menuFit } from '../player-look.js';
import { currentChar, charById } from '../characters.js';
import { tutorialParams } from '../tutorial.js';
import { tutorialFlag } from '../tutorial-flag.js';
import { startStory } from '../prologue.js';
import { backdrop, heading } from '../ui/screen.js';
import { storyParams, nearLast, loadLastBoss } from '../story-params.js';
import { fmtTime } from '../playtime.js';

export function createSelectScene(app) {
  let menu = null, tally = '';
  return {
    quick: true, // サブメニュー（src/quickmenu.js）
    enter() {
      const me = charById(save.data.char), all = whole(save.data);
      const mine = storiesOf(me.id), any = storiesWhole();
      tally = `話 ${mine}/${STAGES.length}${any > mine ? `（全員で ${any}）` : ''}`;
      const items = STAGES.map((s) => {
        const lv = s.make();
        const b = save.data.best[s.id], ab = all.best[s.id];
        return {
          label: lv.name,
          sub: save.data.cleared[s.id] ? `${b && b.luna ? '荒行　' : (b && b.hard ? '苦行　' : '')}${b && b.rank ? `ランク${b.rank}　` : '済　'}${b ? fmtTime(b.time) : ''}` : (all.cleared[s.id] ? `ほかのキャラで済${ab && ab.rank ? `　ランク${ab.rank}` : ''}` : `${THEMES[lv.theme].name}${s.tough > 1 ? '　敵が手ごわい' : ''}`), subShort: !save.data.cleared[s.id] && all.cleared[s.id] ? 'ほかで済' : '',
          seals: sealsOf(s.id),
          // 小話のある話は、始めるたびに、先に小話が流れる（src/prologue.js）
          onPick: () => startStory(app, s.id, storyParams(app, s.id)),
        };
      });
      // 先頭に、操作のおけいこ（チュートリアル）。いつでも、もう一度遊べる。
      items.unshift({ label: '操作のおけいこ', sub: tutorialFlag.how === 'clear' ? '修了　※ こちらが本編、という声もあります' : 'チュートリアル　世界一 ていねいに、操作を1つずつ', onPick: () => app.go('play', tutorialParams(app, { onExit: () => app.go('select') })) });
      // 最後の話を終えたキャラには、エンディングをもう一度見る行（第一章のエンディング。2026-12-24）。
      // save.data.ending：第十八話が最後だったころに終えた人（save.js）と、いちど見た人
      if (save.data.ending || save.data.cleared[STAGES[STAGES.length - 1].id]) items.push({ label: 'エンディング', sub: '第一章のしめくくりを、もう一度', onPick: () => app.go('ending', { back: 'select' }) });
      items.push({ label: '修行場', sub: '技を好きなだけ試す', onPick: () => app.go('play', { level: trainingLevel(), from: 'training', onExit: () => app.go('select') }) });
      items.push({ label: '布教所（強化）', sub: `金貨 ${save.data.coins}`, onPick: () => app.go('shop', { back: 'select' }) });
      items.push({ label: 'もどる', onPick: () => app.go('home') });
      // 話数が増えたので、画面に入る行数だけ見せて送る。開いたときは、まだ済んでいない最初の話に合わせる。
      // 上下に、指で押しやすい大きさの、送りの ▲▼ を置く（2026-12-25 ユーザー指定：1話減らして、押せる幅と矢印を大きく）
      menu = createMenu(app, items, { x: 90, y: 176, w: 720, lineH: 56, maxRows: 8, nav: 'bands', onCancel: () => app.go('home') });
      const firstOpen = STAGES.findIndex((s) => !save.data.cleared[s.id]);
      if (nearLast(firstOpen)) loadLastBoss();
      // （先頭に「操作のおけいこ」が1行あるので、話の行は1つ下。まだ済んでいない話が無ければ、第一話に合わせる）
      const at = Math.max(0, firstOpen) + 1;
      menu.index = at; menu.scroll = Math.max(0, Math.min(items.length - menu.maxRows, at - 3));
      app.audio.bgm('title');
    },
    exit() {},
    update() { menu.update(app.input); },
    draw(g) {
      backdrop(g);
      heading(g, 'ものがたり', `${tally}　金貨 ${save.data.coins}　金の印 ${sealCount()}/${SEAL_TOTAL}`, 366); // 366：上の中ほどの札（右端は 840）に掛からない幅
      menu.draw(g);
      // 各話の右に、金の印（3つ）
      for (let i = menu.scroll; i < Math.min(menu.items.length, menu.scroll + menu.maxRows); i += 1) {
        const it = menu.items[i];
        if (it.seals == null) continue;
        const y = menu.y + (i - menu.scroll) * menu.lineH + (menu.lineH - 8) / 2;
        for (let k = 0; k < 3; k += 1) drawSealPip(g, menu.x + menu.w + 26 + k * 24, y, 8, k < it.seals);
      }
      const C = currentChar(assets);
      drawFrame(g, `${C.skey}p-special`, 7, 1040, 660, playerScale('p-special', C, 7) * 2.4 * menuFit(C));
    },
  };
}
