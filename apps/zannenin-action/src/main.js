// 起動、画面の切り替え、メインループ。
import { W, H } from './level.js';
import { assets, FIRST } from './assets.js';
import { fetchJson, QUICK } from './retry.js';
import { createMenu } from './ui.js';
import { input, touchOpt } from './input.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { loadCutinVideos } from './cutin.js';
import { createPlayScene } from './play.js';
import { createKeysScene, createPadScene } from './keyconfig.js';
import { createHistoryScene } from './historyscene.js';
import { createCreditsScene } from './credits-scene.js';
import { createAccountScene } from './account-scene.js';
import { createProfileScene } from './profile-scene.js';
import { createRankScene } from './rank-scene.js';
import { setIconNeed } from './icons.js';
import { needMet } from './gacha-prizes.js';
import { cloud } from './cloud.js'; // クラウド保存。設定（cloud-config.js）が空なら、何もしない
import { createEndingScene } from './ending.js';
import { createPrologueScene } from './prologue.js';
import { lateVoice } from './talk.js';
import { createEntryScene } from './entry.js';
import { createDoctorScene } from './dopa-doctor.js';
import { createHomeScene, homeSheets, homeBg } from './home.js';
import { createTitleScene } from './scenes/title.js';
import { createSelectScene } from './scenes/select.js';
import { createStoryInfoScene } from './scenes/storyinfo.js';
import { createMedalsScene } from './scenes/medals.js';
import { createShopScene } from './scenes/shop.js';
import { createCoinShopScene } from './coin-shop-scene.js';
import { createUserLevelsScene } from './scenes/userlevels.js';
import { createDexScene } from './scenes/dex.js';
import { createChallengeScene } from './scenes/challenge.js';
import { createResultScene } from './scenes/result.js';
import { createCharsScene } from './scenes/chars.js';
import { charById, CHARACTERS, HIDDEN_CHARS, colorOf, setChar, setColor } from './characters.js';
import { warmVoice } from './voice.js';
import { voiceGain } from './voice-gain.js';
import { createEditorScene } from './editor.js';
import { createGameOverScene } from './gameover.js';
import { decodeShare } from './userlevels.js';
import { loadFonts, FACES, DISP, BODY } from './fonts.js';
import { initUpdate, bootCheck, gameStarted } from './update.js';
import { uiIdle } from './idle.js';
import { asking, dismissAsk } from './dialog.js'; // 文字を打つ札
import { initZoom, viewSize } from './zoom.js'; // スマホで、画面が拡大されたままにならないように
import { playtime } from './playtime.js';
import { tutorialDue } from './tutorial-flag.js';
import { tutorialParams } from './tutorial.js';
import { createQuickMenu } from './quickmenu.js';
import { createPadNotice } from './pad-notice.js';
import { trouble } from './trouble.js'; // 遊んでいる途中のエラーの集め口（README「遊んでいる途中のエラー」）
import { troubleFacts, troubleSecrets } from './trouble-facts.js';
import { openTroubleCard, troubleCard, CONTACT } from './trouble-card.js';
import { debug } from './debug.js'; // 確かめるための仕掛け。切のときは何もしない（README「デバッグ」）
import { createTrickScene } from './trick-scene.js';
import { createGachaScene, createGachaBoxScene, createGachaListScene } from './gacha-scene.js';

const canvas = document.getElementById('game');
const ui = document.getElementById('ui');
const stage = document.getElementById('stage');
const touchRoot = document.getElementById('touch');
const g = canvas.getContext('2d');

// 絵が全部そろう前でも開ける画面（題名とホームと、そこから開く設定の画面。ホームの絵は、先に読む：下の loadHome）。
// ここに無い画面は、絵がそろうまで待ちの画面（scenes.wait）をはさむ。絵を使わない画面を足したら、ここへ足してよい。
const LIGHT = new Set(['title', 'home', 'keys', 'pad', 'history', 'credits', 'account', 'profile', 'rank', 'storyinfo', 'coinshop']);

