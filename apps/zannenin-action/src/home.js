// ホーム（ロビー）。題名の「はじめる」から入る、遊びの入口。2026-12-26 追加（0.22.0。ユーザー指定：
// 「そろそろ、スマホゲーみたいなUIに取り組むべき」「キャラゲーなので、選んでいるキャラがメイン画面にいてくれるっていうのが嬉しさ」）。
// 左に選んでいるキャラ（押すと、ひとことが替わる。文は src/home-lines.js）、右につぎの話の大きなカード、下に小さなボタン。
// どこも1回押せば届く（階層を作らない）。設定だけは、この上に札を重ねる（src/settings.js）。
// 置き場所とカーソルの動きの表は src/home-layout.js。見た目・文言は、すべて仮。
import { W, H, THEMES } from './level.js';
import { assets, drawFrame } from './assets.js';
import { DISP, BODY, NUM, tracking, outlined } from './fonts.js';
import { save, skillsOf, priceOf, whole } from './save.js';
import { MEDALS, medalCount, DEX, dexCount, completion, nextGoal, sealCount, storiesOf, storiesWhole, storyTotal } from './records.js';
import { STAGES, stageLevel, dailySeed } from './levels.js';
import { nextStory, chapterOf, doneIn } from './chapters.js';
import { CHARACTERS, charById, colorOf } from './characters.js';
import { animFrame, sheetScale } from './player-look.js';
import { talkName, createSpeaker } from './talk.js';
import { ownedPrizes } from './gacha.js';
import { PRIZES } from './gacha-prizes.js';
import { lockNews } from './gacha-lock.js';
import { startStory } from './prologue.js';
import { storyParams, nearLast, loadLastBoss } from './story-params.js';
import { DIFF_COLOR } from './quickmenu.js';
import { cloud } from './cloud.js';
import { drawIcon, iconOf } from './icons.js';
import { news } from './news.js';
import { homeLines, homeVoices, voiceOfLine } from './home-lines.js';
import { homeLayout, moveFrom, itemAt } from './home-layout.js';
import { createSettings } from './settings.js';
import { createMenu } from './ui.js';

export const FEET = { x: 322, y: 584 };         // キャラの足もと
// ゲームの中の大きさ（背丈 standH）の何倍で立たせるか。全キャラ共通なので、背丈の差は、ゲームの中のまま出る（ユーザー、2026-12-26：
// 「無理に大きく拡大せずに、キャラごとの大きさで表示してくれていいよ」）。2 は、いちばん高い子（240）の頭が、キャラの枠（home-layout.js の char）の上端に
// ちょうど収まる値で、もとの絵の画素にも近い（0.9〜1.35倍）。上げると、背の高い子が上の帯へ入り、絵も粗くなる
export const HOME_ZOOM = 2;
// 小さなボタンの字
const NAME = { chars: 'キャラクター', gacha: 'ガチャ', list: 'コレクション', dex: '図鑑', medals: '称号', prologue: 'はじまりの話', editor: 'ステージ工房', user: '自作ステージ' };
const CORNER = { back: '題名へ', credits: 'クレジット', profile: 'プロフィール', rank: 'ランキング', news: '更新履歴', settings: '設定' };
const GOLD = '#d4a72c', PALE = '#fff3c4', INK = '#151217';

// 選んでいるキャラの、待機の絵の接頭辞（色ちがいを選んでいて、その絵があれば色ちがい）。
// 絵がそろう前に開くので、currentChar（そろうまで残念院さんを返す）でなく、選んであるキャラをじかに見る
export const homeSheets = (c = charById(save.data.char)) => { const col = colorOf(c); return [...(col ? [`${col.key}p-idle`] : []), `${c.key}p-idle`]; };
// つぎに遊ぶ話（いま選んでいるキャラで、まだ終えていない、最初の話。chapters.js）。全部終えていれば null
export const nextStage = () => nextStory(save.data);
// うしろの舞台：つぎに遊ぶ話の舞台。全部終えた人は、はじめの舞台
export const homeBg = () => THEMES[stageLevel((nextStage() || STAGES[0]).id).theme].bg;

let cur = 'story';  // カーソル（ホームを離れても覚えている）
const turns = {};   // キャラごとの、いま言ったひとことの番号（ホームへ戻るたびに、つぎの文になる）

// ホームでの、待機の絵の倍率。はじめのコマを背丈の HOME_ZOOM 倍に合わせ、ほかのコマは、ゲームの中と同じ倍率の比（player-look.js の sheetScale）にする。
// 立ち姿（p-move）から決める playerScale は使わない：そのシートがまだ届いていないことがあり、届いたときに大きさが変わるため
export const homeScale = (c, sh, frame = 0) => ((c.standH * HOME_ZOOM) / sh.bbox[0].h) * (sheetScale('p-idle', c, frame) / sheetScale('p-idle', c, 0));

// 吹き出しの左上。しっぽの先が、顔の高さ（頭のてっぺんから、背丈の2割ほど下）で、体のすぐ右へ来るようにする。背の低い子では、下がる。
// 上は、名札が上の帯に掛からない所まで。右は、右の列（x 812〜）に掛からない所まで。sh が無い（絵が届く前）ときは、よくある体の幅で決める
export const BUBBLE = { w: 332, h: 92, tail: 70 };
export function bubbleAt(c, sh) {
  const b = sh && sh.bbox[0], right = b ? (b.x + b.w - sh.ax) * homeScale(c, sh) : 90;
  return { x: Math.round(Math.max(420, Math.min(466, FEET.x + right + 34))), y: Math.round(Math.max(128, FEET.y - c.standH * HOME_ZOOM * 0.8 - BUBBLE.tail)) };
}

