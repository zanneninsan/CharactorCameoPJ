// 遊ぶ画面の、ポーズ：メニュー（操作・演出・音量・デバッグ・やり直す・やめる）と、その描画・出口。
import { W, H } from '../level.js';
import { assets } from '../assets.js';
import { save } from '../save.js';
import { createMenu, volumeItems, volumeNote, controlItems, btnTop } from '../ui.js';
import { DISP, BODY, tracking, outlined } from '../fonts.js';
import { danmakuOpt } from '../danmaku.js';
import { currentChar } from '../characters.js';
import { touchOpt } from '../input.js';
import { say } from '../voice.js';
import { schemeNotes } from '../tutorial.js';
import { tutorialFlag } from '../tutorial-flag.js';
import { createDopa, dopaOpt, dopaRows, DOPA_MENU } from '../dopa.js'; // ドパモード（演出を大きく盛る設定）。w.dopa はノーマルでは null で、呼び出し口（w.dopa?.…）は何もしない
import { debug } from '../debug.js'; // 確かめるための仕掛け。切のときは何もしない（README「デバッグ」）
import { openDebug, DEBUG_MENU } from '../debug-menu.js';
import { minimapItem } from '../minimap.js'; // 広域マップ。上下に広いステージだけ（ほかでは w.map が null）
import { comma } from '../rank-score.js';
import { TOUCH_UI, drawControls } from './controls-help.js';

// 生き残り戦：チケットがもらえるのは、5波ごとの確認で切り上げたときだけ。やられる直前にポーズでやめても、持ち帰れない
const NO_TICKET = 'チケットは もらえない';

// 確かめの画面の行の置き場所。「最初からやり直す」「やめる」の行（下のほう）と重ねない：同じ所を二度押しても、やめた事にならない
const ASK = { w: 460, y: 340, lineH: 58 };