// 横持ちのタッチ端末では、移動スティックがゲーム画面の左下に重なる。その範囲を、ゲーム画面の座標の円で測る。
// r：見えている部分の半径。PAD_VIS は、スティックの箱（200×200）の中で見えている半径（css/game.css の .stick・.dp・.arms と合わせる）。
// hit：指を受ける円の半径（箱いっぱいの円）。見えている輪より広いので、押せる物（メニューの行など）は、こちらをよける。
const PAD_VIS = { stick: 75, dpad: 78, combo: 100 };
function measurePad(el) {
  const pad = el.querySelector('.pad');
  const r = pad && pad.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  if (!r || !r.width || !c.width) return null;
  const k = c.width / W, hit = r.width / 2 / k;
  return { x: (r.left + r.width / 2 - c.left) / k, y: (r.top + r.height / 2 - c.top) / k, r: (hit * (PAD_VIS[touchOpt.move] || 75)) / 100, hit };
}
// メニューの間は、右下に「決定」「戻る」の丸いボタンが出る（#touch.menu の .mbtns）。ゲーム画面に掛かっているボタンを、ゲーム画面の座標の円で測る。
// どれも掛かっていなければ null。丸いボタンなので、見えている円が、そのまま指を受ける円。
function measureBtns(el) {
  if (!el.classList.contains('menu')) return null;
  const c = canvas.getBoundingClientRect();
  if (!c.width) return null;
  const k = c.width / W, out = [];
  for (const b of el.querySelectorAll('.mbtns button')) {
    const r = b.getBoundingClientRect();
    if (!r.width || r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom) continue;
    out.push({ x: (r.left + r.width / 2 - c.left) / k, y: (r.top + r.height / 2 - c.top) / k, r: r.width / 2 / k });
  }
  return out.length ? out : null;
}

trouble.listen(window);

const app = {
  // padZone：移動スティックがゲーム画面に重なっている範囲 { x, y, r, hit }。重ねていないとき（PC・縦持ち・スティックを隠した画面）は null。
  // メニューは、これをよけて並ぶ（src/ui.js の padEdge と createMenu）。
  // 測り直すのは、置き場所が変わったときと、0.5秒ごと（左右逆の横向きに持ち替えると、画面の大きさは同じまま、切り欠きの余白だけが入れ替わる）。
  // btnZone：メニューの間に出る右下の「決定」「戻る」が、ゲーム画面に重なっている範囲 [{ x, y, r }, …]。重ねていないときは null。
  // 右下に物を置く画面は、これをよける（src/ui.js の btnEdge・btnTop と、createMenu の dodge）。
  _padKey: '', _padZone: null, _btnZone: null, _padAt: 0,
  _zones() {
    const el = document.getElementById('touch');
    const key = !el || el.hidden || el.classList.contains('portrait') ? ''
      : `${window.innerWidth}x${window.innerHeight}:${canvas.style.width}:${stage.style.left}:${stage.style.top}:${touchOpt.move}:${el.style.getPropertyValue('--ts')}:${el.style.getPropertyValue('--tb')}:${el.classList.contains('menu') ? 'm' : 'p'}:${input.touchHide}`;
    const now = performance.now();
    if (key !== this._padKey || (key && now - this._padAt > 500)) {
      this._padKey = key; this._padAt = now;
      this._padZone = key ? measurePad(el) : null;
      this._btnZone = key ? measureBtns(el) : null;
    }
  },
  get padZone() { this._zones(); return this._padZone; },
  get btnZone() { this._zones(); return this._btnZone; },
  // heavyReady：ホームより先の画面へ進んでよいか。残りの絵がそろい（restOk。「このまま 進む」を選んだときも）、いま選んでいるキャラ・色ちがいの、遊ぶのに要る絵もある
  // heavyFailed：やり直しても、そろわなかった（待ちの画面が、もう一度読むかを聞く）
  restOk: false, heavyFailed: false,
  get heavyReady() { return this.restOk && charArt() && skinArt(); },
  loadHeavy() { loadHeavy(); },
  // portrait：タッチ端末の縦持ち（ボタンが、ゲーム画面の下に並ぶ。resize が決める）
  canvas, ui, input, audio, renderScale: 1, portrait: false,
  // down：主ボタン（左クリック・指・ペン先）を押している間 true（スライダーをなぞるのに使う）
  pointer: { x: 0, y: 0, clicked: false, moved: false, down: false },
  scenes: {}, scene: null, sceneName: '',
  toLogical(evt) {
    const r = canvas.getBoundingClientRect();
    return { x: ((evt.clientX - r.left) / r.width) * W, y: ((evt.clientY - r.top) / r.height) * H };
  },
  go(name, params = {}) {
    // アカウントの記録なのに、ログインしていない：遊び始める前に、アカウントの画面で選んでもらう（続きから遊ぶなら、済んだら行こうとしていた先へ）。
    // ホームも同じ事を見るが、ホームを通らない入口（共有コードの URL など）があるので、ここでも見る。遊んでいる最中の「もう一度」は、止めない
    // 別のタブがログインの状態を変えていた（moved）・別の人の記録が置いてあった（foreign）ときは、記録が入れかわるので、行き先（前の記録で選んだ話）へは進めず、合わせてからホームへ戻る。もらったステージだけは、記録によらないので進む。おけいこへ回るときも、同じ
    if ((name === 'play' || (name !== 'wait' && this.scenes.play && tutorialDue(name, params))) && this.sceneName !== 'play' && cloud.shut) { const to = name, dest = params; params = { auto: true, ...(cloud.locked || (dest && dest.from === 'share') ? { next: () => this.go(to, dest) } : {}) }; name = 'account'; }
    // 絵がまだ全部そろっていない間は、題名・ホームと設定の画面（LIGHT）より先へ進む前に、待ちの画面をはさむ。
    // そろったら、行こうとしていた先へ進む（チュートリアルへ回すかどうかは、そのときに下で決まる）。
    // キャラクターの画面だけは、選んでいるキャラの絵が無くても開く（ほかのキャラを選べるように）
    if (!this.heavyReady && !LIGHT.has(name) && name !== 'wait' && !(this.restOk && name === 'chars' && !tutorialDue(name, params))) { params = { name, params }; name = 'wait'; }
    // チュートリアル（操作のおけいこ）をまだ済ませていない人は、ホームから先へ進む前に、そちらへ回す。
    // 終わる（か、とばす）と済みの目印が立ち、進もうとしていた先へ行く。入口をここ1か所にして、抜け道を作らない。
    if (name !== 'wait' && this.scenes.play && tutorialDue(name, params)) {
      const dest = name, destParams = params;
      params = tutorialParams(this, { first: true, onExit: () => this.go(dest, destParams) });
      name = 'play';
    }
    const next = this.scenes[name];
    if (!next) { console.warn('画面がありません:', name); return; }
    if (this.scene && this.scene.exit) { try { this.scene.exit(); } catch (e) { console.error(e); trouble.note(`${this.sceneName} の片づけ`, e); } }
    dismissAsk(); // 前の画面が出した、文字を打つ札
    input.step(); input.step(); // 押しっぱなしのキーが次の画面で「押した瞬間」にならないようにする
    this.pointer.clicked = false;
    quick.reset();
    this.scene = next; this.sceneName = name;
    if (touchRoot) touchRoot.dataset.scene = name; // 全画面のボタンの置き場所を、ホームだけ左にする（css/game.css）
    input.setTouchVisible(name !== 'editor');
    trouble.visit(name);
    // 開けなかった画面は、途中までしか出来ていない。1回で知らせる（続きは、呼んだ所の扱いにまかせる）
    try { next.enter(params); } catch (e) { trouble.stop(`${name} を開く`, e); throw e; }
    // 更新のお知らせ（題名とホームでだけ出す。来たときに、新しい版が出ていないか確かめる）
    if (this.update) { this.update.sync(); if (name === 'title' || name === 'home') this.update.check(); }
  },
};
window.__app = app; // 動作確認用
app.trouble = trouble;
// サブメニュー（キャラクター・難しさ・音量）。quick を書いた場面でだけ出る（src/quickmenu.js）
const quick = createQuickMenu(app);
// 「パッドが使えます」の知らせ（はじめてつながったときに1回だけ、ホームで。src/pad-notice.js）
const padNotice = app.padNotice = createPadNotice(app);

