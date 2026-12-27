// タイトル、ステージ選択、布教所（強化）、自作ステージ一覧、結果の各画面。文言はすべて仮。
import { W, H, THEMES, normalizeLevel } from './level.js';
import { lintRaw, lintLevel } from './stage-check.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, NUM, tracking, outlined, drawWord, wordSize } from './fonts.js';
import { createMenu, padEdge, padFit, btnEdge, HEAD_DODGE, extMark, EXT_NOTE } from './ui.js';
import { nextDiff, DIFF_NOTE } from './quickmenu.js';
import { save, skillsOf, whole, DIFFS } from './save.js';
import { MODE_POWER } from './balance.js';
import { VERSION } from './version.js';
import { talkName } from './talk.js';
import { fmtPlay } from './playtime.js';
import { GOAL_WAVE, goalLeft, survivalNote } from './survival.js';
import { MEDALS, RANK_COLOR, RANK_FULL, COMBO_FULL, medalCount, checkMedals, DEX, DEX_NOTE, dexCount, dexStagesOf, sealsOf, sealCount, SEAL_TOTAL, completion, charCompletion, storiesOf, storiesWhole, bestNote, shortNote } from './records.js';
import { drawSealPip } from './seals.js';
import { STAGES, stageLevel, stagePar, trainingLevel, rushLevel, survivalLevel, dailyLevel, dailySeed, randomLevel, specialLevel, SPECIAL_PAR, special2Level, SPECIAL2_PAR } from './levels.js';
import { listUserLevels, loadUserLevel, decodeShare, userStages, STAGE_MAX } from './userlevels.js';
import { playerScale, idleFrame, lookReady, loadLook } from './player.js';
import { CHARACTERS, BASE_STAND_H, currentChar, setChar, skillName, skillDesc, charById, colorsOf, colorOpen, colorOf, setColor, hiddenChar } from './characters.js';
import { featCount } from './feats.js';
import { BOARD, CLOSE_HIT, drawFeatsRow, drawFeatsBoard } from './feats-board.js';
import { watchDevice, menuButton } from './ctltext.js';
import { TOUCH_CAPABLE } from './input.js';
import { createCharQueue, createAhead } from './char-queue.js';
import { say, warmVoice } from './voice.js';
import { tutorialParams } from './tutorial.js';
import { tutorialFlag } from './tutorial-flag.js';
import { askText } from './dialog.js';
import { cloud } from './cloud.js';
import { drawGachaNote } from './gacha-scene.js';
import { startStory } from './prologue.js';
import { TRICKS } from './trick-levels.js';
import { hasPickEntry, warmEntry } from './entry.js';
import { resultPlan, QUIET as RESULT_QUIET } from './result-show.js';
import { createShare, openPage } from './share.js';
import { RIVALS, rivalStage, metCount, rivalArt, rivalLink } from './dex-rivals.js';
import { creditOf } from './credits.js';

export const GAME_TITLE = '残念院さんアクション';

function cover(g, img, alpha = 1, dx = 0, top = false) {
  if (!img) return;
  const s = Math.max(W / img.width, H / img.height);
  g.save(); g.globalAlpha = alpha;
  // top=true のときは上端をそろえる（頭が切れないように）
  g.drawImage(img, (W - img.width * s) / 2 + dx, top ? 0 : (H - img.height * s) / 2, img.width * s, img.height * s);
  g.restore();
}
export function backdrop(g, t) {
  g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
  cover(g, assets.img('title-kv'), 0.28);
  g.fillStyle = 'rgba(21,18,23,0.55)'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d4a72c'; g.fillRect(0, 96, W, 2);
  void t;
}
export function heading(g, text, sub, max = 0) {
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  // 見出しの頭に、金の十字
  g.fillStyle = '#d4a72c'; g.fillRect(64, 30, 6, 46); g.fillRect(50, 42, 34, 6);
  g.font = `800 46px ${DISP}`; tracking(g, 6); outlined(g, text, 100, 72, '#ffd84a', 8); tracking(g, 0);
  if (sub) { // max：右の字の幅の上限。超えるなら、字を小さくする
    g.font = `700 18px ${BODY}`; const w = g.measureText(sub).width; if (max && w > max) g.font = `700 ${Math.max(12, Math.floor((18 * max) / w))}px ${BODY}`;
    g.textAlign = 'right'; outlined(g, sub, W - 60, 70, '#fff3c4', 4);
  }
}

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

// ものがたりの話を始めるときに、遊びの画面へ渡す物。back：やめたとき・終えたときの戻り先（話えらび。ホームのカードから始めた回は、ホーム）
export const storyParams = (app, id, back = 'select') => ({ level: stageLevel(id), from: 'story', stageId: id, par: stagePar(id), back, onExit: () => app.go(back) });
// 第一章のラスボス（うーぱ）の絵は、第十八話まで来てから読む（はじめから読むには大きいので）。間に合わなければ、boss-upa.js が読む
export const nearLast = (firstOpen) => firstOpen < 0 || firstOpen >= STAGES.length - 2;
export function loadLastBoss() { const c = hiddenChar('upa'); if (c && !assets.charReady(c.key)) assets.loadChar(c.key); }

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

