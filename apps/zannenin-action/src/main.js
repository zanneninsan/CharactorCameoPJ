// 起動、画面の切り替え、メインループ。
import { W, H } from './level.js';
import { assets } from './assets.js';
import { input } from './input.js';
import { audio } from './audio.js';
import { save } from './save.js';
import { loadCutinVideos } from './cutin.js';
import { createPlayScene } from './play.js';
import { createTitleScene, createSelectScene, createShopScene, createUserLevelsScene, createResultScene } from './menus.js';
import { createEditorScene } from './editor.js';
import { decodeShare } from './userlevels.js';
import { loadFonts, DISP } from './fonts.js';

const canvas = document.getElementById('game');
const ui = document.getElementById('ui');
const stage = document.getElementById('stage');
const g = canvas.getContext('2d');

const app = {
  canvas, ui, input, audio, renderScale: 1,
  pointer: { x: 0, y: 0, clicked: false, moved: false },
  scenes: {}, scene: null, sceneName: '',
  toLogical(evt) {
    const r = canvas.getBoundingClientRect();
    return { x: ((evt.clientX - r.left) / r.width) * W, y: ((evt.clientY - r.top) / r.height) * H };
  },
  go(name, params = {}) {
    const next = this.scenes[name];
    if (!next) { console.warn('画面がありません:', name); return; }
    if (this.scene && this.scene.exit) { try { this.scene.exit(); } catch (e) { console.error(e); } }
    input.step(); input.step(); // 押しっぱなしのキーが次の画面で「押した瞬間」にならないようにする
    this.pointer.clicked = false;
    this.scene = next; this.sceneName = name;
    input.setTouchVisible(name !== 'editor');
    next.enter(params);
  },
};
window.__app = app; // 動作確認用

function resize() {
  const k = Math.min(window.innerWidth / W, window.innerHeight / H);
  const cw = Math.floor(W * k), ch = Math.floor(H * k);
  stage.style.left = `${Math.floor((window.innerWidth - cw) / 2)}px`;
  stage.style.top = `${Math.floor((window.innerHeight - ch) / 2)}px`;
  canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
  // 画面に映る大きさに合わせて、描く細かさを上げる（字と絵がぼやけないように）。上限は2倍、タッチ端末は1.5倍。
  const cap = window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
  const rs = Math.max(1, Math.min(cap, (cw * (window.devicePixelRatio || 1)) / W));
  const bw = Math.round(W * rs), bh = Math.round(H * rs);
  if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  app.renderScale = bw / W;
  ui.style.transform = `scale(${cw / W})`;
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('pointermove', (e) => { const p = app.toLogical(e); app.pointer.x = p.x; app.pointer.y = p.y; app.pointer.moved = true; });
canvas.addEventListener('pointerdown', (e) => { const p = app.toLogical(e); app.pointer.x = p.x; app.pointer.y = p.y; app.pointer.clicked = true; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

input.init();
save.load();

app.scenes.title = createTitleScene(app);
app.scenes.select = createSelectScene(app);
app.scenes.shop = createShopScene(app);
app.scenes.userlevels = createUserLevelsScene(app);
app.scenes.result = createResultScene(app);
app.scenes.play = createPlayScene(app);
app.scenes.editor = createEditorScene(app);

// 音声ファイル（assets/audio/manifest.json にある物は、合成音の代わりに使う）
async function loadAudioFiles() {
  try {
    const r = await fetch('assets/audio/manifest.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const m = await r.json();
    for (const kind of ['sfx', 'bgm']) for (const [name, url] of Object.entries(m[kind] || {})) audio.registerFile(kind, name, url);
  } catch { /* 無ければ合成音だけで鳴らす */ }
}

// 読み込み
let loadK = 0, fontsReady = false;
function drawLoading() {
  g.setTransform(app.renderScale, 0, 0, app.renderScale, 0, 0);
  g.fillStyle = '#151217'; g.fillRect(0, 0, W, H);
  // 書体が読み込めるまでは字を出さない（端末の書体で一瞬だけ描かれるのを避ける）。金の十字と棒だけ。
  g.fillStyle = '#d4a72c'; g.fillRect(W / 2 - 4, H / 2 - 86, 8, 64); g.fillRect(W / 2 - 22, H / 2 - 68, 44, 8);
  if (fontsReady) { g.font = `800 20px ${DISP}`; g.textAlign = 'center'; g.fillText('よみこみ中', W / 2, H / 2 + 56); }
  g.strokeStyle = '#d4a72c'; g.strokeRect(W / 2 - 200, H / 2 + 10, 400, 14);
  g.fillRect(W / 2 - 198, H / 2 + 12, 396 * loadK, 10);
}
drawLoading();

const STEP = 1 / 60;
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (!app.scene) { drawLoading(); return; }
  if (window.__freeze) return; // 動作確認用：__tick だけで進める
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 4) {
    input.step();
    try { app.scene.update(STEP); } catch (e) { console.error(e); }
    app.pointer.clicked = false; app.pointer.moved = false;
    acc -= STEP; n += 1;
  }
  if (acc > STEP * 4) acc = 0;
  g.setTransform(app.renderScale, 0, 0, app.renderScale, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  try { app.scene.draw(g); } catch (e) { console.error(e); }
}

// 動作確認用：タブが裏にあって描画が止まっているときでも、指定ステップ数だけ進めて描く
window.__tick = (n = 1) => {
  for (let i = 0; i < n; i += 1) { input.step(); app.scene.update(STEP); app.pointer.clicked = false; app.pointer.moved = false; }
  g.setTransform(app.renderScale, 0, 0, app.renderScale, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  app.scene.draw(g);
};

(async () => {
  requestAnimationFrame(frame);
  await Promise.all([assets.loadAll((k) => { loadK = k; }), loadCutinVideos(), loadAudioFiles(), loadFonts().then(() => { fontsReady = true; })]);
  // 共有コードつきの URL（#lv=…）なら、そのステージを直接遊ぶ
  const m = /[#&]lv=([^&]+)/.exec(location.hash);
  if (m) {
    try {
      const level = await decodeShare(decodeURIComponent(m[1]));
      app.go('play', { level, from: 'share', onExit: () => { history.replaceState(null, '', location.pathname); app.go('title'); } });
      return;
    } catch (e) { console.warn('共有コードを読めませんでした', e); }
  }
  app.go('title');
})();