// タッチボタンの大きさ（縮小前）。css/game.css の .pad / .btns の幅・高さと合わせる。
const PAD_W = 200, BTNS_W = 220, BTNS_H = 220;
function resize() {
  const { vw, vh } = viewSize();
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const k = Math.min(vw / W, vh / H);
  const cw = Math.floor(W * k), ch = Math.floor(H * k);
  // タッチ端末の縦持ち：ゲーム画面を上に寄せ、下の空きをボタンの場所にする（携帯ゲーム機の並び）。
  // 下の空きがボタンに足りないとき（横持ちなど）は、中央に置いてボタンを画面の上へ重ねる。
  const below = vh - ch;
  const portrait = coarse && below >= 230;
  app.portrait = portrait;
  const top = portrait ? 0 : Math.floor(below / 2);
  stage.style.left = `${Math.floor((vw - cw) / 2)}px`;
  stage.style.top = `${top}px`;
  canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
  const touchEl = document.getElementById('touch');
  if (touchEl) {
    // 移動スティックとボタンが左右に並んで重ならない倍率にする。縦持ちは幅、横持ちは高さで決める。
    const byWidth = (vw - 36) / (PAD_W + BTNS_W);
    const ts = portrait
      ? Math.max(0.6, Math.min(1.3, byWidth, (below - 70) / BTNS_H))
      : Math.max(0.6, Math.min(0.85, byWidth, (vh - 70) / BTNS_H)); // 横持ちはゲーム画面に重なるので小さめ
    const tb = portrait ? Math.max(12, Math.round((below - 60 - BTNS_H * ts) * 0.4)) : 12;
    touchEl.classList.toggle('portrait', portrait);
    touchEl.style.setProperty('--ts', ts.toFixed(3));
    touchEl.style.setProperty('--tb', `${tb}px`);
    touchEl.style.setProperty('--gb', `${top + ch}px`);
  }
  // 画面に映る大きさに合わせて、描く細かさを上げる（字と絵がぼやけないように）。上限は2倍、タッチ端末は1.5倍。
  const cap = coarse ? 1.5 : 2;
  const rs = Math.max(1, Math.min(cap, (cw * (window.devicePixelRatio || 1)) / W));
  const bw = Math.round(W * rs), bh = Math.round(H * rs);
  if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  app.renderScale = bw / W;
  ui.style.transform = `scale(${cw / W})`;
}
window.addEventListener('resize', resize);
resize();
initZoom();