export function createShopScene(app) {
  let menu = null, back = 'home', note = '', asking = false;
  // 買いものや強化で取れた称号を、ひとことで知らせる
  function medalNote() {
    const got = checkMedals();
    if (got.length) { save.store(); note += `　称号「${got.map((m) => m.name).join('」「')}」`; app.audio.sfx('medal'); }
  }
  function build(keep) {
    const skills = skillsOf(currentChar(assets));
    const items = skills.map((sk) => {
      const have = save.skill(sk.id);
      const full = have >= sk.max;
      return {
        label: skillName(currentChar(assets), sk) + (sk.max > 1 ? `　${have}/${sk.max}` : ''),
        sub: full ? '習得済み' : `金貨 ${sk.price}`,
        sk,
        disabled: false,
        onPick: () => {
          if (full) { note = 'もう覚えている。'; app.audio.sfx('ui_cancel'); return; }
          if (save.data.coins < sk.price) { note = '金貨が足りない。'; app.audio.sfx('ui_cancel'); return; }
          save.data.coins -= sk.price; save.learn(sk.id, have + 1); save.store();
          app.audio.sfx('levelup'); say(currentChar(assets), 'buy'); note = `「${skillName(currentChar(assets), sk)}」を授かった。`;
          medalNote();
          build(menu.index);
        },
      };
    });
    items.push({ label: '全部授かる（開発中のお試し）', sub: '無料', sk: { name: 'お試し', desc: 'いまのキャラが、技と強化を\nすべて覚えた状態にする。確認用。' }, onPick: () => {
      for (const sk of skills) save.learn(sk.id, sk.max);
      save.store(); app.audio.sfx('levelup'); note = 'すべて授かった。'; medalNote(); build(menu.index);
    } });
    items.push({ label: 'さいしょからやり直す（記録を消す）', sk: { name: '記録を消す', desc: '全キャラのレベル・技・金貨・記録を消す。\n選ぶと、確認の画面が出る。' }, onPick: () => askReset(menu.index) });
    items.push({ label: 'もどる', onPick: () => app.go(back) });
    menu = createMenu(app, items, { x: 90, y: 118, w: 640, lineH: Math.min(45, Math.floor(585 / items.length)), onCancel: () => app.go(back) });
    if (keep != null) menu.index = keep;
  }
  // 記録を消す前の確認。ブラウザのダイアログ（window.confirm）は使わない：全画面が解け、スマホでは、押している途中で
  // 開くために「離した」が届かず、そのあと どこを触っても同じ確認が出つづけた（2026-12-23 の報告。src/dialog.js の頭の説明）。
  // 「やめる」を先頭に置く：同じ場所をもう一度押しても（決定の二度押し・同じ行の二度タップ）、記録は消えない。
  function askReset(at) {
    const done = (msg) => { asking = false; note = msg; build(at); };
    asking = true; note = '記録を消すと、元には戻せない。';
    menu = createMenu(app, [
      { label: 'やめる', sub: '記録を残す', sk: { name: '記録を消しますか？', desc: 'いまの記録を、このまま残す。' }, onPick: () => done('やめた。記録はそのまま。') },
      { label: '記録をすべて消す', sub: '元に戻せない', sk: { name: '記録を消しますか？', desc: `全キャラのレベル・技・金貨・記録を消す。\n使うキャラと難しさは残る。${cloud.on ? '\nログイン中なので、クラウドの記録も消える。' : ''}` }, onPick: () => { save.reset(); cloud.wiped(); done('記録を消した。'); } },
    ], { x: 90, y: 118, w: 640, lineH: 45, onCancel: () => done('やめた。記録はそのまま。') });
  }
  return {
    // サブメニュー（確認の途中は出さない）。キャラクターの画面から戻るとき、戻り先（back）を持ったまま入り直す
    quick: () => (asking ? null : { params: { back } }),
    enter(p) { back = (p && p.back) || 'home'; asking = false; note = '技と力はキャラごと。金貨は全員で1つ。'; build(); app.audio.bgm('shop'); },
    exit() {},
    update() { menu.update(app.input); },
    draw(g) {
      backdrop(g);
      // いまのキャラの名前は、見出しの帯の札（サブメニュー）に出る。確認の途中は札が出ないので、ここに書く
      heading(g, asking ? '布教所　記録を消す' : '布教所', `${asking ? `${currentChar(assets).name}　` : ''}レベル ${save.data.lv}　金貨 ${save.data.coins}`);
      menu.draw(g);
      const it = menu.items[menu.index];
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(770, 130, 450, 200);
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(770, 130, 450, 200);
      g.fillStyle = '#ffd84a'; g.font = `800 28px ${DISP}`; g.textAlign = 'left'; tracking(g, 3);
      g.fillText(it && it.sk ? skillName(currentChar(assets), it.sk) : '', 794, 176); tracking(g, 0);
      g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`;
      // 技の説明（キャラごとに中身が違う技は、そのキャラの説明。\n で2行）
      (it && it.sk ? skillDesc(currentChar(assets), it.sk) : '').split('\n').forEach((ln, i) => g.fillText(ln, 794, 214 + i * 27));
      g.fillStyle = asking ? '#ff9d8a' : '#9dffb0'; g.fillText(note, 794, 300);
      // 立ち絵。頭が説明の札（下のへりは y=330）にかかるキャラは、かからない大きさまで詰める（札の下の行に、知らせの文が出るため）
      const C = currentChar(assets), sh = assets.sheet(`${C.skey}p-special`), bb = sh && sh.bbox && sh.bbox[6];
      let sc = playerScale('p-special', C, 6) * 1.9 * menuFit(C);
      if (bb && sh.ay - bb.y > 0) sc = Math.min(sc, (690 - 338) / (sh.ay - bb.y));
      drawFrame(g, `${C.skey}p-special`, 6, 1000, 690, sc);
    },
  };
}

// キャラクターを選ぶ画面。左で名前を選ぶと、右に立ち姿と紹介が出る。決めるとホームへ戻る
// （サブメニューから来たときは、来た画面へ戻る。p.back = { scene, params }）。
// 読む絵は2つに分ける（README「キャラクターの画面で読む絵」）：
//   見るための絵（待機の絵）…… この画面を開いたときに、カーソルの合っているキャラから、全員ぶんを読む（src/char-queue.js）
//   遊ぶための絵（動き・一枚絵・声）…… 決めたキャラの分だけ。読めるまで待つ1行を出し（decide）、読めたらそのまま進む
// キャラクターの画面。左に一覧と札（紹介・特長・実績の行・色ちがい・制作者）、右に立ち姿。
// 札の「実績 n / 12」の行を押すと、場面を替えずに、右側へ「実績の板」（src/feats-board.js）が開く。一覧は、そのまま動かせる（板の中身も替わる）。
//   開け閉め：実績の行・「とじる」・割り当てた「奥義」のボタン（この画面では、ほかに使わない）。「戻る」は、板が開いていれば、板を閉じるだけ
export function createCharsScene(app) {
  let menu = null, t = 0, note = '', last = CHARACTERS[0], from = null;
  let open = false, k = 0, hot = ''; // 実績の板：開いているか、開きぐあい（0〜1）、マウスが乗っている所（'row'・'close'）
  const inside = (p, r, dx = 0) => p.x >= r.x + dx && p.x <= r.x + dx + r.w && p.y >= r.y && p.y <= r.y + r.h;
  const setOpen = (v) => { open = v; hot = ''; app.audio.sfx(v ? 'ui_ok' : 'ui_cancel'); };
  const back = () => { if (pend) giveUp(); else if (open) { open = false; hot = ''; } else leave(); };
  // 板のボタン。割り当てを変えて、決定・戻る・上下左右と同じボタンになったときは、そちらを優先する（quickmenu.js と同じ）
  const boardKey = () => app.input.pressed('ultimate') && !['left', 'right', 'up', 'down', 'ok', 'cancel'].some((a) => app.input.pressed(a));
  // いま札に出すキャラ（板が開いている間は、「もどる」の行へ来ても、さいごのキャラのまま）
  const shown = () => { const it = menu.items[menu.index]; return (it && it.c) || (open ? last : null); };
  const leave = () => (from ? app.go(from.scene, from.params) : app.go('home'));
  const pick = {}; // この画面で見ている色（キャラのID → 色ちがいのID。'' は元の色）
  const openColors = (c) => colorsOf(c).filter((col) => colorOpen(c, col));
  const picked = (c) => colorsOf(c).find((x) => x.id === pick[c.id]) || null;
  // 1体ぶんの、見るための絵：立ち姿と、解放してある色の立ち姿
  const queue = createCharQueue((c) => Promise.all([
    loadLook(c).then((ok) => { if (!ok && app.sceneName === 'chars') note = `${c.name}の絵を読み込めなかった。通信を確かめて、もう一度この画面を開いてください。`; }),
    ...openColors(c).map((x) => loadLook(c, x.key)),
  ]));
  const ahead = createAhead();
  // 決めたあとに要る物。voice：決めたときのひとこと（先に読む。絵がそろうまでに間に合うように）
  const warm = (c) => { app.audio.warmVoices?.([].concat((c.voice && c.voice.select) || [])); if (hasPickEntry(c, curId)) warmEntry(c, 'short'); };
  const loadPlay = (c, col) => Promise.all([assets.loadChar(c.key), col ? assets.loadSkin(col.key, c.key) : true]).then((r) => r.every(Boolean));
  const playReady = (c, col) => assets.charReady(c.key) && (!col || assets.charReady(col.key));
  // 先読みの手順（とどまっているキャラ）。さいごの loadPlay で「遊べる」の印が付く
  const aheadJobs = (c, col) => (playReady(c, col) ? [() => warm(c)] : [() => warm(c), ...assets.charJobs(c.key).run, ...(col ? assets.charJobs(col.key, assets.skinOpt(c.key)).run : []), () => loadPlay(c, col)]);
  // 決める。絵がまだなら読みはじめて、そろうのを待つ（update が見る）。待つ間にカーソルや色を動かす・「戻る」で、とりやめ
  let curId = '', pend = null; // pend：待っているキャラ { c, col, state：''（読んでいる）・'ok'・'bad' }
  function commit(c, col) {
    setChar(c.id); setColor(c, col ? col.id : ''); say(c, 'select');
    if (hasPickEntry(c, curId)) app.go('entry', { char: c, onExit: leave }); else leave(); // 変身の短いムービー（src/entry.js）
  }
  function decide(c) {
    const col = picked(c);
    if (pend && pend.c === c && pend.col === col) return;
    warm(c); warmVoice(c);
    if (playReady(c, col)) { commit(c, col); return; }
    const mine = pend = { c, col, state: '' };
    note = ''; queue.stop(); ahead.stop(); // 決めたキャラの絵を、いちばん先に
    loadPlay(c, col).catch(() => false).then((ok) => { mine.state = ok ? 'ok' : 'bad'; });
  }
  function giveUp(text = '') { pend = null; note = text; queue.start(CHARACTERS, last); }
  let linkBtns = [], colBtn = null; // いま札に出ている、ページを開く小さな札 [{ x, y, w, h, hit, label, url }] と、色の行（どれも、寄せる前の座標）
  // 制作者クレジット（src/credits.js。出してよい場所が card の物だけ）。リンク1つだけで、いちばん下の行が空いていれば、そこに出す。
  // 活動名がある・リンクが2つ以上・色ちがいやことわり書きで行がふさがっているときは、専用の行を1つ足す。出す物が無いキャラは、行そのものが無い
  const credit = (c) => creditOf('character', c.id, 'card');
  const hasFoot = (c) => !!(colorsOf(c).length || c.notice);
  const ownRow = (c) => { const m = credit(c); return m.names.length > 0 || m.links.length > 1 || (m.links.length > 0 && hasFoot(c)); };
  const LINK_MAX = 3; // 札に並べるリンクの数。これより多いときは、最後の1つを「ほか」にして、クレジットの画面へ
  // 札の中の並び（札の上端からの位置）：名前・紹介・特長 → 実績の行 → 制作者の専用の行 → 色ちがい・ことわり書き・リンク1つ
  const CX = 114, CW = 512, LINE_H = 32, NOTE_H = 18;
  function card(c) {
    const n = (c.traits || []).length, own = ownRow(c), foot = hasFoot(c) || (!own && credit(c).links.length > 0);
    const row = 90 + n * 26, y1 = row + 42 + 8, tail = own ? LINE_H + (credit(c).links.length > 1 ? NOTE_H : 0) + 6 : 0, y2 = y1 + tail;
    return { row, own: own ? y1 : -1, foot: foot ? y2 : -1, h: (foot ? y2 + LINE_H : own ? y2 - 6 : row + 42) + 10 };
  }
  const ROW = (c) => ({ x: CX, y: panelTop + card(c).row, w: CW, h: 42 });
  const ROW_HIT = (c) => { const r = ROW(c); return { x: 90, y: r.y - 48, w: 560, h: r.h + 48 }; }; // 押せる範囲は 88 以上（上の特長の行まで。すぐ下には、ほかの札がある）
  // メニューと説明の札を、縦に並べる（札をメニューに重ねない）。入りきらない行は、右の大きな ▲▼ で送る（押すと、選んでいる行が動く）
  const MENU_Y = 114, PANEL_END = 662, GAP = 12;
  let panelTop = 380;
  // 横持ちのスマホで、説明の札が移動スティックに掛かるときに、札を右へ寄せる量（立ち姿に届かない所まで）
  const panelDx = (c) => Math.min(240, Math.max(0, Math.round(padEdge(app, panelTop, panelTop + card(c).h) - 90)));
  function layout(n) {
    const room = PANEL_END - Math.max(...CHARACTERS.map((c) => card(c).h)) - GAP - MENU_Y; // メニューに使える高さ
    const lineH = Math.max(36, Math.min(46, Math.floor((room + 8) / n))), rows = Math.min(n, Math.max(3, Math.floor((room + 8) / lineH)));
    panelTop = MENU_Y + rows * lineH - 8 + GAP;
    return { lineH, maxRows: rows, w: rows < n ? 462 : 560 }; // ▲▼（88 と、すき間 10）を足すと、札の右端とそろう
  }
  // 色を1つ進める（元の色 → 色ちがい → … → 元の色）。解放した色が無ければ、何もしない
  function cycle(c, dir) {
    const list = ['', ...openColors(c).map((col) => col.id)];
    if (list.length < 2) return false;
    const i = Math.max(0, list.indexOf(pick[c.id] || ''));
    pick[c.id] = list[(i + dir + list.length) % list.length];
    const col = picked(c);
    if (col) loadLook(c, col.key);
    app.audio.sfx('ui_move');
    return true;
  }
  function build() {
    curId = charById(save.data.char).id; // 記録のキャラ（絵がまだ無くても。currentChar だと、残念院さんに「えらんでいる」が付く）
    const items = CHARACTERS.map((c) => ({
      label: c.name,
      sub: `${c.id === curId ? 'えらんでいる　' : ''}レベル ${save.growOf(c.id).lv}`,
      c,
      onPick: () => decide(c),
    }));
    items.push({ label: 'もどる', onPick: back });
    menu = createMenu(app, items, { x: 90, y: MENU_Y, ...layout(items.length), nav: 'side', navMove: true, onCancel: back });
    menu.index = Math.max(0, CHARACTERS.findIndex((c) => c.id === curId));
  }
  return {
    quick: { chars: false }, // サブメニュー（難しさと音量だけ）
    // 横持ちのスマホで板を開いている間は、スティックと「決定」「戻る」を出さない（板に重なる。一覧・▲▼・「とじる」を、じかに押せる）
    touchHide: () => (open && !app.portrait ? 'cine' : ''),
    get board() { return open; }, get waiting() { return pend; }, // 検査用
    // p.char：クレジットの画面から戻ったとき。そのキャラの行に合わせる（戻り先は、前のまま）。p.feats：実績の板を開いた形で入る
    // p.back：サブメニューから来たとき。決めたあと・「もどる」で、その画面へ戻る
    enter(p) {
      if (!(p && p.char)) from = (p && p.back) || null;
      t = 0; note = ''; pend = null; linkBtns = []; colBtn = null; hot = '';
      open = !!(p && p.feats); k = open ? 1 : 0;
      for (const c of CHARACTERS) { const col = colorOf(c); pick[c.id] = col ? col.id : ''; }
      build();
      if (p && p.char) menu.index = Math.max(0, CHARACTERS.findIndex((c) => c.id === p.char));
      menu.scroll = Math.max(0, Math.min(menu.index - menu.maxRows + 1, menu.items.length - menu.maxRows)); // はじめの1コマから、選んでいる行が見えるように
      last = CHARACTERS[Math.min(menu.index, CHARACTERS.length - 1)];
      app.audio.bgm('title');
      queue.start(CHARACTERS, last);
    },
    // まだ読みはじめていない分は、捨てる（開いてすぐ閉じた人に、全員ぶんを落とさせない）
    exit() { pend = null; queue.stop(); ahead.stop(); },
    update(dt) {
      t += dt; k = Math.max(0, Math.min(1, k + (open ? dt : -dt) / 0.12));
      watchDevice(app.input);
      const c = shown();
      if (pend) {
        if (menu.items[menu.index].c !== pend.c || picked(pend.c) !== pend.col) giveUp();
        else if (pend.state === 'ok') { commit(pend.c, pend.col); return; }
        else if (pend.state === 'bad') { giveUp(`${pend.c.name}の絵を読み込めなかった。通信を確かめて、もう一度えらんでください。`); app.audio.sfx('ui_cancel'); }
      } else {
        queue.look(c || null, dt);
        // 立ち姿が出たあとも とどまっていたら、決める前から少しずつ読んでおく
        const col = c && picked(c);
        ahead.look(c && lookReady(c) ? `${c.id}:${col ? col.id : ''}` : '', dt, () => aheadJobs(c, col));
      }
      if (c) {
        last = c;
        if (app.input.pressed('left')) cycle(c, -1);
        else if (app.input.pressed('right')) cycle(c, 1);
        const p = app.pointer;
        const px = panelDx(c), onRow = inside(p, ROW_HIT(c), px), onClose = open && inside(p, CLOSE_HIT);
        if (p.moved && !TOUCH_CAPABLE) hot = onRow ? 'row' : onClose ? 'close' : '';
        if (boardKey()) { setOpen(!open); return; }
        if (p.clicked && (onRow || onClose)) { p.clicked = false; setOpen(!open); return; }
        if (p.clicked && colBtn && inside(p, colBtn.hit, px) && cycle(c, 1)) p.clicked = false;
        // 制作者のページを、別のタブで開く（図鑑の相手役の札と同じ）。押せる範囲は、スマホの指に合わせて上下に広げてある
        const hit = p.clicked && linkBtns.find((b) => inside(p, b.hit, px));
        if (hit) {
          p.clicked = false; app.audio.sfx('ui_ok');
          if (!hit.url) { app.go('credits', { at: c.id, back: { scene: 'chars', params: { char: c.id, feats: open } } }); return; }
          const here = () => app.sceneName === 'chars' && last === c;
          openPage(hit.url, here).then((why) => { if (here() && why) note = why; });
        }
        // 板が開いている間に、選んでいない行を押したら、まず選ぶだけ（板の中身を見るため。もう一度押すと決定）
        if (open && p.clicked) {
          const pl = menu.place(), i = menu.items.findIndex((it, j) => it.c && j !== menu.index && j >= menu.scroll && j < menu.scroll + menu.maxRows && inside(p, pl.rect(j - menu.scroll)));
          if (i >= 0) { p.clicked = false; menu.index = i; app.audio.sfx('ui_move'); }
        }
      }
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'キャラクター');
      menu.draw(g);
      const c = shown();
      linkBtns = []; colBtn = null;
      if (c) {
        // 立ち姿（ゲームの中と同じ背丈の比で見せる）。色ちがいを見ているときは、その色。実績の板が開いている間は、板の頭に小さく出る
        const ready = lookReady(c);
        const col = picked(c), sk = col && lookReady(c, col.key) ? col.key : c.key;
        const fy = 660, zoom = 2.1;
        if (k < 1) {
          g.save(); g.globalAlpha = 1 - k;
          g.fillStyle = 'rgba(21,18,23,0.6)'; g.beginPath(); g.ellipse(960, fy + 4, 150, 16, 0, 0, Math.PI * 2); g.fill();
          if (ready) { const f = idleFrame(c, t); drawFrame(g, sk + f.sheet, f.frame, 960, fy, playerScale(f.sheet, c, f.frame) * zoom); }
          else { g.fillStyle = '#fff3c4'; g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.fillText('読み込み中…', 960, 420); }
          g.restore();
        }
        g.textAlign = 'left';
        // 紹介と特長（特長は characters.js の traits。性能の差を、言葉で見せる）。その下に、実績の行・制作者・色ちがい
        const at = card(c), top = panelTop, cx = CX + CW / 2;
        const line = (y, up, down) => ({ x: CX, y: top + y, w: CW, h: LINE_H, hit: { x: CX, y: top + y - up, w: CW, h: LINE_H + up + down } });
        g.save(); g.translate(panelDx(c), 0);
        g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(90, top, 560, at.h);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(90, top, 560, at.h);
        // 右上に、そのキャラの進み（話・達成率・金の印）
        g.textAlign = 'right'; g.font = `700 16px ${BODY}`; g.fillStyle = '#ffe9a8';
        const got = `話 ${storiesOf(c.id)}/${STAGES.length}　達成率 ${charCompletion(c.id).pct}%　金の印 ${sealCount(save.runOf(c.id))}/${SEAL_TOTAL}`, gw = Math.min(270, g.measureText(got).width);
        g.fillText(got, CX + CW, top + 37, gw); g.textAlign = 'left';
        g.fillStyle = '#ffd84a'; g.font = `800 28px ${DISP}`; tracking(g, 3); g.fillText(c.name, CX, top + 38, CW - gw - 14); tracking(g, 0);
        g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`; g.fillText(c.blurb, CX, top + 70, CW);
        g.font = `700 17px ${BODY}`;
        (c.traits || []).forEach((tr, i) => {
          const ty = top + 102 + i * 26;
          g.fillStyle = '#d4a72c'; g.fillRect(116, ty - 11, 8, 8);
          g.fillStyle = '#ffe9a8'; g.fillText(tr, 136, ty);
        });
        drawFeatsRow(g, ROW(c), c, { open, hot: hot === 'row', key: menuButton('ultimate') });
        const m = credit(c), cols = colorsOf(c);
        if (at.foot >= 0) {
          const b = line(at.foot, at.own >= 0 ? 2 : 6, 24), ty = b.y + 22;
          g.font = `700 17px ${BODY}`;
          if (cols.length && openColors(c).length) {
            // 色の行（左右のキーか、この行を押すと、色が替わる）
            colBtn = b;
            g.fillStyle = 'rgba(212,167,44,0.18)'; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill();
            g.strokeStyle = '#d4a72c'; g.lineWidth = 1.2; g.stroke();
            g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(`◀　カラー：${col ? `${col.label}（${col.name}）` : '1P'}　▶`, cx, ty); g.textAlign = 'left';
          } else if (cols.length) {
            g.fillStyle = 'rgba(255,243,196,0.9)'; g.fillText(`${cols[0].label}カラー：実績あと ${cols[0].need - featCount(c.id)} つで解放`, CX, ty, CW);
          } else if (c.notice) {
            // ことわり書き（非公式のファンメイドであることなど。キャラの書き方の notice）。色ちがいの無いキャラだけ、同じ場所に出す
            g.fillStyle = 'rgba(255,243,196,0.9)'; g.fillText(c.notice, CX, ty, CW);
          } else linkBtns.push({ ...b, label: `${m.links[0].label}を開く`, url: m.links[0].url });
        }
        if (at.own >= 0) {
          // 専用の行：左に活動名、右にリンク（多いときは「ほか」）
          const b = line(at.own, 6, at.foot >= 0 ? 2 : 24), n = Math.min(LINK_MAX, m.links.length), gap = 8, w = n === 1 ? 236 : 128, x0 = CX + CW - n * w - (n - 1) * gap;
          g.font = `700 17px ${BODY}`;
          if (m.names.length) { g.fillStyle = '#ffe9a8'; g.fillText(`制作：${m.names.join('・')}`, CX, b.y + 22, (n ? x0 - 12 : CX + CW) - CX); }
          for (let i = 0; i < n; i += 1) {
            const more = i === LINK_MAX - 1 && m.links.length > LINK_MAX, l = m.links[i], x = x0 + i * (w + gap);
            linkBtns.push({ ...b, x, w, hit: { ...b.hit, x, w }, label: more ? 'ほか' : l.label, url: more ? '' : l.url });
          }
          if (n > 1) { g.font = `700 13px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.9)'; g.textAlign = 'right'; g.fillText(EXT_NOTE, CX + CW, b.y + b.h + 15); g.textAlign = 'left'; }
        }
        for (const b of linkBtns) {
          g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(b.x, b.y, b.w, b.h);
          g.strokeStyle = c.color || '#d4a72c'; g.lineWidth = 1.5; g.strokeRect(b.x, b.y, b.w, b.h);
          // 外のページの印（せまい札は、四角だけ。下に EXT_NOTE）
          const mark = b.url ? extMark(g, b.x + b.w - 12, b.y + b.h / 2, { url: b.w > 400 ? b.url : '', word: b.w > 200, align: 'right' }) + 8 : 0;
          g.font = `700 17px ${BODY}`; g.fillStyle = '#fff'; g.fillText(b.label, b.x + 12, b.y + 22, b.w - 24 - mark);
        }
        g.restore();
        if (k > 0) drawFeatsBoard(g, c, { t, k, touch: TOUCH_CAPABLE && !app.portrait, hot: hot === 'close', key: menuButton('ultimate'), look: sk });
      }
      const wait = pend ? '絵を読み込み中… そろったら、このまま進みます' : ''; // 決めたあとの待ち。立ち姿の頭の上に出す（板が開いている間は、下の知らせの行）
      if (wait && !k) {
        g.font = `700 20px ${BODY}`; g.textAlign = 'center';
        const ww = g.measureText(wait).width + 44, x = TOUCH_CAPABLE ? Math.min(960, 1156 - ww / 2) : 960; // タッチでは、右上の全画面のボタンに掛けない
        g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(x - ww / 2, 112, ww, 44);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - ww / 2, 112, ww, 44);
        g.fillStyle = '#ffd84a'; g.fillText(wait, x, 141);
      }
      const nw = k > 0 ? BOARD.x - 104 : W - 180; // 板が開いている間は、下の字を板に掛けない
      g.fillStyle = '#9dffb0'; g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillText((k && wait) || note, 90, 708, nw);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.font = `700 15px ${BODY}`; g.fillText('レベル・技・強化と、話・ランク・金の印は、キャラごと。金貨と二段跳びは、全員で共通。', 90, 682, nw);
    },
  };
}

// メニューに大きく出す立ち絵の倍率。背の高いキャラが見出しにかからないよう、少しだけ詰める。
function menuFit(c) { return Math.sqrt(BASE_STAND_H / c.standH); }

export function createUserLevelsScene(app) {
  let menu = null, note = '', live = false, stamp = 0, held = 0, asking = false;   // live：この場面が出ている間だけ true。stamp：一覧を作ったときの番号。asking：貼り付けの窓を開いている
  const toHome = () => app.go('home', { at: 'user' });
  function build() {
    const list = listUserLevels();
    stamp = userStages.stamp; held = list.filter((lv) => lv.mine).length;
    const items = list.map((lv) => ({
      label: lv.name,
      sub: `${THEMES[lv.theme] ? THEMES[lv.theme].name : ''}　${lv.w}×${lv.h}${lv.away ? '　クラウドにはまだ無い' : ''}`,
      onPick: () => {
        const level = loadUserLevel(lv.id);
        if (level) app.go('play', { level, from: 'user', onExit: () => app.go('userlevels') });
      },
    }));
    items.push({ label: '共有コードを貼ってあそぶ', onPick: async () => {
      const mine = menu;
      // 指を離す前に「戻る」でホームへ出たら、窓を開かない（exit では menu が変わらないので、live も見る）
      const here = () => live && menu === mine;
      asking = true;
      const code = await askText('自作ステージをよみこむ', { notes: ['共有コード・共有URL・ステージのJSONの、どれかを貼る。'], check: (t) => (t.trim() ? '' : 'まだ何も入っていない'), still: here }).finally(() => { asking = false; });
      if (!code || !here()) return;
      try {
        const level = await decodeShare(code); // 共有コード・共有URL・ステージのJSON のどれでもよい
        if (!here()) return;
        // 形や置き方に だめな所があれば、始める前に知らせる（直すのは、ステージ工房の「共有」と「検査」で）
        const start = () => app.go('play', { level, from: 'share', onExit: () => app.go('userlevels') });
        const errs = [...lintRaw(level), ...lintLevel(normalizeLevel(level))].filter((x) => x.lv === 'error');
        if (!errs.length) { start(); return; }
        note = `だめな所が ${errs.length}つ（${errs[0].text.slice(0, 22)}）。ステージ工房で読み込むと、くわしく見られる。`; app.audio.sfx('ui_cancel');
        menu.items = [{ label: 'このまま あそぶ', sub: `だめな所 ${errs.length}つ`, onPick: start }, ...menu.items.filter((x) => x.label !== 'このまま あそぶ')]; menu.index = 0; menu.scroll = 0;
      } catch (e) { note = `読めませんでした：${String(e?.message || '形がちがいます').slice(0, 60)}`; app.audio.sfx('ui_cancel'); }
    } });
    items.push({ label: 'ステージをつくる', onPick: () => app.go('editor') });
    items.push({ label: 'もどる', onPick: toHome });
    // 8行までは、そのまま並べる。入りきらないときは、ものがたりの一覧と同じ、大きな送りの ▲▼ を置く（下の知らせの文に掛からないよう、行は7つ）
    menu = createMenu(app, items, { x: 90, w: 760, onCancel: toHome, ...(items.length > 8 ? { y: 176, lineH: 56, maxRows: 7, nav: 'bands' } : { y: 150, lineH: 58 }) });
    if (!list.length) note = 'まだ保存したステージがありません。「ステージをつくる」から作れます。';
  }
  return {
    quick: true,
    enter() { live = true; note = ''; build(); cloud.visit(); app.audio.bgm('title'); },
    exit() { live = false; },
    update() {
      // クラウドのステージが届いた：選んでいた行のまま、一覧を作り直す（貼り付けの窓が開いている間は、待つ）
      if (stamp !== userStages.stamp && !asking) {
        const { label } = menu.items[menu.index], { scroll } = menu;
        note = ''; build();
        menu.index = Math.max(0, menu.items.findIndex((r) => r.label === label)); menu.scroll = Math.max(0, Math.min(scroll, menu.items.length - menu.maxRows));
      }
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, '自作ステージ', `${held} / ${STAGE_MAX}本`);
      menu.draw(g);
      g.fillStyle = '#fff3c4'; g.font = `700 18px ${BODY}`; g.textAlign = 'left'; g.fillText(note, 90, 680);
    },
  };
}

export function fmtTime(sec) { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

// 成績の行（見出しと値）
function resultRows(s) {
  const rows = [['時間', fmtTime(s.time)], ['倒した数', s.kills], ['最大連撃', s.maxCombo], ['金貨', s.coins], s.wave != null ? ['進んだ波', s.wave] : ['やられた回数', s.deaths]];
  if (s.seals) rows.push(['金の印', `${s.seals.got} / ${s.seals.all}`]);
  return rows;
}

// 結果の画面。項目は1つずつ、音つきで出る（順番と音は src/result-show.js）。決定・攻撃・タップで、残りを一度に出せる。
export function createResultScene(app) {
  let menu = null, p = null, t = 0, bgmOn = false;
  // plan：出す順と音の表。cue：つぎに鳴らす音の番号。quiet：なにも押していない秒数。ready：メニューを使えるか（出そろって、手が止まってから）
  let plan = null, cue = 0, quiet = 0, ready = false;
  const share = createShare(app); // 「シェア」（src/share.js）
  const play = (c) => { if (c) for (const [name, opts] of c.play) app.audio.sfx(name, opts); };
  return {
    enter(params) {
      p = params; t = 0; bgmOn = false;
      plan = resultPlan(resultRows(p.stats).length, p.rec, !!p.gacha); cue = 0; quiet = 0; ready = false;
      say(currentChar(assets), 'result'); // 声：見出しの言葉
      const items = [];
      if (p.from === 'story') {
        const i = STAGES.findIndex((s) => s.id === p.stageId);
        const next = STAGES[i + 1];
        if (next && next.id === 's19') loadLastBoss();
        // 最後の話を終えたら、先頭に「エンディングへ」（第一章のエンディング。src/ending.js）
        if (!next && i >= 0) items.push({ label: 'エンディングへ', onPick: () => app.go('ending', { back: 'select', keep: !(p.rec && p.rec.debug) }) }); // デバッグの記録しない回なら、見た印を付けない
        if (next) items.push({ label: 'つぎの話へ', onPick: () => startStory(app, next.id, storyParams(app, next.id, p.back)) });
        items.push({ label: '布教所（強化）', onPick: () => app.go('shop', { back: p.back || 'select' }) });
      }
      items.push({ label: 'もう一度', onPick: () => p.retry() });
      if (!(p.rec && p.rec.debug)) items.push({ label: 'シェア', sub: '結果を画像で', onPick: () => share.start() }); // デバッグの回は、よそへ見せない
      // 難しさは、この場で変えられる（つぎの挑戦から効く。ゲームオーバーの画面と同じ行）
      const diffLabel = () => `難しさ：${save.diff().name}`;
      items.push({ label: diffLabel(), sub: DIFF_NOTE[save.diff().id], onPick: (it) => { nextDiff(); it.label = diffLabel(); it.sub = DIFF_NOTE[save.diff().id]; } });
      items.push({ label: p.from === 'editor' ? 'エディタへ戻る' : 'もどる', onPick: () => (p.onExit ? p.onExit() : app.go('home')) });
      // 6行になるとき（ものがたり）は、下の内訳の帯に掛からないよう、少し上から始めて、行を詰める
      menu = createMenu(app, items, { x: 90, y: items.length > 4 ? 430 : 440, w: 420, lineH: items.length > 4 ? 41 : 58, cancelTo: items[items.length - 1].label });
    },
    exit() { share.reset(); },
    update(dt) {
      t += dt;
      if (ready) { if (share.open) share.update(app.input); else menu.update(app.input); }
      else {
        // 出している間：一押しで、残りを一度に出す（音は1回だけ）。出し切った一押しや連打が、そのままメニューの決定にならないよう、
        // 出そろったあと、いちど手が止まってから（RESULT_QUIET 秒）メニューを使えるようにする。
        const input = app.input, keys = ['ok', 'attack', 'cancel'];
        const press = app.pointer.clicked || keys.some((k) => input.pressed(k)), armed = quiet >= RESULT_QUIET;
        if (press || app.pointer.down || keys.some((k) => input.down(k))) quiet = 0; else quiet += dt;
        if (press && armed && t < plan.done) { play(plan.rush(t)); t = plan.done; cue = plan.cues.length; }
        for (; cue < plan.cues.length && t >= plan.cues[cue].at; cue += 1) play(plan.cues[cue]);
        if (t >= plan.done && quiet >= RESULT_QUIET) { ready = true; if (!(p.rec && p.rec.debug)) share.prepare(p); } // 渡す画像は、押される前に作っておく
      }
      // クリアの短い曲が鳴り終わるころに、題名画面の曲を流す（結果画面が無音にならないように）
      if (!bgmOn && t > 0.8 && app.sceneName === 'result') { bgmOn = true; app.audio.bgm(app.audio.hasBgm && app.audio.hasBgm('result') ? 'result' : 'title'); }
    },
    draw(g) {
      g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
      const C = currentChar(assets);
      const rimg = assets.img(`${C.key}result-clear`);
      cover(g, rimg || assets.img(`${C.key}cutin-ultimate`), 0.95, rimg ? 0 : 180, !!rimg);
      const grad = g.createLinearGradient(0, 0, W * 0.75, 0);
      grad.addColorStop(0, 'rgba(21,18,23,0.95)'); grad.addColorStop(0.7, 'rgba(21,18,23,0.6)'); grad.addColorStop(1, 'rgba(21,18,23,0)');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.textAlign = 'left';
      // 見出しの言葉はキャラごと。絵で持っている言葉（満足。）は絵で、無い言葉は書体で描く。
      const rw = C.fx.resultWord;
      if (wordSize(rw, 120)) { const pk = Math.min(1, t / 0.25); drawWord(g, rw, 74, 136 + (1 - pk) * -20, 120 * (1.3 - 0.3 * pk), 'left', pk); }
      else { g.font = `800 ${rw.length > 4 ? 56 : 72}px ${DISP}`; tracking(g, 3); outlined(g, rw, 86, 120, '#ffd84a', 8); tracking(g, 0); }
      g.fillStyle = '#fff3c4'; g.font = `800 28px ${DISP}`; tracking(g, 3); g.fillText(p.stats.goal ? `${p.stats.name}　生き残った！` : p.stats.name, 92, 180); tracking(g, 0);
      const s = p.stats;
      const rows = resultRows(s);
      const rowH = rows.length > 5 ? 34 : 38;
      // 横持ちのスマホで、下の行が移動スティックの上の端に掛かるときは、成績の表ごと右へ寄せる（ランクの字に届かない所まで）。
      // それでも掛かる行は、その行の見出しだけ、さらに右から書く
      const rowEdge = (i) => padEdge(app, 236 + i * rowH - 22, 236 + i * rowH + 10);
      const sx = Math.round(Math.min(64, Math.max(0, ...rows.map((_, i) => rowEdge(i) - 96))));
      rows.forEach((r, i) => {
        const at = plan.rowAt(i);
        if (t < at) return;
        const k = Math.min(1, (t - at) / 0.16); // 出た瞬間は、数字が金に光って、少し大きい
        const y = 236 + i * rowH, lx = Math.max(96 + sx, Math.round(rowEdge(i)));
        g.font = `800 22px ${DISP}`; g.fillStyle = '#d4a72c'; g.textAlign = 'left'; tracking(g, 2); g.fillText(r[0], lx, y); tracking(g, 0);
        g.fillStyle = 'rgba(212,167,44,0.35)'; g.fillRect(lx, y + 9, 470 + sx - lx, 1);
        g.font = `900 ${Math.round(28 + (1 - k) * 8)}px ${NUM}`; g.fillStyle = k < 1 ? '#ffd84a' : '#fff'; g.textAlign = 'right'; g.fillText(String(r[1]), 470 + sx, y + 1);
      });
      const rec = p.rec;
      if (rec && t >= plan.rank) {
        // ランク：大きな字が、ふくらんでから収まる
        const k = Math.min(1, (t - plan.rank) / 0.22), sc = 1.7 - 0.7 * k;
        g.save(); g.translate(600, 322); g.scale(sc, sc); g.globalAlpha = k;
        g.textAlign = 'center';
        g.font = `800 20px ${DISP}`; tracking(g, 4); outlined(g, 'ランク', 2, -92, '#fff3c4', 5); tracking(g, 0);
        g.font = `900 150px ${NUM}`; g.lineJoin = 'round';
        g.shadowColor = RANK_COLOR[rec.rank]; g.shadowBlur = 26 + Math.sin(t * 3) * 8;
        outlined(g, rec.rank, 0, 44, RANK_COLOR[rec.rank], 12);
        g.shadowBlur = 0;
        g.font = `800 20px ${NUM}`; outlined(g, rec.label || `${rec.score} 点`, 0, 82, '#fff', 5);
        g.restore();
        g.textAlign = 'center'; g.font = `800 18px ${DISP}`;
        const marks = [];
        if (p.stageId && rec.newBest) marks.push('最速を更新');
        if (s.wave != null) marks.push(...(s.goal ? [rec.newGoal ? 'はじめての ゴール！' : 'ゴール！', ...(s.extra ? ['延長戦'] : [])] : [goalLeft(s.wave) ? `ゴールまで あと${goalLeft(s.wave)}波` : 'ゴールの波で おしい！']), ...(rec.newBest && !rec.newGoal ? ['記録を更新'] : []));
        if (p.stageId && rec.newRank) marks.push('ランクを更新');
        if (s.diff && s.diff !== 'normal') marks.push((DIFFS.find((x) => x.id === s.diff) || {}).name || '');
        if (t >= plan.marks && marks.length) outlined(g, marks.join('　'), 600, 424, '#9dffb0', 5);
      }
      if (rec && rec.parts && t >= plan.marks) drawRankParts(g, s, rec, Math.min(1, (t - plan.marks) / 0.25));
      // 新しく取れたもの：色ちがいの解放、称号、キャラ別の実績（この順に、4件まで出す）
      const gains = rec ? [
        ...(rec.colors || []).map((c) => ({ name: `${c.label}カラー解放！` })),
        ...rec.medals,
        ...(rec.feats || []).map((f) => ({ name: `実績「${f.name}」` })),
      ] : [];
      if (gains.length && t >= plan.gains) {
        const k = Math.min(1, (t - plan.gains) / 0.25);
        const n = Math.min(4, gains.length), y0 = 452, hh = 46 + n * 34 + (gains.length > n ? 26 : 0);
        // 横持ちのスマホでは、メニューがスティックをよけて右へ寄る。箱もその右へずらし、右下のボタンの手前で幅を詰める
        const pl = menu.place(), x0 = Math.max(540, pl.mx + pl.mw + 14), bw = Math.min(330, Math.max(220, Math.round(btnEdge(app, y0, y0 + hh)) - 10 - x0));
        const title = rec.medals.length ? ((rec.feats || []).length ? '称号・実績を得た' : '称号を得た') : '実績を得た';
        g.save(); g.globalAlpha = k;
        g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(x0, y0, bw, hh);
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x0, y0, bw, hh);
        g.textAlign = 'left'; g.font = `800 18px ${DISP}`; g.fillStyle = '#d4a72c'; tracking(g, 3); g.fillText(title, x0 + 18, y0 + 30); tracking(g, 0);
        for (let i = 0; i < n; i += 1) {
          const yy = y0 + 64 + i * 34;
          g.fillStyle = '#ffd84a'; g.fillRect(x0 + 24, yy - 19, 4, 22); g.fillRect(x0 + 17, yy - 13, 18, 4);
          g.font = `800 22px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText(gains[i].name, x0 + 46, yy, bw - 60);
        }
        if (gains.length > n) { g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.fillText(`ほか ${gains.length - n} 件`, x0 + 46, y0 + 60 + n * 34); }
        g.restore();
      }
      drawGachaNote(g, p.gacha, t - plan.gacha); // クリアのガチャで出た物（貯める設定なら、チケットの枚数）
      if (t >= plan.done) menu.draw(g); // メニューは、出そろってから
      share.draw(g);
    },
  };
}

