// 設定（音量・難しさ・演出・操作・記録の引っこし・アカウント・更新履歴・クレジット）。ホーム（src/home.js）の上に重ねて出す。
// 2026-12-26 に、題名の画面（src/menus.js）から分けた。行の中身は、題名にあったときと同じ。
//   createSettings(app, { close, changed })　close：「もどる」で閉じる。changed：記録が入れかわった（呼ぶ側が、数を数え直す）
//   開き方：buildSettings(行の名前)・buildControls(行の名前)・buildHeir(戻り先)。閉じる（close を呼ぶ側が、shut を呼ぶ）と、待っている入力の窓は開かない。
import { W, H } from './level.js';
import { assets } from './assets.js';
import { DISP, BODY, NUM, tracking, outlined } from './fonts.js';
import { danmakuOpt } from './danmaku.js';
import { ambientOpt } from './ambient.js';
import { minimapItem } from './minimap.js';
import { createMenu, volumeItems, volumeNote, controlItems } from './ui.js';
import { nextDiff, DIFF_NOTE } from './quickmenu.js';
import { save } from './save.js';
import { VERSION } from './version.js';
import { TOUCH_CAPABLE } from './input.js';
import { CHARACTERS, charById, colorOf } from './characters.js';
import { storiesOf, sealCount } from './records.js';
import { STAGES } from './levels.js';
import { say } from './voice.js';
import { tutorialParams } from './tutorial.js';
import { dopaOpt, dopaRows, DOPA_MENU } from './dopa.js';
import { askText } from './dialog.js';
import { cloud } from './cloud.js';
import { debug, secretStep } from './debug.js';
import { openDebug, DEBUG_MENU } from './debug-menu.js';
import { gachaMode, nextGachaMode } from './gacha.js';

const BOX = { x: 196, y: 20, w: 888, h: 680 };   // 札。左右を空けて、後ろのキャラとカードが少し見えるようにする
const MENU = { x: 320, y: 98, w: 640 };          // 行の置き場所（送りの ▲▼ は、この右の x 970〜1058）
const ROOM = 588;                                // 行に使える高さ。行の数で割って、行の高さを決める（12行で 49、14行で 42）

const HEIR_ROW = '引きつぎ先を えらぶ';