canvas.addEventListener('pointermove', (e) => { const p = app.toLogical(e); app.pointer.x = p.x; app.pointer.y = p.y; app.pointer.moved = true; });
// 「押した」に数えるのは、主ボタン（左クリック・タッチ・ペン先）だけ。右クリックは、メニューでは「戻る」（src/input.js）なので、行を選ばせない
canvas.addEventListener('pointerdown', (e) => { const p = app.toLogical(e); app.pointer.x = p.x; app.pointer.y = p.y; if (!e.button) { app.pointer.clicked = true; app.pointer.down = true; } });
// 離したのは、ゲーム画面の外でも拾う（なぞったまま外へ出ても、押したままにならないように）
for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, (e) => { if (ev === 'blur' || !e.button) app.pointer.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

input.init();
uiIdle.init();
// 操作UIの自動かくし（src/idle.js）。遊んでいる最中（ポーズ中は別）と、ステージエディタでは隠さない。
// 遊んでいる最中か（ポーズ中は、メニューの扱い）
function playing() {
  const w = app.sceneName === 'play' && app.scene ? app.scene.world : null;
  return !!(w && !w.paused && !w.stallUI && !w.survival?.menu); // 出張布教所の画面と、生き残り戦の5波ごとの確認（play.js）も、メニューの扱い
}
// タッチのスティックとボタンの消し方（場面が touchHide() で決める。無い場面は消さない）
function touchHide() { const sc = app.scene; return sc && sc.touchHide ? sc.touchHide() || '' : ''; }
function stepIdle(dt) {
  const eligible = app.sceneName !== 'editor' && !playing() && !asking();
  // キーとタッチ・マウスは uiIdle が自分で見ている（スクリーンショットのキー操作を数えないため）。ここでは、ゲームパッドだけを見る。
  let active = false;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    if (gp.buttons.some((b) => b && b.pressed) || gp.axes.some((v) => Math.abs(v) > 0.35)) { active = true; break; }
  }
  uiIdle.update(dt, eligible, active);
}

// 全画面ボタン（タッチ端末）。全画面にしたあと、できる端末では横向きに固定する。
// 全画面にできない端末（iPhone の Safari など）ではボタンを出さない。
{
  const touchEl = document.getElementById('touch');
  const fsBtn = touchEl && touchEl.querySelector('.b-fs');
  const hint = touchEl && touchEl.querySelector('.hint');
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  const current = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  if (fsBtn && (!request || !exit)) fsBtn.hidden = true;
  else if (fsBtn) {
    const sync = () => {
      const on = !!current();
      touchEl.classList.toggle('fs', on);
      fsBtn.setAttribute('aria-label', on ? '全画面をやめる' : '全画面');
      if (hint) hint.textContent = on ? '横向きにすると画面が大きくなります' : '右のボタンで全画面（横向き）にできます';
      resize();
    };
    fsBtn.addEventListener('click', async () => {
      try {
        if (current()) { await exit.call(document); return; }
        await request.call(root, { navigationUI: 'hide' });
        try { if (window.screen.orientation && window.screen.orientation.lock) await window.screen.orientation.lock('landscape'); } catch { /* 向きを固定できない端末は、そのままの向きで全画面にする */ }
      } catch (e) { console.warn('全画面にできません:', e); }
    });
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    sync();
  }
}
save.load();
debug.fromUrl(location.search);
debug.init(canvas, input);
setIconNeed(needMet); // アイコンの「先に見せない条件」は、ガチャの景品と同じ見かた
cloud.init();
app.update = initUpdate(app);
// キャラごとの「持っていれば読む絵」を、絵の読み込みへ知らせる
for (const c of [...CHARACTERS, ...HIDDEN_CHARS]) { assets.charExtra[c.key] = c.stills || []; assets.charSheets[c.key] = c.sheets || []; assets.charEffects[c.key] = c.effects || []; assets.charOpt[c.key] = c.optSheets || []; assets.charLacks[c.key] = c.lacks || []; }