// 結果画面の、ランクの内訳（何点中の何点か）。S でないときは、いちばん点を落とした項目の「満点の取り方」を1行そえる。
// 内訳を出していなかったころは、どこで点を落としたのかが遊ぶ人に分からなかった（2026-12-21、第八話の報告）。
function drawRankParts(g, s, rec, k) {
  const pt = rec.parts;
  const rows = [
    ['hurt', '受けた傷', ''],
    ['lives', 'やられた回数', ''],
    ['fight', '戦い', Number.isFinite(s.foes) && s.foes > 0 ? `倒した ${s.foeKills}/${s.foes} 体・連撃 ${s.maxCombo}` : `連撃 ${s.maxCombo}`],
    ['time', '時間', `めやす ${fmtTime(s.par)}`],
  ];
  const TIPS = {
    hurt: '傷を受けないほど高い',
    lives: 'やられずに終えると満点',
    fight: `敵をすべて倒すか、連撃${COMBO_FULL}で満点`,
    time: 'めやすの時間以内で満点',
  };
  // いちばん点を落とした項目（同じなら上の行）
  let worst = null;
  for (const r of rows) { const lost = RANK_FULL[r[0]] - pt[r[0]]; if (lost > 0 && (!worst || lost > worst.lost)) worst = { id: r[0], name: r[1], lost }; }
  const tip = rec.rank !== 'S' && worst ? `${worst.name}：${TIPS[worst.id]}` : '';
  // 画面のいちばん下に、1行の帯で出す（右側はキャラクターの絵、中央は称号の枠が出るので、そこには重ねない）。
  // 字の並びを先に測り、帯の幅を超えるときは全体を縮める。
  const segs = [];
  rows.forEach((r, i) => {
    const full = RANK_FULL[r[0]], got = pt[r[0]];
    if (i) segs.push({ gap: 26 });
    segs.push({ text: r[1], font: `800 17px ${DISP}`, color: '#d4a72c' }, { gap: 9 });
    segs.push({ text: String(got), font: `900 23px ${NUM}`, color: got >= full ? '#fff' : '#ff9c8a' }, { gap: 3 });
    segs.push({ text: `/${full}`, font: `800 14px ${NUM}`, color: 'rgba(255,243,196,0.7)' });
    if (r[2]) segs.push({ gap: 7 }, { text: `（${r[2]}）`, font: `700 15px ${BODY}`, color: 'rgba(255,255,255,0.8)' });
  });
  if (tip) segs.push({ gap: 34 }, { text: tip, font: `700 16px ${BODY}`, color: '#9dffb0' });
  let total = 0;
  for (const sg of segs) { if (sg.gap) { total += sg.gap; continue; } g.font = sg.font; sg.w = g.measureText(sg.text).width; total += sg.w; }
  const y0 = 678, hh = 40, sc = Math.min(1, (W - 64) / total);
  g.save(); g.globalAlpha = k;
  g.fillStyle = 'rgba(21,18,23,0.84)'; g.fillRect(0, y0, W, hh);
  g.fillStyle = 'rgba(212,167,44,0.55)'; g.fillRect(0, y0, W, 1);
  g.translate(W / 2, y0 + 27); g.scale(sc, sc); g.textAlign = 'left';
  let x = -total / 2;
  for (const sg of segs) { if (sg.gap) { x += sg.gap; continue; } g.font = sg.font; g.fillStyle = sg.color; g.fillText(sg.text, x, 0); x += sg.w; }
  g.restore();
}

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
      const rows = Math.ceil(MEDALS.length / 2), rh = Math.min(50, 500 / rows), colW = 580, ck = Math.min(1, (rh - 4) / 28); // ck：印の大きさ。称号が増えて行が細くなっても、上下の印がつながらないように
      MEDALS.forEach((m, i) => {
        const x = 60 + Math.floor(i / rows) * colW, y = 124 + (i % rows) * rh, have = !!save.data.medals[m.id];
        g.fillStyle = have ? 'rgba(212,167,44,0.16)' : 'rgba(21,18,23,0.6)'; g.fillRect(x, y, colW - 20, rh - 6);
        // 印：取れたら金の十字、まだなら枠だけ
        if (have) { g.fillStyle = '#ffd84a'; g.fillRect(x + 21, y + rh / 2 - 3 - 14 * ck, 5, 28 * ck); g.fillRect(x + 23.5 - 11.5 * ck, y + rh / 2 - 3 - 6 * ck, 23 * ck, 5 * ck); }
        else { g.strokeStyle = 'rgba(255,243,196,0.35)'; g.lineWidth = 2; g.strokeRect(x + 14, y + rh / 2 - 12, 18, 18); }
        g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        g.font = `800 21px ${DISP}`; g.fillStyle = have ? '#ffd84a' : 'rgba(255,243,196,0.55)'; g.fillText(m.name, x + 48, y + rh / 2 + 4);
        g.font = `700 15px ${BODY}`; g.fillStyle = have ? '#fff3c4' : 'rgba(255,243,196,0.5)'; g.fillText(m.desc, x + 214, y + rh / 2 + 3, colW - 238);
      });
      const tt = save.data.total;
      g.textAlign = 'left'; g.font = `800 20px ${DISP}`; g.fillStyle = '#fff3c4'; g.fillText('プレイ時間', 64, 650);
      g.font = `900 26px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(fmtPlay(save.data.time.all), 178, 651);
      g.font = `700 17px ${BODY}`; g.fillStyle = '#fff3c4';
      g.fillText(`倒した敵の合計 ${tt.kills}　　ひろった金貨の合計 ${tt.coins}　　話を終えた回数 ${tt.clears}`, 64, 680, 880);
      g.fillText(`達成率 全体 ${completion().pct}%・${talkName(charById(save.data.char))} ${charCompletion(charById(save.data.char).id).pct}%　　金の印（全員で） ${sealCount(whole(save.data))}/${SEAL_TOTAL}`, 400, 650, 544);
      menu.draw(g);
      g.restore();
    },
  };
}

// 図鑑。倒したことのある敵は絵と名前と数、まだの敵は影だけ出す。
const shadeCache = new Map();
function dexFigure(g, e, cx, by, maxW, maxH, known) {
  const s = assets.sheet(e.sheet);
  if (!s) return;
  const bb = s.bbox[e.frame] || { x: 0, y: 0, w: s.cw, h: s.ch };
  const sc = Math.min(maxW / bb.w, maxH / bb.h) * (e.boss || e.big ? 1 : 0.8);
  // 絵の見えている部分の下の辺のまん中を、(cx, by) に合わせる
  const px = (x0) => x0 + (s.ax - (bb.x + bb.w / 2)) * sc, py = (y0) => y0 + (s.ay - (bb.y + bb.h)) * sc;
  if (known) { drawFrame(g, e.sheet, e.frame, px(cx), py(by), sc); return; }
  const key = `${e.id}:${maxW}x${maxH}`;
  let cv = shadeCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = Math.ceil(maxW) + 8; cv.height = Math.ceil(maxH) + 8;
    const c = cv.getContext('2d');
    drawFrame(c, e.sheet, e.frame, px(cv.width / 2), py(cv.height - 4), sc);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = '#0c0a10'; c.fillRect(0, 0, cv.width, cv.height);
    shadeCache.set(key, cv);
  }
  g.drawImage(cv, cx - cv.width / 2, by - cv.height + 4);
}
// 文を、幅 maxW に収まるように折り返す（日本語なので1字ずつ見る。行の頭に句読点が来ないようにする）。
export function wrapText(g, text, maxW) {
  const lines = []; let cur = '';
  for (const ch of text) {
    if (cur && g.measureText(cur + ch).width > maxW && !'、。）'.includes(ch)) { lines.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) lines.push(cur);
  return lines;
}
// 話の番号の並びを短く書く。3つ以上つづく所は「1〜6」にまとめる（例：1〜6・9・10・13）。
function runs(nums) {
  const out = [];
  for (let i = 0; i < nums.length; i += 1) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j += 1;
    if (j - i >= 2) { out.push(`${nums[i]}〜${nums[j]}`); i = j; } else out.push(String(nums[i]));
  }
  return out.join('・');
}
// 図鑑の相手役の絵。四角（x, y, w, h）いっぱいに、顔のまん中（face）を中心に切り取って出す。
// まだ会っていない相手は、だれの物でもない人影だけ（輪郭でも、だれかわからないように。絵も読みこまない）。
function rivalFigure(g, r, x, y, w, h, known) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const im = known && assets.img(rivalArt(r).name);
  if (im) {
    const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k;
    const sx = Math.max(0, Math.min(im.width - sw, im.width * r.face - sw / 2));
    g.drawImage(im, sx, (im.height - sh) / 2, sw, sh, x, y, w, h);
  } else {
    g.fillStyle = known ? 'rgba(212,167,44,0.12)' : '#2a2430'; g.fillRect(x, y, w, h);
    const cx = x + w / 2;
    g.fillStyle = '#0c0a10';
    g.beginPath(); g.arc(cx, y + h * 0.42, h * 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx, y + h * 1.06, h * 0.4, h * 0.42, 0, 0, Math.PI * 2); g.fill();
    if (!known) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(h * 0.3)}px ${DISP}`; g.fillStyle = 'rgba(255,243,196,0.5)'; g.fillText('？', cx, y + h * 0.43); g.textBaseline = 'alphabetic'; }
  }
  g.restore();
}
// 図鑑。左にますの一覧（海のいきもの。その下の段に、大きめの札で相手役）、右に選んだ敵の詳しい表示。
// 矢印（WASD）でますを選ぶ。いきものの下の段から下で相手役へ、さらに下で、右下のメニューへ移る（メニューのいちばん上からさらに上で、ますへ戻る）。
export function createDexScene(app) {
  let menu = null, sel = 0, onMenu = false;
  const COLS = 7, CW = 122, CH = 126, X0 = 52, Y0 = 112, ROWS = Math.ceil(DEX.length / COLS), N = DEX.length;
  // 相手役の段：左に見出し（幅 TAG）、その右に札を並べる。sel は、いきものの続きの番号（N から）
  const RN = RIVALS.length, RY = Y0 + ROWS * CH + 2, RH = 108, TAG = 44, RX = X0 + TAG + 4, RW = (X0 + COLS * CW - RX) / RN;
  let note = '', noteT = 0, seq = 0;
  const PX = 922, PY = 112, PW = 306, PH = 498;
  const MX = 960, MY = 634, MW = 260, MLH = 42;
  const PIC = { x: PX, y: PY, w: PW, h: 172 }, LINK = { x: PX + 9, y: PY + 172 - 53, w: 196, h: 46 }; // 札は左下（右上は、スマホの全画面のボタンが重なる）
  const HIT = { x: PX, y: PY + 56, w: 212, h: 116 }; // 札を押せる範囲（スマホの横持ちで、実寸 44px 以上）
  const back = () => app.go('home', { at: 'dex' });
  const linkOf = (i) => { const r = RIVALS[i - N]; return (r && rivalStage(r.id, save.data) > 0 && rivalLink(r)) || null; };
  // キャラクターページを、別のタブで開く
  const openLink = () => {
    const at = seq;
    app.audio.sfx('ui_ok');
    openPage(linkOf(sel).url, () => at === seq).then((why) => { if (at === seq && why) { note = why; noteT = 5; } });
  };
  const toMenu = () => { onMenu = true; menu.index = 0; app.audio.sfx('ui_move'); };
  const toGrid = () => { onMenu = false; menu.index = -1; app.audio.sfx('ui_move'); };
  return {
    enter() {
      menu = createMenu(app, [{ label: '称号を見る', sub: `${medalCount()}/${MEDALS.length}`, onPick: () => app.go('medals') }, { label: 'もどる', onPick: back }], { x: MX, y: MY, w: MW, lineH: MLH, onCancel: back, fit: () => padFit(app, 100, 56), dodge: HEAD_DODGE });
      sel = Math.min(sel, N + RN - 1); onMenu = false; menu.index = -1; note = ''; noteT = 0; seq += 1;
      for (const r of RIVALS) if (rivalStage(r.id, save.data) > 0) { const a = rivalArt(r); assets.loadLazy(a.name, a.url); } // 会った相手の絵だけ読む
      app.audio.bgm('title');
    },
    exit() { seq += 1; },
    // 横持ちのスマホでは、見出しより下を少し縮めて、左下の移動スティックをよける（src/ui.js の padFit）
    update(dt) { if (noteT > 0) noteT -= dt; padFit(app, 100, 56).point(() => this.step()); },
    step() {
      const input = app.input, p = app.pointer;
      // マウス・タッチ：ますに乗せる（押す）と、その敵を選ぶ。メニューに乗せると、メニューへ移る。
      if (p.moved || p.clicked) {
        const cx = Math.floor((p.x - X0) / CW), cy = Math.floor((p.y - Y0) / CH), rx = Math.floor((p.x - RX) / RW);
        const i = rx >= 0 && rx < RN && p.y >= RY && p.y <= RY + RH && p.x - RX - rx * RW <= RW - 8 ? N + rx
          : cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && cy * COLS + cx < N && p.x - X0 - cx * CW <= CW - 8 && p.y - Y0 - cy * CH <= CH - 8 ? cy * COLS + cx : -1;
        if (p.clicked && linkOf(sel) && p.x >= HIT.x && p.x <= HIT.x + HIT.w && p.y >= HIT.y && p.y <= HIT.y + HIT.h) { p.clicked = false; openLink(); return; }
        if (i >= 0) {
          if (onMenu || sel !== i) { sel = i; onMenu = false; menu.index = -1; app.audio.sfx('ui_move'); }
          p.clicked = false;
        } else if (!onMenu && menu.over()) { onMenu = true; menu.index = 0; }
      }
      if (onMenu) {
        if (input.pressed('up') && menu.index === 0) { toGrid(); return; }
        if (input.pressed('down') && menu.index === menu.items.length - 1) return; // いちばん下で止める（上へ回りこまない）
        menu.update(input);
        return;
      }
      const to = (n) => { if (n !== sel) { sel = n; app.audio.sfx('ui_move'); } };
      if (sel >= N) {
        const r = sel - N;
        if (input.pressed('left') && r > 0) to(sel - 1);
        else if (input.pressed('right') && r < RN - 1) to(sel + 1);
        else if (input.pressed('up')) to(Math.min(N - 1, (ROWS - 1) * COLS + Math.floor(((r + 0.5) / RN) * COLS))); // すぐ上のますへ
        else if (input.pressed('down')) toMenu();
        else if (input.pressed('ok') && linkOf(sel)) openLink();
      } else {
        if (input.pressed('left') && sel % COLS > 0) to(sel - 1);
        if (input.pressed('right') && sel % COLS < COLS - 1 && sel + 1 < N) to(sel + 1);
        if (input.pressed('up') && sel >= COLS) to(sel - COLS);
        if (input.pressed('down')) to(sel + COLS < N ? sel + COLS : N + Math.min(RN - 1, Math.floor((((sel % COLS) + 0.5) / COLS) * RN)));
      }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); back(); }
    },
    draw(g) {
      backdrop(g);
      heading(g, '図鑑', `${dexCount()} / ${DEX.length}`);
      g.save(); padFit(app, 100, 56).apply(g);
      DEX.forEach((e, i) => {
        const x = X0 + (i % COLS) * CW, y = Y0 + Math.floor(i / COLS) * CH, w = CW - 8, h = CH - 8, known = (save.data.dex[e.id] || 0) > 0, on = !onMenu && i === sel;
        g.fillStyle = on ? 'rgba(212,167,44,0.32)' : (known ? 'rgba(212,167,44,0.14)' : 'rgba(21,18,23,0.6)'); g.fillRect(x, y, w, h);
        g.strokeStyle = on ? '#ffd84a' : (known ? 'rgba(212,167,44,0.7)' : 'rgba(255,243,196,0.18)'); g.lineWidth = on ? 3 : 1.5; g.strokeRect(x, y, w, h);
        dexFigure(g, e, x + w / 2, y + 88, 100, 76, known);
        g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.font = `800 15px ${DISP}`; g.fillStyle = known ? '#ffd84a' : 'rgba(255,243,196,0.5)'; g.fillText(known ? e.name : '？？？', x + w / 2, y + 109, w - 8);
      });
      this.rivals(g);
      // 右：選んだ敵の詳しい表示
      if (sel >= N) this.rival(g, RIVALS[sel - N]); else this.foe(g, DEX[sel]);
      g.font = `700 16px ${BODY}`; g.fillStyle = '#fff3c4'; g.textAlign = 'left';
      g.fillText('倒した敵が載る（修行場・自作ステージでも）。相手役は、会うと載り、勝つと説明がふえる。', 56, 652, 850);
      g.fillStyle = 'rgba(255,243,196,0.7)'; g.font = `700 14px ${BODY}`;
      g.fillText('矢印でえらぶ。いちばん下の段から、さらに下で「称号を見る」へ。', 56, 678);
      menu.draw(g);
      g.restore();
    },
    // 相手役の段
    rivals(g) {
      g.fillStyle = 'rgba(212,167,44,0.2)'; g.fillRect(X0, RY, TAG - 4, RH);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#ffd84a'; g.font = `800 19px ${DISP}`;
      [...'相手役'].forEach((ch, i) => g.fillText(ch, X0 + (TAG - 4) / 2, RY + 26 + i * 22));
      g.font = `700 14px ${NUM}`; g.fillStyle = '#fff3c4'; g.fillText(`${metCount(save.data)}/${RN}`, X0 + (TAG - 4) / 2, RY + 97);
      RIVALS.forEach((r, i) => {
        const x = RX + i * RW, w = RW - 8, st = rivalStage(r.id, save.data), on = !onMenu && sel === N + i, pw = Math.min(114, w * 0.44), tx = x + pw + 10, tw = w - pw - 18; // 絵の幅は、人数がふえたら縮む
        g.fillStyle = on ? 'rgba(212,167,44,0.32)' : (st ? 'rgba(212,167,44,0.14)' : 'rgba(21,18,23,0.6)'); g.fillRect(x, RY, w, RH);
        rivalFigure(g, r, x, RY, pw, RH, st > 0);
        g.strokeStyle = on ? '#ffd84a' : (st ? r.color : 'rgba(255,243,196,0.18)'); g.lineWidth = on ? 3 : 1.5; g.strokeRect(x, RY, w, RH);
        g.textAlign = 'left';
        g.font = `800 20px ${DISP}`; g.fillStyle = st ? '#ffd84a' : 'rgba(255,243,196,0.5)'; g.fillText(st ? r.name : '？？？', tx, RY + 48, tw);
        g.font = `700 15px ${BODY}`; g.fillStyle = st ? '#fff3c4' : 'rgba(255,243,196,0.5)'; g.fillText(['まだ会っていない', '会った', '勝った'][st], tx, RY + 74, tw);
      });
    },
    // 右の札：文を、見出しつきで上から順に置く道具
    blocks(g, y) {
      return (label, text) => {
        g.textAlign = 'left';
        g.font = `800 14px ${DISP}`; g.fillStyle = '#d4a72c'; g.fillText(label, PX + 20, y);
        g.font = `700 15px ${BODY}`; g.fillStyle = '#fff3c4';
        for (const ln of wrapText(g, text, PW - 40)) { y += 22; g.fillText(ln, PX + 20, y); }
        y += 30;
        return y;
      };
    },
    panel(g) {
      g.fillStyle = 'rgba(21,18,23,0.78)'; g.fillRect(PX, PY, PW, PH);
      g.strokeStyle = 'rgba(212,167,44,0.7)'; g.lineWidth = 1.5; g.strokeRect(PX, PY, PW, PH);
    },
    // 右の札：相手役
    rival(g, r) {
      const st = rivalStage(r.id, save.data), cx = PX + PW / 2;
      this.panel(g);
      rivalFigure(g, r, PIC.x + 1, PIC.y + 1, PIC.w - 2, PIC.h, st > 0);
      if (linkOf(sel)) {
        g.fillStyle = 'rgba(21,18,23,0.86)'; g.fillRect(LINK.x, LINK.y, LINK.w, LINK.h); g.strokeStyle = r.color; g.lineWidth = 1.5; g.strokeRect(LINK.x, LINK.y, LINK.w, LINK.h);
        g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 15px ${BODY}`; g.fillStyle = '#fff'; g.fillText(`${linkOf(sel).label}を開く`, LINK.x + 10, LINK.y + 15, LINK.w - 20);
        extMark(g, LINK.x + 10, LINK.y + 33, { url: linkOf(sel).url, size: 14, room: LINK.w - 16 });
      }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `800 25px ${DISP}`; g.fillStyle = st ? '#ffd84a' : 'rgba(255,243,196,0.6)'; g.fillText(st ? r.name : '？？？', cx, PY + 206, PW - 24);
      g.font = `700 15px ${BODY}`; g.fillStyle = st ? '#fff3c4' : 'rgba(255,243,196,0.55)';
      g.fillText(st > 1 ? `勝った数 ${save.data.dex[r.id]}` : st ? '会った（まだ勝っていない）' : 'まだ会っていない', cx, PY + 230);
      g.fillStyle = 'rgba(212,167,44,0.5)'; g.fillRect(PX + 18, PY + 244, PW - 36, 1);
      const block = this.blocks(g, PY + 270);
      let y = block(st ? '会える所' : '手がかり', st ? r.where : r.hint);
      if (st) y = block('どんな相手', r.act);
      if (st > 1) { y = block('対処', r.tip); g.textAlign = 'center'; g.font = `800 16px ${DISP}`; g.fillStyle = r.color; g.fillText(r.word, cx, PY + 482, PW - 24); }
      else { g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.55)'; g.fillText(st ? '勝つと、対処が載る。' : '会うと、名前と絵が載る。', PX + 20, y); }
      if (noteT > 0) { g.textAlign = 'center'; g.font = `700 14px ${BODY}`; g.fillStyle = 'rgba(21,18,23,0.92)'; g.fillRect(PX + 1, PY + 176, PW - 2, 34); g.fillStyle = '#ffd84a'; g.fillText(note, cx, PY + 198, PW - 20); }
    },
    // 右の札：海のいきもの
    foe(g, e) {
      const n = save.data.dex[e.id] || 0, known = n > 0, cx = PX + PW / 2;
      this.panel(g);
      dexFigure(g, e, cx, PY + 178, 262, 156, known);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `800 25px ${DISP}`; g.fillStyle = known ? '#ffd84a' : 'rgba(255,243,196,0.6)'; g.fillText(known ? e.name : '？？？', cx, PY + 218, PW - 24);
      g.font = `700 15px ${BODY}`; g.fillStyle = known ? '#fff3c4' : 'rgba(255,243,196,0.55)'; g.fillText(known ? `倒した数 ${n}` : 'まだ倒していない', cx, PY + 242);
      g.fillStyle = 'rgba(212,167,44,0.5)'; g.fillRect(PX + 18, PY + 256, PW - 36, 1);
      // 出る話は、まだ倒していない敵でも見せる（さがす手がかり）
      const st = dexStagesOf(e.id);
      const block = this.blocks(g, PY + 282);
      const y = block('出る話', st.length ? `第${runs(st)}話` : 'ものがたりには出ない');
      const note = DEX_NOTE[e.id];
      if (known && note) { block('動き', note[0]); block('対処', note[1]); }
      else if (!known) { g.textAlign = 'left'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.55)'; g.fillText('倒すと、動きと対処が載る。', PX + 20, y); }
    },
  };
}

// うでだめし（ボス連戦・生き残り戦）。
export function createChallengeScene(app) {
  let menu = null;
  const NOTES = [
    '4体のボスと、順に戦う。あいだの通路で回復できる。\nランクと最速が残る。',
    `敵の波をしのぐ。第${GOAL_WAVE}波を倒し切れば ゴール。\nそのあとは、やられるまで つづく延長戦にも進める。`,
    'その日だけのステージ。日付が変わると、形も敵も入れ替わる。\nきょうのランクと最速が残る。',
    '入るたびに形が変わるステージ。記録は残らない。\n「もう一度」なら、同じ形でやり直せる。',
    'ゲストのエリセ・ヴーガと、ライブハウスで1対1。相手は、こちらと同じ技を使う。\n体力が減ると覚醒して、動きが変わる。ランクと最速が残る。',
    'ゲストの夜桜はなびと、夜の屋上で1対1。間合いを取って、カードと花火で攻めてくる。\n扇のカードは戻ってくる。花火のあとは、火の粉が残る。ランクと最速が残る。',
    '長めの、変わった作りのステージ。崩れる床だらけ、上下に長い塔、\n玉をうって解く部屋。1本ごとに、ランクと最速が残る。',
    '',
  ];
  // スペシャルステージ：相手（ゲスト）と、メニューの何行めか。相手の絵は、画面を開いただけでは読まない（README「うでだめしで読む、相手の絵」）。
  // その行にとどまったら立ち姿だけを読み、選んだら残りを読んで、そろったらそのまま始める。形はキャラクターの画面（createCharsScene）と同じ
  const SPECIALS = [
    { ix: 4, guest: charById('erise'), label: 'スペシャル　対バン！エリセ・ヴーガ', id: 'special1', level: specialLevel, par: SPECIAL_PAR },
    { ix: 5, guest: charById('hanabi'), label: 'スペシャル　対戦！夜桜はなび', id: 'special2', level: special2Level, par: SPECIAL2_PAR, ambient: 'none' },
  ];
  const HOLD = 0.15, ahead = createAhead(); // とどまったと見なす秒数は、char-queue.js と同じ
  let loadNote = '', t = 0, at = -1, held = 0;
  let pend = null; // 選んだあとに待っている相手 { sp, state：''（読んでいる）・'ok'・'bad' }。待つ間にカーソルを動かす・「戻る」で、とりやめ
  const special = () => SPECIALS.find((sp) => sp.ix === menu.index);
  const FAIL = '相手の絵を読み込めなかった。通信を確かめて、もう一度。';
  const start = (sp) => app.go('play', { level: sp.level(), from: 'challenge', stageId: sp.id, par: sp.par, ambient: sp.ambient, onExit: () => app.go('challenge') });
  const giveUp = (text = '') => { pend = null; loadNote = text; };
  const leave = () => { if (pend) giveUp(); else app.go('home'); };
  function decide(sp) {
    const { key } = sp.guest;
    if (pend && pend.sp === sp) return;
    if (assets.charReady(key)) { start(sp); return; }
    const mine = pend = { sp, state: '' };
    if (menu.index !== at) { at = menu.index; held = 0; } // 行に触れずに いきなり選んだとき（クリック・タップ）。ここで合わせないと、読めなかった知らせが peek で消える
    loadNote = ''; ahead.stop();
    assets.loadChar(key).catch(() => false).then((ok) => { mine.state = ok ? 'ok' : 'bad'; });
  }
  // 相手の行にとどまったら、立ち姿を読む。立ち姿が出たあとも とどまっていたら、選ぶ前から少しずつ読んでおく
  function peek(dt) {
    const sp = special(), c = sp && sp.guest;
    if (menu.index !== at) { at = menu.index; held = 0; loadNote = ''; } else if (c && held < HOLD) {
      held += dt;
      if (held >= HOLD) loadLook(c).then((ok) => { if (!ok && app.sceneName === 'challenge' && special() === sp) loadNote = FAIL; });
    }
    ahead.look(c && lookReady(c) && !assets.charReady(c.key) ? c.key : '', dt, () => [...assets.charJobs(c.key).run, () => assets.loadChar(c.key)]);
  }
  let shownSeed = 0;
  // メニューを組む。日替わりの表示は、組んだ時点の日付のもの（shownSeed）。
  function build() {
      const noted = (note) => ({ sub: note || 'まだ', subShort: shortNote(note) });
      const tricksOf = (d) => TRICKS.filter((t) => d.best[t.id]).length;
      const tricksSub = () => { const n = tricksOf(save.data), all = tricksOf(whole(save.data)); return `${n} / ${TRICKS.length}${all > n ? `（全員で ${all}）` : ''}`; };
      const rankTime = (b) => `${b.rank ? `ランク${b.rank}　` : ''}${fmtTime(b.time)}`; // 成績は、いまのキャラの物。無ければ、ほかのキャラの物（records.js の bestNote）
      // 日替わりの道：きょうの種の記録だけを見せる（前の日の記録は、きょう終えたときに入れ替わる）
      const seed = dailySeed(), days = save.data.total.daily || 0;
      shownSeed = seed;
      const bd = bestNote('daily', rankTime, (b) => !!b && b.seed === seed);
      const back = () => app.go('challenge');
      const items = [
        { label: 'ボス連戦', ...noted(bestNote('rush', rankTime)), onPick: () => app.go('play', { level: rushLevel(), from: 'challenge', stageId: 'rush', onExit: back }) },
        { label: '生き残り戦', ...noted(survivalNote(save.data) || (survivalNote(whole(save.data)) && `ほかのキャラで　${survivalNote(whole(save.data))}`)), onPick: () => app.go('play', { level: survivalLevel(), from: 'survival', bgm: 'survival', onExit: back }) },
        { label: '日替わりの道', sub: bd ? `きょう　${bd}` : `きょうは まだ${days ? `（これまで ${days}日）` : ''}`, subShort: bd ? shortNote(bd) : '', onPick: () => {
          // ステージと種は、選んだ時点の日付から一緒に決める（画面を開いたまま日付が変わっても、きょうの道に入る）
          const d = new Date();
          app.go('play', { level: dailyLevel(d), from: 'challenge', stageId: 'daily', seed: dailySeed(d), onExit: back });
        } },
        { label: '気まぐれの道', sub: '入るたびに変わる', onPick: () => app.go('play', { level: randomLevel(Math.floor(Math.random() * 2147483647)), from: 'challenge', power: MODE_POWER.random, onExit: back }) },
        ...SPECIALS.map((sp) => ({ label: sp.label, ...noted(bestNote(sp.id, rankTime)), onPick: () => decide(sp) })),
        { label: 'からくりステージ', sub: tricksSub(), onPick: () => app.go('tricks') },
        { label: 'もどる', onPick: () => app.go('home') },
      ];
      // 行が多いので、行を上へ寄せて、高さも行の数に合わせて詰める（下の説明の文と、スマホの十字キーに重ならないように）
      menu = createMenu(app, items, { x: 90, y: 124, w: 720, lineH: Math.min(53, Math.floor(378 / items.length)), onCancel: leave });
  }
  return {
    quick: true,
    enter(p) { build(); if (p && p.at) menu.index = Math.max(0, menu.items.findIndex((i) => i.label === p.at)); app.audio.bgm('title'); giveUp(); t = 0; at = -1; },
    get waiting() { return pend; }, // 検査用
    // まだ読みはじめていない分は、捨てる
    exit() { pend = null; ahead.stop(); },
    update(dt) {
      t += dt;
      // 画面を開いたまま日付が変わったら、日替わりの表示を作り直す（選んでいる行はそのまま）
      if (dailySeed() !== shownSeed) { const i = menu.index; build(); menu.index = i; }
      if (pend) {
        if (special() !== pend.sp) giveUp();
        else if (pend.state === 'ok') { start(pend.sp); return; }
        else if (pend.state === 'bad') { giveUp(FAIL); app.audio.sfx('ui_cancel'); }
      } else peek(dt);
      menu.update(app.input);
    },
    draw(g) {
      backdrop(g);
      heading(g, 'うでだめし', `レベル ${save.data.lv}`);
      menu.draw(g);
      g.fillStyle = '#fff3c4'; g.font = `700 19px ${BODY}`; g.textAlign = 'left';
      const sp = special(), wait = sp && (pend ? '相手の絵を読み込み中… そろったら、このまま進みます' : loadNote);
      // 説明の文は、横持ちのスマホで移動スティックに掛かるときは、その分だけ右へ寄せる（2行そろえて）
      const nx = Math.max(96, Math.round(padEdge(app, 512, 568)));
      if (wait) g.fillStyle = '#ffd84a';
      (wait || NOTES[menu.index] || '').split('\n').forEach((ln, i) => g.fillText(ln, nx, 530 + i * 30));
      const C = currentChar(assets);
      if (sp) {
        // スペシャルステージを選んでいる間は、相手と向かい合わせに立たせる
        const GUEST = sp.guest;
        drawFrame(g, `${C.skey}p-special`, 7, 930, 660, playerScale('p-special', C, 7) * 2.1 * menuFit(C));
        if (lookReady(GUEST)) { const f = idleFrame(GUEST, t); drawFrame(g, GUEST.key + f.sheet, f.frame, 1150, 660, playerScale(f.sheet, GUEST, f.frame) * 2.1 * menuFit(GUEST), true); }
        else if (!loadNote) { g.fillStyle = '#fff3c4'; g.font = `700 20px ${BODY}`; g.textAlign = 'center'; g.fillText('読み込み中…', 1150, 420); g.textAlign = 'left'; }
      } else drawFrame(g, `${C.skey}p-special`, 7, 1040, 660, playerScale('p-special', C, 7) * 2.4 * menuFit(C));
    },
  };
}