// play：いま遊んでいる物の窓口（world・params を、読むたびに play.js から取り直す。やり直しで中身が入れ替わるため、控えて持たない）
export function createPause(app, play, { syncMouse, again, finishSurvival, clear }) {
  let pauseMenu = null;

  function setPaused(v) {
    play.world.paused = v;
    play.world.live?.pause(v); play.world.talk?.pause(v);
    play.world.entry?.pause(v);
    syncMouse();
    // チュートリアル：ポーズの間は、手引きの札を隠す。開いて閉じたら、「ひとやすみ」の段が済む。
    const tut = play.world.tutorial;
    if (tut) { tut.setPaused(v); if (!v) play.world.pausedOnce = true; }
    if (v) { buildPause(); app.audio.sfx('ui_ok'); } else pauseMenu = null;
  }
  // ポーズのメニュー。音量（全体・BGM・効果音・ボイス）は、中で分ける（src/ui.js の volumeItems）。
  function buildPause(at) {
    const tut = play.world.tutorial;
    const ctl = controlItems(); // 操作の形（設定と同じ行）。PC は1行なので、じかに出す。タッチは2行あるので、中で分ける
    const items = [
      { label: 'つづける', onPick: () => setPaused(false) },
      // 掛け合いの間：まるごと飛ばす（画面の右下の「とばす」と同じ。キーボード・パッドは、ここから）
      ...(play.world.live?.talking || play.world.talk?.talking ? [{ label: '掛け合いを とばす', onPick: () => { setPaused(false); play.world.live?.skipTalk(); play.world.talk?.skipTalk(); } }] : []),
      ...(ctl.length > 1 ? [{ label: '操作の設定', sub: touchOpt.btnsName, onPick: () => buildControls() }] : ctl),
      { label: danmakuOpt.label, onPick: (it) => { danmakuOpt.next(); it.label = danmakuOpt.label; } },
      ...(play.world.map ? [minimapItem()] : []), // 広域マップの出るステージだけ
      // 演出（ノーマル／ドパ）。遊びながら見比べられるように、ポーズからも切り替え・内わけの入り切りができる
      { label: dopaOpt.label, onPick: () => { dopaOpt.on = !dopaOpt.on; syncDopa(); buildPause(dopaOpt.label); } },
      ...(dopaOpt.on ? [{ label: 'ドパの内わけ', sub: dopaOpt.count, onPick: () => {
        const back = () => buildPause('ドパの内わけ');
        pauseMenu = createMenu(app, dopaRows(back), { x: W / 2 - DOPA_MENU.w / 2, y: 226, ...DOPA_MENU, maxRows: 7, onCancel: back });
      } }] : []),
      { label: '音量', sub: volumeNote(app), onPick: () => {
        const back = () => buildPause('音量');
        const rows = [...volumeItems(app, () => say(currentChar(assets), 'select')), { label: 'もどる', onPick: back }];
        pauseMenu = createMenu(app, rows, { x: W / 2 - 200, y: 214, w: 400, onCancel: back });
      } },
      ...(debug.shown ? [{ label: 'デバッグ', sub: debug.on ? `${debug.marks().length}つ` : '', onPick: () => buildDebug() }] : []),
      { label: '最初からやり直す', onPick: () => askLeave('最初からやり直す', '持ち帰らずに やり直す', again) },
      // チュートリアル：はじめての回は「スキップ」（済みの目印を立てて先へ）、もう一度遊んでいる回は「やめる」
      tut ? { label: play.params.first ? 'スキップして はじめる' : 'やめる', onPick: () => leaveTutorial(play.params.first ? 'skip' : 'quit') }
        : play.world.survival?.extra ? { label: '延長戦を 終える', sub: NO_TICKET, onPick: () => askLeave('延長戦を 終える', '持ち帰らずに 終える', () => finishSurvival(false, true)) } // ゴールの記録は残っているので、結果を見せて終わる
          : { label: play.params.from === 'editor' ? 'エディタへ戻る' : 'やめる', ...(play.world.survival ? { sub: NO_TICKET } : {}), onPick: () => askLeave('やめる', '持ち帰らずに やめる', exitToCaller) },
    ];
    // タッチで9行以上になると（ドパ・デバッグ・マップなどの行が重なったとき）、指で押すには細いので、7行ずつ送る
    const long = TOUCH_UI && items.length > 8, fit = long ? { lineH: 50, maxRows: 7, nav: 'side' } : (items.length > 6 ? { lineH: Math.floor(350 / items.length) } : {});
    pauseMenu = createMenu(app, items, { x: W / 2 - 200, y: items.length > 4 ? 214 : 240, w: 400, ...fit, onCancel: () => setPaused(false) });
    if (at) pauseMenu.index = Math.max(0, items.findIndex((i) => i.label === at));
    pauseMenu.scroll = Math.max(0, pauseMenu.index - pauseMenu.maxRows + 1);
  }
  // やめる・やり直すの前に：この話で手に入れた物があれば、持ち帰れない事を知らせて、確かめる。何も無ければ、すぐ進む（2026-12-29。文言は仮）
  // ブラウザのダイアログは使わない（src/dialog.js の頭の説明）。「もどる」を先頭に置く
  function askLeave(at, yes, go) {
    const g = save.tripGain(), back = () => buildPause(at);
    if (!g) { go(); return; }
    pauseMenu = createMenu(app, [{ label: 'もどる', onPick: back }, { label: yes, onPick: go }], { x: W / 2 - ASK.w / 2, ...ASK, onCancel: back });
    pauseMenu.lost = lostText(g);
  }
  // 持ち帰れない物の文（2行）
  function lostText(g) {
    const where = play.world.survival?.safe ? '前の確認のあとに' : (play.params.from === 'story' ? 'この話で' : 'このステージで');
    const list = [g.coins && `金貨 ${comma(g.coins)}枚`, g.seals && `金の印 ${g.seals}個`, g.exp && `経験値 ${comma(g.exp)}${g.to > g.from ? `（レベル ${g.to} → ${g.from}）` : ''}`];
    return [`${where} 手に入れた物は、持ち帰れません。`, list.filter(Boolean).join('　')];
  }
  function drawLost(g) {
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 28px ${BODY}`; outlined(g, pauseMenu.lost[0], W / 2, 256, '#fff3c4', 6);
    g.font = `700 24px ${BODY}`; outlined(g, pauseMenu.lost[1], W / 2, 302, '#ffb0a8', 5);
  }
  // 操作の設定（タッチ）。選んだ形の押し方を、下に出す：ポーズ中は動作のボタンが隠れていて、替えた形が見えないため（draw の drawSchemeNotes）
  function buildControls() {
    const back = () => buildPause('操作の設定');
    pauseMenu = createMenu(app, [...controlItems(), { label: 'もどる', onPick: back }], { x: W / 2 - 230, y: 214, w: 460, onCancel: back });
    pauseMenu.scheme = true;
  }
  function drawSchemeNotes(g) {
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    schemeNotes().forEach((s, i) => {
      g.font = `700 22px ${BODY}`; outlined(g, s.note, W / 2, 424 + i * 34, '#fff3c4', 4);
    });
  }
  function buildDebug() {
    openDebug({
      app, world: play.world, close: () => buildPause('デバッグ'), resume: () => setPaused(false), clear,
      show: (rows, onCancel, at) => { pauseMenu = createMenu(app, rows, { x: W / 2 - DEBUG_MENU.w / 2, y: 226, ...DEBUG_MENU, maxRows: 7, onCancel }); pauseMenu.index = at; },
      showing: (rows) => app.sceneName === 'play' && play.world.paused && !!pauseMenu && pauseMenu.items === rows,
    });
  }
  // 演出の切り替えを、いま遊んでいる画面へ反映する
  function syncDopa() { play.world.dopa?.destroy(); play.world.dopa = dopaOpt.on ? createDopa(play.world, app) : null; }
  function exitToCaller() {
    save.store();
    if (play.params.onExit) play.params.onExit(); else app.go('home');
  }
  // チュートリアルを出る。how：'clear'（最後までやった）／'skip'（とばした）／'quit'（もう一度遊んでいて、やめた）
  // 済みの目印は、次の画面へ進む前に立てる（立てずに進むと、またここへ回される）。
  // 'quit' は、済ませた人がもう一度遊んでいるときだけ通る道で、目印は変えない。万一まだ立っていなければ、とばした扱いで立てる（出られなくならないように）。
  function leaveTutorial(how) {
    if (how === 'clear' || how === 'skip') tutorialFlag.mark(how);
    else if (!tutorialFlag.done) tutorialFlag.mark('skip');
    exitToCaller();
  }

  // 広域マップの大きい版：ポーズのメニュー（と、送りの ▲▼）の右。下は、PC では操作の一覧、タッチでは「決定」「戻る」の手前まで。上は、タッチでは全画面のボタンの下から
  function drawPauseMap(g, w) {
    const pl = pauseMenu.place(), x = Math.max(...[{ x: pl.mx, w: pl.mw }, ...pauseMenu.navs(pl).map((n) => n.hit)].map((r) => r.x + r.w)) + 26;
    const y = TOUCH_UI ? 246 : 214, bw = W - 24 - x;
    w.map.drawBig(g, { x, y, w: bw, h: Math.min(556, btnTop(app, x, x + bw)) - y });
  }

  function draw(g, w) {
    if (w.paused && pauseMenu) {
      g.fillStyle = 'rgba(8,6,12,0.72)'; g.fillRect(0, 0, W, H);
      g.font = `800 60px ${DISP}`; g.textAlign = 'center'; tracking(g, 14); outlined(g, 'ひとやすみ', W / 2 + 7, 190, '#ffd84a', 8); tracking(g, 0);
      pauseMenu.draw(g);
      if (pauseMenu.lost) { drawLost(g); return; }
      if (pauseMenu.scheme) drawSchemeNotes(g);
      else if (w.map) drawPauseMap(g, w);
      // タッチ操作では出さない（移動スティックと「決定」「戻る」のボタンの下に重なる）。操作は、「操作のおけいこ」（設定 → 操作の設定）で見られる
      if (!TOUCH_UI) drawControls(g, 170, 580);
    }
  }

  return {
    setPaused, leaveTutorial, draw,
    update(input) { if (pauseMenu) pauseMenu.update(input); },
    reset() { pauseMenu = null; },
  };
}