app.scenes.title = createTitleScene(app);
app.scenes.home = createHomeScene(app);
app.scenes.select = createSelectScene(app);
app.scenes.storyinfo = createStoryInfoScene(app);
app.scenes.chars = createCharsScene(app);
app.scenes.history = createHistoryScene(app);
app.scenes.credits = createCreditsScene(app);
app.scenes.account = createAccountScene(app);
app.scenes.profile = createProfileScene(app);
app.scenes.rank = createRankScene(app);
app.scenes.ending = createEndingScene(app);
app.scenes.prologue = createPrologueScene(app);
app.scenes.entry = createEntryScene(app);
app.scenes.doctor = createDoctorScene(app);
app.scenes.shop = createShopScene(app);
app.scenes.coinshop = createCoinShopScene(app);
app.scenes.userlevels = createUserLevelsScene(app);
app.scenes.result = createResultScene(app);
app.scenes.medals = createMedalsScene(app);
app.scenes.challenge = createChallengeScene(app);
app.scenes.tricks = createTrickScene(app);
app.scenes.dex = createDexScene(app);
app.scenes.gacha = createGachaScene(app);
app.scenes.gachabox = createGachaBoxScene(app);
app.scenes.gachalist = createGachaListScene(app);
app.scenes.play = createPlayScene(app);
app.scenes.gameover = createGameOverScene(app);
app.scenes.editor = createEditorScene(app);
app.scenes.keys = createKeysScene(app);
app.scenes.pad = createPadScene(app);

// 音声ファイル（assets/audio/manifest.json にある物は、合成音の代わりに使う）
async function loadAudioFiles() {
  const url = 'assets/audio/manifest.json', opt = { cache: 'no-cache' };
  const m = await fetchJson(url, QUICK, opt);
  // 読めなければ、合成音だけで題名を出す。後ろでもう少し読みつづけ、読めたら、そこからファイルの音に替わる
  if (m) registerAudio(m); else fetchJson(url, undefined, opt).then((late) => { if (late) registerAudio(late); });
}
function registerAudio(m) {
  try {
    for (const kind of ['sfx', 'bgm', 'voice']) for (const [name, url] of Object.entries(m[kind] || {})) {
      // キャラ専用の声は、選んでいる人の分だけを読む（ほかは、選ぶとき・遊ぶとき。voice.js の warmVoice。うーぱは、戦う話に入ってから。boss-upa.js）。
      // 小話・掛け合い・博士・おけいこの声も、その場面に入ってから（prologue.js・talk.js）
      audio.registerFile(kind, name, url, kind === 'voice' ? { lazy: lateVoice(name), gain: voiceGain(name) } : {});
    }
    warmVoice(charById(save.data.char));
  } catch (e) { console.warn('音の一覧を読めません:', e); trouble.note('音の一覧', e); }
}

// 読み込み
// 最初の読み込み画面は index.html の #load（README「読み込み画面」）。ここからは、進みと、しまう合図だけを渡す。
// 進みは、題名の前に読む物が1つ済むたびに1つ進む（本体のファイルのぶんは、index.html が先に進めている）
const load = window.__load;
let loadN = 0, loadAll = 1;
const loaded = () => { loadN += 1; if (load) load.set(load.HEAD + (1 - load.HEAD) * (loadN / loadAll)); };
// 題名のあとの待ちの画面のひとこと（1回に1つ。最初の画面のひとことは、index.html に線の絵で入っている）
const WAIT_LINES = ['待てるあなたは、もう立派ですわ。', '急がないところも、すてきですわ。', 'その落ちつき、見習いたいですわ。'];

// いま選んでいるキャラの、遊ぶのに要る絵（動きの絵）がそろっているか
function charArt() { return assets.charReady(charById(save.data.char).key); }
// 選んでいる色ちがいの絵がそろっているか（元の色なら true）。だまって元の色で始めないため
function skinArt() { const col = colorOf(charById(save.data.char)); return !col || assets.charReady(col.key); }
// ホームより先の画面に要る絵（残りの絵と、いま選んでいるキャラ・色ちがいの絵）を読む。もう一度呼ぶと、読めていない物だけを読みにいく
let heavy = null;
function loadHeavy() {
  if (heavy || app.heavyReady) return;
  app.heavyFailed = false;
  const who = () => { const c = charById(save.data.char), col = colorOf(c); return `${c.id}:${col ? col.id : ''}`; }, was = who();
  heavy = Promise.all([app.restOk || assets.loadRest(), assets.loadChar(charById(save.data.char).key), loadSkinNow()])
    .then((r) => r.every(Boolean), (e) => { console.error(e); trouble.note('絵の読みこみ', e); return false; })
    .then((ok) => {
      heavy = null;
      if (ok) app.restOk = true; else app.heavyFailed = true;
      if (who() !== was) loadHeavy(); // 読んでいる間に、選んでいるキャラか色が替わった（クラウドの記録の受け取り、キャラクターの画面）
    });
}
// 欠けたまま進む（欠けた絵は、出ないか、かんたんな図形になる）
function goOn() { app.audio.sfx('ui_ok'); assets.ready = true; app.restOk = true; }

