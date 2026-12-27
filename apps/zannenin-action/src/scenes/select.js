// ものがたりの話えらび。文言はすべて仮。
// 章が2つ以上出ているとき（src/chapters.js）は、右上に章の札が出る。札を押すか、←→ で替える。第一章だけのときは、札は出ない。
import { THEMES, W } from '../level.js';
import { DISP } from '../fonts.js';
import { TOUCH_CAPABLE } from '../input.js';
import { assets, drawFrame } from '../assets.js';
import { createMenu } from '../ui.js';
import { save, whole } from '../save.js';
import { sealsOf, sealCount } from '../records.js';
import { drawSealPip } from '../seals.js';
import { trainingLevel } from '../levels.js';
import { chapters, chapterOpen, currentChapter, doneIn, LOCKED_NOTE } from '../chapters.js';
import { playerScale, menuFit } from '../player-look.js';
import { currentChar } from '../characters.js';
import { tutorialParams } from '../tutorial.js';
import { tutorialFlag } from '../tutorial-flag.js';
import { startStory } from '../prologue.js';
import { backdrop, heading } from '../ui/screen.js';
import { storyParams, nearLast, loadLastBoss } from '../story-params.js';
import { fmtTime } from '../playtime.js';

// 話の名前の、章の札で分かる所を省く（「第二章 第一話　…」→「第一話　…」）
const shortName = (ch, name) => (name.startsWith(`${ch.name} `) ? name.slice(ch.name.length + 1) : name);

export function createSelectScene(app) {
  let menu = null, tally = '', ch = null, next = null; // ch：開いている章（画面を離れても覚えている）、next：そのときの、つぎの話の章。進んで章が替わったら、そちらを開く
  // 章の札。右端は、スマホの横持ちでは、右上の全画面のボタンをよける
  const tabs = () => { const l = chapters(), right = TOUCH_CAPABLE && !app.portrait ? 1156 : W - 64, w = (right - 900 + 8) / l.length; return l.length < 2 ? [] : l.map((c, i) => ({ c, x: 900 + i * w, y: 112, w: w - 8, h: 46 })); };
  const turn = (c) => { if (c === ch) return; ch = c; app.audio.sfx('ui_move'); build(); };
  function build() {
    const all = whole(save.data), first = ch.id === 1, open = chapterOpen(ch, save.data);
    const mine = doneIn(ch, save.data), any = doneIn(ch, all);
    tally = `話 ${mine}/${ch.stages.length}${any > mine ? `（全員で ${any}）` : ''}`;
    const items = !open ? [{ label: ch.name, sub: LOCKED_NOTE, disabled: true }] : ch.stages.map((s) => {
      const lv = s.make();
      const b = save.data.best[s.id], ab = all.best[s.id];
      return {
        label: shortName(ch, lv.name),
        sub: save.data.cleared[s.id] ? `${b && b.luna ? '荒行　' : (b && b.hard ? '苦行　' : '')}${b && b.rank ? `ランク${b.rank}　` : '済　'}${b ? fmtTime(b.time) : ''}` : (all.cleared[s.id] ? `ほかのキャラで済${ab && ab.rank ? `　ランク${ab.rank}` : ''}` : `${THEMES[lv.theme].name}${s.tough > 1 ? '　敵が手ごわい' : ''}`), subShort: !save.data.cleared[s.id] && all.cleared[s.id] ? 'ほかで済' : '',
        seals: sealsOf(s.id),
        // 小話のある話は、始めるたびに、先に小話が流れる（src/prologue.js）
        onPick: () => startStory(app, s.id, storyParams(app, s.id)),
      };
    });
    // 先頭に、操作のおけいこ（チュートリアル）。いつでも、もう一度遊べる。
    if (first) items.unshift({ label: '操作のおけいこ', sub: tutorialFlag.how === 'clear' ? '修了　※ こちらが本編、という声もあります' : 'チュートリアル　世界一 ていねいに、操作を1つずつ', onPick: () => app.go('play', tutorialParams(app, { onExit: () => app.go('select') })) });
    // 最後の話を終えたキャラには、エンディングをもう一度見る行（第一章のエンディング。2026-12-24）。
    // save.data.ending：第十八話が最後だったころに終えた人（save.js）と、いちど見た人
    if (first && (save.data.ending || save.data.cleared[ch.stages.at(-1).id])) items.push({ label: 'エンディング', sub: '第一章のしめくくりを、もう一度', onPick: () => app.go('ending', { back: 'select' }) });
    if (open) items.push({ label: '修行場', sub: '技を好きなだけ試す', onPick: () => app.go('play', { level: trainingLevel(), from: 'training', onExit: () => app.go('select') }) });
    if (open) items.push({ label: '布教所（強化）', sub: `金貨 ${save.data.coins}`, onPick: () => app.go('shop', { back: 'select' }) });
    items.push({ label: 'もどる', onPick: () => app.go('home') });
    // 話数が増えたので、画面に入る行数だけ見せて送る。開いたときは、まだ済んでいない最初の話に合わせる。
    // 上下に、指で押しやすい大きさの、送りの ▲▼ を置く（2026-12-25 ユーザー指定：1話減らして、押せる幅と矢印を大きく）
    menu = createMenu(app, items, { x: 90, y: 176, w: 720, lineH: 56, maxRows: 8, nav: 'bands', onCancel: () => app.go('home') });
    const firstOpen = ch.stages.findIndex((s) => !save.data.cleared[s.id]);
    if (first && nearLast(firstOpen)) loadLastBoss();
    // （先頭に「操作のおけいこ」が1行あるので、話の行は1つ下。まだ済んでいない話が無ければ、第一話に合わせる）
    const at = Math.max(0, firstOpen) + 1 - (first || !open ? 0 : 1);
    menu.index = at; menu.scroll = Math.max(0, Math.min(items.length - menu.maxRows, at - 3));
  }
  return {
    quick: true, // サブメニュー（src/quickmenu.js）
    get chapter() { return ch ? ch.id : 0; }, get tabs() { return tabs(); }, get menu() { return menu; }, // 動作確認用
    enter() {
      const now = currentChapter(save.data);
      if (!ch || now !== next || !chapters().includes(ch)) ch = now;
      next = now;
      build();
      app.audio.bgm('title');
    },
    exit() {},
    update() {
      const l = tabs(), p = app.pointer, input = app.input;
      if (l.length) {
        const hit = p.clicked && l.find((b) => p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 10 && p.y <= b.y + b.h + 10);
        if (hit) { p.clicked = false; turn(hit.c); return; }
        const d = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), to = l[l.findIndex((b) => b.c === ch) + d];
        if (d) { if (to) turn(to.c); return; }
      }
      menu.update(input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'ものがたり', `${tally}　金貨 ${save.data.coins}　金の印 ${sealCount(save.data, ch.stages)}/${ch.stages.length * 3}`, 366); // 366：上の中ほどの札（右端は 840）に掛からない幅
      for (const b of tabs()) {
        const on = b.c === ch;
        g.fillStyle = on ? '#d4a72c' : 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill(); g.strokeStyle = on ? '#ffd84a' : 'rgba(212,167,44,0.6)'; g.lineWidth = 2; g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 20px ${DISP}`; g.fillStyle = on ? '#151217' : '#fff3c4'; g.fillText(b.c.name, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 14);
      }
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