export function createHomeScene(app) {
  let t = 0, items = [], info = null, later = false, line = null, lineT = 0, hop = 9, told = null, toldT = 0, toldMenu = null, toldCard = null, seenAt = 0, bgCv = null, bgName = '';
  const speaker = createSpeaker(app.audio); // ひとことの声。前の声を止めてから鳴らし、ボイスの音量が 0 なら鳴らさない（talk.js）
  const settings = createSettings(app, { close: () => closeSettings(), changed: () => refresh() });
  function closeSettings() { settings.shut(); refresh(); cur = 'settings'; if (app.update) app.update.sync(); }
  const openSettings = (how, at) => { settings[how](at); if (app.update) app.update.sync(); };

  // 画面に出す数を、記録から数える（入ったとき・設定で記録が入れかわったとき）
  function refresh() {
    const c = charById(save.data.char), next = nextStage(), ch = next && chapterOf(next.id), mine = storiesOf(c.id), any = storiesWhole(), today = whole(save.data).best.daily;
    const name = next ? stageLevel(next.id).name : '', cut = name.indexOf('　');
    const rest = skillsOf(c).filter((s) => save.skill(s.id) < s.max), can = rest.filter((s) => priceOf(s) <= save.data.coins).length;
    const buy = can ? `授かれる物 ${can}つ` : (rest.length ? '金貨を ためよう' : 'すべて 授かった');
    const daily = !!today && today.seed === dailySeed(); // だれか1人でも終えていれば「すんだ」
    info = {
      c, next, mine, any, // mine・any：終えた話の数（このキャラ・だれか1人でも。出ている章ぜんぶ）
      done: ch ? doneIn(ch, save.data) : mine, all: ch ? doneIn(ch, whole(save.data)) : any, total: ch ? ch.stages.length : storyTotal(), // カードの棒：つぎの話のある章の数。全部終えたら、出ている章ぜんぶ
      no: cut < 0 ? '' : name.slice(0, cut), title: cut < 0 ? name : name.slice(cut + 1), bg: homeBg(),
      tickets: save.data.gacha.tickets, pct: completion().pct, goal: nextGoal(), daily, buy, unread: news.unread, opened: lockNews.check() > 0, // opened：錠が外れて、見られるようになった景品がある
      sub: { chars: `${CHARACTERS.length}体`, gacha: `チケット ${save.data.gacha.tickets}`, list: `${ownedPrizes()} / ${PRIZES.length}`, dex: `${dexCount()} / ${DEX.length}`, medals: `${medalCount()} / ${MEDALS.length}`, prologue: '小話', editor: 'つくる', user: 'あそぶ' },
    };
    items = homeLayout({ allDone: !next, ranks: cloud.enabled });
    if (!items.some((i) => i.key === cur)) cur = 'story';
    assets.loadHome(homeSheets(c)[0], info.bg).then(([ok]) => { if (!ok) assets.loadHome(`${c.key}p-idle`); });
  }
  // つぎのひとこと。並びの先頭（進み具合の文）から、入るたび・押すたびに1つずつ
  function nextLine() {
    const l = homeLines(info.c.id, { done: info.mine, all: info.any, total: storyTotal(), tickets: info.tickets });
    if (!l.length) return null;
    let n = ((turns[info.c.id] ?? -1) + 1) % l.length;
    if (l[n] === line) n = (n + 1) % l.length;
    return { n, line: l[n] };
  }
  // aloud：声も鳴らす（人がキャラを押したときだけ。ホームに入って勝手に出るひとことは、文だけ）。声の無い文は、文だけ
  function speak(aloud) {
    const x = nextLine(), id = info.c.id;
    line = x && x.line; lineT = 0; if (x) turns[id] = x.n;
    if (aloud) { const v = x && voiceOfLine(id, line); speaker.warm([v]); speaker.say(v); }
    if (x) speaker.warm([voiceOfLine(id, nextLine().line)]); // つぎに押したときに言う1本だけを、先に読む
  }
  // 「第○話」のカード。絵がそろう前は、待ちの画面をはさんでから始める（始めるときに、いまのキャラの絵を見るため）
  const story = () => {
    if (!info.next) { app.go('select'); return; }
    const id = info.next.id, run = () => startStory(app, id, storyParams(app, id, 'home'));
    const i = STAGES.findIndex((s) => s.id === id);
    if (i >= 0 && nearLast(i)) loadLastBoss();
    if (app.heavyReady) run(); else app.go('wait', { run });
  };
  const PICK = {
    back: () => app.go('title'),
    news: () => app.go('history'),
    credits: () => app.go('credits', { back: { scene: 'home', params: { at: 'credits' } } }), // 制作者クレジット（src/credits-scene.js）
    profile: () => app.go('profile'), // プレイヤー名とアイコン（src/profile-scene.js）
    rank: () => app.go('rank'),       // ランキング（src/rank-scene.js）
    settings: () => openSettings('open'),
    char: () => { speak(true); hop = 0; },
    story,
    pick: () => app.go('select'),
    challenge: () => app.go('challenge'),
    shop: () => app.go('shop', { back: 'home' }),
    coinshop: () => app.go('coinshop'), // 金貨で、ガチャチケとアイコンをもらう（src/coin-shop-scene.js）
    chars: () => app.go('chars'),
    gacha: () => app.go('gachabox'),
    list: () => app.go('gachalist'),
    dex: () => app.go('dex'),
    medals: () => app.go('medals'),
    prologue: () => app.go('prologue', { onExit: () => app.go('home', { at: 'prologue' }) }), // 物語の導入を、いま選んでいるキャラで見返す
    editor: () => app.go('editor'),
    user: () => app.go('userlevels'),
  };
  function pick(key) { cur = key; app.audio.sfx(key === 'back' ? 'ui_cancel' : 'ui_ok'); PICK[key](); }

  return {
    get busy() { return settings.active || !!told; }, get told() { return told; }, settings, get info() { return info; }, // 設定を重ねている間（更新のお知らせを出さない。src/update.js）
    get items() { return items; }, get cur() { return cur; }, get line() { return line; }, // 動作確認用（tools/home-play.mjs）
    quick: () => (settings.active || told ? null : { hit: { x: 440, y: 8, w: 400, h: 88 } }),
    // どこもじかに押せるので、横持ちでは、画面に重なるスティックと「決定」「戻る」を出さない。縦持ちは、画面の下に並ぶので、そのまま
    touchHide: () => (app.portrait ? '' : 'cine'),
    // p.at：カーソルを置く物（戻ってきたとき）。p.open：'settings'・'controls'＝設定を開いた形で始める（p.at は、行の名前）
    // p.later：「どちらの記録を使うか」を、あとで選ぶ、と言われて戻った。p.hello：題名から入った
    enter(p = {}) {
      t = p.hello ? 0 : 0.2; hop = 9; settings.shut();
      later = !!p.later; cloud.visit(); news.greet();
      refresh();
      if (p.open === 'controls') openSettings('controls', p.at || 'キーの割り当て');
      else if (p.open === 'settings') openSettings('open', p.at);
      else if (p.at && items.some((i) => i.key === p.at)) cur = p.at;
      if (p.open) cur = 'settings';
      told = !settings.active && (save.data.told || save.data.moved) ? charById(save.data.told || save.data.moved) : null; toldT = 0; if (told) toldMenu = askTold();
      speak();
      app.audio.bgm('title');
    },
    exit() { settings.shut(); told = null; speaker.cut(); speaker.drop(homeVoices(info.c.id).map(([v]) => v)); },
    update(dt) {
      t += dt; lineT += dt; hop += dt; speaker.tick(dt);
      if (settings.active) { settings.update(); return; }
      // 別の端末で進んだ記録があるとき（src/cloud.js）は、アカウントの画面へ移る
      // 持ち主のいる記録なのに、ログインしていないとき（ログインが切れた、など）も、アカウントの画面で選んでもらう
      const { shut } = cloud;
      if (t > 0.5 && !save.hold && ((!later && cloud.due()) || shut)) { app.go('account', { auto: true }); return; }
      if (shut) { app.pointer.clicked = false; return; } // 移る前のわずかな間に、押して始められないように
      const input = app.input, p = app.pointer;
      if (told) { // 知らせの札：「引きつぎ先を えらぶ」のほかは、どこを押しても閉じる。出た直後の一押し（前の画面からの連打）は受けない
        toldT += dt;
        if (toldT > 0.5) { toldMenu.update(input); if (told && p.clicked) { app.audio.sfx('ui_ok'); toldMenu.items[0].onPick(); } else if (told && input.pressed('attack')) toldMenu.pick(); }
        p.clicked = false;
        return;
      }
      if (p.moved || p.clicked) {
        const on = itemAt(items, p);
        if (on && p.clicked) { p.clicked = false; pick(on.key); return; }
        if (on && on.key !== cur) { cur = on.key; app.audio.sfx('ui_move'); }
      }
      for (const d of ['left', 'right', 'up', 'down']) {
        if (!input.pressed(d)) continue;
        const to = moveFrom(items, cur, d);
        if (to !== cur) { cur = to; app.audio.sfx('ui_move'); }
      }
      if (input.pressed('ok')) { pick(cur); return; }
      if (input.pressed('cancel')) { app.audio.sfx('ui_cancel'); app.go('title'); }
    },
    draw(g) {
      drawBack(g); drawChar(g); drawBubble(g);
      for (const i of items) if (i.key !== 'char') drawItem(g, i);
      drawTop(g); drawGoal(g); drawFoot(g);
      if (settings.active) settings.draw(g);
      if (told) drawTold(g);
    },
  };

  // 成績と金の印がキャラごとになった（2026-12-27）ことの知らせ。分ける前の記録を引きついだ人（save.data.told）と、金貨が別々だった 0.23.2〜0.23.5 の記録を読んだ人（save.data.moved）に、
  // はじめてホームへ来たときに1度だけ。両方に当たる人には、1枚にまとめる。
  // 引きつぎ先は、ここからも選びなおせる（src/settings.js の buildHeir）。0.23.4 より前に閉じた人には、もう1度だけ出る（src/save.js の settleHeir）
  function askTold() {
    const { told: heir, moved } = save.data, small = (s) => [s, PALE, 21];
    const has = sealCount(save.runOf(told.id)) > 0, coins = save.data.coins; // 金の印は、通貨の金貨と取りちがえやすいので、「話ごとに3つある」と言いそえる
    const lines = heir ? [
      [`これまでの記録は、「${told.name}」が引きつぎました。`, '#fff', 24],
      small(has ? `話ごとに3つある 金の印も、「${told.name}」が持っています。` : '話ごとに3つある 金の印も、キャラごとに集めます。'),
      small('ほかのキャラは、終えた話の「済」だけ残り、ランクと金の印は、はじめからです。'),
      small(moved ? `布教所で使う金貨は、全員の分を合わせて、1つに戻りました（${coins}枚）。` : '金貨・称号・図鑑・ガチャと、全体の達成率は、全員で1つのままです。'),
      small('話は、いままでどおり、どのキャラでも全部選べます。'),
      small('引きつぎ先は、「設定」の「引きつぎ先を えらぶ」で、あとからも変えられます。'),
    ] : [
      [coins ? `布教所で使う金貨は、全員の分を合わせて ${coins}枚です。` : '布教所で使う金貨は、どのキャラでも同じ物を使います。', '#fff', 24],
      small('かわりに、話ごとに3つある 金の印が、キャラごとになりました。'),
      ...(has ? [small(`いまの金の印は、「${told.name}」が持っています。`)] : []),
      ...(save.heir() ? [small('持ち主は、「設定」の「引きつぎ先を えらぶ」で、クリアの記録ごと入れかえられます。')] : []),
    ];
    toldCard = { title: heir ? 'クリアの記録と金の印が、キャラごとになりました' : '金貨は、全員で1つに戻りました', lines };
    const shut = () => { told = null; save.data.told = ''; save.data.moved = ''; save.store(); if (app.update) app.update.sync(); };
    const rows = heir ? [
      { label: 'このままでよい', onPick: shut },
      ...(save.heir() ? [{ label: '引きつぎ先を えらぶ', onPick: () => { shut(); openSettings('heir', () => closeSettings()); } }] : []),
    ] : [{ label: 'わかった', onPick: shut }];
    toldCard.h = 150 + lines.length * 44 + rows.length * 70;
    return createMenu(app, rows, { x: W / 2 - 200, y: (H + toldCard.h) / 2 - 22 - rows.length * 70, w: 400, lineH: 70, onCancel: shut });
  }
  function drawTold(g) {
    const k = Math.min(1, toldT / 0.2), w = 800, h = toldCard.h, x = (W - w) / 2, y = (H - h) / 2;
    g.save(); g.globalAlpha = k; g.fillStyle = 'rgba(8,6,12,0.72)'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(30,24,30,0.98)'; g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 3; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 30px ${DISP}`; tracking(g, 2); outlined(g, toldCard.title, W / 2, y + 62, '#ffd84a', 6); tracking(g, 0);
    toldCard.lines.forEach(([s, col, fs], i) => { g.font = `700 ${fs}px ${BODY}`; g.fillStyle = col; g.fillText(s, W / 2, y + 120 + i * 44, w - 60); });
    toldMenu.draw(g);
    g.restore();
  }

  // ---- 描く ----
  // うしろ：舞台の絵を小さく描いて引きのばし、ぼかす（手前のキャラとカードが立つように）。1度だけ作って、使いまわす
  function drawBack(g) {
    g.fillStyle = INK; g.fillRect(0, 0, W, H);
    const im = assets.img(info.bg);
    if (im && bgName !== info.bg) {
      const small = document.createElement('canvas'); small.width = 320; small.height = 180;
      const s = small.getContext('2d'), k = 320 / im.width; s.imageSmoothingQuality = 'high';
      s.drawImage(im, 0, -14, 320, im.height * k);
      bgCv = document.createElement('canvas'); bgCv.width = W; bgCv.height = H;
      const b = bgCv.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(small, 0, 0, W, H);
      const shade = (x0, y0, x1, y1, stops) => { const gr = b.createLinearGradient(x0, y0, x1, y1); for (const [p, a] of stops) gr.addColorStop(p, `rgba(21,18,23,${a})`); b.fillStyle = gr; b.fillRect(0, 0, W, H); };
      shade(0, 0, W, 0, [[0, 0.34], [0.24, 0.12], [0.5, 0.42], [1, 0.72]]);
      shade(0, 0, 0, H, [[0, 0.66], [0.2, 0.1], [0.66, 0.1], [0.86, 0.72], [1, 0.9]]);
      bgName = info.bg; seenAt = t;
    }
    if (bgCv && bgName === info.bg) { g.save(); g.globalAlpha = Math.min(1, (t - seenAt) / 0.4 + 0.02); g.drawImage(bgCv, 0, 0, W, H); g.restore(); }
    // キャラのうしろの光の輪（そのキャラの色。ゆっくり回る）
    const col = info.c.color || '#ffd84a', cx = FEET.x, cy = 330;
    g.save(); g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(cx, cy, 20, cx, cy, 300); gl.addColorStop(0, `${col}55`); gl.addColorStop(1, `${col}00`);
    g.fillStyle = gl; g.fillRect(0, 0, 660, H);
    g.translate(cx, cy); g.rotate(t * 0.05); g.strokeStyle = col;
    g.globalAlpha = 0.34; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 236, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.22; g.lineWidth = 12; g.setLineDash([3, 21.7]); g.beginPath(); g.arc(0, 0, 252, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.globalAlpha = 0.5; g.fillStyle = col;
    for (let i = 0; i < 4; i += 1) { g.rotate(Math.PI / 2); g.fillRect(-2.5, -290, 5, 34); g.fillRect(-10, -279, 20, 5); }
    g.restore();
    // 足もとの台
    g.save(); g.translate(FEET.x, FEET.y + 2); g.scale(1, 0.15);
    g.fillStyle = 'rgba(12,10,14,0.55)'; g.beginPath(); g.arc(0, 40, 214, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(30,24,30,0.86)'; g.beginPath(); g.arc(0, 0, 200, 0, Math.PI * 2); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 6; g.stroke();
    g.strokeStyle = `${col}88`; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // いま出せる、待機の絵の名前（まだ届いていなければ undefined）
  function charSheet() { return homeSheets(info.c).find((n) => assets.sheet(n)); }
  // キャラ：待機の絵を、背丈どおりの大きさで。息をするように、ゆっくり大きさを変え、押すと跳ねる（絵全体の拡大・上下だけ。絵には手を入れない）
  function drawChar(g) {
    const c = info.c, name = charSheet(), sh = name && assets.sheet(name), size = c.standH * HOME_ZOOM;
    if (!sh) {
      // 絵が届くまで：台から立ちのぼる光の柱と「よみこみ中」
      const top = FEET.y - size, half = 150;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2.4);
      for (let i = 0; i < 60; i += 1) { // 左右へ薄れる、縦の帯を並べる
        const x = -half + i * 5, a = Math.cos(((x + 2.5) / half) * (Math.PI / 2)) ** 2 * 0.42;
        const gr = g.createLinearGradient(0, top, 0, FEET.y); gr.addColorStop(0, 'rgba(255,243,196,0)'); gr.addColorStop(1, `rgba(255,243,196,${a})`);
        g.fillStyle = gr; g.fillRect(FEET.x + x, top, 5, size);
      }
      for (let i = 0; i < 14; i += 1) { // のぼる光の粒
        const u = (t * 0.22 + i * 0.37) % 1, x = FEET.x + Math.sin(i * 2.4) * 104;
        g.globalAlpha = Math.sin(u * Math.PI) * 0.9; g.fillStyle = PALE; g.beginPath(); g.arc(x, FEET.y - u * size * 0.9, 2 + (i % 3), 0, Math.PI * 2); g.fill();
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 20px ${DISP}`;
      outlined(g, 'よみこみ中', FEET.x, FEET.y - size / 2, '#ffd84a', 5);
      g.restore(); return;
    }
    const f = animFrame({ skey: name.slice(0, -6) }, c.anim && c.anim.idle, t) || { frame: 0 };
    const jump = hop < 0.62 ? Math.abs(Math.sin((hop / 0.31) * Math.PI)) * (hop < 0.31 ? 34 : 13) : 0;
    const sc = homeScale(c, sh, f.frame) * (c.id === 'erise' ? 1 : 1 + 0.004 * Math.sin(t * 1.9));
    g.save(); g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 16; g.shadowOffsetX = 6;
    drawFrame(g, name, f.frame, FEET.x, FEET.y - jump, sc);
    g.restore();
    if (cur === 'char' && !settings.active) { // カーソルがキャラにあるとき：足もとの台が光る
      g.save(); g.translate(FEET.x, FEET.y + 2); g.scale(1, 0.15); g.strokeStyle = '#ffd84a'; g.lineWidth = 12; g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 6);
      g.beginPath(); g.arc(0, 0, 212, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke(); g.restore();
    }
  }

  // ひとことの吹き出し：頭の右。上に、名札とレベル
  function drawBubble(g) {
    if (!line) return;
    const k = Math.min(1, lineT / 0.16), { x, y } = bubbleAt(info.c, assets.sheet(charSheet())), { w, h, tail } = BUBBLE;
    g.save(); g.globalAlpha = k; g.translate(x, y + h / 2); g.scale(0.94 + 0.06 * k, 0.94 + 0.06 * k); g.translate(-x, -y - h / 2);
    g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
    g.fillStyle = 'rgba(255,250,236,0.96)';
    g.beginPath(); g.roundRect(x, y, w, h, 14); g.fill();
    g.beginPath(); g.moveTo(x + 4, y + 50); g.lineTo(x - 20, y + tail); g.lineTo(x + 4, y + tail + 2); g.closePath(); g.fill();
    g.shadowColor = 'transparent'; g.shadowOffsetY = 0;
    // 名札
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `800 16px ${DISP}`;
    const nm = talkName(info.c), lv = `レベル ${save.data.lv}`, nw = Math.min(206, g.measureText(nm).width);
    g.font = `700 14px ${BODY}`; const lw = g.measureText(lv).width;
    g.fillStyle = INK; g.beginPath(); g.roundRect(x + 14, y - 20, nw + lw + 42, 32, 6); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 1.5; g.stroke();
    g.font = `800 16px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText(nm, x + 28, y - 3, nw);
    g.font = `700 14px ${BODY}`; g.fillStyle = PALE; g.fillText(lv, x + 28 + nw + 14, y - 3);
    // 文（1行 22字まで。長い行に合わせて、字の大きさを決める）
    const n = Math.max(...line.map((s) => s.length)), fs = Math.min(19, (w - 34) / n);
    g.font = `700 ${fs.toFixed(1)}px ${BODY}`; g.fillStyle = '#2a2230';
    line.forEach((s, i) => g.fillText(s, x + 18, y + (line.length > 1 ? 38 + i * 30 : 52)));
    g.restore();
  }

  // 出だし：右から、順にふわっと入る
  function slide(g, order) {
    const k = Math.max(0, Math.min(1, (t - 0.05 - order * 0.045) / 0.28)), e = 1 - (1 - k) ** 3;
    g.globalAlpha *= e; g.translate((1 - e) * 46, 0);
  }
  // 札の地
  function plate(g, r, on, rad = 10) {
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
    const f = g.createLinearGradient(0, r.y, 0, r.y + r.h); f.addColorStop(0, on ? 'rgba(74,56,20,0.96)' : 'rgba(44,36,44,0.92)'); f.addColorStop(1, 'rgba(21,18,23,0.94)');
    g.fillStyle = f; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, rad); g.fill(); g.restore();
  }
  function edge(g, r, on, rad = 10) {
    g.strokeStyle = on ? '#ffd84a' : 'rgba(212,167,44,0.62)'; g.lineWidth = on ? 3.5 : 1.5;
    if (on) { g.shadowColor = 'rgba(255,216,74,0.7)'; g.shadowBlur = 12 + 5 * Math.sin(t * 5); }
    g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, rad); g.stroke(); g.shadowBlur = 0;
  }
  function badge(g, x, y, text) { // 数・新着の印
    g.save(); g.font = `900 16px ${BODY}`; const w = Math.max(28, g.measureText(text).width + 14);
    g.fillStyle = '#e0413a'; g.beginPath(); g.roundRect(x - w, y, w, 28, 14); g.fill(); g.strokeStyle = PALE; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x - w / 2, y + 15); g.restore();
  }

  function drawItem(g, r) {
    const on = cur === r.key && !settings.active;
    g.save();
    if (r.key === 'story') { slide(g, 0); drawStory(g, r, on); }
    else if (r.key === 'pick') { slide(g, 1); drawPick(g, r, on); }
    else if (r.key === 'challenge') { slide(g, 2); drawMid(g, r, on); }
    else if (r.key === 'shop' || r.key === 'coinshop') { slide(g, r.key === 'shop' ? 3 : 3.5); drawHalf(g, r, on); }
    else if (r.y < 100) drawCorner(g, r, on);
    else { slide(g, 3 + (r.x / W) * 4); drawSmall(g, r, on); }
    g.restore();
  }

  // 大きなカード：つぎの話。うしろに、その話の舞台の絵
  function drawStory(g, r, on) {
    plate(g, r, on, 14);
    g.save(); g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 14); g.clip();
    const im = assets.img(info.bg);
    if (im) {
      const s = Math.max(r.w / im.width, r.h / im.height) * 1.12, dx = Math.sin(t * 0.25) * 10;
      g.globalAlpha *= 0.96; g.drawImage(im, r.x + (r.w - im.width * s) / 2 + dx, r.y + (r.h - im.height * s) * 0.4, im.width * s, im.height * s);
    }
    const gr = g.createLinearGradient(0, r.y, 0, r.y + r.h); gr.addColorStop(0, 'rgba(21,18,23,0.5)'); gr.addColorStop(0.35, 'rgba(21,18,23,0.18)'); gr.addColorStop(0.72, 'rgba(21,18,23,0.78)'); gr.addColorStop(1, 'rgba(21,18,23,0.94)');
    g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h);
    g.restore();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.font = `800 24px ${DISP}`; tracking(g, 3); outlined(g, 'ものがたり', r.x + 20, r.y + 40, '#ffd84a', 5); tracking(g, 0);
    // いまの難しさ
    const d = save.diff(); g.font = `800 17px ${DISP}`; const dw = g.measureText(d.name).width + 24;
    g.fillStyle = 'rgba(21,18,23,0.86)'; g.beginPath(); g.roundRect(r.x + r.w - 16 - dw, r.y + 16, dw, 30, 15); g.fill(); g.strokeStyle = DIFF_COLOR[d.id]; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = DIFF_COLOR[d.id]; g.fillText(d.name, r.x + r.w - 4 - dw, r.y + 37);
    const lead = info.next ? (info.mine ? 'つづきから' : 'はじめから') : `全${info.total}話、終えました`;
    g.font = `700 16px ${BODY}`; outlined(g, lead, r.x + 20, r.y + 108, PALE, 4);
    g.font = `800 40px ${DISP}`; tracking(g, 2); outlined(g, info.next ? info.no : '話をえらぶ', r.x + 18, r.y + 153, '#fff', 7); tracking(g, 0);
    if (info.next) { g.font = `800 25px ${DISP}`; outlined(g, info.title, r.x + 20, r.y + 190, PALE, 5); }
    // 下：すすみ具合の棒と「あそぶ」
    const bx = r.x + 20, bw = r.w - 178, by = r.y + r.h - 26;
    g.font = `700 15px ${BODY}`; g.fillStyle = PALE; g.fillText(`${info.done} / ${info.total} 話${info.all > info.done ? `（全員で ${info.all}）` : ''}`, bx, by - 8, bw);
    g.fillStyle = 'rgba(255,243,196,0.22)'; g.beginPath(); g.roundRect(bx, by, bw, 8, 4); g.fill();
    if (info.all > info.done) { g.fillStyle = 'rgba(255,243,196,0.42)'; g.beginPath(); g.roundRect(bx, by, (bw * info.all) / info.total, 8, 4); g.fill(); } // ほかのキャラで終えた分
    if (info.done) { g.fillStyle = GOLD; g.beginPath(); g.roundRect(bx, by, Math.max(8, (bw * info.done) / info.total), 8, 4); g.fill(); }
    const px = r.x + r.w - 142, py = r.y + r.h - 56, f = g.createLinearGradient(0, py, 0, py + 42); f.addColorStop(0, '#ffe27a'); f.addColorStop(1, '#c4901a');
    g.fillStyle = f; g.beginPath(); g.roundRect(px, py, 126, 42, 21); g.fill();
    g.fillStyle = INK; g.font = `800 22px ${DISP}`; g.textBaseline = 'middle'; g.fillText(info.next ? 'あそぶ' : '一覧へ', px + 22, py + 22);
    const ax = px + 104 + Math.sin(t * 4) * 2; g.beginPath(); g.moveTo(ax - 6, py + 13); g.lineTo(ax + 6, py + 21); g.lineTo(ax - 6, py + 29); g.closePath(); g.fill();
    edge(g, r, on, 14);
  }
  // 「話を選ぶ」：縦に細い札
  function drawPick(g, r, on) {
    plate(g, r, on, 14); const cx = r.x + r.w / 2;
    icon(g, 'pick', cx, r.y + 62, on);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 21px ${DISP}`; g.fillStyle = on ? '#ffd84a' : PALE;
    [...'話を選ぶ'].forEach((ch, i) => g.fillText(ch, cx, r.y + 122 + i * 30));
    edge(g, r, on, 14);
  }
  // 中くらいのカード
  function drawMid(g, r, on) {
    plate(g, r, on, 12);
    g.save(); g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 12); g.clip();
    const tint = '214,70,110';
    const gl = g.createRadialGradient(r.x + r.w - 52, r.y + 74, 8, r.x + r.w - 52, r.y + 74, 130); gl.addColorStop(0, `rgba(${tint},0.5)`); gl.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = gl; g.fillRect(r.x, r.y, r.w, r.h);
    const bob = Math.sin(t * 1.6) * 3;
    pic(g, 'boss-kraken', 0, r.x + r.w - 58, r.y + 150 + bob, 102);
    const sh = g.createLinearGradient(0, r.y + 84, 0, r.y + r.h); sh.addColorStop(0, 'rgba(21,18,23,0)'); sh.addColorStop(0.7, 'rgba(21,18,23,0.86)'); g.fillStyle = sh; g.fillRect(r.x, r.y + 84, r.w, r.h - 84);
    g.restore();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 27px ${DISP}`; tracking(g, 2); outlined(g, 'うでだめし', r.x + 16, r.y + 42, on ? '#ffd84a' : '#fff', 6); tracking(g, 0);
    const [a, b] = ['ボス連戦・特別な相手', info.daily ? 'きょうの道 すんだ' : 'きょうの道 まだ'];
    g.font = `700 16px ${BODY}`; g.fillStyle = PALE; g.fillText(a, r.x + 16, r.y + r.h - 38, r.w - 32);
    g.fillStyle = '#9dffb0'; g.fillText(b, r.x + 16, r.y + r.h - 15, r.w - 32);
    edge(g, r, on, 12);
  }
  // その半分の高さのカード：布教所とコインショップ
  function drawHalf(g, r, on) {
    const b = { x: r.x, y: r.y + 2, w: r.w, h: r.h - 4 }, coin = r.key === 'coinshop', bob = Math.sin(t * 1.6 + (coin ? 1 : 0)) * 2, ax = b.x + b.w - 34;
    plate(g, b, on);
    g.save(); g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 10); g.clip();
    const tint = coin ? '255,190,70' : '120,170,255', gl = g.createRadialGradient(ax, b.y + 46, 6, ax, b.y + 46, 100); gl.addColorStop(0, `rgba(${tint},0.45)`); gl.addColorStop(1, `rgba(${tint},0)`);
    g.fillStyle = gl; g.fillRect(b.x, b.y, b.w, b.h);
    if (coin) { icon(g, 'ticket', ax - 6, b.y + 58 + bob, on, 0.95); pic(g, 'items', 4, ax + 14, b.y + 80 + bob * 0.6, 30); } else pic(g, 'items', 5, ax, b.y + 78 + bob, 54);
    g.restore();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `800 ${coin ? 22 : 25}px ${DISP}`; tracking(g, coin ? 0.5 : 2); outlined(g, coin ? 'コインショップ' : '布教所', b.x + 14, b.y + 35, on ? '#ffd84a' : '#fff', 5); tracking(g, 0);
    g.font = `700 15px ${BODY}`; g.fillStyle = coin ? PALE : '#9dffb0'; g.fillText(coin ? 'チケットとアイコン' : info.buy, b.x + 14, b.y + 65, b.w - 80);
    edge(g, b, on);
  }
  // 動きの絵・持ち物の絵を、足もとの位置と高さで描く（まだ届いていなければ、何も出さない）
  function pic(g, sheet, frame, x, y, h) { const s = assets.sheet(sheet); if (s) drawFrame(g, sheet, frame, x, y, h / s.bbox[frame].h); }

  // 下の列の小さなボタン
  function drawSmall(g, r, on) {
    const b = { x: r.x + 1, y: r.y + 2, w: r.w - 2, h: r.h - 4 };
    plate(g, b, on); icon(g, r.key, b.x + 32, b.y + 30, on);
    g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = `700 15px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.82)';
    g.fillText(info.sub[r.key], b.x + b.w - 12, b.y + 30, b.w - 72);
    g.textAlign = 'center'; g.font = `800 19px ${DISP}`; g.fillStyle = on ? '#ffd84a' : '#fff'; g.fillText(NAME[r.key], b.x + b.w / 2, b.y + 63, b.w - 14);
    edge(g, b, on);
    if (r.key === 'list' && info.opened) badge(g, b.x + b.w + 2, b.y - 10, 'NEW');
    if (r.key === 'gacha' && info.tickets > 0) badge(g, b.x + b.w + 2, b.y - 10, info.tickets > 99 ? '99+' : String(info.tickets));
  }
  // 上の角のボタン（題名へ・クレジット・更新履歴・設定）
  function drawCorner(g, r, on) {
    const b = { x: r.x + 2, y: r.y + 4, w: r.w - 4, h: r.h - 14 };
    plate(g, b, on); if (r.key === 'profile') drawIcon(g, iconOf(), b.x + b.w / 2, b.y + 26, 42); else icon(g, r.key, b.x + b.w / 2, b.y + 28, on);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 16px ${DISP}`; g.fillStyle = on ? '#ffd84a' : PALE; g.fillText(CORNER[r.key], b.x + b.w / 2, b.y + 59, b.w - 6);
    edge(g, b, on);
    if (r.key === 'news' && info.unread) badge(g, b.x + b.w + 4, b.y - 4, 'NEW');
    if (r.key === 'rank' && cloud.rank.barred) badge(g, b.x + b.w + 4, b.y - 4, '載らない'); // デバッグで書きかえた記録。わけは、ランキングの画面に出る
  }
  // 上の帯：金貨とチケット（押す物ではない）
  function drawTop(g) {
    g.save(); g.textBaseline = 'middle'; g.textAlign = 'right';
    const chip = (x, w, v, art) => {
      g.fillStyle = 'rgba(21,18,23,0.8)'; g.beginPath(); g.roundRect(x, 30, w, 44, 22); g.fill(); g.strokeStyle = 'rgba(212,167,44,0.5)'; g.lineWidth = 1.5; g.stroke();
      art(x + 22, 52); g.font = `900 20px ${NUM}`; g.fillStyle = '#ffd84a'; g.fillText(String(v), x + w - 13, 53, w - 56);
    };
    chip(852, 116, save.data.coins, (x, y) => { if (assets.sheet('items')) pic(g, 'items', 4, x, y + 15, 30); else { g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); } });
    chip(974, 90, info.tickets, (x, y) => icon(g, 'ticket', x, y, false, 0.72));
    // アカウントID（ログイン中だけ。src/cloud.js）
    if (cloud.id) { g.font = `700 17px ${BODY}`; outlined(g, `ID ${cloud.id}`, 1060, 90, PALE, 4); }
    g.restore();
  }
  // 右の列のまん中：達成率と、つぎの目標
  function drawGoal(g) {
    g.save(); slide(g, 1.5); g.textBaseline = 'middle'; g.textAlign = 'left';
    const x = 812, y = 380, cy = y + 15;
    g.fillStyle = 'rgba(21,18,23,0.74)'; g.beginPath(); g.roundRect(x, y, 452, 28, 14); g.fill();
    g.font = `800 14px ${DISP}`; g.fillStyle = GOLD; g.fillText('全体の達成率', x + 14, cy);
    g.font = `900 17px ${NUM}`; g.fillStyle = '#ffd84a'; g.fillText(`${info.pct}%`, x + 106, cy);
    g.font = `800 14px ${DISP}`; g.fillStyle = GOLD; g.fillText('つぎの目標', x + 156, cy);
    g.font = `700 14px ${BODY}`; g.fillStyle = PALE; g.fillText(info.goal, x + 234, cy, 208);
    g.restore();
  }
  // いちばん下：左に、権利の一言（いま選んでいるキャラの fanwork。ゲストの公式の決まり。消さない）
  function drawFoot(g) {
    g.save(); g.textBaseline = 'alphabetic'; g.font = `700 16px ${BODY}`;
    if (info.c.fanwork) { g.textAlign = 'left'; outlined(g, info.c.fanwork, 20, 710, 'rgba(255,243,196,0.95)', 4); }
    g.restore();
  }

  // 線の印。(x, y) がまん中、大きさはおよそ 36
  function icon(g, key, x, y, on, s = 1) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = on ? '#fff3c4' : '#ffd84a'; g.fillStyle = g.strokeStyle; g.lineWidth = 2.6; g.lineJoin = 'round'; g.lineCap = 'round';
    const path = (fn, fill) => { g.beginPath(); fn(); if (fill) g.fill(); else g.stroke(); };
    const box = (a, b, w, h, r = 3) => path(() => g.roundRect(a, b, w, h, r));
    const ln = (...p) => path(() => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); });
    const dot = (a, b, r, fill = true) => path(() => g.arc(a, b, r, 0, Math.PI * 2), fill);
    if (key === 'back') { ln(5, -12, -9, 0, 5, 12); ln(-8, 0, 14, 0); }
    else if (key === 'news') { path(() => { g.moveTo(-11, 7); g.quadraticCurveTo(-8, 3, -8, -3); g.arc(0, -4, 8, Math.PI, 0); g.quadraticCurveTo(8, 3, 11, 7); g.closePath(); }); dot(0, 12, 2.6); }
    else if (key === 'settings') { dot(0, 0, 5, false); for (let i = 0; i < 8; i += 1) { g.rotate(Math.PI / 4); ln(0, -9.5, 0, -14); } dot(0, 0, 9.5, false); }
    else if (key === 'credits') { dot(0, 0, 14, false); path(() => g.arc(0, 0, 6.5, 0.8, -0.8)); }
    else if (key === 'rank') { ln(-17, 13, -17, 3, -6, 3, -6, -11, 6, -11, 6, -2, 17, -2, 17, 13, -17, 13); }
    else if (key === 'pick') { for (let i = -1; i < 2; i += 1) { dot(-15, i * 12, 2.4); ln(-7, i * 12, 17, i * 12); } }
    else if (key === 'chars') { dot(-5, -7, 6.5, false); path(() => { g.moveTo(-17, 14); g.quadraticCurveTo(-16, 3, -5, 3); g.quadraticCurveTo(6, 3, 7, 14); }); path(() => g.arc(9, -6, 5, -2, 1.7)); path(() => { g.moveTo(12, 3.5); g.quadraticCurveTo(18, 6, 18, 13); }); }
    else if (key === 'gacha') { dot(0, 0, 14, false); ln(-14, 0, -5, 0); ln(5, 0, 14, 0); dot(0, 0, 4.5, false); }
    else if (key === 'ticket') { path(() => { g.moveTo(-17, -10); g.lineTo(17, -10); g.lineTo(17, -4); g.arc(17, 0, 4, -Math.PI / 2, Math.PI / 2, true); g.lineTo(17, 10); g.lineTo(-17, 10); g.lineTo(-17, 4); g.arc(-17, 0, 4, Math.PI / 2, -Math.PI / 2, true); g.closePath(); }); g.setLineDash([3, 5]); ln(5, -9, 5, 9); }
    else if (key === 'list') { box(-15, -14, 20, 24); ln(-9, 14, 15, 14, 15, -9); path(() => { g.moveTo(-12, 6); g.lineTo(-6, -2); g.lineTo(-1, 6); }); dot(-2, -7, 2); }
    else if (key === 'dex') { path(() => { g.moveTo(0, -9); g.quadraticCurveTo(-8, -15, -17, -11); g.lineTo(-17, 11); g.quadraticCurveTo(-8, 7, 0, 13); g.quadraticCurveTo(8, 7, 17, 11); g.lineTo(17, -11); g.quadraticCurveTo(8, -15, 0, -9); }); ln(0, -9, 0, 13); }
    else if (key === 'medals') { dot(0, 5, 9, false); ln(-5, -3, -10, -15); ln(5, -3, 10, -15); ln(-10, -15, 0, -5, 10, -15); ln(0, 1, 0, 9); ln(-3, 3.5, 3, 3.5); }
    else if (key === 'prologue') { path(() => { g.moveTo(-14, -13); g.lineTo(10, -13); g.quadraticCurveTo(15, -13, 15, -8); g.lineTo(15, 4); g.quadraticCurveTo(15, 8, 10, 8); g.lineTo(-2, 8); g.lineTo(-9, 15); g.lineTo(-9, 8); g.lineTo(-14, 8); g.closePath(); }); ln(-7, -6, 8, -6); ln(-7, 1, 3, 1); }
    else if (key === 'editor') { box(-16, 0, 13, 13, 2); box(-3, 0, 13, 13, 2); ln(15, -15, 3, -3); ln(3, -3, 2, -2); box(-16, -13, 13, 13, 2); }
    else if (key === 'user') { ln(-11, 15, -11, -14); path(() => { g.moveTo(-11, -13); g.lineTo(14, -9); g.lineTo(-11, 1); }); ln(-17, 15, 13, 15); }
    g.restore();
  }
}