// 待ちの画面：絵がそろう前に、ホームより先へ進もうとしたときだけ出る（app.go がはさむ）。そろったら、行こうとしていた先へ進む
// （run を渡されたら、それを呼ぶ）。戻る（キャンセル）でホームへ戻れる。棒は、残りの読み込みの進み具合。
// やり直しても読めない絵があるときは、もう一度読むか、欠けたまま進むかを聞く（README「読み込みの失敗」）。
app.scenes.wait = {
  // 前に失敗していたら、聞く前に、まずもう一度読む。残りの絵はそろっていて、あとから替わったキャラの絵だけが無いときも、ここで読む
  enter(p) { this.dest = p; this.menu = null; this.say = WAIT_LINES[Math.floor(Math.random() * WAIT_LINES.length)]; if (app.heavyFailed || app.restOk) loadHeavy(); },
  touchHide: () => 'pad', // 待つだけの画面：スティックは使わない（「戻る」は残す）
  update() {
    if (app.heavyReady) { const d = this.dest; this.dest = null; if (d.run) d.run(); else app.go(d.name, d.params); return; }
    if (app.heavyFailed) {
      this.menu ||= createMenu(app, [
        { label: 'もう一度 読みこむ', onPick: () => { this.menu = null; app.audio.sfx('ui_ok'); loadHeavy(); } },
        // 選んでいるキャラの絵が無いままでは遊べない。だまって残念院さんで始めず、選んでいるキャラを本当に替えてから進む（記録も、その人に付く。文は仮）
        // 色ちがいの絵だけが無いときも、だまって元の色で始めず、選んでいる色を本当に戻してから進む
        !charArt() ? { label: '残念院さんに かえて 進む', onPick: () => { setChar(CHARACTERS[0].id); goOn(); } }
          : !skinArt() ? { label: '元の色に もどして 進む', onPick: () => { setColor(charById(save.data.char), ''); goOn(); } }
            : { label: 'このまま 進む', onPick: goOn },
      ], { x: W / 2 - 220, y: 400, w: 440, lineH: 62, onCancel: () => app.go('home') });
      this.menu.update(input);
      return;
    }
    if (input.pressed('cancel')) app.go('home');
  },
  draw() {
    g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
    if (!this.menu) return; // 待っている間の絵は、読み込み画面（#load）。下の shade が出す
    g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 40px ${DISP}`; g.fillStyle = '#ffd84a'; g.fillText('絵を ぜんぶは 読みこめませんでした', W / 2, 236);
    g.font = `700 22px ${BODY}`; g.fillStyle = '#fff3c4';
    g.fillText('通信の調子が悪いか、配信が 混み合っているようです。', W / 2, 296);
    g.fillText('少し待ってから、もう一度 読みこんでください。', W / 2, 330);
    g.font = `700 18px ${BODY}`; g.fillStyle = 'rgba(255,243,196,0.75)';
    const c = charById(save.data.char), col = colorOf(c);
    if (charArt() && skinArt()) g.fillText('「このまま 進む」を選ぶと、足りない絵が 欠けたまま 遊べます。', W / 2, 566);
    else {
      g.fillText(charArt() ? `いま選んでいる「${c.name}」の、${col.label}カラー（${col.name}）の絵が 足りません。` : `いま選んでいる「${c.name}」の絵が 足りません。かえて進むと、記録も 残念院さんに つきます。`, W / 2, 566);
      g.fillText('あとで、キャラクターの画面から 戻せます。', W / 2, 594);
    }
    g.restore();
    this.menu.draw(g);
  },
};

// 読み込み画面（#load）の出し入れ。次の画面を描いてからしまう（先にしまうと、何も描いていない画面が見える）
function shade() {
  if (!load) return;
  if (app.sceneName === 'wait' && !app.scene.menu) load.show(assets.restK, app.scene.say);
  else load.off(app.sceneName === 'title' && !!assets.img('logo-title'));
}

// 画面が隠れる・閉じるときに、プレイ時間を書いておく（src/playtime.js）
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') playtime.keep(); });
window.addEventListener('pagehide', () => playtime.keep());

// ---- エラーの知らせと、立て直し（README「遊んでいる途中のエラー」。文・秒数は仮） ----
const AGAIN = 60000; // 立て直してから、この時間（ミリ秒）のうちにまた起きたら、「読みこみ直す」と「このまま 続ける」も出す（同じ画面がくり返すだけにならないように）
let backAt = -1e9;
trouble.facts = () => troubleFacts(app); trouble.hide = () => troubleSecrets(app);
trouble.onRaise = (why) => { if (app.scene) showTrouble(why); }; // 題名が出る前の失敗は、index.html の頭の見張りが受ける
app.showTrouble = showTrouble;
function showTrouble(why) {
  const sfx = (n) => audio.sfx(n), report = trouble.report(why);
  if (why === 'view') { openTroubleCard({ id: 'view', title: '報告用の情報', notes: ['「コピーする」で、下の文を ぜんぶコピーします。'], report, show: true, cancel: 'close', sfx, buttons: [{ id: 'close', label: 'とじる', go: () => {} }] }); return; }
  let gain = null; try { gain = save.hold ? null : save.tripGain(); } catch { /* 数えられなければ、書かない */ }
  if (gain && ![gain.coins, gain.seals, gain.exp].every(Number.isFinite)) gain = null; // 数がこわれている：持ち帰れない（save.tripRescue）
  const again = performance.now() - backAt < AGAIN, title = { id: 'title', label: 'タイトルへ戻る', go: toTitle };
  const send = `よければ「コピーする」で 報告用の情報をコピーして、${CONTACT} へ 送ってください。入っているのは、版・画面・端末の種類・エラーの文などで、名前や アカウントの情報は 入りません。`;
  const keep = gain ? 'この回で 手に入れた 金貨・金の印・経験値は、持ち帰れます。' : '保存してある記録は、そのままです。';
  openTroubleCard(again ? {
    id: 'again', title: 'まだ うまく 動きません', report, sfx,
    notes: ['エラーが また 起きました。ページを 読みこみ直すと、直ることがあります。', keep, send],
    buttons: [{ id: 'reload', label: '読みこみ直す', go: () => { leave(); location.reload(); } }, ...(app.sceneName === 'title' ? [] : [title]), { id: 'stay', label: 'このまま 続ける', go: () => { acc = 0; trouble.mute(); } }],
  } : { id: 'first', title: 'うまく 動かなくなりました', report, sfx, notes: ['ゲームの中で、エラーが 続いています。ごめんなさい。タイトルへ戻ると、また 遊べます。', keep, send], buttons: [title] });
}
// 遊んでいる途中の状態を捨てる。自分からやめたのではないので、その回で手に入れた分は持ち帰る（ゲームオーバーと同じ）。保存してある記録には触らない
function leave() {
  for (const f of [() => save.tripRescue(), () => { if (app.scene && app.scene.exit) app.scene.exit(); }, () => save.store()]) { try { f(); } catch (e) { console.error(e); trouble.note('立て直し', e); } }
  // 共有のステージを開くアドレスのままだと、読みこみ直したときに、また同じステージが始まる
  if (/[#&]lv=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
}
function toTitle() {
  leave(); app.scene = null; // 片づけは済んだ。go に、もう一度させない
  backAt = performance.now(); acc = 0; trouble.calm();
  // 開けなければ、もう一度知らせる（こんどは「読みこみ直す」が出る）。go が知らせるのは enter で落ちたときだけなので、その前（入力など）で落ちた物は、ここで知らせる
  try { app.go('title'); } catch (e) { console.error(e); app.scene = app.scenes.title; app.sceneName = 'title'; trouble.stop('title を開く', e); }
}

const STEP = 1 / 60;
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  trouble.tick();
  // ここまで上がってくるのは、下の try の外（入力・時間の計算など）で起きた物。投げっぱなしだと、画面が止まったまま、知らせも出ない
  try { loop(now); } catch (e) { console.error(e); acc = 0; trouble.loop('入力など', e, !busy()); }
}
const busy = () => { try { return playing(); } catch { return true; } };
function loop(now) {
  const real = (now - last) / 1000 || 0, dt = Math.min(0.1, real);
  last = now;
  if (!app.scene) return;
  if (troubleCard()) { try { input.step(); } catch { /* 入力がこわれていても、知らせは押せるように */ } troubleCard().step(); return; } // エラーの知らせが出ている間は、場面を進めも描きもしない
  if (window.__freeze) return; // 動作確認用：__tick だけで進める
  uiIdle.pass(real); playtime.step(real, uiIdle.away, playing() ? charById(save.data.char).id : '');
  acc += debug.time(dt, playing(), STEP);
  let n = 0;
  debug.tic();
  while (acc >= STEP && n < 4) {
    input.setContext(playing() ? 'play' : 'menu'); input.setTouchHide(touchHide());
    input.step();
    stepIdle(STEP);
    try { trouble.fake(); if (!quick.update()) app.scene.update(STEP); padNotice.update(STEP, quick.open); } catch (e) { console.error(e); trouble.loop(`${app.sceneName} を進める`, e, !busy()); }
    app.pointer.clicked = false; app.pointer.moved = false;
    acc -= STEP; n += 1;
    if (troubleCard()) return; // いま知らせが出た：こわれた場面を、これ以上進めも描きもしない
  }
  if (acc > STEP * 4) acc = 0;
  debug.toc('step', n);
  g.setTransform(app.renderScale, 0, 0, app.renderScale, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  try { app.scene.draw(g); padNotice.draw(g); quick.draw(g); debug.toc('draw'); debug.draw(g, app); } catch (e) { console.error(e); trouble.loop(`${app.sceneName} を描く`, e, !busy()); }
  shade();
}

// 動作確認用：タブが裏にあって描画が止まっているときでも、指定ステップ数だけ進めて描く
window.__tick = (n = 1) => {
  for (let i = 0; i < n; i += 1) { input.setContext(playing() ? 'play' : 'menu'); input.setTouchHide(touchHide()); input.step(); stepIdle(STEP); if (!quick.update()) app.scene.update(STEP); padNotice.update(STEP, quick.open); app.pointer.clicked = false; app.pointer.moved = false; }
  g.setTransform(app.renderScale, 0, 0, app.renderScale, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  app.scene.draw(g); padNotice.draw(g); quick.draw(g); debug.draw(g, app); shade();
};

// いま選んでいる色ちがいの絵（解放済みの色を選んでいるときだけ。読めなければ、待ちの画面が聞く）
function loadSkinNow() {
  const c = charById(save.data.char), col = colorOf(c);
  return col ? assets.loadSkin(col.key, c.key) : Promise.resolve(true);
}

const boot = window.__boot; // index.html の頭の見張り（読めないときの文と「もう一度」）
(async () => {
  requestAnimationFrame(frame);
  // 最初に読むのは、題名の画面に要る物だけ（2026-12-24、0.13.3。前は全部の絵＝約39MBを読んでから題名を出していた）。
  // 題名の後ろの絵は、前に選んだキャラの物（持っているキャラだけ）。
  const sel = charById(save.data.char);
  const ownKv = sel.key && (sel.stills || []).includes('title-kv') ? assets.loadLazy(`${sel.key}title-kv`, `assets/ui/${sel.key}title-kv.jpg`, QUICK) : Promise.resolve(true);
  // 残り（動きの絵・敵・舞台・カットイン、前に選んだキャラと色ちがいの絵）は、題名の絵が読めたらすぐ、後ろで読みはじめる。
  // そろうと heavyReady が立ち、ホームより先の画面へ進める。
  loadAll = FIRST.length + FACES.length + 3;
  const first = Promise.all([assets.loadFirst(loaded), ownKv.then(loaded)]);
  // その中でも、ホームに要る絵（選んであるキャラの待機の絵と、うしろの舞台の絵）を先に読む。
  first.then(() => assets.loadHome(homeSheets(sel)[0], homeBg(), [])).catch((e) => { console.error(e); trouble.note('絵の読みこみ', e); }).then(loadHeavy);
  // 書体は css/game.css の中で決めているので、CSS のやり直しが済んでから読む
  await Promise.all([first, loadCutinVideos().then(loaded), loadAudioFiles().then(loaded), Promise.resolve(boot && boot.css()).then(() => loadFonts(undefined, loaded)), bootCheck()]);
  gameStarted();
  // 共有コードつきの URL（#lv=…）なら、そのステージを直接遊ぶ
  const m = /[#&]lv=([^&]+)/.exec(location.hash);
  if (m) {
    try {
      const level = await decodeShare(decodeURIComponent(m[1]));
      app.go('play', { level, from: 'share', onExit: () => { history.replaceState(null, '', location.pathname); app.go('home'); } });
      return;
    } catch (e) { console.warn('共有コードを読めませんでした', e); }
  }
  app.go('title');
})().then(() => { if (boot) boot.done(); setTimeout(shade, 1500); /* 描くコマが来ない（裏のタブなど）ときの備え */ }, (e) => { console.error(e); if (boot) boot.fail('start'); });
if (boot) boot.ok(); // プログラムは全部読めた
