// ものがたりの話えらび。文言はすべて仮。
// 右上に章の札（src/chapters.js）。札を押すか、←→ で替える。
import { W } from '../level.js';
import { DISP } from '../fonts.js';
import { TOUCH_CAPABLE } from '../input.js';
import { assets, drawFrame } from '../assets.js';
import { createMenu } from '../ui.js';
import { save, whole } from '../save.js';
import { sealsOf, sealCount } from '../records.js';
import { drawSealPip } from '../seals.js';
import { trainingLevel } from '../levels.js';
import { CHAPTERS, chapterOpen, chapterOf, currentChapter, doneIn, LOCKED_NOTE } from '../chapters.js';
import { playerScale, menuFit } from '../player-look.js';
import { currentChar } from '../characters.js';
import { tutorialParams } from '../tutorial.js';
import { tutorialFlag } from '../tutorial-flag.js';
import { backdrop, heading } from '../ui/screen.js';
import { nearLast, loadLastBoss } from '../story-params.js';
import { storyState, STATE_NOTE, STATE_SHORT } from '../story-notes.js';
import { fmtTime } from '../playtime.js';

// 話の名前の、章の札で分かる所を省く（「第二章 第一話　…」→「第一話　…」）
const shortName = (ch, name) => (name.startsWith(`${ch.name} `) ? name.slice(ch.name.length + 1) : name);

export function createSelectScene(app) {
  let menu = null, tally = '', ch = null, next = null; // ch：開いている章（画面を離れても覚えている）、next：そのときの、つぎの話の章。進んで章が替わったら、そちらを開く
  // 章の札。右端は、スマホの横持ちでは、右上の全画面のボタンをよける
  const tabs = () => { const right = TOUCH_CAPABLE && !app.portrait ? 1156 : W - 64, w = (right - 900 + 8) / CHAPTERS.length; return CHAPTERS.map((c, i) => ({ c, x: 900 + i * w, y: 112, w: w - 8, h: 46 })); };
  const turn = (c) => { if (c === ch) return; ch = c; app.audio.sfx('ui_move'); build(); };
  // p.at・p.scroll：話のくわしい画面から戻ったとき、元の行（話のID）と送りの位置へ
  function build(p) {
    const first = ch.id === 1, open = chapterOpen(ch, save.data);
    const mine = doneIn(ch, save.data), any = doneIn(ch, whole(save.data));
    tally = `話 ${mine}/${ch.stages.length}${any > mine ? `（全員で ${any}）` : ''}`;
    const items = !open ? [{ label: ch.name, sub: LOCKED_NOTE, disabled: true }] : ch.stages.map((s) => {
      const lv = s.make();
      const b = save.data.best[s.id] || {}, state = storyState(s.id);
      // 右の字：選んでいるキャラが終えた話は、その成績。まだなら、ほかのキャラが終えたか、だれもまだか。舞台の名前は出さない（2026-12-28 ユーザー指定）
      const hard = b.luna ? '荒行' : (b.hard ? '苦行' : ''), done = b.rank ? `ランク${b.rank}` : '済';
      return {
        label: shortName(ch, lv.name), id: s.id,
        sub: state === 'mine' ? [hard, done, b.time && fmtTime(b.time)].filter(Boolean).join('　') : STATE_NOTE[state],
        subShort: state === 'mine' ? (hard ? `${hard}${b.rank || '済'}` : done) : STATE_SHORT[state], // せまい画面では「苦行A」「ランクA」まで詰める
        seals: sealsOf(s.id),
        // 始める前に、話のくわしい画面をはさむ（src/scenes/storyinfo.js）
        onPick: () => app.go('storyinfo', { id: s.id, scroll: menu.scroll }),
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
    menu = createMenu(app, items, { x: 90, y: 176, w: 720, lineH: 56, maxRows: 8, nav: 'bands', shortAll: true, onCancel: () => app.go('home') });
    const firstOpen = ch.stages.findIndex((s) => !save.data.cleared[s.id]);
    if (first && nearLast(firstOpen)) loadLastBoss();
    // 第一章は、先頭に「操作のおけいこ」が1行あるので、話の行は1つ下。まだ済んでいない話が無ければ、第一話に合わせる。開いていない章は「もどる」に合わせる
    const from = p && p.at ? items.findIndex((i) => i.id === p.at) : -1, at = from >= 0 ? from : Math.max(0, firstOpen) + (first || !open ? 1 : 0);
    const top = from >= 0 && p.scroll != null ? Math.max(at - menu.maxRows + 1, Math.min(at, p.scroll)) : at - 3;
    menu.index = at; menu.scroll = Math.max(0, Math.min(items.length - menu.maxRows, top));
  }
  return {
    quick: true, // サブメニュー（src/quickmenu.js）
    get chapter() { return ch ? ch.id : 0; }, get tabs() { return tabs(); }, get menu() { return menu; }, // 動作確認用
    enter(p) {
      const now = currentChapter(save.data), back = p && p.at ? chapterOf(p.at) : null;
      if (back) ch = back; else if (!ch || now !== next || !chapterOpen(ch, save.data)) ch = now; // 開いていない章は、覚えておかない
      next = now;
      build(p);
      app.audio.bgm('title');
    },
    exit() {},
    update() {
      const l = tabs(), p = app.pointer, input = app.input;
      const hit = p.clicked && l.find((b) => p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 10 && p.y <= b.y + b.h + 10);
      if (hit) { p.clicked = false; turn(hit.c); return; }
      const d = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0), to = CHAPTERS[CHAPTERS.indexOf(ch) + d];
      if (d) { if (to) turn(to); return; }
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