export function createSettings(app, { close, changed }) {
  let menu = null, root = null;
  let talk = []; // 行の上に出す文（引きつぎ先を選ぶ画面だけ）
  const diffLabel = () => `難しさ：${save.diff().name}`;
  const open = (items, onCancel, opt) => { talk = []; menu = createMenu(app, items, { ...MENU, lineH: Math.min(60, Math.floor(ROOM / items.length)), onCancel, ...opt }); };
  const at = (label) => { menu.index = Math.max(0, menu.items.findIndex((i) => i.label === label)); };
  // いちばん上の段（音量・難しさ・演出・操作）。段を替えるときは、メニューの中身だけを入れ替える。
  function buildSettings(cur) {
    const back = close;
    const items = [
      // 音量（全体・BGM・効果音・ボイス）は、中で分ける
      { label: '音量', sub: volumeNote(app), onPick: () => buildVolume() },
      // 難しさ：敵から受ける傷・敵の体力・残機が変わる。ルナティックは、敵の増援と撃ち返しも付く（save.js の DIFFS）
      { label: diffLabel(), sub: DIFF_NOTE[save.diff().id], onPick: (it) => { nextDiff(); it.label = diffLabel(); it.sub = DIFF_NOTE[save.diff().id]; } },
      // クリアしたときのガチャの出し方：その場で引く／チケットを貯める／演出無しで引く（src/gacha.js）
      { label: gachaMode().name, sub: 'クリア時のガチャ', onPick: (it) => { it.label = nextGachaMode().name; } },
      // 見ている人のコメント：弾幕（流れる）／配信風（コメント欄）／なし（src/danmaku.js）
      { label: danmakuOpt.label, onPick: (it) => { danmakuOpt.next(); it.label = danmakuOpt.label; } },
      // 舞台ごとの飾り（ほこり・雨・かもめ・泡）。遊びには関わらない
      { label: `雨や泡の演出：${ambientOpt.on ? 'あり' : 'なし'}`, onPick: (it) => { ambientOpt.on = !ambientOpt.on; it.label = `雨や泡の演出：${ambientOpt.on ? 'あり' : 'なし'}`; } },
      // 広域マップ：上下に広いステージだけで出る（src/minimap.js。ポーズの行と同じ物）
      minimapItem(),
      // 演出：ノーマル／ドパ（src/dopa.js）。ドパのときだけ、演出を1つずつ入り切りする「ドパの内わけ」が出る
      { label: dopaOpt.label, onPick: () => { dopaOpt.on = !dopaOpt.on; buildSettings(); at(dopaOpt.label); } },
      ...(dopaOpt.on ? [{ label: 'ドパの内わけ', sub: dopaOpt.count, onPick: () => buildDopa() }] : []),
      // 操作の設定（キーの割り当て、マウス、タッチのボタン）は、行が多いので中で分ける
      { label: '操作の設定', sub: TOUCH_CAPABLE ? 'ボタン・キー' : 'キー・マウス', onPick: () => buildControls() },
      { label: '記録の引っこし', sub: '書き出す・読み込む', onPick: () => buildPort() },
      // アカウント（src/account-scene.js）。クラウド保存の設定（src/cloud-config.js）が空のあいだは、行を出さない
      ...(cloud.enabled ? [{ label: 'アカウント', sub: cloud.on ? 'ログイン中' : '記録をクラウドに保存', onPick: () => app.go('account') }] : []),
      // 更新履歴（src/historyscene.js。中身は src/version.js の HISTORY）
      { label: '更新履歴', sub: `いまの版 ${VERSION}`, onPick: () => app.go('history', { back: { open: 'settings', at: '更新履歴' } }) },
      // 制作者クレジット（src/credits-scene.js。中身は src/credits.js）
      { label: 'クレジット', sub: '作った人たち', onPick: () => app.go('credits', { back: { scene: 'home', params: { open: 'settings', at: 'クレジット' } } }) },
      ...(debug.shown ? [{ label: 'デバッグ', sub: debug.on ? `${debug.marks().length}つ` : '確認用', onPick: () => buildDebug() }] : []),
      { label: 'もどる', onPick: back },
    ];
    open(items, back);
    if (cur) at(cur);
    root = menu; // デバッグの隠し操作は、この段の間だけ見る
  }
  // デバッグ（ふだんは出ない。src/debug-menu.js）
  function buildDebug() {
    openDebug({
      app, close: () => { buildSettings(); at('デバッグ'); }, refresh: changed,
      show: (rows, onCancel, cur) => { open(rows, onCancel, { ...DEBUG_MENU, maxRows: 12 }); menu.index = cur; },
      showing: (rows) => !!menu && menu.items === rows,
    });
  }
  // ドパの内わけ：19行あるので、12行ずつ送って見せる（右の ▲▼、カーソル）
  function buildDopa() {
    const back = () => { buildSettings(); at('ドパの内わけ'); };
    open(dopaRows(back), back, { ...DOPA_MENU, maxRows: 12 });
  }
  // 音量：全体・BGM・効果音・ボイス（src/ui.js の volumeItems。棒で決め、決定で消す／戻す）。
  // ボイスを変えたら、選んであるキャラの声をためしに鳴らす（声を持つキャラだけ）。
  function buildVolume() {
    const back = () => { buildSettings(); at('音量'); };
    open([...volumeItems(app, () => say(charById(save.data.char), 'select')), { label: 'もどる', onPick: back }], back);
  }
  // 操作の設定。操作の形の行（PC のマウス、タッチの移動とボタン）は、ポーズと同じ物（src/ui.js の controlItems）。
  function buildControls(cur) {
    const back = () => { buildSettings(); at('操作の設定'); };
    const items = [
      // 操作のおけいこ（チュートリアル）を、もう一度。操作の形を、動かしながら選び直せる。
      { label: '操作のおけいこ', sub: 'チュートリアル', onPick: () => app.go('play', tutorialParams(app, { onExit: () => app.go('home', { open: 'controls', at: '操作のおけいこ' }) })) },
      { label: 'キーの割り当て', sub: 'キーボード', onPick: () => app.go('keys') },
      { label: 'パッドの割り当て', sub: 'ゲームパッド', onPick: () => app.go('pad') },
      ...controlItems(),
      { label: 'もどる', onPick: back },
    ];
    open(items, back);
    if (cur) at(cur);
  }
  // 記録の引っこし（別のブラウザ・端末へ移す）。書き出した文字を、移す先の「記録を読み込む」に貼り付ける。
  // 文字の受け渡しは、ブラウザの入力の窓を使う（dialog.js の askText。指とマウスのボタンが離れてから開き、
  // 閉じたあと、押したままになったキーを忘れさせる）。待っている間に画面が変わっていたら、開かない。
  function buildPort(msg = '', sel = 0) {
    const back = () => { buildSettings(); at('記録の引っこし'); };
    // mine：行を押したときのメニュー。開くまでの間に、設定を閉じた・別の段へ移ったなら、開かない（コピーの失敗は、あとから届く）
    const ask = (text, value, mine) => askText(text, value, () => !!mine && menu === mine);
    // 記録が入れかわったあと：ホームの数を数え直す（changed）。使うキャラの絵がまだ無いとき（そのキャラを使ったことのない
    // ブラウザへ移したとき）は、読み終わるまでこの画面から出さない。絵が無いまま話を始めると、その話のあいだ
    // 残念院さんに固定されるため（currentChar は、絵がそろっていないキャラを残念院さんとして扱う）。
    const swapped = (m, label) => {
      changed();
      // 色ちがいを選んである記録なら、その色の絵も読む（読めなければ、元の色で遊べる）
      const c0 = charById(save.data.char), key = c0.key, col = colorOf(c0);
      if (assets.charReady(key) && (!col || assets.charReady(col.key))) { buildPort(m, label); return; }
      open([{ label: 'キャラクターの絵を読み込んでいる…', disabled: true }]);
      const wait = menu;
      // 読めなかったとき（回線が切れたなど）は、ホームより先へ進むときに、待ちの画面がもう一度読む。それでもだめなら、かえて進むかを聞く（main.js）。
      Promise.all([assets.loadChar(key), col ? assets.loadSkin(col.key, key) : true]).then(([ok]) => { if (menu === wait) buildPort(ok ? m : '絵は読めず', label); });
    };
    // 控えを置けない・保存できないとき（保存の場所がいっぱい、など）は、何も変えていない。理由と、手元へ控える道を出す（文は仮）
    const kept = (did, label) => {
      const to = () => buildPort('', label);
      open([{ label: 'もどる', onPick: to }], to, { y: 330, lineH: 72 });
      talk = [[`${save.why === 'backup' ? '控えを置けなかったので' : 'この端末に保存できなかったので'}、${did}いません。`, '#ffd84a', 26], ['いまの記録は、そのままです。先に「記録を書き出す」で、手元へ控えてください。', '#fff3c4', 20]];
    };
    const items = [
      { label: '記録を書き出す', sub: 'コピーする', onPick: (it) => {
        const text = save.exportText(), mine = menu;
        const show = () => { ask('この文字をすべてコピーして、移す先の「記録を読み込む」に貼り付ける', text, mine).then(() => { it.sub = '文字を出した'; }); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => { it.sub = 'コピーした'; }, show);
        else show();
      } },
      { label: '記録を読み込む', sub: '貼り付ける', onPick: async (it) => {
        const mine = menu;
        const text = await ask('書き出した文字を貼り付ける。\nいまの記録は、読み込んだ記録に置きかわる（1回ぶんは、この画面から戻せる）。', '', mine);
        if (menu !== mine) return;
        if (text == null || !text.trim()) { it.sub = 'やめた'; return; }
        if (save.importText(text)) { app.audio.sfx('ui_ok'); swapped('読み込んだ', '記録を読み込む'); } else { app.audio.sfx('ui_cancel'); if (save.why === 'text') it.sub = '読み込めなかった'; else kept('読み込んで', '記録を読み込む'); }
      } },
      ...(save.hasBackup() ? [{ label: '読み込む前の記録へ戻す', onPick: () => {
        if (save.restoreBackup()) { app.audio.sfx('ui_ok'); swapped('戻した', '読み込む前の記録へ戻す'); } else { app.audio.sfx('ui_cancel'); if (save.why !== 'text') kept('戻して', '読み込む前の記録へ戻す'); }
      } }] : []),
      // 分ける前の記録を引きついだ人だけ（過渡期の行。README の「引きつぎ先を選びなおす」）
      ...(save.heir() ? [{ label: HEIR_ROW, sub: `いまは ${charById(save.heir()).name}`, onPick: () => buildHeir(() => buildPort('', HEIR_ROW)) }] : []),
      { label: 'もどる', onPick: back },
    ];
    const cur = typeof sel === 'string' ? items.find((i) => i.label === sel) : null;
    if (cur && msg) cur.sub = msg;
    open(items, back);
    if (cur) menu.index = items.indexOf(cur);
  }
  // 引きつぎ先を選びなおす：キャラごとに分ける前の、クリアの記録と金の印を、だれの物にするか（src/save.js の swapHeir）。
  // 一覧 → 確かめ → 一覧へ戻って、済んだ知らせを1行。back：「もどる」の先（ホームの札から来たときは、設定を閉じる）
  function buildHeir(back, note = 'クリアの記録と金の印を引きつぐキャラを、えらんでください。', done = false) {
    const now = save.heir();
    const items = CHARACTERS.map((c) => {
      const st = storiesOf(c.id), seals = sealCount(save.runOf(c.id)), mine = c.id === now;
      return { label: c.name, sub: `${mine ? 'いまの引きつぎ先　' : ''}話 ${st}/${STAGES.length}　金の印 ${seals}`, subShort: `話 ${st}　印 ${seals}`, onPick: () => (mine ? back() : confirmHeir(c, back)) };
    });
    items.push({ label: 'もどる', onPick: back });
    open(items, back, { y: 146, lineH: 53 });
    talk = [[note, done ? '#ffd84a' : '#fff3c4', 22]];
    menu.index = done ? items.length - 1 : Math.max(0, CHARACTERS.findIndex((c) => c.id === now));
  }
  function confirmHeir(c, back) {
    const list = () => buildHeir(back), was = charById(save.heir());
    open([
      { label: 'やめる', onPick: list },
      { label: '入れかえる', onPick: () => { const ok = save.swapHeir(c.id); changed(); buildHeir(back, ok ? `「${c.name}」が、クリアの記録と金の印を引きつぎました。` : '入れかえられませんでした。', true); } },
    ], list, { y: 330, lineH: 72 });
    talk = [[`「${was.name}」と「${c.name}」の、`, '#ffd84a', 26], ['クリアの記録と金の印を入れかえます。', '#fff', 26], ['レベル・技・実績と、全員で1つの金貨・称号などは、そのままです。', '#fff3c4', 20]];
  }
  return {
    get active() { return !!menu; },
    open: buildSettings, controls: buildControls, heir: buildHeir, get talk() { return talk.map(([s]) => s); },
    shut() { menu = null; root = null; },
    update() {
      if (menu === root && secretStep(app)) buildSettings('デバッグ');
      menu.update(app.input);
    },
    draw(g) {
      g.save();
      g.fillStyle = 'rgba(12,10,14,0.72)'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(21,18,23,0.94)'; g.beginPath(); g.roundRect(BOX.x, BOX.y, BOX.w, BOX.h, 12); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#d4a72c'; g.fillRect(BOX.x + 40, 40, 6, 42); g.fillRect(BOX.x + 27, 51, 32, 6);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = `800 34px ${DISP}`; tracking(g, 5); g.fillStyle = '#ffd84a'; g.fillText('設定', BOX.x + 78, 74); tracking(g, 0);
      // 右上：版の番号（続けて7回押すと、デバッグの行が出る。src/debug.js の secretStep）
      g.textAlign = 'right'; g.font = `900 15px ${NUM}`; tracking(g, 1);
      outlined(g, `VER ${VERSION}`, BOX.x + BOX.w - 26, 66, 'rgba(255,243,196,0.9)', 4); tracking(g, 0);
      g.textAlign = 'center';
      talk.forEach(([s, color, size], i) => { g.font = `700 ${size}px ${BODY}`; g.fillStyle = color; g.fillText(s, BOX.x + BOX.w / 2, (talk.length > 1 ? 176 : 122) + i * 46, BOX.w - 60); });
      g.restore();
      menu.draw(g);
    },
  };
}
