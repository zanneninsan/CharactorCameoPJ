// プレイ画面。ステージの読み込み、当たり判定、アイテム、カメラ、HUD。
import { createEriseLive } from './erise-live.js';
import { readPress } from './talk.js';
import { createEntry } from './entry.js'; // 登場のムービー（変身）。持たないキャラでは null で、呼び出し口（w.entry?.…）は何もしない
import { createUpaTalk } from './upa-talk.js';
import { W, H, ZOOM, TILE, THEMES, ENT_DEFS, normalizeLevel, tileAt, setTile, drawTile, drawSlopeAt, drawBackground } from './level.js';
import { UNSTEADY, COMEBACK, SLOPES } from './stage-parts.js';
import { hasSlopes, createTerrain } from './slopes.js';
import { createGimmicks } from './gimmicks.js';
import { assets, drawFrame } from './assets.js';
import { createFx, MINCHO, drawNote, drawGem, drawCard, drawWindow } from './fx.js';
import { drawPaperBall, drawPlan } from './niku-art.js';
import { drawMissile } from './vanilla/art.js';
import { drawDefeatCutin, RESPAWN_DELAY } from './defeat.js';
import { createCutin } from './cutin.js';
import { createPlayer, GAUGE_MAX, playerScale } from './player.js';
import { createEnemy } from './enemies.js';
import { stageTough, stagePower } from './levels.js';
import { hitDamage } from './balance.js';
import { reinforce } from './lunatic.js';
import { save, SKILLS } from './save.js';
import { parTime, recordClear, recordSurvival } from './records.js';
import { gachaForClear, goResult } from './gacha.js';
import { sealSpots, drawSeal, drawSealPip } from './seals.js';
import { drawAmbient } from './ambient.js';
import { createMenu, volumeItems, volumeNote, controlItems, btnTop } from './ui.js';
import { DISP, POP, BODY, NUM, HIT, tracking, outlined, drawWord, wordSize, drawGlow } from './fonts.js';
import { createDanmaku, danmakuOpt } from './danmaku.js';
import { currentChar, charText } from './characters.js';
import { mouseOpt, MOUSE_CAPABLE, touchOpt } from './input.js';
import { keyOpt } from './keys.js';
import { say, voiceOpt, warmVoice } from './voice.js';
import { uiIdle } from './idle.js';
import { K, pair, MOUSE_DEF, MK } from './ctltext.js';
import { createTutorial, schemeNotes } from './tutorial.js';
import { tutorialFlag } from './tutorial-flag.js';
import { createDopa, dopaOpt, dopaRows, DOPA_MENU } from './dopa.js'; // ドパモード（演出を大きく盛る設定）。w.dopa はノーマルでは null で、呼び出し口（w.dopa?.…）は何もしない
import { turnLine, turnVoice } from './prologue-lines.js';
import { byline } from './credits.js';
import { isRival, meetRival } from './dex-rivals.js';
import { debug } from './debug.js'; // 確かめるための仕掛け。切のときは何もしない（README「デバッグ」）
import { openDebug, DEBUG_MENU } from './debug-menu.js';
import { createMinimap, minimapItem } from './minimap.js'; // 広域マップ。上下に広いステージだけ（ほかでは w.map が null）
import { startStory } from './prologue.js';
import { GOAL_WAVE, goalLeft, isStep, leftOk, waveFoes, waveTough, waveHurt } from './survival.js'; // 生き残り戦の決まり
import { drawSurvivalHud, createGoalMenu, PRAISE_SEC, BANNER_SEC, GOAL_BANNER_SEC } from './survival-show.js';

// 当たりの「止め」の間に押しても、明けたコマへ持ち越すボタン
const CARRY_ACTIONS = ['jump', 'attack', 'shot', 'dash', 'special', 'ultimate'];

const T = TILE;
// 世界は ZOOM 倍に拡大して映す。一度に見える範囲（世界の座標）は VW × VH。
const Z = ZOOM, VW = W / Z, VH = H / Z;
// クリアのごほうびで金貨を吸い寄せる範囲と速さ（数字は仮）。margin：画面の外へ、画面の幅・高さの何割まで拾うか。
// wait：クリアしてから飛びはじめるまでの秒。v0・acc：飛ぶ速さ（世界の画素／秒）と、その増え方。画面の端からでも1秒ほどで届く。
const CLEAR_SUCK = { margin: 0.25, wait: 0.3, v0: 520, acc: 2600 };
const ITEM_FRAME = { ramen: 0, drink: 1, tea: 2, tarako: 3, coin: 4, kiku: 5 };
// 画面の外のアイテムは描かない。絵のいちばん外側は、置いた点から上へ51（揺れを含む）なので、画面の端から、この余白より外だけを飛ばす。描くのを省くだけで、動き・当たり・吸い寄せは変えない
const ITEM_PAD = 64;
// 墨の噴き出し口が噴く高さ（口の上から）
const GEYSER_H = T * 3;
// ルナティックの撃ち返し：倒した敵がこの距離より近ければ、撃ち返さない
const REVENGE_NEAR = 220;
// ゲームオーバーの演出の長さ（秒）
const OVER_DUR = 2.9;
// スイッチの高さ（当たりの上端）。立ったまま撃った弾（足もとから124の高さ）が当たるよう、胸の高さまである。
const SWITCH_H = 120;
// 話のはじめのひとこと（ボスが待つ話。prologue-lines.js の turns）：話が始まってから出すまでの秒（題の帯が消えるころ）と、出しておく秒
const TURN_AT = 2.2, TURN_LEN = 4.4;
// 墨の関所（第一話）：墨の高さ（足もとから。立ち姿の弾と打撃が届く、胸の高さ）、撃ちはじめる距離、開いたときに出す金貨
const INKPOST_H = 132;
const INKPOST_RANGE = T * 11;
const INKPOST_COINS = 14;
// 出張布教所：屋台からこの距離（右へ）までにいれば、授かる画面が開く。屋台と壁の間（levels.js の第一話で5マス）より長くしておく。
const STALL_REACH = T * 6;
const STALL_PRICE = (SKILLS.find((s) => s.id === 'doubleJump') || { price: 30 }).price;
// 当たりの表示（調整用）。URL に ?box を付けるか、コンソールで window.__boxes = true。
// 青＝地形との当たり、緑＝攻撃を受ける範囲、赤＝自機の攻撃と弾、黄＝敵が攻撃を受ける範囲。
const SHOW_BOXES = typeof location !== 'undefined' && /[?&]box\b/.test(location.search);
// 声の波（ライバルの必殺技）の高さ。ひと跳び（およそ160）で越えられる低さにしてある。
const SONIC_H = 110;

function drawBoxes(g, w) {
  const p = w.player;
  g.save(); g.lineWidth = 2;
  g.strokeStyle = '#4aa8ff'; g.strokeRect(p.x - p.w / 2, p.y - p.h, p.w, p.h);
  const ph = p.crouch ? p.crouchH : p.h;
  g.strokeStyle = '#5dff8a'; g.strokeRect(p.x - p.hurtW / 2 + 3, p.y - ph + 3, p.hurtW - 6, ph - 6);
  g.strokeStyle = '#ff4a4a'; g.fillStyle = 'rgba(255,74,74,0.18)';
  for (const r of p.atkRects) { g.fillRect(r.x, r.y, r.w, r.h); g.strokeRect(r.x, r.y, r.w, r.h); }
  for (const s of w.shots) g.strokeRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
  g.strokeStyle = '#ffe24a';
  for (const e of w.enemies) { if (e.dead) continue; const b = e.box(); g.strokeRect(b.x, b.y, b.w, b.h); }
  g.strokeStyle = '#ff9f4a';
  for (const e of w.enemies) if (e.rv && !e.dead) for (const r of e.rv.rects) g.strokeRect(r.x, r.y, r.w, r.h);
  g.restore();
}
// 連撃の合いの手・弾の見た目・クリアの字・顔アイコンは、キャラごと（src/characters.js）。

export function createPlayScene(app) {
  let world = null;
  let params = null;
  let pauseMenu = null;


  function build(p) {
    const level = normalizeLevel(p.level);
    const diff = save.diff();
    // ルナティック：ステージそのものも強くする（敵の増援。src/lunatic.js）。ものがたりと、うでだめしだけ。
    // 修行場・生き残り戦・自作ステージ（作った人の並べたとおりに遊ぶ）には足さない。
    if (diff.luna && (p.from === 'story' || p.from === 'challenge')) reinforce(level);
    const fx = createFx();
    const w = {
      app, level, fx, cutin: createCutin(app), player: null,
      byline: p.stageId ? byline('stage', p.stageId) : '', // ステージを作った人（出してよい名前があるときだけ。ステージ名の帯の下）
      enemies: [], shots: [], eshots: [], items: [], props: [], seals: [],
      time: 0, hitstop: 0, camX: 0, camY: 0, combo: 0, comboT: 0, maxCombo: 0, kills: 0, coinsGot: 0, deaths: 0, dmgTaken: 0,
      foes: 0, foeKills: 0, // 置かれた敵の数と、そのうち倒した数（ランクの「戦い」に使う。あとから出る手下は数えない）
      atk: save.atk(), boss: null, bosses: [], cleared: false, clearT: 0, clearCoins: 0, clearCoinsShown: false, introT: 2.4, turn: p.from === 'story' ? turnLine(currentChar(assets).id, p.stageId) : '', turnT: 0, turnSay: p.from === 'story' ? turnVoice(currentChar(assets).id, p.stageId) : '', deadT: 0, paused: false,
      checkpoint: null, lastSafe: null, safeT: 0, bossBanner: 0, msg: null, carry: {},
      viewW: VW, viewH: VH, lvToast: 0, danmaku: createDanmaku(W, currentChar(assets).danmaku),
      tough: stageTough(p.stageId), // 話ごとの強さの倍率（levels.js の STAGES）。敵の体力は enemies.js、受ける傷（敵・トゲ・穴）と稼ぎはこのファイルで掛ける
      power: p.power || stagePower(p.stageId), // 話の進みで強くなる、敵の攻めの倍率（balance.js）
      lives: 0, lifeFlash: 0, over: null, // lives：残機（下で決める）。over：ゲームオーバーの演出中（{ t }）
      diff, bossKilled: [], bossCount: 0, // bossCount：このステージに出たボスの数（倒すと bosses からは消えるので、別に数える）
      // 体力が残り少ない間の鼓動。pinchK：画面ふちの赤の濃さ（0〜1。なめらかに出入りする）、beatT：次の鼓動までの秒、beatAge：前の鼓動からの秒
      pinchK: 0, beatT: 0, beatAge: 9,
    };
    // 弾幕コメント（見ている人たちの声）
    w.say = (type, n = 3) => w.danmaku.emit(type, n);
    w.shout = (text, color) => w.danmaku.shout(text, color);
    // チュートリアル（操作のおけいこ。src/tutorial.js）：ふだんの出来事のコメントは出さない。代わりに、チュートリアルが自分の文言を流す（danmaku.say）
    w.tut = p.from === 'tutorial';
    if (w.tut) { w.say = () => {}; w.shout = () => {}; w.introT = 0; }

    // ---- 地形との当たり ----
    // 固いタイルか。崩れる床は消えている間、門は開いている間だけ、すり抜ける。
    w.crumble = new Map(); // 崩れる床の状態。キーは tx + ty * 幅。{ shake: 残り秒, gone: 消えているか, back: 戻るまでの秒 }
    w.gatesOpen = false; w.gateWant = false;
    const ckey = (tx, ty) => tx + ty * level.w;
    const isSolidAt = (tx, ty) => {
      const c = tileAt(level, tx, ty);
      if (c === '#' || c === 'B' || c === '~') return true;
      if (c === 'C') { const st = w.crumble.get(ckey(tx, ty)); return !(st && st.gone); }
      if (c === 'G') return !w.gatesOpen;
      return w.gim ? w.gim.solid(c, tx, ty) : false; // 色ブロック・時間の床・鍵の扉（gimmicks.js）
    };
    // 門のマスに居る敵を、左右の近い方の、立てる所へずらす（onGate：門に重なっているか）。4マスまでに無ければ、ずらさない
    w.shiftOffGate = (e, onGate) => {
      const x0 = e.x, hw = e.w / 2 - 1, tx = Math.floor(e.x / T);
      const free = () => {
        const a = Math.floor((e.x - hw) / T), b = Math.floor((e.x + hw) / T);
        for (let x = a; x <= b; x += 1) { for (let y = Math.floor((e.y - e.h) / T); y <= Math.floor((e.y - 1) / T); y += 1) if (isSolidAt(x, y) || SLOPES[tileAt(level, x, y)]) return false; if (!isSolidAt(x, Math.floor((e.y + 1) / T))) return false; }
        return a >= 0 && b < level.w && !onGate(e);
      };
      for (let k = 1; k <= 4; k += 1) for (const s of [Math.sign(x0 - (tx + 0.5) * T) || 1, -Math.sign(x0 - (tx + 0.5) * T) || -1]) { e.x = (tx + s * k + 0.5) * T; if (free()) return true; }
      e.x = x0; return false;
    };
    // 坂（slopes.js）。1つも無いステージでは null で、下の moveBody が、いままでの計算のまま動く
    w.terrain = hasSlopes(level) ? createTerrain({ T, tile: (tx, ty) => tileAt(level, tx, ty), solid: isSolidAt, oneway: (tx, ty) => tileAt(level, tx, ty) === '=' }) : null;
    const isSlope = (tx, ty) => !!SLOPES[tileAt(level, tx, ty)];
    w.solid = isSolidAt;
    // 弾にとっての壁。門は格子なので、弾はすり抜ける（門の向こうのスイッチを撃てる）。
    w.shotSolid = (tx, ty) => tileAt(level, tx, ty) !== 'G' && isSolidAt(tx, ty);
    // 弾がその点で止まるか（坂は、面より下だけ）
    w.shotBlocked = (x, y) => w.shotSolid(Math.floor(x / T), Math.floor(y / T)) || (!!w.terrain && w.terrain.inside(x, y));
    w.solidOrPlat = (tx, ty) => isSolidAt(tx, ty) || tileAt(level, tx, ty) === '=' || (!!w.terrain && isSlope(tx, ty));
    // 足もとがぬるぬる床か（自機の加速が鈍る）。坂は、真下のマスがぬるぬる床なら、坂もすべる
    w.slipAt = (b) => {
      const c = w.terrain && w.terrain.cellAt(b);
      if (c) return tileAt(level, c.tx, c.ty + 1) === '~';
      return tileAt(level, Math.floor(b.x / T), Math.floor((b.y + 2) / T)) === '~';
    };
    // すべる坂の傾き（右へ下がるほど＋。すべらない所は 0）
    w.slideAt = (b) => (w.terrain && w.slipAt(b) ? w.terrain.gradeAt(b) : 0);
    // 動く床（上からだけ乗れる。乗れるのは自機だけ）
    w.lifts = [];
    w.onOneWay = (b) => {
      if (w.terrain && w.terrain.cellAt(b)) return false;
      const ty = Math.floor((b.y + 2) / T);
      const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2 - 0.01) / T);
      let any = false;
      for (let tx = tx0; tx <= tx1; tx += 1) { if (isSolidAt(tx, ty)) return false; if (tileAt(level, tx, ty) === '=') any = true; }
      return any || !!b.ride;
    };
    w.moveBody = (b, dt) => {
      if (w.terrain) { w.terrain.move(b, dt, b === w.player ? w.lifts : null); return; }
      b.hitWall = 0;
      // 横
      b.x += b.vx * dt;
      let top = b.y - b.h, bottom = b.y;
      let ty0 = Math.floor(top / T), ty1 = Math.floor((bottom - 0.01) / T);
      if (b.vx > 0) {
        const tx = Math.floor((b.x + b.w / 2) / T);
        for (let ty = ty0; ty <= ty1; ty += 1) if (isSolidAt(tx, ty)) { b.x = tx * T - b.w / 2 - 0.01; b.vx = 0; b.hitWall = 1; break; }
      } else if (b.vx < 0) {
        const tx = Math.floor((b.x - b.w / 2) / T);
        for (let ty = ty0; ty <= ty1; ty += 1) if (isSolidAt(tx, ty)) { b.x = (tx + 1) * T + b.w / 2 + 0.01; b.vx = 0; b.hitWall = -1; break; }
      }
      // 縦
      const prevBottom = b.y;
      b.y += b.vy * dt;
      b.onGround = false;
      const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2 - 0.01) / T);
      const isP = b === w.player;
      if (isP) b.ride = null;
      if (b.vy >= 0) {
        // 動く床（自機だけ）。前のコマで床より上にいて、今のコマで床の高さを越えたら乗る。
        if (isP && !(b.dropT > 0)) {
          for (const l of w.lifts) {
            if (b.x + b.w / 2 > l.x - l.w / 2 && b.x - b.w / 2 < l.x + l.w / 2 && prevBottom <= l.y + Math.max(6, Math.abs(l.dy) + 3) && b.y >= l.y) { b.y = l.y; b.vy = 0; b.onGround = true; b.ride = l; break; }
          }
        }
        const ty = Math.floor(b.y / T);
        for (let tx = tx0; tx <= tx1; tx += 1) {
          if (isSolidAt(tx, ty) || (tileAt(level, tx, ty) === '=' && !(b.dropT > 0) && prevBottom <= ty * T + 0.5)) { if (b.y > ty * T || !b.onGround) { b.y = ty * T; if (isP) b.ride = null; } b.vy = 0; b.onGround = true; break; }
        }
      } else {
        const ty = Math.floor((b.y - b.h) / T);
        for (let tx = tx0; tx <= tx1; tx += 1) if (isSolidAt(tx, ty)) { b.y = (ty + 1) * T + b.h; b.vy = 0; break; }
      }
    };
    w.breakTiles = (r) => {
      const tx0 = Math.floor(r.x / T), tx1 = Math.floor((r.x + r.w) / T), ty0 = Math.floor(r.y / T), ty1 = Math.floor((r.y + r.h) / T);
      let n = 0;
      for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) {
        if (tx < 0 || tx >= level.w || ty < 0 || ty >= level.h) continue;
        if (level.tiles[ty][tx] === 'B') {
          setTile(level, tx, ty, '.'); n += 1;
          const cx = tx * T + T / 2, cy = ty * T + T / 2;
          fx.debris(cx, cy, level.theme === 'shimokita' ? '#a9773f' : level.theme === 'neosaitama' ? '#ff4fd8' : '#d4a72c', 8);
          if (Math.random() < 0.35) w.spawnItem('coin', cx, cy, (Math.random() - 0.5) * 200, -380);
        }
      }
      if (n) { app.audio.sfx('break_block'); fx.shake(4, 0.12); w.dopa?.event('break'); }
      return n;
    };

    // ---- 攻撃の当たり ----
    // 敵が攻撃を受ける範囲は、敵の側が決める（ふだんは体の箱。首を伸ばす敵・ふくらむ敵は別の箱）
    const overlap = (r, e) => { const b = e.box(); return r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y; };
    w.hitEnemies = (rect, spec, set) => {
      // 自機の攻撃の倍率（傷を受けるほど強くなるキャラ。specials.js の atkMul）
      const am = w.player && w.player.sp ? w.player.sp.atkMul() : 1;
      if (am !== 1) spec = Object.assign(spec, { dmg: spec.dmg * am });
      let n = 0;
      for (const e of w.enemies) {
        if (e.dead || (set && set.has(e))) continue;
        if (!overlap(rect, e)) continue;
        if (set) set.add(e);
        if (e.takeHit(spec, spec.dir || 1)) {
          n += 1;
          // noCombo：その場に残って当たり続ける技（舞台）は、連撃に数えない
          if (!spec.noCombo) { w.combo += 1; w.comboT = 2.4; w.maxCombo = Math.max(w.maxCombo, w.combo); }
          if (!spec.noCombo) for (const [c, word] of w.player.char.fx.comboWords) if (w.combo === c) { if (!w.dopa?.comboWord(c, word)) fx.text(w.player.x, w.player.y - 230 * w.player.k, word + (w.player.char.fx.comboMark ?? '！'), { size: 40, color: '#ffd84a', life: 1.0 }); app.audio.sfx('levelup', { vol: 0.5 }); say(w.player.char, `combo${c}`); w.say(c >= 20 ? 'combobig' : 'combo', c >= 20 ? 7 : 4); break; }
          if (!spec.special) w.player.addGauge(5);
          w.dopa?.hit(e, spec);
        }
      }
      // 相棒の遠隔判定は敵だけ。仕掛け、門、宝箱は手元の打撃で操作する。
      if (!spec.enemiesOnly) w.gim?.hit(rect, spec);
      for (const pr of w.props) {
        if (spec.enemiesOnly) break;
        // スイッチは、ふつうの攻撃と弾でだけ動く（広い範囲に届く必殺技・奥義で、思わぬ門が動かないように）
        if (pr.t === 'switch' && !spec.special && pr.cd <= 0 && rect.x < pr.x + 26 && rect.x + rect.w > pr.x - 26 && rect.y < pr.y && rect.y + rect.h > pr.y - SWITCH_H) {
          // どのスイッチをたたいても、すべての門がいっしょに切り替わる。続けて当たっても、少しの間は切り替わらない。
          for (const q of w.props) if (q.t === 'switch') q.cd = 0.9;
          w.gateWant = !w.gateWant;
          app.audio.sfx('switch');
          fx.ring(pr.x, pr.y - SWITCH_H * 0.7, { r1: 110, life: 0.3, color: w.gateWant ? '#6fb7ff' : '#ff6b6b', width: 8 });
          fx.text(pr.x, pr.y - SWITCH_H - 30, w.gateWant ? '門が開いた' : '門が閉じた', { size: 20, color: w.gateWant ? '#bfe9ff' : '#ffb0b0', life: 1.0 });
        }
        if (pr.t === 'chest' && !pr.open && rect.x < pr.x + 30 && rect.x + rect.w > pr.x - 30 && rect.y < pr.y && rect.y + rect.h > pr.y - 56) {
          pr.open = true; app.audio.sfx('break_block'); app.audio.sfx('coin'); fx.hit(pr.x, pr.y - 30, true); w.say('chest', 2); w.dopa?.event('chest');
          for (let i = 0; i < 8; i += 1) w.spawnItem('coin', pr.x, pr.y - 30, (Math.random() - 0.5) * 420, -350 - Math.random() * 300);
          w.spawnItem(['ramen', 'drink', 'tarako', 'kiku'][Math.floor(Math.random() * 4)], pr.x, pr.y - 40, 0, -520);
        }
      }
      // quiet：しばらく続く効果の当たり（おともの弾・降る結晶・舞台）は、画面を止めない・揺らさない
      if (n > 0 && !spec.quiet) { w.hitstop = Math.max(w.hitstop, spec.ultimate ? 0.25 : spec.heavy ? 0.085 : 0.045); fx.shake(spec.heavy ? 7 : 3, 0.12); if (spec.heavy) fx.punch = Math.max(fx.punch, spec.ultimate ? 0.1 : 0.045); w.dopa?.impact(n, spec); }
      return n;
    };
    w.hitShots = (rect) => {
      for (const s of w.eshots) {
        if (s.dead || (s.kind !== 'ink' && s.kind !== 'needle' && s.kind !== 'bubble' && s.kind !== 'orb' && s.kind !== 'note' && s.kind !== 'card')) continue;
        if (s.x > rect.x - s.r && s.x < rect.x + rect.w + s.r && s.y > rect.y - s.r && s.y < rect.y + rect.h + s.r) { s.dead = true; fx.spark(s.x, s.y, s.col || '#8fa8ff', 8); if (!s.col) fx.debris(s.x, s.y, '#1a1f4a', 5); w.player.addGauge(3); app.audio.sfx('hit1', { vol: 0.6 }); w.dopa?.event('parry'); if (s.post) w.inkCleared(s.post); }
      }
    };
    w.clearEnemyShots = (rect) => {
      for (const s of w.eshots) {
        if (!rect || (s.x > rect.x && s.x < rect.x + rect.w && s.y > rect.y && s.y < rect.y + rect.h)) { if (s.post && !s.dead) w.inkCleared(s.post); s.dead = true; fx.spark(s.x, s.y, '#fff3c4', 5); }
      }
    };
    // 墨の関所（第一話）：関所の墨を、弾か打撃で消した。need 個で門が開く。
    w.inkCleared = (pr) => {
      if (pr.done) return;
      pr.count += 1; pr.sq = 0.8;
      fx.text(pr.x, pr.y - 170, `${pr.count} / ${pr.need}`, { size: 34, color: '#ffd84a', life: 0.9 });
      if (pr.count < pr.need) return;
      pr.done = true; w.gateWant = true;
      app.audio.sfx('switch'); app.audio.sfx('levelup', { vol: 0.5 });
      fx.ring(pr.x, pr.y - 60, { r1: 200, life: 0.5, color: '#6fb7ff', width: 10 });
      fx.text(pr.x, pr.y - 210, '門が開いた', { size: 26, color: '#bfe9ff', life: 1.4 });
      for (const s of w.eshots) if (s.post === pr && !s.dead) { s.dead = true; fx.spark(s.x, s.y, '#8fa8ff', 6); }
      for (let i = 0; i < INKPOST_COINS; i += 1) w.spawnItem('coin', pr.x, pr.y - 50, -120 - Math.random() * 420, -320 - Math.random() * 320);
      w.msg = { text: '敵の墨は、弾でも打撃でも消せる', t: 3.5 };
    };
    // 受ける傷。難しさ・話の進み・話ごとの強さ・生き残り戦の波・自機の体力の上限から決める（balance.js）。
    // hazard：穴とトゲ（敵ではないしかけ）。
    w.dmgOf = (base, hazard = false) => hitDamage(base, { diff: w.diff, power: w.power, tough: w.tough, scale: hazard ? 1 : w.dmgScale, maxHp: w.player.maxHp, hazard });
    // チュートリアル：受ける傷は、難しさによらず、ごく小さい（体力はすぐ戻る。やられない）
    if (w.tut) w.dmgOf = () => Math.max(1, Math.round(w.player.maxHp * 0.05));
    w.hitPlayer = (rect, dmg, fromX) => {
      const p = w.player;
      if (p.dead || p.inv > 0) return false;
      const ph = p.crouch ? p.crouchH : p.h; // しゃがんでいる間は、受ける範囲が低い
      if (rect.x < p.x + p.hurtW / 2 && rect.x + rect.w > p.x - p.hurtW / 2 && rect.y < p.y && rect.y + rect.h > p.y - ph) {
        const d = w.dmgOf(dmg);
        if (p.damage(d, fromX)) { w.dmgTaken += p.lastDmg; return true; }
      }
      return false;
    };
    // aim：ねらい（{ y: -1 上 / 1 下, diag: ななめか }）。無ければ真横。
    // boost：弾の強化（specials.js の「まじかるチャージ」）。{ dmg 威力の倍率, r 大きさの倍率, pierce 貫く数の足し算 }。弾1が3方向、弾2が5方向になる。
    w.firePlayerShot = (kind, x, y, dir, aim, boost) => {
      // 進む向きの角度（右向きを基準に、上がマイナス）。左向きは最後に横だけ裏返す。
      const base = !aim ? 0 : aim.y * (aim.diag ? Math.PI / 4 : Math.PI / 2);
      // 弾の威力・速さ・大きさはキャラごと（characters.js の stats）
      const st0 = w.player.stats[kind === 'tarako' ? 'tarako' : 'nen'];
      const st = boost ? { ...st0, dmg: st0.dmg * boost.dmg, r: st0.r * boost.r, pierce: st0.pierce + boost.pierce } : st0;
      const big = !!boost;
      if (kind === 'tarako') {
        for (const a of (boost ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.13, 0, 0.13])) w.shots.push({ kind, x, y, vx: dir * st.speed * Math.cos(base + a), vy: st.speed * Math.sin(base + a), dmg: st.dmg, pierce: st.pierce, life: st.life, r: st.r, dir, set: new Set(), rot: 0, big });
        fx.spark(x, y, w.player.char.fx.shot2Color, 6, 260);
      } else {
        for (const a of (boost?.full ? [-0.30, -0.15, 0, 0.15, 0.30] : boost ? [-0.15, 0, 0.15] : [0])) w.shots.push({ kind, x, y, vx: dir * st.speed * Math.cos(base + a), vy: st.speed * Math.sin(base + a), dmg: st.dmg, pierce: st.pierce, life: st.life, r: st.r, dir, set: new Set(), rot: 0, big });
        fx.ring(x, y, { r1: 44, life: 0.15, width: 5, ...(w.player.char.color ? { color: w.player.char.color } : {}) });
      }
    };
    w.fireEnemyShot = (o) => { w.eshots.push({ life: 4, t: 0, ...o }); };
    // とげを立てた敵を、じかにたたいたときの痛み
    w.prick = (dmg, fromX) => { const d = w.dmgOf(dmg); if (w.player.damage(d, fromX)) w.dmgTaken += w.player.lastDmg; };
    w.spawnEnemy = (type, x, y) => { const e = createEnemy(w, type, x, y); if (e) { w.enemies.push(e); if (e.isBoss) { w.bosses.push(e); w.bossCount += 1; if (!w.boss) w.boss = e; } } return e; };
    w.spawnItem = (type, x, y, vx = 0, vy = 0, placed = false) => { w.items.push({ type, x, y, vx, vy, placed, t: Math.random() * 6, age: 0 }); };
    w.comboBreak = () => { w.combo = 0; w.comboT = 0; };
    w.bossIntro = (e) => {
      // ライバル（ゲストとの対決）は、「警告」ではなく「登場」の帯と、対決の曲
      const rival = !!(e && e.def.rival);
      w.bossBanner = 2.6; w.bossName = (e && e.def.title) || '大ぬるぬる'; w.bossRival = rival; w.bossLast = !!(e && e.def.lastBoss);
      if (w.live && e && e.variant === 'boss5') w.live.begin(1);
      else app.audio.bgm(rival && app.audio.hasBgm('rival') ? 'rival' : 'boss');
      // 図鑑の相手役：戦いが始まったら「会った」。負けても・途中でやめても残るよう、その場で書く
      if (e && meetRival(e.variant, save.data)) save.store();
      w.say(e && e.variant !== 'boss' ? e.variant : 'boss', 7);
      say(w.player.char, 'boss');
      w.dopa?.bossIntro();
    };
    w.onEnemyKilled = (e) => {
      if (e.variant === 'boss5') w.live?.stop();
      w.kills += 1;
      w.dopa?.kill(e);
      if (e.placed) w.foeKills += 1;
      // 図鑑：種類ごとの倒した数（修行場・自作ステージでも数える）。相手役（src/dex-rivals.js）は、勝った数
      if (isRival(e.variant) || !(ENT_DEFS[e.variant] && ENT_DEFS[e.variant].hidden)) save.data.dex[e.variant] = (save.data.dex[e.variant] || 0) + 1;
      const rival = !!e.def.rival; // ゲストとの対決：爆発も「滅」も出さない（勝負がついただけ）
      if (e.isBoss) { w.bossKilled.push(e.variant); if (w.bosses.some((b) => b !== e && !b.dead)) w.bgmBack = 3.2; }
      if (e.isBoss) { w.say(e.variant === 'boss' ? 'bosskill' : `bosskill${e.variant.slice(4)}`, 10); if (!rival && w.player.char.fx.bossKill) { w.shout(w.player.char.fx.bossKill, '#ffd84a'); say(w.player.char, 'bossKill'); } } else if (Math.random() < 0.3) w.say('kill', 1);
      w.player.addGauge(12);
      gainExp(Math.round(e.def.exp * w.diff.gain * w.tough), e.x, e.y - e.h);
      const [c0, c1] = e.def.coins;
      const n = Math.round((c0 + Math.floor(Math.random() * (c1 - c0 + 1))) * w.diff.gain * w.tough);
      for (let i = 0; i < n; i += 1) w.spawnItem('coin', e.x, e.y - e.h / 2, (Math.random() - 0.5) * 460, -300 - Math.random() * 380);
      // 回復（ラーメン）の出やすさは、難しさで変わる（ルナティックでは落とさない）
      const r = Math.random(), pr = 0.1 * w.diff.drop;
      if (r < pr) w.spawnItem('ramen', e.x, e.y - e.h / 2, 0, -480);
      else if (r < pr + 0.14) w.spawnItem('tarako', e.x, e.y - e.h / 2, 0, -480);
      // ルナティック：離れた所から倒すと、倒れぎわに墨を撃ち返す。近くで倒せば出ない（打撃で倒すほうが安全）。
      if (w.diff.luna && !e.isBoss && !w.training) {
        const pl = w.player, cx = e.x, cy = e.y - e.h / 2, dx = pl.x - cx, dy = (pl.y - pl.h * 0.5) - cy, d = Math.hypot(dx, dy);
        if (!pl.dead && d > REVENGE_NEAR && d < 900) w.fireEnemyShot({ kind: 'ink', x: cx, y: cy, vx: (dx / d) * 330, vy: (dy / d) * 330, g: 0, r: 15, dmg: 8, life: 3 });
      }
      if (rival) {
        app.audio.sfx('hit_heavy'); app.audio.sfx('cheer');
        fx.notes(e.x, e.y - e.h * 0.6, 10, e.def.color, 1); fx.notes(e.x, e.y - e.h * 0.6, 10, e.def.color, -1);
        w.hitstop = 0.6; fx.flash('#fff', 0.8, 0.7); fx.shake(14, 0.8); app.audio.stopBgm(1.5);
        fx.word(640, 300, '勝負あり', { h: 170, life: 1.6, color: '#fff3c4' });
        return;
      }
      app.audio.sfx(e.isBoss ? 'explode' : 'enemy_die');
      fx.debris(e.x, e.y - e.h / 2, e.def.color, e.isBoss ? 30 : 8, e.isBoss ? 700 : 380);
      if (e.isBoss) { w.hitstop = 0.6; fx.flash('#fff', 0.9, 0.8); fx.shake(20, 1.5); app.audio.stopBgm(1.5); fx.kanji(640, 300, '滅', { screen: true, size: 300, life: 1.4 }); }
      else w.hitstop = Math.max(w.hitstop, 0.07);
    };
    function gainExp(n, x, y) {
      const ups = save.addExp(n);
      if (ups > 0) {
        const p = w.player;
        p.maxHp = save.maxHp(); p.hp = p.maxHp; w.atk = save.atk();
        app.audio.sfx('levelup'); fx.flash('#fff3c4', 0.35, 0.4);
        say(p.char, 'levelup');
        w.lvToast = 2.2; w.say('levelup', 2); // レベルの知らせは、画面中央の演出と重ならないよう HUD の所に出す
        fx.ring(p.x, p.y - 80, { r1: 220, life: 0.5, width: 14 });
        w.dopa?.levelup();
      }
      if (x != null) fx.text(x, y, `+${n}exp`, { size: 16, color: '#9dffb0', life: 0.8 });
    }
    w.gainExp = gainExp;

    // 配置物の敵を出す（幅のある敵は、置いたマスの並びの中央に立たせる）
    // 足もとの高さ。坂のマスに置いた物は、坂の面に立たせる
    const footY = (e, x) => (w.terrain && isSlope(Math.floor(x / T), e.y) ? w.terrain.surf(Math.floor(x / T), e.y, x) : (e.y + 1) * T);
    function spawnFromEnt(e) {
      const d = ENT_DEFS[e.t], ex = (e.x + (d ? d.w : 1) / 2) * T;
      const en = w.spawnEnemy(e.t, ex, footY(e, ex));
      if (en) en.placed = true;
      return en;
    }
    w.spawnFromEnt = spawnFromEnt;

    // ---- 配置物 ----
    let start = null;
    for (const e of level.ents) {
      const cx = (e.x + 0.5) * T, fy = footY(e, cx);
      switch (e.t) {
        case 'start': start = { x: cx, y: fy }; break;
        case 'goal': w.props.push({ t: 'goal', x: cx, y: fy }); break;
        case 'checkpoint': w.props.push({ t: 'checkpoint', x: cx, y: fy, on: false }); break;
        // 文は、読むたびに作る（ポーズで操作の形を替えると、ボタンの名前・押し方が変わるため）
        case 'sign': w.props.push({ t: 'sign', x: cx, y: fy, get text() { const s = e.text || ''; return charText(currentChar(assets), p.from === 'story' ? (TOUCH_UI ? touchSignText(s) : keySignText(s)) : s); }, textMouse: MOUSE_CAPABLE && p.from === 'story' ? charText(currentChar(assets), mouseSignText(e.text || '')) : null }); break;
        case 'chest': w.props.push({ t: 'chest', x: cx, y: fy, open: false }); break;
        case 'spring': w.props.push({ t: 'spring', x: cx, y: fy, ext: 0 }); break;
        case 'switch': w.props.push({ t: 'switch', x: cx, y: fy, cd: 0 }); break;
        case 'stall': w.props.push({ t: 'stall', x: cx, y: fy }); break;
        case 'inkpost': w.props.push({ t: 'inkpost', x: cx + T / 2, y: fy, count: 0, need: 3, cd: 0.8, done: false, sq: 1 }); break;
        // 噴き出し口は、置いた列でタイミングをずらす（1マスおきに並べると、となりと交互に噴く）
        case 'geyser': w.props.push({ t: 'geyser', x: cx, y: fy, ph: (e.x % 4) * 0.8, on: false }); break;
        case 'lift': case 'liftv': {
          // 置いた位置と、そこから dist マス先の間を行き来する。床の上の面は、置いたマスの上の辺。
          const dist = Math.max(-12, Math.min(12, parseInt(e.dist, 10) || 0));
          const x0 = (e.x + 1.5) * T, y0 = e.y * T;
          w.lifts.push({ x: x0, y: y0, x0, y0, w: T * 3 - 10, mx: e.t === 'lift' ? dist * T : 0, my: e.t === 'liftv' ? -dist * T : 0, period: 1.8 + Math.abs(dist) * 0.85, dx: 0, dy: 0 });
          break;
        }
        default:
          if (ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy') { if (spawnFromEnt(e)) w.foes += 1; }
          else if (ITEM_FRAME[e.t] != null) w.spawnItem(e.t, cx, fy - T * 0.45, 0, 0, true);
          break;
      }
    }
    // かくし収集物「金の印」：ものがたりの話にだけ置く。もう取ってある印は、うすく出すだけ。
    if (p.from === 'story' && p.stageId) {
      const have = save.data.seals[p.stageId] || 0;
      sealSpots(level).forEach((s, i) => { const had = !!(have & (1 << i)); w.seals.push({ i, x: s.x, y: s.y, got: had, t: i * 1.3 }); });
    }
    if (p.startAt) { const sx = (p.startAt.x + 0.5) * T; start = { x: sx, y: footY(p.startAt, sx) }; }
    // 落ちた・やられたあとに戻る場所。(x, y) の足もとが固く、いま体の入る所なら、そのまま返す。だめなら、近い列から（列の中では上から）地面を探す：
    // 1. 体の入る所で、あとから固いマスが現れる所（COMEBACK）も重ならない　2. いまは体が入る　3. 足もとのすぐ上だけは空いている
    // 体が固いマスの中に戻されると、横へ押し出されて穴へ落ちたり、坂のあるステージでは床を抜けたりする（slopes.js は、上が固いマスの面を床と見ない）
    const tall = currentChar(assets).body.h;
    const room = (tx, foot, bad) => { for (let ty = Math.floor((foot - tall + 1) / T); ty < Math.floor((foot + 2) / T); ty += 1) if (bad(tx, ty)) return false; return true; };
    const mayFill = (tx, ty) => isSolidAt(tx, ty) || COMEBACK.includes(tileAt(level, tx, ty));
    w.safeSpot = (x, y) => {
      const tx0 = Math.max(0, Math.min(level.w - 1, Math.floor(x / T)));
      // 崩れる床は、戻る場所にしない（戻った足もとがまた崩れるため）
      const ty0 = Math.floor((y + 2) / T);
      if (w.solidOrPlat(tx0, ty0) && !UNSTEADY.includes(tileAt(level, tx0, ty0)) && room(tx0, y, isSolidAt)) return { x, y };
      let now = null, last = null;
      for (let d = 0; d < level.w; d += 1) {
        for (const tx of d === 0 ? [tx0] : [tx0 - d, tx0 + d]) {
          if (tx < 0 || tx >= level.w) continue;
          for (let ty = 1; ty < level.h; ty += 1) {
            if (!isSolidAt(tx, ty) || UNSTEADY.includes(tileAt(level, tx, ty)) || isSolidAt(tx, ty - 1)) continue;
            const s = { x: (tx + 0.5) * T, y: isSlope(tx, ty - 1) ? w.terrain.surf(tx, ty - 1, (tx + 0.5) * T) : ty * T };
            if (room(tx, s.y, mayFill)) return s;
            if (room(tx, s.y, isSolidAt)) now ||= s; else last ||= s;
          }
        }
      }
      return now || last || { x, y: Math.min(y, 3 * T) }; // 地面がどこにも無いステージ
    };
    // スタートが無いステージ：左端に近い地面の上
    if (!start) start = w.safeSpot(1.5 * T, -T);
    w.hasGoal = w.props.some((q) => q.t === 'goal');
    w.training = p.from === 'training';
    // ゴールもボスも無いステージは、敵を全部たおすとクリア
    w.clearByKills = !w.hasGoal && !w.boss && w.enemies.length > 0 && !w.training;
    w.trainT = 0;
    // 生き残り戦：敵を波ごとに出す。wave：いまの波、wait：次の波までの秒、banner：「第N波」を出す残り秒、praise：「突破！」の字 { big, sub, t }、told：突破を知らせた波
    //   goal：ゴールの波を倒し切ったか、menu：そのあとの「ここで終える／延長戦へ」、extra：延長戦か、kept：ゴールのときに残した記録とガチャ { stats, rec, gacha }
    //   p.startWave：デバッグの行き先（その波から始める）
    w.survival = p.from === 'survival' ? { wave: p.debug && p.startWave ? p.startWave - 1 : 0, wait: 2.4, banner: 0, floorY: start.y, praise: null, told: 0, goal: false, menu: null, extra: false, kept: null } : null;
    w.bgmBack = 0;
    // まっくら（大あんこう）：{ t, dur }。提灯と自機のまわりしか見えない。
    w.dark = null;
    w.setDark = (dur) => { w.dark = { t: 0, dur }; };
    w.dmgScale = 1; // 敵から受ける傷の倍率（生き残り戦で、波が進むと上がる）
    // 残機：やられても、中間地点からやり直せる回数（難しさで決まる）。使い切ってやられると、ゲームオーバー。
    // 修行場と、エディタの試し遊びは、何度でもやり直せる。生き残り戦は、もともと1回やられたら終わり。
    w.lives = (w.training || w.survival || w.tut || p.from === 'editor') ? Infinity : w.diff.lives;
    // つぎにやられたら、そこで終わりか（やられたときの音を変える）
    w.lastLife = () => !!w.survival || w.lives <= 0;
    w.player = createPlayer(w, start.x, start.y);
    // からくり（gimmicks.js）。使っていないステージでは null
    w.gim = createGimmicks(w, { T, tile: (tx, ty) => tileAt(level, tx, ty), clear: (tx, ty) => setTile(level, tx, ty, '.'), sfx: (n, o) => app.audio.sfx(n, o), down: () => app.input.down('down') });
    // 縦に長いステージ：下も見えるように、カメラの置き方を変える（updateCamera）
    w.tall = level.h > 20;
    w.map = createMinimap(w);
    w.player.gauge = 100;
    w.checkpoint = { ...start };
    w.lastSafe = { ...start };
    w.camX = Math.max(0, Math.min(level.w * T - VW, start.x - VW / 2));
    w.camY = Math.max(0, Math.min(level.h * T - VH, start.y - VH * 0.76));
    if (dopaOpt.on) w.dopa = createDopa(w, app);
    w.entry = createEntry(app, w, p);
    if (!w.entry) { w.say('start', 6); say(w.player.char, 'start'); } // 変身するときは、変身のあとに言う
    // チュートリアルの進行役。操作の形を切り替えたら、マウスの効き・カーソルもすぐ合わせる。
    if (w.tut) w.tutorial = createTutorial(w, app, { first: !!p.first, onScheme: () => syncMouse(), onClear: () => tutorialFlag.mark('clear') });
    debug.begin(w, p.debug);
    return w;
  }

  // ---- 1ステップの更新 ----
  function step(dt, input) {
    const w = world, p = w.player, fx = w.fx, level = w.level;
    debug.step(w);
    // チュートリアルでは、ふだんのコメントは流さず、チュートリアルが自分の文言を流す（tutorial-lines.js の CHAT）
    w.danmaku.update(dt, w.tut ? null : (!p.dead && p.hp / p.maxHp < 0.3 ? 'low' : 'idle'));
    w.dopa?.tick(dt);
    if (w.lvToast > 0) w.lvToast -= dt;
    if (w.cutin.active) { w.cutin.update(dt, input); fx.update(dt * 0.3); return; }
    if (w.hitstop > 0) {
      // 止めの間に押されたボタンは捨てずに、動き出した最初のコマへ持ち越す（連打の取りこぼしを防ぐ）
      if (input.pressed('attack')) p.partner?.queue(input);
      for (const a of CARRY_ACTIONS) if (input.pressed(a)) w.carry[a] = true;
      w.hitstop -= dt; fx.update(dt * 0.25); return;
    }
    w.time += dt;
    if (w.introT > 0) w.introT -= dt;
    if (w.turn && w.turnT < TURN_AT + TURN_LEN) w.turnT += dt;
    // ひとことの声（うーぱ・残念院さんだけ）。話の始まりの声などが済むのを、少しの間だけ待つ
    if (w.turnSay && w.turnT > TURN_AT) {
      const A = w.app.audio;
      if (!voiceOpt.on || w.turnT > TURN_AT + 1.6 || (A.voiceReady(w.turnSay) && A.voice(w.turnSay, { pri: 3, polite: true }))) w.turnSay = '';
    }
    if (w.bossBanner > 0) w.bossBanner -= dt;
    if (w.comboT > 0) { w.comboT -= dt; if (w.comboT <= 0) w.combo = 0; }

    stepGimmicks(dt);
    // ボタン3つの配置（タッチ）：奥義を出せるかで、「技」の押し方が変わる
    input.setUltReady(p.gauge >= GAUGE_MAX);
    if (!mouseOpt.aim) input.mouseAim = null; // 「向きはキー」のマウス操作では、カーソルの向きを使わない
    else {
      // マウス操作：カーソルが自機の胸から見てどちらにあるか（8方向）。横から30°以内は左右だけ、約68°より立てば上下だけ。
      const dx = w.camX + app.pointer.x / Z - p.x, dy = w.camY + app.pointer.y / Z - (p.y - p.h * 0.55);
      const dm = Math.hypot(dx, dy);
      // low：カーソルが腰より下（地上で撃つと低い弾になる。背の低い敵をねらえるように）
      const low = dy > p.h * 0.13;
      // side：カーソルが左右どちらにあるか（打撃の向き。真上・真下寄りでも、少しでも横にずれていれば、その側を向く）
      const side = dx > 6 ? 1 : (dx < -6 ? -1 : 0);
      input.mouseAim = dm < 36 ? { x: 0, y: 0, low, side } : { x: dx / dm > 0.38 ? 1 : (dx / dm < -0.38 ? -1 : 0), y: dy / dm < -0.5 ? -1 : (dy / dm > 0.5 ? 1 : 0), low, side };
    }
    input.carry = w.carry;
    try { p.update(dt, input); } finally { input.carry = null; w.carry = {}; }
    stepGimmicksAfter(dt);
    // 体力が残り少ない間（3割未満）：鼓動の音と、画面ふち・自機のまわりの赤い脈（draw の drawPinchEdge・drawPlayerUnder）。
    // 残りが少ないほど、鼓動が速い。おけいこ（やられない）では出さない。
    {
      const hk = p.hp / p.maxHp, pinch = isPinch(w);
      w.pinchK += ((pinch ? 1 : 0) - w.pinchK) * Math.min(1, dt * 5);
      w.beatAge += dt;
      if (pinch) { w.beatT -= dt; if (w.beatT <= 0) { w.beatT = 0.62 + 1.3 * Math.max(0, hk); w.beatAge = 0; app.audio.sfx('heartbeat', { vol: 0.55 }); } } else w.beatT = 0;
      // ゲージ満タンの間：自機から、金の光の粒が立ちのぼる
      if (p.gauge >= GAUGE_MAX && !p.dead && Math.random() < dt * 9) fx.mote(p.x + (Math.random() - 0.5) * 70 * p.k, p.y - Math.random() * 170 * p.k, '#ffd84a');
    }

    // 落下
    if (p.y > level.h * T + 160 && !p.dead) {
      const fd = w.dmgOf(20, true); // 穴に落ちた傷
      p.inv = 0; if (p.damage(fd, null)) w.dmgTaken += p.lastDmg;
      if (!p.dead) { const s = w.safeSpot(w.lastSafe.x, w.lastSafe.y); w.lastSafe = s; p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0; p.inv = 1.5; }
    }
    if (p.onGround && !p.dead) { w.safeT -= dt; if (w.safeT <= 0 && !w.onOneWay(p) && !UNSTEADY.includes(tileAt(level, Math.floor(p.x / T), Math.floor((p.y + 2) / T)))) { w.safeT = 0.4; w.lastSafe = { x: p.x, y: p.y }; } }
    // トゲ
    if (!p.dead && p.inv <= 0) {
      const tx = Math.floor(p.x / T), ty = Math.floor((p.y - 4) / T);
      const sd = w.dmgOf(12, true); // トゲの傷
      if (tileAt(level, tx, ty) === '^' && (p.y - ty * T) > 24) { if (p.damage(sd, p.x - p.facing * 10)) { w.dmgTaken += p.lastDmg; p.vy = -620; } }
    }
    // やられたら、残機を1つ使って中間地点から。残機が無ければ、ゲームオーバー。
    if (w.lifeFlash > 0) w.lifeFlash -= dt;
    if (p.dead) {
      w.deadT += dt;
      // 生き残り戦は、やられた所で終わり
      if (w.survival) { if (w.deadT > RESPAWN_DELAY && !w.done) { w.done = true; finishSurvival(); return; } }
      // 残機なし：演出（ゆっくりになり、自機へ向かって丸く暗くなる）のあと、ゲームオーバーの画面へ。進め方は update。
      // （クリアの演出に入ったあとは、ゲームオーバーにしない。勝ちのポーズ中は無敵だが、足場ごと穴へ落ちることはありうる）
      else if (w.lives <= 0 && !w.cleared) { if (!w.over) { w.over = { t: 0 }; w.live?.stop(); app.audio.stopBgm(1.4); fx.shake(10, 0.5); } }
      // 戻る場所は、色の状態を戻してから決める。中間地点そのものは書きかえない（いまだけ、出たり消えたりする物でふさがっていることがある）
      else if (w.deadT > RESPAWN_DELAY) { w.deadT = 0; w.deaths += 1; w.lives = Math.max(0, w.lives - 1); w.lifeFlash = 1.6; w.gim?.restore(); for (const [k, st] of w.crumble) if (st.gone) st.back = 0; else w.crumble.delete(k); w.lastSafe = w.safeSpot(w.checkpoint.x, w.checkpoint.y); p.respawn(w.lastSafe.x, w.lastSafe.y); w.eshots.length = 0; app.audio.sfx('heal'); fx.flash('#000', 0.9, 0.5); }
    }

    // 敵と敵の弾は、難しさで速くなる（ルナティック）。時間の進みごと速めるので、動きも攻めの間隔も詰まる。
    const edt = dt * (w.diff.speed || 1);
    // 鈍っている敵（満足波を浴びた・舞台の中にいる）は、時間の進みが遅い。ボスは、鈍り方が浅い。
    for (const e of w.enemies) {
      if (e.slowT > 0) { e.slowT -= dt; e.update(edt * (e.isBoss ? 0.65 : 0.4)); } else e.update(edt);
    }
    w.enemies = w.enemies.filter((e) => !e.remove);
    // ボスは複数置ける（自作ステージでは2種を1体ずつ）。全員いなくなって初めて「ボスを倒した」とする。
    // w.boss は画面に出す相手：目を覚まして生きているボス → まだ生きているボス → 倒れる途中のボス、の順に選ぶ。
    if (w.bosses.length) {
      // ライバルは、倒れても姿を残す（gone）。ボスとしては、そこで終わり。
      w.bosses = w.bosses.filter((b) => !b.remove && !b.gone);
      if (!w.bosses.length) { w.bossDead = true; w.boss = null; }
      else w.boss = w.bosses.find((b) => b.awake && !b.dead) || w.bosses.find((b) => !b.dead) || w.bosses[0];
    }
    // 生き残り戦：敵がいなくなったら、少し間をおいて次の波。ゴールの波を倒し切ったら、クリアの演出へ
    if (w.survival && !p.dead && !w.cleared) {
      const sv = w.survival;
      if (sv.banner > 0) sv.banner -= dt;
      if (sv.praise) { sv.praise.t += dt; if (sv.praise.t > PRAISE_SEC) sv.praise = null; }
      if (w.enemies.length <= leftOk(sv.wave)) {
        if (sv.wave === GOAL_WAVE && !sv.goal) { sv.goal = true; sv.told = sv.wave; clear(); app.audio.sfx('cheer'); }
        else {
          if (isStep(sv.wave) && sv.told !== sv.wave) breakWave();
          sv.wait -= dt;
          if (sv.wait <= 0) { sv.wave += 1; sv.wait = 2.0; sv.banner = sv.wave === GOAL_WAVE ? GOAL_BANNER_SEC : BANNER_SEC; sv.praise = null; spawnWave(sv.wave); }
        }
      }
    }
    if (w.dark) {
      w.dark.t += dt;
      // 明かりを消したボスがいなくなったら、すぐ明るくする
      if (!w.enemies.some((e) => e.lamp && !e.dead)) w.dark.dur = Math.min(w.dark.dur, w.dark.t + 0.6);
      if (w.dark.t >= w.dark.dur) w.dark = null;
    }
    // ボスを倒したあと、まだ先にボスがいるとき（ボス連戦）：少しして、舞台の曲へ戻す
    if (w.bgmBack > 0) { w.bgmBack -= dt; if (w.bgmBack <= 0 && !(w.boss && w.boss.awake && !w.boss.dead)) app.audio.bgm(params.bgm || THEMES[level.theme].bgm); }
    // 修行場：ゲージが自然にたまり、敵が全滅したら湧き直す
    if (w.training) {
      p.addGauge(dt * 45);
      if (w.enemies.length === 0) {
        w.trainT += dt;
        if (w.trainT > 1.2) {
          w.trainT = 0;
          for (const e of level.ents) {
            if (ENT_DEFS[e.t] && ENT_DEFS[e.t].group === 'enemy' && !e.t.startsWith('boss')) w.spawnFromEnt(e);
          }
          for (const e of w.enemies) fx.ring(e.x, e.y - e.h / 2, { r1: 120, life: 0.4 });
        }
      }
    }

    // 自機の弾
    for (const s of w.shots) {
      s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 10;
      if (s.life <= 0) s.dead = true;
      if (w.shotBlocked(s.x, s.y)) { s.dead = true; fx.spark(s.x, s.y, s.kind === 'tarako' ? w.player.char.fx.shot2Color : w.player.char.fx.shot1Color, 5); w.breakTiles({ x: s.x - 4, y: s.y - 4, w: 8, h: 8 }); }
      if (!s.dead) {
        const spec = { dmg: s.dmg, kb: [130, -120], stun: 0.3, dir: s.dir, shot: true };
        const n = w.hitEnemies({ x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 }, spec, s.set);
        if (n > 0) { if (s.pierce > 0) s.pierce -= 1; else s.dead = true; }
        // ボスの膜（enemies.js）にはじかれた弾は、そこで消える
        if (spec.bounced) s.dead = true;
        w.hitShots({ x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 });
      }
    }
    w.shots = w.shots.filter((s) => !s.dead);

    // 敵の弾
    for (const s of w.eshots) {
      s.t += edt; s.life -= edt;
      // step：弾ごとの動き（戻ってくるカードなど。rival-hanabi.js）
      if (s.step) s.step(s, edt);
      s.vy += (s.g || 0) * edt; s.x += s.vx * edt; s.y += s.vy * edt;
      if (s.life <= 0) s.dead = true;
      if (s.kind === 'wave') {
        const tx = Math.floor((s.x + Math.sign(s.vx) * 30) / T), ty = Math.floor((s.y - 10) / T);
        if (w.terrain) followGround(s); else if (w.solid(tx, ty) || !w.solidOrPlat(tx, ty + 1)) s.dead = true;
        w.hitPlayer({ x: s.x - 34, y: s.y - 64, w: 68, h: 64 }, s.dmg, s.x - s.vx);
        if (Math.random() < 0.4) fx.debris(s.x, s.y, '#6a4a9a', 1, 200);
      } else if (s.kind === 'sonic') {
        // 声の波（ライバル）：地面を走る、背の低い波。壁で消える。跳びこすか、ダッシュですり抜ける（しゃがんでも当たる）。
        if (w.terrain) followGround(s, true); else if (w.solid(Math.floor((s.x + Math.sign(s.vx) * 30) / T), Math.floor((s.y - 10) / T))) s.dead = true;
        w.hitPlayer({ x: s.x - 34, y: s.y - SONIC_H, w: 68, h: SONIC_H }, s.dmg, s.x - s.vx);
      } else {
        // 飛ぶ弾（墨・トゲ・泡・音符）。壁か自機に当たると消える。泡は、ゆらゆら漂う。
        const col = s.col ? s.col : s.kind === 'needle' ? '#f4f0e0' : (s.kind === 'bubble' || s.kind === 'jet' ? '#bfe8ff' : (s.kind === 'orb' ? '#ffe9a0' : '#1a1f4a'));
        if (s.kind === 'bubble') s.y += Math.sin(s.t * 4 + (s.ph || 0)) * 46 * edt;
        // thru：壁で消えない。keep：自機に当たっても消えない（どちらも、戻ってくるカード）
        if (!s.thru && w.shotBlocked(s.x, s.y)) { s.dead = true; fx.debris(s.x, s.y, col, s.kind === 'needle' ? 3 : 6, 240); }
        if (!s.dead && w.hitPlayer({ x: s.x - s.r * 0.7, y: s.y - s.r * 0.7, w: s.r * 1.4, h: s.r * 1.4 }, s.dmg, s.x - s.vx)) { if (!s.keep) s.dead = true; fx.debris(s.x, s.y, col, s.kind === 'needle' ? 3 : 6, 240); }
      }
    }
    w.eshots = w.eshots.filter((s) => !s.dead);

    // アイテム
    for (const it of w.items) {
      it.t += dt; it.age += dt;
      if (it.suck != null) {
        // クリアのごほうび：吸い寄せ中の金貨。壁をすり抜けて、だんだん速く自機へ飛ぶ（suck が負の間は、出番を待つ）
        it.suck += dt;
        if (it.suck > 0) {
          const dx = p.x - it.x, dy = (p.y - 70) - it.y, d = Math.hypot(dx, dy) || 1;
          const step = (CLEAR_SUCK.v0 + CLEAR_SUCK.acc * it.suck) * dt;
          if (d <= step + 34) { pickup(it); w.clearCoins += 1; } else { it.x += (dx / d) * step; it.y += (dy / d) * step; }
        }
        continue;
      }
      if (!it.placed) {
        const dx = p.x - it.x, dy = (p.y - 70) - it.y, d = Math.hypot(dx, dy);
        if (it.type === 'coin' && it.age > 0.35 && d < 190 && !p.dead) { it.vx = (dx / d) * 720; it.vy = (dy / d) * 720; it.x += it.vx * dt; it.y += it.vy * dt; }
        else {
          it.vy = Math.min(900, it.vy + 1800 * dt);
          const b = { x: it.x, y: it.y + 16, vx: it.vx, vy: it.vy, w: 24, h: 30 };
          w.moveBody(b, dt);
          if (b.onGround) { b.vy = it.vy > 260 ? -it.vy * 0.4 : 0; b.vx *= 0.8; }
          it.x = b.x; it.y = b.y - 16; it.vx = b.vx; it.vy = b.vy;
        }
        if (it.age > 14 || it.y > level.h * T + 200) it.dead = true;
      }
      if (!it.dead && !p.dead && it.age > 0.15 && Math.abs(p.x - it.x) < 46 && it.y > p.y - p.h - 26 && it.y < p.y + 26) pickup(it);
    }
    w.items = w.items.filter((it) => !it.dead);
    // 金の印
    for (const s of w.seals) {
      s.t += dt;
      if (!s.got && !p.dead && Math.abs(p.x - s.x) < 52 && s.y > p.y - p.h - 30 && s.y < p.y + 20) takeSeal(s);
    }

    // しくみ
    for (const pr of w.props) {
      if (pr.t === 'checkpoint' && !pr.on && Math.abs(p.x - pr.x) < 50 && Math.abs(p.y - pr.y) < 120) {
        pr.on = true; w.checkpoint = { x: pr.x, y: pr.y }; w.gim?.mark(); app.audio.sfx('checkpoint'); fx.ring(pr.x, pr.y - 40, { r1: 160, life: 0.5 }); fx.text(pr.x, pr.y - 110, '中間地点', { color: '#ffd84a', size: 24, life: 1.2 }); w.dopa?.event('checkpoint');
        p.heal(p.maxHp * 0.3);
      }
      // 墨の関所：自機が手前にいる間、胸の高さへ、ゆっくりした墨を撃つ（消されるまで何度でも）
      if (pr.t === 'inkpost') {
        pr.sq += (1 - pr.sq) * Math.min(1, dt * 10);
        if (!pr.done && !p.dead && p.x < pr.x - 60 && p.x > pr.x - INKPOST_RANGE) {
          pr.cd -= dt;
          if (pr.cd <= 0) {
            pr.cd = 1.5; pr.sq = 0.85; app.audio.sfx('cannon', { vol: 0.5 });
            w.fireEnemyShot({ kind: 'ink', x: pr.x - 70, y: pr.y - INKPOST_H, vx: -200, vy: 0, g: 0, r: 20, dmg: 4, life: (INKPOST_RANGE + 200) / 200, post: pr });
          }
        }
      }
      // 出張布教所：二段跳びを持っていなければ、ここで必ず授かる（この先の壁は、二段跳びでないと越えられない）
      if (pr.t === 'stall' && !w.stallUI && !p.dead && !w.cleared && p.onGround && !save.skill('doubleJump') && p.x > pr.x - 50 && p.x < pr.x + STALL_REACH && Math.abs(p.y - pr.y) < 40) openStall(pr);
      if (pr.t === 'goal' && !w.cleared && !p.dead && Math.abs(p.x - pr.x) < 46 && Math.abs(p.y - pr.y) < 150) {
        if (w.boss && !w.boss.dead) { if (!w.msg || w.msg.t <= 0) w.msg = { text: 'ボスを倒すと開く', t: 1.5 }; }
        else clear();
      }
    }
    if (w.msg && w.msg.t > 0) w.msg.t -= dt;
    if (w.bossDead && !w.hasGoal && !w.cleared && !p.dead) clear();
    if (w.clearByKills && w.enemies.length === 0 && !w.cleared && !p.dead) clear();

    if (w.cleared) {
      w.clearT += dt;
      if (Math.random() < 0.5) fx.mote(p.x + (Math.random() - 0.5) * 300, p.y - Math.random() * 260);
      // クリアのごほうび（2026-12-24 ユーザー指定）：画面に見えている金貨と、少し見切れた所の金貨を、結果の画面へ行く前に吸い寄せて数える。
      // 毎コマ見るので、クリアのあとに出た金貨（倒したボスが落とした分など）も拾う。近い金貨から順に飛ぶ。
      const mx = VW * CLEAR_SUCK.margin, my = VH * CLEAR_SUCK.margin;
      let flying = 0;
      for (const it of w.items) {
        if (it.type !== 'coin' || it.dead) continue;
        if (it.suck != null) { flying += 1; continue; }
        if (it.x < w.camX - mx || it.x > w.camX + VW + mx || it.y < w.camY - my || it.y > w.camY + VH + my) continue;
        it.suck = -(CLEAR_SUCK.wait + Math.min(0.45, Math.hypot(p.x - it.x, p.y - 70 - it.y) / 2600));
        flying += 1;
      }
      if (!flying && w.clearCoins > 0 && !w.clearCoinsShown) {
        w.clearCoinsShown = true;
        fx.text(p.x, p.y - p.h - 46, `金貨 ＋${w.clearCoins}`, { size: 30, color: '#ffd84a', life: 1.4, vy: -24 });
      }
      if (w.clearT > 2.6 && !w.done) {
        // 飛んでいる途中の金貨が残っていたら、ここで数える（取りこぼさない）
        for (const it of w.items) if (it.suck != null && !it.dead) { pickup(it); w.clearCoins += 1; }
        if (w.survival) { openGoal(); return; }
        w.done = true; finish(); return;
      }
    }

    // チュートリアル：段取りを進める（的やしかけの判定は、このコマの動きが済んでから）
    if (w.tutorial) w.tutorial.update(dt, input);

    fx.dimTarget = (p.state === 'special' && p.spec !== 'tea') ? 0.5 : 0;
    fx.update(dt);
    updateCamera(dt);
  }

  // 地面を走る敵の弾（波）を、坂に沿わせる。先が壁か崖なら消える（fly：崖でも消えない）
  function followGround(s, fly = false) {
    const tr = world.terrain, d = Math.sign(s.vx) * 30, y = tr.floorAt(s.x, s.y, 40, 40);
    if (y != null) s.y = y; else if (!fly) s.dead = true;
    if (world.solid(Math.floor((s.x + d) / T), Math.floor((s.y - 10) / T)) && tr.floorAt(s.x + d, s.y, 40, 40) == null) s.dead = true;
  }

  // しかけ（自機が動く前）：動く床を進め、乗っている自機を運ぶ。門の開け閉め。
  function stepGimmicks(dt) {
    const w = world, p = w.player, level = w.level;
    for (const l of w.lifts) {
      l.t = (l.t || 0) + dt;
      const k = 0.5 - 0.5 * Math.cos((l.t / l.period) * Math.PI * 2);
      const [nx, ny] = l.part ? w.gim.moverPath(l, dt) : [l.x0 + l.mx * k, l.y0 + l.my * k];
      l.dx = nx - l.x; l.dy = ny - l.y; l.x = nx; l.y = ny;
      if (p.ride === l && !p.dead) {
        // 床といっしょに動く。横は、壁にめり込むなら運ばない。
        const ox = p.x; p.x += l.dx;
        const tx = Math.floor((p.x + Math.sign(l.dx) * p.w / 2) / T);
        for (let ty = Math.floor((l.y - p.h) / T); ty <= Math.floor((l.y - 1) / T); ty += 1) if (w.solid(tx, ty)) { p.x = ox; break; }
        const tr = w.terrain, y0 = l.y - l.dy;
        if (tr && tr.sideHit(p, ox, l.y)) p.x = ox;
        // 上へ動いて頭が天井に当たるなら、運ばずに床をすり抜けさせる（天井へ押し込まない）
        let head = false;
        if (l.dy < 0) { const hy = Math.floor((l.y - p.h) / T); for (let hx = Math.floor((p.x - p.w / 2) / T); hx <= Math.floor((p.x + p.w / 2 - 0.01) / T); hx += 1) if (w.solid(hx, hy)) { head = true; break; } }
        // 運ばれる途中で、坂や地面の面を越えるなら、そこへ降ろす（速い床に乗ったまま、地面を抜けない）
        const land = tr ? tr.floorAt(p.x, l.y, Math.abs(p.x - ox) + Math.max(0, l.dy) + 1, 0, { noPlat: true }) : null;
        const to = land != null && land < l.y ? land : l.y;
        if (tr && to < y0 - 0.01 && tr.ceiling(p, y0, to) != null) { head = true; p.x = ox; }
        if (to < l.y && !head) { p.ride = null; p.y = to; } else if (head) { p.ride = null; p.dropT = Math.max(p.dropT || 0, 0.25); } else p.y = l.y;
      }
    }
    w.gim?.before(dt);
    // 門：閉じるのは、自機と地上の敵が門のマスに重なっていない時まで待つ（はさまれないように）
    if (w.gateWant !== w.gatesOpen) {
      let blocked = false;
      if (!w.gateWant) {
        const onGate = (b) => {
          const tx0 = Math.floor((b.x - b.w / 2) / T), tx1 = Math.floor((b.x + b.w / 2) / T), ty0 = Math.floor((b.y - b.h) / T), ty1 = Math.floor((b.y - 1) / T);
          for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) if (tileAt(level, tx, ty) === 'G') return true;
          return false;
        };
        blocked = onGate(p);
        // 地上の敵も、門の中に埋まらないように待つ（飛ぶ敵は地形に当たらないので待たない）
        // 画面から遠く離れた敵は待たない（動きを止めたまま門のマスに居続けることがあり、待つと、どの門も橋も閉じなくなる）。門の外へずらす
        if (!blocked) for (const e of w.enemies) if (!e.dead && !e.fly && onGate(e) && !(Math.abs(e.x - p.x) > VW && w.shiftOffGate(e, onGate))) { blocked = true; break; }
      }
      if (!blocked) w.gatesOpen = w.gateWant;
    }
  }

  // しかけ（自機が動いた後）：ばね、崩れる床、墨の噴き出し口。
  function stepGimmicksAfter(dt) {
    const w = world, p = w.player, fx = w.fx, level = w.level;
    w.gim?.after(dt);
    // 崩れる床：自機が乗ると少しゆれて消え、しばらくすると戻る
    if (p.onGround && !p.dead && !p.ride) {
      const ty = Math.floor((p.y + 2) / T);
      const tx0 = Math.floor((p.x - p.w / 2) / T), tx1 = Math.floor((p.x + p.w / 2 - 0.01) / T);
      for (let tx = tx0; tx <= tx1; tx += 1) {
        if (tileAt(level, tx, ty) === 'C' && !w.crumble.has(tx + ty * level.w)) { w.crumble.set(tx + ty * level.w, { shake: 0.55, gone: false, back: 0 }); app.audio.sfx('crumble', { vol: 0.8 }); }
      }
    }
    for (const [key, st] of w.crumble) {
      const tx = key % level.w, ty = Math.floor(key / level.w);
      if (!st.gone) {
        st.shake -= dt;
        if (st.shake <= 0) { st.gone = true; st.back = 3.2; fx.debris(tx * T + T / 2, ty * T + T / 2, '#8a7a6a', 7, 260); app.audio.sfx('break_block', { vol: 0.45 }); }
      } else {
        st.back -= dt;
        // 戻るのは、自機が重なっていない時
        const over = p.x + p.w / 2 > tx * T && p.x - p.w / 2 < (tx + 1) * T && p.y > ty * T && p.y - p.h < (ty + 1) * T;
        if (st.back <= 0 && !over) { w.crumble.delete(key); fx.ring(tx * T + T / 2, ty * T + T / 2, { r1: 50, life: 0.2, width: 4, color: '#fff3c4' }); }
      }
    }
    for (const pr of w.props) {
      if (pr.t === 'spring') {
        if (pr.ext > 0) pr.ext -= dt;
        // 落ちてきた（または歩いてきた）自機を、高く跳ね上げる。空中で使える回数も戻る。
        if (!p.dead && !p.locked() && p.state !== 'dash' && p.vy >= 0 && Math.abs(p.x - pr.x) < 32 && p.y > pr.y - 44 && p.y <= pr.y + 4) {
          p.spring(1420);
          pr.ext = 0.32;
          app.audio.sfx('spring'); app.audio.sfx('jump', { vol: 0.4 });
          fx.ring(pr.x, pr.y - 20, { r1: 90, life: 0.25, width: 8, color: '#ffd84a' });
        }
      } else if (pr.t === 'switch') {
        if (pr.cd > 0) pr.cd -= dt;
      } else if (pr.t === 'geyser') {
        // 待つ 1.5 秒 → 泡で知らせる 0.6 秒 → 噴く 1.1 秒
        const c = (w.time + pr.ph) % 3.2;
        const was = pr.on;
        pr.warn = c >= 1.5 && c < 2.1;
        pr.on = c >= 2.1;
        pr.k = pr.on ? Math.min(1, (c - 2.1) / 0.12, (3.2 - c) / 0.15) : 0;
        const near = Math.abs(p.x - pr.x) < 760;
        if (pr.on && !was && near) app.audio.sfx('geyser', { vol: 0.55 });
        if (pr.warn && near && Math.random() < 0.35) fx.debris(pr.x + (Math.random() - 0.5) * 20, pr.y - 50, '#3a4ab0', 1, 120);
        if (pr.on && pr.k > 0.6) w.hitPlayer({ x: pr.x - 20, y: pr.y - 50 - GEYSER_H, w: 40, h: GEYSER_H }, 12, pr.x - p.facing * 10);
      }
    }
  }

  // 金の印を取る。その場で記録に残す（やられても、途中でやめても、取った印は残る）。
  function takeSeal(s) {
    const w = world, id = params.stageId;
    s.got = true;
    save.data.seals[id] = (save.data.seals[id] || 0) | (1 << s.i);
    save.store();
    const n = w.seals.filter((x) => x.got).length;
    app.audio.sfx('relic'); w.dopa?.event('seal');
    w.fx.spark(s.x, s.y, '#ffd84a', 16, 460);
    w.fx.text(s.x, s.y - 40, `金の印 ${n}/${w.seals.length}`, { color: '#ffd84a' });
    w.gainExp(40, s.x, s.y - 74);
    if (n === w.seals.length) w.shout('金の印がそろった！', '#ffd84a');
  }

  function pickup(it) {
    const w = world, p = w.player, fx = w.fx, a = app.audio;
    it.dead = true;
    w.dopa?.pickup(it);
    switch (it.type) {
      case 'coin': save.data.coins += 1; w.coinsGot += 1; if (!w.dopa?.coin(it)) a.sfx('coin', { vol: 0.6 }); fx.spark(it.x, it.y, '#ffd84a', 4, 200); break;
      case 'ramen': p.heal(p.maxHp * 0.35); a.sfx('heal'); say(p.char, 'ramen'); fx.text(it.x, it.y - 30, 'ラーメン！', { color: '#9dffb0' }); w.say('ramen', 2); break;
      case 'tea': p.heal(p.maxHp); a.sfx('heal'); say(p.char, 'icetea'); fx.text(it.x, it.y - 30, 'アイスティー！全回復', { color: '#9dffb0' }); break;
      case 'drink': p.addGauge(100); a.sfx('pickup'); fx.text(it.x, it.y - 30, 'ゲージ＋1', { color: '#6fb7ff' }); break;
      case 'tarako': p.ammo = Math.min(99, p.ammo + 12); a.sfx('pickup'); say(p.char, 'tarako'); fx.text(it.x, it.y - 30, 'たらこ ×12', { color: '#ff8fb0' }); break;
      case 'kiku': a.sfx('pickup'); w.gainExp(30, it.x, it.y - 30); break;
      default: break;
    }
  }

  function clear() {
    const w = world;
    w.cleared = true; w.clearT = 0;
    w.player.setWin();
    app.audio.sfx('goal'); app.audio.bgm('clear');
    say(w.player.char, 'clear');
    w.fx.flash('#fff3c4', 0.6, 0.5);
    if (w.player.char.fx.clear) w.fx.kanji(640, 280, w.player.char.fx.clear, { screen: true, size: 220, life: 2.2, grow: 0.15 });
    w.say('clear', 12); w.dopa?.clear();
    w.eshots.length = 0;
  }

  // 生き残り戦の1波ぶんの敵を出す（並びと強さは survival.js）
  function spawnWave(n) {
    const w = world, p = w.player, level = w.level;
    const list = waveFoes(n), tough = waveTough(n);
    const x0 = 3 * T, x1 = (level.w - 3) * T;
    w.dmgScale = waveHurt(n);
    list.forEach((t, i) => {
      let x = x0;
      for (let k = 0; k < 8; k += 1) { x = x0 + Math.random() * (x1 - x0); if (Math.abs(x - p.x) > 260) break; }
      const flying = t === 'squid' || t === 'jelly' || t === 'flyfish' || t === 'puffer' || t === 'seahorse' || t === 'clione';
      // 飛ぶ敵は、その場に現れる。歩く敵は、画面の上から降ってくる。
      const e = w.spawnEnemy(t, x, flying ? w.survival.floorY : w.camY - 60 - i * 44);
      if (!e) return;
      e.hp = e.maxHp = Math.round(e.maxHp * tough);
      if (!flying) e.vy = 200;
      w.fx.ring(e.x, flying ? e.y - e.h / 2 : w.survival.floorY - 40, { r1: 110, life: 0.4 });
    });
    app.audio.sfx('wave');
    if (n === GOAL_WAVE) { app.audio.bgm('boss'); app.audio.sfx('boss_roar'); w.fx.shake(10, 0.6); say(p.char, 'boss'); w.say('boss', 7); } else w.say('boss', 2);
    // ときどき、回復とゲージの差し入れ
    if (n > 1 && n % 3 === 0) w.spawnItem('ramen', level.w * T / 2 - 60, w.camY - 20);
    if (n > 1 && n % 4 === 0) w.spawnItem('drink', level.w * T / 2 + 60, w.camY - 20);
  }
  // 差し入れ（区切りの波を抜けたとき・延長戦に入るとき）：回復とゲージを、自機の近くへ
  function treat() {
    const w = world, x = Math.max(4 * T, Math.min((w.level.w - 4) * T, w.player.x));
    w.spawnItem('ramen', x - 70, w.camY - 20); w.spawnItem('drink', x + 70, w.camY - 20);
  }
  // 区切りの波を倒し切った：「第N波 突破！」と差し入れ。次の波まで、少し長く間をとる
  function breakWave() {
    const w = world, sv = w.survival, p = w.player, left = goalLeft(sv.wave);
    sv.told = sv.wave; sv.wait = 3.0; sv.banner = 0; sv.praise = { big: `第 ${sv.wave} 波　突破！`, sub: sv.extra ? '差し入れ とどく' : `差し入れ とどく　ゴールまで あと ${left} 波`, t: 0 };
    w.dopa?.hush();
    app.audio.sfx('levelup'); app.audio.sfx('cheer', { vol: 0.7 });
    w.fx.flash('#fff3c4', 0.35, 0.4); w.fx.ring(p.x, p.y - 90, { r1: 260, life: 0.5, width: 14 });
    w.say('clear', 4);
    treat();
  }
  // ゴールの演出が済んだ：ここで記録とガチャを済ませてから、終えるか・延長戦かを選ぶ（選ぶ前や延長戦の途中で閉じても、失わない・二重にもらえない）
  function openGoal() {
    const w = world, sv = w.survival, stats = survivalStats();
    sv.kept = { stats, rec: recordSurvival(stats, !w.dbg), gacha: gachaForClear(params, true) };
    if (w.dbg) sv.kept.rec.debug = true;
    app.audio.bgm(app.audio.hasBgm('result') ? 'result' : 'title');
    sv.menu = createGoalMenu(app, stats, { end: () => finishSurvival(), more: goExtra });
    syncMouse();
  }
  // 延長戦：同じ広場で、つぎの波から。果てが無く、やられた所で終わり
  function goExtra() {
    const w = world, sv = w.survival;
    sv.menu = null; sv.extra = true; sv.wait = 3.0; sv.banner = 0; sv.praise = { big: '延長戦', sub: 'どこまで 行けるか', t: 0 };
    w.cleared = false; w.clearT = 0; w.clearCoins = 0; w.clearCoinsShown = false;
    w.player.resume(); w.dopa?.hush();
    app.audio.bgm(params.bgm || THEMES[w.level.theme].bgm); app.audio.sfx('wave');
    treat();
    syncMouse();
  }

  // 同じ話を、はじめからもう一度（結果・ゲームオーバー・ポーズ）。ものがたりなら、小話から始まる（src/prologue.js）
  const again = () => startStory(app, params.stageId, params);

  // 残機を使い切った：ゲームオーバーの画面へ。稼いだ経験値と金貨は、そのまま残る（その場で記録に入れてある）。
  function gameOver() {
    const w = world;
    const stats = { name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, diff: w.diff.id };
    app.go('gameover', { stats, from: params.from, stageId: params.stageId, back: params.back, onExit: params.onExit, retry: again });
  }

  const survivalStats = () => {
    const w = world, sv = w.survival;
    return {
      name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, deaths: w.player.dead ? 1 : 0, dmg: Math.round(w.dmgTaken),
      par: 0, bosses: [], diff: w.diff.id, wave: sv.wave, char: w.player.char.id, goal: sv.goal, extra: sv.extra,
    };
  };
  // 生き残り戦の終わり：やられた・ゴールして終えた・延長戦をやめた。ゴールのときに残した分（kept）は、二重に数えない
  function finishSurvival() {
    const w = world, kept = w.survival.kept, fresh = !kept || w.survival.extra;
    const stats = fresh ? survivalStats() : kept.stats;
    const rec = fresh ? recordSurvival(stats, !w.dbg, kept) : kept.rec; // w.dbg：デバッグの、記録しない回
    if (w.dbg) rec.debug = true;
    goResult(app, { stats, rec, gacha: kept && kept.gacha, from: 'survival', onExit: params.onExit, retry: () => app.go('play', params) });
  }

  // まっくら：画面を暗くして、提灯・光の玉・自機のまわりだけ、丸く抜く。
  let darkCv = null;
  function drawDark(g, w) {
    const d = w.dark;
    if (!d) return;
    const a = Math.max(0, Math.min(1, d.t / 0.5, (d.dur - d.t) / 0.6));
    if (a <= 0) return;
    if (!darkCv) { darkCv = document.createElement('canvas'); darkCv.width = W; darkCv.height = H; }
    const c = darkCv.getContext('2d');
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(3,5,16,0.95)'; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r) => {
      const x = (wx - w.camX) * Z, y = (wy - w.camY) * Z;
      const gr = c.createRadialGradient(x, y, r * 0.25, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    };
    const p = w.player;
    hole(p.x, p.y - p.h * 0.5, 230);
    for (const e of w.enemies) if (e.lamp && !e.dead) hole(e.lamp.x, e.lamp.y, 330);
    for (const s of w.eshots) if (s.kind === 'orb') hole(s.x, s.y, 90);
    g.save(); g.globalAlpha = a; g.drawImage(darkCv, 0, 0); g.restore();
  }

  function finish() {
    const w = world;
    const stats = {
      name: w.level.name, time: w.time, kills: w.kills, coins: w.coinsGot, maxCombo: w.maxCombo, deaths: w.deaths, dmg: Math.round(w.dmgTaken),
      par: params.par || parTime(w.level, w.bossCount), bosses: w.bossKilled.slice(), diff: w.diff.id, foes: w.foes, foeKills: Math.min(w.foes, w.foeKills),
      seals: w.seals.length ? { got: w.seals.filter((s) => s.got).length, all: w.seals.length } : null,
      seed: params.seed, char: w.player.char.id,
    };
    // ランク・最高記録・称号（ものがたりの話だけ記録に残す。自作ステージなどは、その場のランクだけ出す）
    const rec = recordClear((!w.dbg && params.stageId) || null, stats);
    if (w.dbg) rec.debug = true; // デバッグの、記録しない回
    // ガチャも、ここで引いて記録まで済ませる（見せるのは、結果画面へ進むとき。src/gacha.js の goResult）
    // 対バン：記録を確定してから、結果画面の前に、勝ったあとの掛け合いをはさむ（update が、終わったら結果画面へ移す）
    const result = { stats, rec, gacha: gachaForClear(params), from: params.from, stageId: params.stageId, back: params.back, onExit: params.onExit, retry: again };
    if (w.live) {
      w.afterLiveResult = result;
      w.live.begin(4);
    } else if (w.talk) {
      // 第一章のラスボス：同じく、勝ったあとの掛け合いをはさむ（upa-talk.js）
      w.afterLiveResult = result;
      w.talk.begin('after');
    } else goResult(app, result);
  }

  function updateCamera(dt) {
    const w = world, p = w.player, level = w.level;
    const lookX = p.facing * 90;
    let tx = p.x + lookX - VW / 2;
    // 縦に長いステージでは、足もとの下も多めに見せる。下へ落ちている間と、しゃがんでいる間は、もっと下を見せる
    let ty = p.y - VH * (w.tall ? 0.64 - 0.16 * (w.lookDown = (w.lookDown || 0) + ((p.crouch || p.vy > 700 ? 1 : 0) - (w.lookDown || 0)) * Math.min(1, dt * 3)) : 0.76);
    if (w.boss && w.boss.awake && !w.boss.dead) tx = (p.x * 0.6 + w.boss.x * 0.4) - VW / 2;
    const maxX = Math.max(0, level.w * T - VW), maxY = level.h * T - VH;
    tx = Math.max(0, Math.min(maxX, tx)); ty = Math.max(Math.min(0, maxY), Math.min(maxY, ty));
    if (w.camSnap) { w.camSnap = false; w.camX = tx; w.camY = ty; return; } // ワープの直後
    w.camX += (tx - w.camX) * Math.min(1, dt * 6);
    w.camY += (ty - w.camY) * Math.min(1, dt * (w.tall ? 5 + Math.max(0, p.vy - 700) * 0.01 : 5));
  }

  // ---- 描画 ----
  function draw(g) {
    const w = world, p = w.player, level = w.level, fx = w.fx;
    const [sx, sy] = fx.shakeOffset();
    const camX = Math.round((w.camX + sx / Z) * Z) / Z, camY = Math.round((w.camY + sy / Z) * Z) / Z;
    // ステージの中の座標で描くための変換（拡大・強い一撃のときの寄り・カメラの位置）
    const applyCam = () => {
      g.scale(Z, Z);
      if (fx.punch > 0.002) { const z = 1 + fx.punch; const fxp = p.x - camX, fyp = p.y - 90 - camY; g.translate(fxp, fyp); g.scale(z, z); g.translate(-fxp, -fyp); }
      g.translate(-camX, -camY);
    };
    drawBackground(g, level.theme, w.camX * Z, w.camY, level.h * T - VH + H);
    // 空気の演出（雨・ほこりなど）は、舞台のもの。params.ambient があれば、そちら（'none'＝出さない。スペシャル「対戦！」は、花火の夜なので雨を止める）。
    w.live?.backdrop(g);
    drawAmbient(g, params.ambient || level.theme, w.time, w.camX * Z, w.camY, false);
    w.dopa?.drawFar(g);
    p.sp?.drawConcertBackdrop?.(g, W, H, camX, camY, Z);
    g.save();
    applyCam();
    // タイル
    const tx0 = Math.max(0, Math.floor(camX / T)), tx1 = Math.min(level.w - 1, Math.floor((camX + VW) / T));
    const ty0 = Math.max(0, Math.floor(camY / T)), ty1 = Math.min(level.h - 1, Math.floor((camY + VH) / T));
    for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) {
      const tch = level.tiles[ty][tx];
      if (tch === 'C') {
        // 崩れる床：ゆれている間は小刻みに動き、消えている間はうすく見せる（戻る場所が分かるように）
        const st = w.crumble.get(tx + ty * level.w);
        if (st && st.gone) { g.globalAlpha = st.back < 0.5 ? 0.34 : 0.14; drawTile(g, level, tx, ty, tx * T, ty * T); g.globalAlpha = 1; }
        else if (st) drawTile(g, level, tx, ty, tx * T + Math.sin(w.time * 70 + tx) * 2.2, ty * T + Math.cos(w.time * 55 + tx) * 1.6);
        else drawTile(g, level, tx, ty, tx * T, ty * T);
        continue;
      }
      if (w.gim && w.gim.drawTile(g, tch, tx, ty)) continue;
      if (tch === 'G' && w.gatesOpen) { g.globalAlpha = 0.2; drawTile(g, level, tx, ty, tx * T, ty * T); g.globalAlpha = 1; continue; }
      drawTile(g, level, tx, ty, tx * T, ty * T);
      // 壊せるブロックは、ときどき光って「たたける」と知らせる
      if (tch === 'B') {
        const k = Math.max(0, Math.sin(w.time * 3.2 - (tx + ty) * 0.7));
        if (k > 0.6) { g.fillStyle = `rgba(255,243,196,${(k - 0.6) * 0.55})`; g.fillRect(tx * T + 3, ty * T + 3, T - 6, T - 6); }
      }
    }
    // 坂（タイルの上に、面の帯を重ねる。1つ上の行から見る：帯が下へはみ出すため）
    if (w.terrain) for (let ty = Math.max(0, ty0 - 1); ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) drawSlopeAt(g, level, tx, ty, tx * T, ty * T);
    // しくみ
    w.gim?.drawBack(g, { x: camX, y: camY, w: VW, h: VH });
    for (const l of w.lifts) {
      if (l.part) { w.gim.drawMover(g, l); continue; }
      const gs = assets.sheet('gimmicks');
      if (gs && gs.bbox[2]) { const sc = (T * 3) / gs.bbox[2].w; drawFrame(g, 'gimmicks', 2, l.x, l.y + gs.bbox[2].h * sc, sc); }
      else { g.fillStyle = '#151217'; g.fillRect(l.x - l.w / 2, l.y, l.w, 22); g.fillStyle = '#d4a72c'; g.fillRect(l.x - l.w / 2, l.y, l.w, 5); }
    }
    for (const pr of w.props) drawProp(g, pr, w);
    if (fx.dim > 0.01) { g.fillStyle = `rgba(8,6,14,${fx.dim})`; g.fillRect(camX - 100, camY - 100, W + 200, H + 200); }
    // アイテム
    for (const it of w.items) {
      if (it.x < camX - ITEM_PAD || it.x > camX + VW + ITEM_PAD || it.y < camY - ITEM_PAD || it.y > camY + VH + ITEM_PAD) continue;
      const bob = it.placed ? Math.sin(it.t * 3) * 5 : 0;
      const blink = !it.placed && it.age > 11 && Math.floor(it.age * 10) % 2 === 0;
      if (blink) continue;
      const s = assets.sheet('items');
      if (s) {
        const bb = s.bbox[ITEM_FRAME[it.type]] || { h: s.ch };
        const size = it.type === 'coin' ? 34 : 52;
        const sc = size / bb.h;
        if (it.type === 'coin') { g.save(); g.translate(it.x, 0); g.scale(Math.abs(Math.cos(it.t * 5)) * 0.8 + 0.2, 1); g.translate(-it.x, 0); drawFrame(g, 'items', ITEM_FRAME[it.type], it.x, it.y + size / 2 + bob, sc); g.restore(); }
        else drawFrame(g, 'items', ITEM_FRAME[it.type], it.x, it.y + size / 2 + bob, sc);
      } else {
        g.fillStyle = { coin: '#ffd84a', ramen: '#ff9d5c', drink: '#6fb7ff', tea: '#c98a4a', tarako: '#ff8fb0', kiku: '#ffe24a' }[it.type] || '#fff';
        g.beginPath(); g.arc(it.x, it.y + bob, it.type === 'coin' ? 12 : 18, 0, Math.PI * 2); g.fill();
      }
    }
    for (const s of w.seals) drawSeal(g, s.x, s.y + Math.sin(s.t * 2.4) * 6, 24, s.t, s.got);
    if (w.tutorial) w.tutorial.drawWorld(g);
    if (p.drawBack) p.drawBack(g);
    drawPlayerUnder(g, w);
    w.dopa?.drawBack(g);
    for (const e of w.enemies) e.draw(g);
    if (!w.entry?.drawPlayer(g)) p.draw(g);
    drawPlayerOver(g, w);
    w.dopa?.drawMid(g);
    if (SHOW_BOXES || window.__boxes || debug.boxes) drawBoxes(g, w);
    // 弾
    for (const s of w.shots) {
      g.save(); g.translate(s.x, s.y);
      if (s.big) g.scale(1.3, 1.3); // 強化された弾は、大きい
      // 弾の見た目はキャラごと
      const skin = s.kind === 'tarako' ? p.char.fx.shot2 : p.char.fx.shot1;
      if (skin === 'note' || skin === 'chord') {
        const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
        g.globalCompositeOperation = 'lighter';
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
        grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${col}aa`); grad.addColorStop(1, `${col}00`);
        g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
        g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = `${col}66`; g.fillRect(-56, -3, 46, 6); g.restore();
        g.globalCompositeOperation = 'source-over';
        drawNote(g, 0, 0, skin === 'chord' ? 40 : 46, col, skin === 'chord' ? 1 : 0, Math.sin(s.rot) * 0.25);
      } else if (skin === 'gem' || skin === 'shard') {
        // 結晶の弾（魔法少女）。進む向きへ先をとがらせ、後ろへ光の尾を引く。
        const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
        g.rotate(Math.atan2(s.vy, s.vx));
        g.globalCompositeOperation = 'lighter';
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
        grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${col}99`); grad.addColorStop(1, `${col}00`);
        g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
        g.fillStyle = `${col}77`; g.beginPath(); g.moveTo(-8, -6); g.lineTo(-66, 0); g.lineTo(-8, 6); g.closePath(); g.fill();
        g.globalCompositeOperation = 'source-over';
        drawGem(g, 0, 0, skin === 'shard' ? 36 : 46, col, Math.PI / 2);
      } else if (skin === 'card') {
        // カードの弾（夜桜はなび）。回りながら飛び、後ろへ光の尾を引く。弾2は白い面。
        const col = s.kind === 'tarako' ? p.char.fx.shot2Color : p.char.fx.shot1Color;
        g.save(); g.rotate(Math.atan2(s.vy, s.vx));
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = `${col}66`; g.beginPath(); g.moveTo(-6, -8); g.lineTo(-62, 0); g.lineTo(-6, 8); g.closePath(); g.fill();
        g.restore();
        drawCard(g, 0, 0, s.kind === 'tarako' ? 34 : 40, s.kind === 'tarako' ? '#fffaf0' : (p.char.fx.cardColor || col), s.rot * 1.7 * Math.sign(s.vx || 1));
      } else if (skin === 'ball') {
        drawPaperBall(g, 0, 0, 44, s.rot); // 丸めた紙（大鹿ニク）
      } else if (skin === 'plan') {
        drawPlan(g, 0, 0, 44, Math.sin(s.rot * 0.7) * 0.3 + Math.atan2(s.vy, Math.abs(s.vx)) * Math.sign(s.vx || 1)); // 企画書（大鹿ニク）
      } else if (skin === 'missile') {
        // 人参のミサイル（バニラ）。手もとから出て、すっと持ち上がってから、まっすぐ飛ぶ（当たりは、はじめから s.y の高さ）
        const up = p.crouch || Math.abs(s.vy) > Math.abs(s.vx) * 0.5 ? 0 : 24 * Math.max(0, 1 - s.rot / 1.4), two = s.kind === 'tarako';
        drawMissile(g, 0, up, two ? 38 : 50, Math.atan2(s.vy, s.vx) - Math.sign(s.vx || 1) * up * 0.012, two ? p.char.fx.shot2Color : p.char.fx.shot1Color, s.rot / 10);
      } else if (skin === 'window') {
        // お知らせの小窓の弾（AIニケちゃん）。少し揺れながら、ゆっくり飛ぶ。弾2は、ばつ印の窓。
        const two = s.kind === 'tarako', col = two ? p.char.fx.shot2Color : p.char.fx.shot1Color;
        g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.globalCompositeOperation = 'lighter';
        g.fillStyle = `${col}55`; for (let i = 1; i < 4; i += 1) g.fillRect(-22 - i * 17, -11 + i * 2, 9, 22 - i * 4);
        g.restore();
        drawWindow(g, 0, 0, two ? 46 : 58, col, Math.sin(s.rot * 0.7) * 0.16, 1, two ? 1 : 0);
      } else if (s.kind === 'tarako') {
        g.rotate(Math.atan2(s.vy, s.vx));
        g.fillStyle = '#ff8fb0'; g.beginPath(); g.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffc2d4'; g.beginPath(); g.ellipse(4, -3, 9, 4, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,143,176,0.4)'; g.beginPath(); g.ellipse(-22, 0, 16, 7, 0, 0, Math.PI * 2); g.fill();
      } else {
        g.globalCompositeOperation = 'lighter';
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
        grad.addColorStop(0, '#fff'); grad.addColorStop(0.4, 'rgba(255,216,74,0.9)'); grad.addColorStop(1, 'rgba(255,216,74,0)');
        g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
        // 尾は進む向きの後ろへ引く
        g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = 'rgba(255,216,74,0.5)'; g.fillRect(-60, -4, 50, 8); g.restore();
        g.globalCompositeOperation = 'source-over';
        if (!drawGlow(g, '念', 0, 0, 34)) { g.fillStyle = '#5a3d00'; g.font = `800 22px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('念', 0, 1); }
      }
      g.restore();
    }
    for (const s of w.eshots) {
      // draw：弾ごとの描き方（カード・火の粉。rival-hanabi.js）
      if (s.draw) { s.draw(g, s); continue; }
      if (s.kind === 'note') {
        // 音符の弾（ライバル）。自機の音符と同じ描き方に、赤い輪を足してある（同じキャラどうしでも、相手の弾と分かるように）。
        g.save(); g.translate(s.x, s.y);
        g.globalCompositeOperation = 'lighter';
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 30);
        grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.45, `${s.col}aa`); grad.addColorStop(1, `${s.col}00`);
        g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
        g.save(); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = `${s.col}66`; g.fillRect(-56, -3, 46, 6); g.restore();
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = 'rgba(255,70,110,0.9)'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI * 2); g.stroke();
        drawNote(g, 0, 0, s.variant ? 40 : 46, s.col, s.variant || 0, Math.sin(s.t * 10) * 0.25);
        g.restore();
      } else if (s.kind === 'sonic') {
        // 声の波：進む向きへふくらむ弧を3枚重ねる
        g.save(); g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          const k = 1 - i * 0.24, x = -i * 30 + Math.sin(s.t * 30 + i) * 3;
          g.strokeStyle = i === 1 ? s.col2 : s.col; g.globalAlpha = 0.95 - i * 0.25; g.lineWidth = 12 - i * 3;
          g.beginPath(); g.ellipse(x - 30, -SONIC_H * 0.5 * k - 2, 34, SONIC_H * 0.5 * k, 0, -1.25, 1.25); g.stroke();
        }
        g.globalAlpha = 0.35; g.fillStyle = s.col;
        g.beginPath(); g.ellipse(-20, -3, 70, 7, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (s.kind === 'needle') {
        g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx));
        g.fillStyle = '#3a2f20'; g.beginPath(); g.moveTo(22, 0); g.lineTo(-16, -6); g.lineTo(-16, 6); g.fill();
        g.fillStyle = '#fbf6e6'; g.beginPath(); g.moveTo(18, 0); g.lineTo(-14, -3.6); g.lineTo(-14, 3.6); g.fill();
        g.restore();
      } else if (s.kind === 'bubble') {
        g.save(); g.translate(s.x, s.y);
        g.fillStyle = 'rgba(170,225,255,0.3)'; g.strokeStyle = 'rgba(240,252,255,0.92)'; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, s.r, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.88)'; g.beginPath(); g.ellipse(-s.r * 0.36, -s.r * 0.4, s.r * 0.27, s.r * 0.15, -0.6, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (s.kind === 'jet') {
        // 水でっぽう：横に長い水のすじ
        g.save(); g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1);
        g.fillStyle = 'rgba(150,215,255,0.5)'; g.beginPath(); g.ellipse(-30, 0, 50, s.r * 0.8, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(240,252,255,0.95)'; g.beginPath(); g.ellipse(0, 0, 22, s.r * 0.55, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (s.kind === 'orb') {
        // 提灯の光の玉
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.r * 2.4);
        gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.4, 'rgba(255,226,120,0.75)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r * 2.4, 0, Math.PI * 2); g.fill();
        g.restore();
      } else if (s.kind === 'ink') {
        const sh = assets.sheet('e-squid');
        if (sh && sh.n >= 7) { g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx) + Math.PI); drawFrame(g, 'e-squid', 6, 0, s.r, (s.r * 2.6) / sh.bbox[6].h); g.restore(); }
        else { g.fillStyle = '#1a1f4a'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#4a55b0'; g.beginPath(); g.arc(s.x - 5, s.y - 5, s.r * 0.35, 0, Math.PI * 2); g.fill(); }
      } else {
        g.save(); g.globalCompositeOperation = 'lighter'; g.translate(s.x, s.y); g.scale(Math.sign(s.vx) || 1, 1);
        g.fillStyle = 'rgba(190,140,255,0.85)'; g.beginPath(); g.moveTo(-40, 0); g.quadraticCurveTo(10, -30, 34, -76); g.quadraticCurveTo(30, -30, 44, 0); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(16, -20, 30, -52); g.quadraticCurveTo(26, -20, 34, 0); g.fill();
        g.restore();
      }
    }
    if (w.tutorial) w.tutorial.drawWorldFront(g);
    if (p.drawFront) p.drawFront(g);
    fx.drawWorld(g);
    g.restore();
    drawAmbient(g, params.ambient || level.theme, w.time, w.camX * Z, w.camY, true);
    drawDark(g, w);

    // 配信風のコメント欄：チュートリアルは、左上に札（ほめられた回数・奥義の知らせ）が出るので、下げて1行減らす
    // 自機・相手（ボス）・立て札の吹き出しがコメント欄に掛かる間は、コメント欄を薄くする（遊ぶのと、説明を読むじゃまをしない）
    const chatOpt = w.tut ? { top: 186, rows: 6 } : {};
    const bubbles = [];
    // ラスボスと戦っている間は、立て札を出さない（「再生している！」などの知らせと重なる。ほかのボスの場所の立て札は、戦いながら読む物なので出す）
    const inFight = w.boss && w.boss.def.lastBoss && w.boss.awake && !w.boss.dead;
    if (!inFight) for (const pr of w.props) if (pr.t === 'sign') { const b = signBubble(g, pr, w); if (b) bubbles.push(b); }
    // 自機・相手（foes）・立て札の吹き出しが、画面の上の四角 box に重なるか
    const covers = (box, foes) => {
      // 世界の座標の四角（左・上・幅・高さ）が、画面の上で box に重なるか
      const over = (x, y, bw, bh) => {
        const sx = (x - w.camX) * Z, sy = (y - w.camY) * Z;
        return sx < box.x + box.w && sx + bw * Z > box.x && sy < box.y + box.h && sy + bh * Z > box.y;
      };
      const body = (e) => {
        if (!e || e.dead) return false;
        // 体の箱（e.h）は絵より低い。頭がコメント欄に隠れないように、絵の背丈（自機は char.standH、相手は def.th）で見る
        const bw = Math.max(80, e.w || 0), bh = Math.max(e.h || 150, (e.char && e.char.standH) || (e.def && e.def.th) || 0);
        return over(e.x - bw / 2, e.y - bh, bw, bh);
      };
      return body(p) || foes.some(body) || bubbles.some((b) => over(b.bx, b.by, b.bw, b.bh));
    };
    const box = w.danmaku.chatBox(chatOpt);
    if (box) chatOpt.dim = covers(box, [w.boss]);
    if (!w.dopa?.flowDrawn) w.danmaku.draw(g, chatOpt); // ドパモードの弾幕は、舞台の奥に描いてある（dopa.js の drawBack）
    // 広域マップ（小さい版）：コメントより手前・立て札の吹き出しより奥。操作を受けない演出（touchHide と同じ見分け方）とメニューの間は出さない
    if (w.map) { const mb = w.map.box(); w.map.draw(g, { hide: w.paused || !!w.stallUI || !!touchHide(), dim: !!mb && covers(mb, w.enemies) }); }
    // 立て札の吹き出しは、弾幕コメントより手前に描く（説明がコメントで読めなくならないように）
    g.save(); applyCam();
    for (const b of bubbles) drawSignBubble(g, b);
    g.restore();
    drawPinchEdge(g, w);
    drawHud(g);
    w.dopa?.drawHud(g);
    fx.drawScreen(g, W, H);
    if (w.tutorial && !w.paused) w.tutorial.drawScreen(g);
    w.player.partner?.ride.draw(g);
    w.cutin.draw(g);
    w.live?.draw(g);
    w.entry?.draw(g);
    w.talk?.draw(g);
    if (w.over) drawOver(g, w);
    if (w.player.dead && !w.cleared) {
      // 最後の一機はスローになるので、暗転と同じ時計を使う。
      drawDefeatCutin(g, assets.img(w.player.char.key + 'cutin-defeat'), w.over?.t ?? w.deadT);
    }
    if (w.stallUI) drawStallUI(g, w);
    w.survival?.menu?.draw(g);
    if (w.paused && pauseMenu) {
      g.fillStyle = 'rgba(8,6,12,0.72)'; g.fillRect(0, 0, W, H);
      g.font = `800 60px ${DISP}`; g.textAlign = 'center'; tracking(g, 14); outlined(g, 'ひとやすみ', W / 2 + 7, 190, '#ffd84a', 8); tracking(g, 0);
      pauseMenu.draw(g);
      if (pauseMenu.scheme) drawSchemeNotes(g);
      else if (w.map) drawPauseMap(g, w);
      // タッチ操作では出さない（移動スティックと「決定」「戻る」のボタンの下に重なる）。操作は、「操作のおけいこ」（設定 → 操作の設定）で見られる
      if (!TOUCH_UI) drawControls(g, 170, 580);
    }
  }

  // 広域マップの大きい版：ポーズのメニュー（と、送りの ▲▼）の右。下は、PC では操作の一覧、タッチでは「決定」「戻る」の手前まで。上は、タッチでは全画面のボタンの下から
  function drawPauseMap(g, w) {
    const pl = pauseMenu.place(), x = Math.max(...[{ x: pl.mx, w: pl.mw }, ...pauseMenu.navs(pl).map((n) => n.hit)].map((r) => r.x + r.w)) + 26;
    const y = TOUCH_UI ? 246 : 214, bw = W - 24 - x;
    w.map.drawBig(g, { x, y, w: bw, h: Math.min(556, btnTop(app, x, x + bw)) - y });
  }

  // ---- 出張布教所（第一話。2026-12-23） ----
  // 金貨で技を授かる、を序盤で一度やってもらう。二段跳びはこの先ずっと要るので、持っていなければ必ずここで授かる。
  // 金貨が足りないときは、あるだけ納めればよい（詰まらないように）。名前・文・値段の扱いはすべて仮。
  function openStall(pr) {
    const w = world, p = w.player;
    const sk = SKILLS.find((s) => s.id === 'doubleJump');
    const pay = Math.min(save.data.coins, sk.price), short = pay < sk.price;
    p.vx = 0;
    const buy = () => {
      save.data.coins -= pay; save.learn(sk.id, 1); save.store();
      w.stallUI = null; syncMouse();
      app.audio.sfx('levelup'); w.fx.flash('#fff3c4', 0.35, 0.4); w.dopa?.event('learn');
      w.fx.ring(p.x, p.y - 90, { r1: 240, life: 0.5, width: 14 });
      w.fx.text(p.x, p.y - 250 * p.k, '二段跳びを 授かった！', { size: 34, color: '#ffd84a', life: 1.6 });
      say(p.char, 'buy');
    };
    const label = short ? (pay > 0 ? `あるだけ納めて 授かる（金貨${pay}枚）` : 'お気持ちだけで 授かる（金貨0枚）') : `二段跳びを 授かる（金貨${sk.price}枚）`;
    w.stallUI = { pr, t: 0, short, coins: save.data.coins, price: sk.price, menu: createMenu(app, [{ label, onPick: buy }], { x: W / 2 - 250, y: 500, w: 500 }) };
    app.audio.sfx('ui_ok');
    syncMouse();
  }
  function drawStallUI(g, w) {
    const ui = w.stallUI, k = Math.min(1, ui.t / 0.25);
    g.save();
    g.fillStyle = `rgba(8,6,12,${0.66 * k})`; g.fillRect(0, 0, W, H);
    g.globalAlpha = k;
    g.fillStyle = 'rgba(21,18,23,0.94)'; g.beginPath(); g.roundRect(W / 2 - 400, 132, 800, 452, 14); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
    g.textAlign = 'center';
    g.font = `800 46px ${DISP}`; tracking(g, 10); outlined(g, '出張布教所', W / 2 + 5, 204, '#ffd84a', 7); tracking(g, 0);
    g.font = `700 18px ${BODY}`; g.fillStyle = '#b9ac93'; g.fillText('（無人です。お代は箱へ）', W / 2, 238);
    g.font = `700 24px ${BODY}`; g.fillStyle = '#fff3c4';
    g.fillText('この先の壁は、ひと跳びでは越えられません。', W / 2, 296);
    g.fillText('「二段跳び」を授かっていきましょう。', W / 2, 334);
    g.font = `700 20px ${BODY}`; g.fillStyle = '#bfe9ff';
    g.fillText('空中で、もう一度ジャンプできるようになります。', W / 2, 380);
    g.fillStyle = ui.short ? '#ffb0a8' : '#ffd84a'; g.font = `800 22px ${BODY}`;
    g.fillText(ui.short ? `持っている金貨 ${ui.coins}枚（${ui.price}枚に足りませんが、今回はあるだけで結構です）` : `持っている金貨 ${ui.coins}枚　→　お代 ${ui.price}枚`, W / 2, 432);
    g.font = `700 16px ${BODY}`; g.fillStyle = '#b9ac93';
    g.fillText('ほかの技は、ホームの「布教所」で授かれます。', W / 2, 468);
    if (ui.t > 0.5) ui.menu.draw(g);
    g.restore();
  }

  // ---- 体力とゲージを、自機のまわりで知らせる（2026-12-23。左上の表示を見なくても分かるように） ----
  // 体力が残り少ないか（3割未満）。おけいこ（やられない）と、クリアの演出中は数えない。
  const isPinch = (w) => { const p = w.player; return !p.dead && !w.cleared && !w.tut && p.hp / p.maxHp < 0.3; };
  // 鼓動の強さ（0〜1）。ドッ、ドッ の2回。
  const beatPulse = (w) => { const a = w.beatAge; return Math.max(Math.exp(-a * 8), a >= 0.17 ? 0.7 * Math.exp(-(a - 0.17) * 8) : 0); };
  // 画面のふちの赤い脈
  function drawPinchEdge(g, w) {
    if (w.pinchK < 0.02) return;
    const a = w.pinchK * (0.2 + 0.34 * beatPulse(w));
    const gr = g.createRadialGradient(W / 2, H / 2, H * 0.36, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    gr.addColorStop(0, 'rgba(190,16,28,0)'); gr.addColorStop(0.7, `rgba(190,16,28,${a * 0.55})`); gr.addColorStop(1, `rgba(150,6,18,${a})`);
    g.save(); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  }
  // 自機の後ろ：ピンチの赤い光、ゲージ満タンの金の光
  function drawPlayerUnder(g, w) {
    const p = w.player;
    if (p.dead) return;
    const cx = p.x, cy = p.y - 96 * p.k, r = 150 * p.k;
    const glow = (rgb, a) => {
      const gr = g.createRadialGradient(cx, cy, 8, cx, cy, r);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    };
    g.save();
    if (p.gauge >= GAUGE_MAX) { g.globalCompositeOperation = 'lighter'; glow('255,216,74', 0.5 + Math.sin(w.time * 6) * 0.14); g.globalCompositeOperation = 'source-over'; }
    if (w.pinchK > 0.02) glow('255,40,48', w.pinchK * (0.16 + 0.34 * beatPulse(w)));
    g.restore();
  }
  // 自機の頭の上：たまったゲージの本数（ひし形）と、体力の棒（傷を受けた直後と、残り少ない間）
  function drawPlayerOver(g, w) {
    const p = w.player;
    if (p.dead || w.cleared) return;
    const top = p.y - p.char.standH - 14;
    g.save();
    const n = Math.floor(p.gauge / 100);
    if (n > 0) {
      const full = p.gauge >= GAUGE_MAX, bl = full && Math.floor(w.time * 5) % 2 === 0;
      for (let i = 0; i < n; i += 1) {
        const x = p.x + (i - (n - 1) / 2) * 17, r = full ? 7 : 6;
        g.beginPath(); g.moveTo(x, top - r); g.lineTo(x + r * 0.8, top); g.lineTo(x, top + r); g.lineTo(x - r * 0.8, top); g.closePath();
        g.fillStyle = full ? (bl ? '#fff3c4' : '#ffd84a') : '#6fb7ff'; g.fill();
        g.strokeStyle = '#151217'; g.lineWidth = 2; g.stroke();
      }
    }
    const pinch = isPinch(w);
    if (pinch || p.hurtT > 0) {
      const bw = 78, bx = p.x - bw / 2, by = top - 24, hk = Math.max(0, p.hp / p.maxHp);
      g.globalAlpha = pinch ? 1 : Math.min(1, p.hurtT / 0.4);
      g.fillStyle = 'rgba(21,18,23,0.88)'; g.fillRect(bx - 2, by - 2, bw + 4, 11);
      g.fillStyle = hk > 0.3 ? '#ffd84a' : (beatPulse(w) > 0.35 ? '#ffb0a8' : '#ff4a4a'); g.fillRect(bx, by, bw * hk, 7);
      if (pinch) { g.strokeStyle = `rgba(255,80,80,${0.5 + 0.5 * beatPulse(w)})`; g.lineWidth = 2; g.strokeRect(bx - 3, by - 3, bw + 6, 13); }
      g.globalAlpha = 1;
    }
    g.restore();
  }

  // ゲームオーバーの演出：画面が青黒く沈み、自機へ向かって丸く閉じていく。
  function drawOver(g, w) {
    const p = w.player, t = w.over.t;
    const ease = (k) => 1 - (1 - k) ** 3;
    g.save();
    g.fillStyle = `rgba(10,12,28,${0.5 * Math.min(1, t / 0.5)})`; g.fillRect(0, 0, W, H);
    // 丸の半径：画面いっぱい → 自機のまわり（少し止める） → 閉じる
    const hold = 120, full = Math.hypot(W, H);
    const r = t < 0.4 ? full : (t < 1.8 ? full + (hold - full) * ease((t - 0.4) / 1.4) : (t < 2.3 ? hold : hold * Math.max(0, 1 - ease((t - 2.3) / 0.45))));
    const cx = Math.max(0, Math.min(W, (p.x - w.camX) * Z)), cy = Math.max(0, Math.min(H, (p.y - p.h * 0.5 - w.camY) * Z));
    g.fillStyle = '#05060c';
    g.beginPath(); g.rect(0, 0, W, H); g.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2, true); g.fill('evenodd');
    g.restore();
  }

  function drawProp(g, pr, w) {
    const t = w.time;
    if (pr.t === 'goal') {
      const locked = w.boss && !w.boss.dead;
      g.save();
      g.translate(pr.x, pr.y);
      const glow = 0.5 + Math.sin(t * 3) * 0.2;
      if (!locked) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(0, -110, 10, 0, -110, 150); gr.addColorStop(0, `rgba(255,216,74,${glow})`); gr.addColorStop(1, 'rgba(255,216,74,0)'); g.fillStyle = gr; g.fillRect(-150, -260, 300, 300); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = '#151217'; g.fillRect(-46, -190, 14, 190); g.fillRect(32, -190, 14, 190); g.fillRect(-54, -204, 108, 18);
      g.fillStyle = locked ? '#756b5e' : '#d4a72c'; g.fillRect(-46, -190, 4, 190); g.fillRect(42, -190, 4, 190); g.fillRect(-54, -204, 108, 4);
      g.fillRect(-4, -250, 8, 50); g.fillRect(-16, -238, 32, 8);
      g.fillStyle = locked ? 'rgba(60,50,70,0.8)' : `rgba(255,243,196,${0.25 + glow * 0.4})`; g.fillRect(-32, -186, 64, 186);
      g.restore();
    } else if (pr.t === 'checkpoint') {
      const s = assets.sheet('items');
      if (s) drawFrame(g, 'items', 7, pr.x, pr.y, 70 / s.bbox[7].h, false, pr.on ? 1 : 0.6);
      else { g.fillStyle = pr.on ? '#ffd84a' : '#8a7a4a'; g.beginPath(); g.arc(pr.x, pr.y - 30, 22, Math.PI, 0); g.fill(); g.fillRect(pr.x - 26, pr.y - 30, 52, 8); }
      if (pr.on) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,216,74,${0.15 + Math.sin(t * 4) * 0.08})`; g.beginPath(); g.arc(pr.x, pr.y - 36, 60, 0, Math.PI * 2); g.fill(); g.restore(); }
    } else if (pr.t === 'chest') {
      const s = assets.sheet('items');
      if (pr.open) { g.globalAlpha = 0.35; }
      if (s) drawFrame(g, 'items', 6, pr.x, pr.y, 60 / s.bbox[6].h);
      else { g.fillStyle = '#d4a72c'; g.fillRect(pr.x - 28, pr.y - 44, 56, 44); g.fillStyle = '#151217'; g.fillRect(pr.x - 24, pr.y - 40, 48, 36); }
      g.globalAlpha = 1;
    } else if (pr.t === 'spring') {
      const s = assets.sheet('gimmicks');
      const f = pr.ext > 0 ? 1 : 0;
      if (s) drawFrame(g, 'gimmicks', f, pr.x, pr.y + 1, 60 / s.bbox[0].w);
      else { g.fillStyle = '#d4a72c'; g.fillRect(pr.x - 26, pr.y - (f ? 60 : 34), 52, 8); g.fillStyle = '#151217'; g.fillRect(pr.x - 24, pr.y - 10, 48, 10); }
    } else if (pr.t === 'switch') {
      const s = assets.sheet('gimmicks');
      const f = w.gateWant ? 4 : 3;
      if (s) drawFrame(g, 'gimmicks', f, pr.x, pr.y + 1, (SWITCH_H - 8) / s.bbox[3].h);
      else { g.fillStyle = '#151217'; g.fillRect(pr.x - 14, pr.y - 70, 28, 70); g.fillStyle = w.gateWant ? '#3d8bff' : '#ff3b3b'; g.beginPath(); g.arc(pr.x, pr.y - 84, 24, 0, Math.PI * 2); g.fill(); }
      // たたける間は、玉がゆっくり光る
      if (pr.cd <= 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = w.gateWant ? `rgba(111,183,255,${0.12 + Math.sin(t * 4) * 0.06})` : `rgba(255,107,107,${0.12 + Math.sin(t * 4) * 0.06})`; g.beginPath(); g.arc(pr.x, pr.y - SWITCH_H * 0.7, 44, 0, Math.PI * 2); g.fill(); g.restore(); }
    } else if (pr.t === 'inkpost') {
      // 墨の関所：ふじつぼ砲の絵を借りる（こちらは、たたけない・当たらない）。済んだら、口を閉じて色がうすくなる。
      const s = assets.sheet('e-turret');
      g.save();
      g.translate(pr.x, pr.y); g.scale(1 / pr.sq, pr.sq); g.translate(-pr.x, -pr.y);
      if (pr.done) g.globalAlpha = 0.4;
      if (s) drawFrame(g, 'e-turret', pr.done ? 0 : 2, pr.x, pr.y + 2, 90 / s.bbox[0].h, false);
      else { g.fillStyle = '#b0486a'; g.beginPath(); g.roundRect(pr.x - 52, pr.y - 82, 104, 82, 14); g.fill(); }
      g.restore();
      if (!pr.done) {
        // 残りの数（ひし形）と、やること
        g.save();
        g.font = `800 20px ${DISP}`; g.textAlign = 'center'; outlined(g, '墨を消すと 門が開く', pr.x - 150, pr.y - 236, '#fff3c4', 5);
        for (let i = 0; i < pr.need; i += 1) {
          const x = pr.x - 150 + (i - (pr.need - 1) / 2) * 34, y = pr.y - 204, r = 12;
          g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
          g.fillStyle = i < pr.count ? '#ffd84a' : 'rgba(21,18,23,0.8)'; g.fill(); g.strokeStyle = '#d4a72c'; g.lineWidth = 3; g.stroke();
        }
        g.restore();
      }
    } else if (pr.t === 'stall') {
      // 出張布教所：無人の屋台（柱・しま模様の屋根・のれん・お代の箱）
      const x = pr.x, y = pr.y, own = save.skill('doubleJump');
      g.save();
      g.fillStyle = '#3a2a22'; g.fillRect(x - 58, y - 150, 8, 150); g.fillRect(x + 50, y - 150, 8, 150);
      g.fillStyle = '#5a3f2c'; g.fillRect(x - 62, y - 62, 124, 14); g.fillStyle = '#4a3324'; g.fillRect(x - 56, y - 48, 112, 48);
      for (let i = 0; i < 6; i += 1) { g.fillStyle = i % 2 ? '#fff3c4' : '#7a3bd0'; g.beginPath(); g.moveTo(x - 72 + i * 24, y - 150); g.lineTo(x - 48 + i * 24, y - 150); g.lineTo(x - 52 + i * 24, y - 182); g.lineTo(x - 68 + i * 24, y - 182); g.closePath(); g.fill(); }
      g.fillStyle = '#151217'; g.fillRect(x - 74, y - 152, 148, 6);
      g.fillStyle = '#fff3c4'; g.fillRect(x - 46, y - 144, 92, 34); g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - 46, y - 144, 92, 34);
      g.font = `800 17px ${DISP}`; g.textAlign = 'center'; g.fillStyle = '#151217'; g.fillText('出張布教所', x, y - 121);
      // お代の箱と、二段跳びのしるし
      g.fillStyle = '#d4a72c'; g.fillRect(x - 20, y - 84, 40, 22); g.fillStyle = '#151217'; g.fillRect(x - 10, y - 80, 20, 4);
      if (!own) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,216,74,${0.14 + Math.sin(t * 4) * 0.07})`; g.beginPath(); g.arc(x, y - 90, 90, 0, Math.PI * 2); g.fill(); }
      g.restore();
      g.font = `700 16px ${BODY}`; g.textAlign = 'center'; outlined(g, own ? '二段跳び：授かり済み' : `二段跳び 金貨${STALL_PRICE}枚`, x, y - 196, own ? '#bfe9ff' : '#ffd84a', 4);
    } else if (pr.t === 'geyser') {
      // 噴く墨（口の上から GEYSER_H の高さ）
      if (pr.on && pr.k > 0) {
        const hh = GEYSER_H * pr.k, top = pr.y - 50 - hh;
        g.save();
        const wob = (yy) => Math.sin(t * 22 + yy * 0.05) * 3;
        g.fillStyle = '#12163a';
        g.beginPath(); g.moveTo(pr.x - 15, pr.y - 46);
        for (let yy = 0; yy <= hh; yy += 16) g.lineTo(pr.x - 21 + wob(yy), pr.y - 50 - yy);
        g.quadraticCurveTo(pr.x, top - 26, pr.x + 21 + wob(hh), top);
        for (let yy = hh; yy >= 0; yy -= 16) g.lineTo(pr.x + 21 + wob(yy + 40), pr.y - 50 - yy);
        g.lineTo(pr.x + 15, pr.y - 46); g.fill();
        g.fillStyle = '#3848b8';
        g.beginPath(); g.moveTo(pr.x - 5, pr.y - 46);
        for (let yy = 0; yy <= hh; yy += 16) g.lineTo(pr.x - 8 + wob(yy + 20), pr.y - 50 - yy);
        g.lineTo(pr.x + 2 + wob(hh), top + 4);
        for (let yy = hh; yy >= 0; yy -= 16) g.lineTo(pr.x + 1 + wob(yy + 70), pr.y - 50 - yy);
        g.fill();
        g.fillStyle = '#12163a';
        for (let i = 0; i < 4; i += 1) { const a = t * 9 + i * 1.7; g.beginPath(); g.arc(pr.x + Math.cos(a) * 30, top + 8 + Math.sin(a * 1.3) * 12, 6, 0, Math.PI * 2); g.fill(); }
        g.restore();
      }
      const s = assets.sheet('gimmicks');
      const jx = pr.warn ? Math.sin(t * 60) * 1.8 : 0;
      if (s) drawFrame(g, 'gimmicks', 7, pr.x + jx, pr.y + 2, 58 / s.bbox[7].h);
      else { g.fillStyle = '#151217'; g.beginPath(); g.arc(pr.x + jx, pr.y - 24, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2c3f9a'; g.beginPath(); g.ellipse(pr.x + jx, pr.y - 44, 20, 8, 0, 0, Math.PI * 2); g.fill(); }
    } else if (pr.t === 'sign') {
      g.fillStyle = '#6b4a2a'; g.fillRect(pr.x - 4, pr.y - 50, 8, 50);
      g.fillStyle = '#c9a36a'; g.fillRect(pr.x - 30, pr.y - 76, 60, 34);
      g.fillStyle = '#6b4a2a'; g.fillRect(pr.x - 22, pr.y - 66, 44, 4); g.fillRect(pr.x - 22, pr.y - 56, 30, 4);
    }
  }

  // 立て札の吹き出し（近づくと出る）。弾幕コメントの後に描くので、drawProp とは別にしてある。
  // 立て札の吹き出しの置き場所（世界の座標）。自機が近くにいないとき・文のない札は null
  function signBubble(g, pr, w) {
    const p = w.player;
    if (!(Math.abs(p.x - pr.x) < 130 && Math.abs(p.y - pr.y) < 160 && pr.text)) return null;
    g.font = `700 20px ${BODY}`;
    const lines = wrap(g, (mouseOpt.on && pr.textMouse) || pr.text, 420);
    const bw = Math.min(500, Math.max(...lines.map((l) => g.measureText(l).width)) + 36), bh = lines.length * 28 + 24;
    let bx = Math.max(w.camX + 10, Math.min(w.camX + VW - bw - 10, pr.x - bw / 2)), by = pr.y - 262 - bh;
    // 縦に長いステージでは、吹き出しが画面の上まで行くことがある。画面からはみ出さず、左上の体力・色の表示とも重ならない所へ寄せる
    if (w.tall) { by = Math.max(by, w.camY + 8); bx = Math.max(bx, w.camX + (by < w.camY + 118 / ZOOM ? 440 : 104) / ZOOM); }
    return { lines, bx, by, bw, bh };
  }

  function drawSignBubble(g, b) {
    g.font = `700 20px ${BODY}`;
    g.fillStyle = 'rgba(21,18,23,0.92)'; g.beginPath(); g.roundRect(b.bx, b.by, b.bw, b.bh, 8); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff3c4'; g.textAlign = 'left'; g.textBaseline = 'top';
    b.lines.forEach((l, i) => g.fillText(l, b.bx + 18, b.by + 12 + i * 28));
    g.textBaseline = 'alphabetic';
  }

  const NO_LINE_HEAD = '。、．，）」』！？…';
  function wrap(g, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      // 行の頭に句読点や閉じかっこが来ないようにする（はみ出す1〜2字は、前の行に付ける）
      for (const ch of para) { if (g.measureText(line + ch).width > maxW && line && !NO_LINE_HEAD.includes(ch)) { out.push(line); line = ch; } else line += ch; }
      out.push(line);
    }
    return out.slice(0, 6);
  }

  function drawHud(g) {
    const w = world, p = w.player;
    g.save();
    // 顔
    const look = w.entry?.look || p.char; // 変身の前は、通常の姿の顔
    const faces = assets.img(`${look.key}hud-face`);
    const face = faces ? null : assets.img(`${look.key}cutin-special`);
    g.fillStyle = '#151217'; g.beginPath(); g.arc(62, 62, 46, 0, Math.PI * 2); g.fill();
    if (faces) {
      // 顔アイコン（4つの表情：ふだん／攻めている／痛い／あぶない）
      const cs = faces.width / 2;
      const fi = (p.dead || p.hp / p.maxHp < 0.3) ? 3 : p.state === 'hurt' ? 2 : (p.state === 'attack' || p.state === 'special' || w.combo >= 5) ? 1 : 0;
      g.save(); g.beginPath(); g.arc(62, 62, 42, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#3a2f4a'; g.fillRect(20, 20, 84, 84);
      g.drawImage(faces, (fi % 2) * cs + cs * 0.17, Math.floor(fi / 2) * cs + cs * 0.1, cs * 0.66, cs * 0.66, 20, 20, 84, 84);
      g.restore();
    }
    if (face) {
      g.save(); g.beginPath(); g.arc(62, 62, 42, 0, Math.PI * 2); g.clip();
      const s = 84 / (face.height * 0.62);
      g.drawImage(face, face.width * 0.5 - (42 / s), face.height * 0.2, 84 / s, 84 / s, 20, 20, 84, 84);
      g.restore();
    }
    g.strokeStyle = '#d4a72c'; g.lineWidth = 4; g.beginPath(); g.arc(62, 62, 44, 0, Math.PI * 2); g.stroke();
    // 体力
    // チュートリアルでは、右に手引きの札を出すので、棒の長さを決めておく
    const hw = w.tut ? 300 : 300 + Math.min(200, (p.maxHp - 100) * 1.2);
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(112, 30, hw + 8, 30);
    g.fillStyle = '#3a1418'; g.fillRect(116, 34, hw, 22);
    const hk = Math.max(0, p.hp / p.maxHp);
    const hg = g.createLinearGradient(0, 34, 0, 56); hg.addColorStop(0, hk > 0.3 ? '#ffe9a0' : '#ff8a8a'); hg.addColorStop(1, hk > 0.3 ? '#d4a72c' : '#c0282d');
    g.fillStyle = hg; g.fillRect(116, 34, hw * hk, 22);
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(112, 30, hw + 8, 30);
    // 残り少ない間は、枠が鼓動に合わせて赤く光る
    if (w.pinchK > 0.02) { g.strokeStyle = `rgba(255,70,70,${w.pinchK * (0.35 + 0.65 * beatPulse(w))})`; g.lineWidth = 4; g.strokeRect(110, 28, hw + 12, 34); }
    g.font = `900 15px ${NUM}`; g.textAlign = 'right'; outlined(g, `${Math.ceil(p.hp)} / ${p.maxHp}`, 112 + hw, 51, '#fff', 3);
    // ゲージ（3本）
    for (let i = 0; i < 3; i += 1) {
      const x = 116 + i * 84, k = Math.max(0, Math.min(1, (p.gauge - i * 100) / 100));
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(x - 2, 64, 80, 16);
      g.fillStyle = k >= 1 ? (Math.floor(w.time * 6) % 2 ? '#bfe9ff' : '#6fb7ff') : '#3d6fa8'; g.fillRect(x, 66, 76 * k, 12);
      g.strokeStyle = k >= 1 ? '#fff' : '#5a6a80'; g.lineWidth = 1.5; g.strokeRect(x - 2, 64, 80, 16);
    }
    // （チュートリアルでは、右に手引きの札があるので、ゲージの下に出す）
    if (p.gauge >= GAUGE_MAX) { g.font = `400 20px ${POP}`; g.textAlign = 'left'; outlined(g, '奥義 発動可', w.tut ? 128 : 374, w.tut ? 124 : 80, Math.floor(w.time * 4) % 2 ? '#ffd84a' : '#fff', 4); }
    // レベル
    g.fillStyle = '#151217'; g.beginPath(); g.arc(98, 98, 17, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffd84a'; g.font = `900 ${save.data.lv >= 10 ? 14 : 17}px ${NUM}`; g.textAlign = 'center'; g.fillText(save.data.lv, 98, 104);
    g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(118, 86, 200, 7);
    g.fillStyle = '#9dffb0'; g.fillRect(118, 86, 200 * Math.min(1, save.data.exp / save.expNext()), 7);
    // しばらく続く効果（必殺技のあとに付く。specials.js）の名前と残り時間。残りが少なくなると点滅する。
    if (p.sp) {
      const bl = p.sp.list();
      const by = w.tut ? 134 : 118;
      bl.forEach((b, i) => {
        const bx = 116 + i * 172, bw = 164, k = Math.max(0, Math.min(1, b.t / b.max));
        if (!b.count && b.t < 3 && Math.floor(b.t * 6) % 2) g.globalAlpha = 0.55;
        g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(bx, by, bw, 24);
        g.fillStyle = b.color; g.globalAlpha *= 0.42; g.fillRect(bx + 2, by + 2, (bw - 4) * k, 20); g.globalAlpha /= 0.42;
        g.strokeStyle = b.color; g.lineWidth = 1.5; g.strokeRect(bx, by, bw, 24);
        g.textAlign = 'left'; g.font = `800 13px ${BODY}`; outlined(g, b.name, bx + 7, by + 17, '#fff', 3);
        g.textAlign = 'right'; g.font = `900 14px ${NUM}`; outlined(g, b.count || String(Math.ceil(b.t)), bx + bw - 6, by + 18, '#fff', 3);
        g.globalAlpha = 1;
      });
    }
    // 残機（やられても、中間地点からやり直せる回数）。小さな顔を並べる。減った直後は、減ったぶんを点滅させる。
    if (Number.isFinite(w.lives)) {
      const n = w.lives, lost = w.lifeFlash > 0 ? 1 : 0;
      const x0 = 336, y0 = 100;
      g.textAlign = 'left'; g.font = `800 15px ${DISP}`; outlined(g, '残機', x0, y0 + 5, n > 0 ? '#fff3c4' : '#ff9c8a', 4);
      const face = (x, alpha) => {
        g.save(); g.globalAlpha = alpha;
        g.fillStyle = '#151217'; g.beginPath(); g.arc(x, y0, 12, 0, Math.PI * 2); g.fill();
        if (faces) { const cs = faces.width / 2; g.save(); g.beginPath(); g.arc(x, y0, 10, 0, Math.PI * 2); g.clip(); g.fillStyle = '#3a2f4a'; g.fillRect(x - 10, y0 - 10, 20, 20); g.drawImage(faces, cs * 0.17, cs * 0.1, cs * 0.66, cs * 0.66, x - 10, y0 - 10, 20, 20); g.restore(); }
        else { g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(x, y0, 6, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.beginPath(); g.arc(x, y0, 11, 0, Math.PI * 2); g.stroke();
        g.restore();
      };
      if (n > 5) { face(x0 + 52, 1); g.font = `900 18px ${NUM}`; outlined(g, `×${n}`, x0 + 68, y0 + 7, '#fff', 4); }
      else {
        for (let i = 0; i < n; i += 1) face(x0 + 52 + i * 28, 1);
        if (lost && Math.floor(w.lifeFlash * 10) % 2) face(x0 + 52 + n * 28, 0.6);
        if (n <= 0 && !lost) { g.font = `900 16px ${NUM}`; outlined(g, '×0', x0 + 44, y0 + 6, '#ff9c8a', 4); }
      }
    }
    w.gim?.drawHud(g, outlined); // からくり：色の入・切と、持っている鍵（顔の下）
    // 右上：金貨、たらこ、時間
    // 数字は碑文の書体、品目は絵で示す
    const its = assets.sheet('items');
    const stat = (y, frame, label, color, px) => {
      g.textAlign = 'right'; g.font = `900 ${px}px ${NUM}`; outlined(g, label, W - 24, y, color, 5);
      const tw = g.measureText(label).width;
      if (its && frame != null) drawFrame(g, 'items', frame, W - 24 - tw - px * 0.7, y + 4, (px * 1.05) / its.bbox[frame].h);
    };
    // （チュートリアルでは出さない。そこに手引きの札が出る）
    if (!w.tut) stat(48, ITEM_FRAME.coin, String(save.data.coins), '#ffd84a', 30);
    if (!w.tut && p.ammo > 0) stat(82, ITEM_FRAME.tarako, `×${p.ammo}`, '#ff8fb0', 24);
    const tt = Math.floor(w.time); if (!w.tut) stat(p.ammo > 0 ? 110 : 78, null, `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`, '#fff3c4', 19);
    // 金の印（この話で持っている数）
    w.seals.forEach((s, i) => drawSealPip(g, W - 34 - (w.seals.length - 1 - i) * 26, (p.ammo > 0 ? 110 : 78) + 22, 9, s.got));
    // レベルが上がった知らせ
    if (w.lvToast > 0) {
      const k = Math.min(1, w.lvToast / 0.3), pop = 1 + Math.max(0, w.lvToast - 2.0) * 3;
      g.globalAlpha = k; g.textAlign = 'left'; g.font = `400 ${Math.round(34 * pop)}px ${POP}`;
      outlined(g, `レベル ${save.data.lv}！`, 128, 138, '#ffd84a', 7);
      g.globalAlpha = 1;
    }
    // コンボ
    if (w.combo >= 2 && !w.dopa?.combo(g)) {
      const k = Math.min(1, w.comboT / 0.4);
      g.globalAlpha = k; g.textAlign = 'right';
      const pop = 1 + Math.max(0, w.comboT - 2.25) * 2.5;
      g.font = `400 ${Math.round(88 * pop)}px ${HIT}`; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#151217'; g.strokeText(String(w.combo), W - 120, 190);
      const cg = g.createLinearGradient(0, 130, 0, 190); cg.addColorStop(0, '#fff3c4'); cg.addColorStop(1, '#d4a72c');
      g.fillStyle = cg; g.fillText(String(w.combo), W - 120, 190);
      g.font = `400 30px ${POP}`; g.lineWidth = 6; g.strokeText('連撃', W - 44, 188); g.fillStyle = '#fff3c4'; g.fillText('連撃', W - 44, 188);
      g.fillStyle = 'rgba(21,18,23,0.7)'; g.fillRect(W - 220, 200, 196, 6); g.fillStyle = '#ffd84a'; g.fillRect(W - 220, 200, 196 * Math.min(1, w.comboT / 2.4), 6);
      g.globalAlpha = 1;
    }
    // ボスの体力
    if (w.boss && w.boss.awake && !w.boss.dead) {
      const bw = 760, x = (W - bw) / 2, y = H - 58;
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(x - 4, y - 4, bw + 8, 26);
      // ライバル：覚醒すると色が変わる。覚醒の境（半分）と、奥義の境（4分の1）に目印。
      const rv = w.boss.rv;
      const ratio = w.boss.hp / w.boss.maxHp;
      // rv.bar・rv.tag・rv.marksAt：その相手だけの色・段階の字・目印（段階が3つある うーぱ。boss-upa.js）
      g.fillStyle = (rv && rv.bar) || (rv && rv.phase === 2 ? '#ff9fd6' : (w.boss.def.color || '#7a3bd0')); g.fillRect(x, y, bw * (w.live ? w.live.ratio(ratio) : Math.max(0, ratio)), 18);
      if (rv && !w.live) { g.fillStyle = 'rgba(21,18,23,0.8)'; for (const m of rv.marksAt || [0.5, 0.25]) g.fillRect(x + bw * m - 1.5, y - 2, 3, 22); }
      g.strokeStyle = '#d4a72c'; g.lineWidth = 2; g.strokeRect(x - 4, y - 4, bw + 8, 26);
      g.font = `800 24px ${DISP}`; g.textAlign = 'left'; tracking(g, 4); outlined(g, w.boss.def.title || '大ぬるぬる', x, y - 12, '#fff3c4', 5); tracking(g, 0);
      // 段階の字（rv.tag）は、名前のすぐ右に出す（棒の右端は、スマホ横持ちで「攻」のボタンに掛かる）
      if (!w.live && rv && rv.tag) { tracking(g, 4); const nw = g.measureText(w.boss.def.title).width; tracking(g, 0); outlined(g, rv.tag, x + nw + 24, y - 12, '#ff9fd6', 5); }
      else if (w.live || (rv && rv.phase >= 2)) { g.textAlign = 'right'; outlined(g, w.live ? ['','01  FRAME011','02  薄明Refrain','03  ワガママナアンコール'][w.live.phase] : '覚醒', x + bw, y - 12, '#ff9fd6', 5); g.textAlign = 'left'; }
      // ぬるぬるの膜を張っている間：体力の棒をうす緑で囲み、割り方を書く
      if (w.boss.veil > 0) {
        g.strokeStyle = `rgba(159,240,216,${0.7 + Math.sin(w.time * 8) * 0.3})`; g.lineWidth = 4; g.strokeRect(x - 8, y - 8, bw + 16, 34);
        g.font = `800 20px ${DISP}`; g.textAlign = 'right'; outlined(g, `膜 のこり${w.boss.veil}　弾は効かない　打撃で割る`, x + bw, y - 12, '#9ff0d8', 5); g.textAlign = 'left';
      }
    }
    if (w.bossBanner > 0) {
      const k = Math.min(1, w.bossBanner / 0.3, (2.6 - w.bossBanner) / 0.3);
      g.globalAlpha = Math.max(0, k);
      if (w.bossRival) {
        // ゲストとの対決：水色の帯に「登場」。第一章のラスボスは、紫の帯
        const edge = w.bossLast ? '#2a0f36' : '#0a2a36';
        g.fillStyle = w.bossLast ? 'rgba(74,28,96,0.86)' : 'rgba(14,74,96,0.82)'; g.fillRect(0, 250, W, 110);
        g.fillStyle = 'rgba(255,159,214,0.9)'; g.fillRect(0, 250, W, 4); g.fillRect(0, 356, W, 4);
        g.textAlign = 'center';
        g.font = `800 24px ${DISP}`; tracking(g, 10); outlined(g, w.bossLast ? '第一章　最後の相手' : 'スペシャルステージ', W / 2, 288, '#ffd6ee', 5, edge); tracking(g, 0);
        g.font = `800 56px ${DISP}`; tracking(g, 4); outlined(g, `${w.bossName} 登場`, W / 2, 342, '#fff', 8, edge); tracking(g, 0);
      } else if (wordSize('警告', 100)) {
        g.fillStyle = 'rgba(122,20,30,0.75)'; g.fillRect(0, 250, W, 110);
        const sh = Math.sin(w.time * 40) * 3;
        drawWord(g, '警告', W / 2 - 400 + sh, 356, 100);
        g.font = `800 60px ${DISP}`; g.textAlign = 'left'; tracking(g, 4); outlined(g, `${w.bossName || '大ぬるぬる'} 出現`, W / 2 - 170, 330, '#fff', 8, '#3a0a10'); tracking(g, 0);
      } else { g.fillStyle = 'rgba(122,20,30,0.75)'; g.fillRect(0, 250, W, 110); g.fillStyle = '#fff'; g.font = `800 72px ${DISP}`; g.textAlign = 'center'; g.fillText(`警告　${w.bossName || '大ぬるぬる'} 出現`, W / 2, 330); }
      g.globalAlpha = 1;
    }
    if (w.survival) drawSurvivalHud(g, w); // 生き残り戦：いまの波、のこりの敵、ゴールまでの波
    // ステージ名
    if (w.introT > 0 && w.bossBanner <= 0 && !w.paused) {
      const k = Math.min(1, w.introT / 0.4, (2.4 - w.introT) / 0.3);
      g.globalAlpha = Math.max(0, k);
      g.fillStyle = 'rgba(21,18,23,0.8)'; g.fillRect(0, 270, W, 120);
      g.fillStyle = '#d4a72c'; g.fillRect(0, 270, W, 3); g.fillRect(0, 387, W, 3);
      g.textAlign = 'center'; g.font = `800 58px ${DISP}`; tracking(g, 8); g.fillStyle = '#fff3c4'; g.fillText(w.level.name, W / 2 + 4, 338);
      g.font = `800 20px ${DISP}`; tracking(g, 12); g.fillStyle = '#d4a72c';
      const tn = THEMES[w.level.theme].name, tnw = g.measureText(tn).width;
      g.fillText(tn, W / 2 + 6, 374); tracking(g, 0);
      g.fillRect(W / 2 - tnw / 2 - 120, 366, 96, 2); g.fillRect(W / 2 + tnw / 2 + 24, 366, 96, 2);
      if (w.byline) { g.font = `700 20px ${BODY}`; outlined(g, w.byline, W / 2, 418, '#fff3c4', 5); }
      g.globalAlpha = 1;
    }
    // 話のはじめのひとこと（題の帯が消えたあと、下のまん中に。スマホでは、スティックとボタンの間）
    if (w.turn && w.turnT > TURN_AT && w.turnT < TURN_AT + TURN_LEN && w.bossBanner <= 0 && !w.paused && !w.over) {
      const k = Math.max(0, Math.min(1, (w.turnT - TURN_AT) / 0.35, (TURN_AT + TURN_LEN - w.turnT) / 0.4));
      g.save(); g.globalAlpha = k;
      g.font = `700 23px ${BODY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const tw = g.measureText(w.turn).width + 56, ty = H - 40 + (1 - k) * 8;
      g.fillStyle = 'rgba(21,18,23,0.82)'; g.fillRect(W / 2 - tw / 2, ty - 31, tw, 46);
      g.fillStyle = '#d4a72c'; g.fillRect(W / 2 - tw / 2, ty - 31, tw, 2); g.fillRect(W / 2 - tw / 2, ty + 13, tw, 2);
      g.fillStyle = '#fff3c4'; g.fillText(w.turn, W / 2, ty);
      g.restore();
    }
    if (w.msg && w.msg.t > 0) {
      g.fillStyle = 'rgba(21,18,23,0.85)'; g.fillRect(W / 2 - 200, 130, 400, 44);
      g.fillStyle = '#fff3c4'; g.font = `700 22px ${BODY}`; g.textAlign = 'center'; g.fillText(w.msg.text, W / 2, 160);
    }
    g.restore();
  }

  // マウス操作を、遊んでいる間だけ効かせる（ポーズ中のクリックで攻撃が出ないように）。カーソルは十字にする。
  function syncMouse() {
    const on = mouseOpt.on && !!world && !world.paused && !world.stallUI && !world.survival?.menu;
    app.input.setMouse(on);
    if (app.canvas) app.canvas.style.cursor = on && mouseOpt.aim ? 'crosshair' : '';
  }
  function setPaused(v) {
    world.paused = v;
    world.live?.pause(v); world.talk?.pause(v);
    world.entry?.pause(v);
    syncMouse();
    // チュートリアル：ポーズの間は、手引きの札を隠す。開いて閉じたら、「ひとやすみ」の段が済む。
    const tut = world.tutorial;
    if (tut) { tut.setPaused(v); if (!v) world.pausedOnce = true; }
    if (v) { buildPause(); app.audio.sfx('ui_ok'); } else pauseMenu = null;
  }
  // ポーズのメニュー。音量（全体・BGM・効果音・ボイス）は、中で分ける（src/ui.js の volumeItems）。
  function buildPause(at) {
    const tut = world.tutorial;
    const ctl = controlItems(); // 操作の形（設定と同じ行）。PC は1行なので、じかに出す。タッチは2行あるので、中で分ける
    const items = [
      { label: 'つづける', onPick: () => setPaused(false) },
      // 掛け合いの間：まるごと飛ばす（画面の右下の「とばす」と同じ。キーボード・パッドは、ここから）
      ...(world.live?.talking || world.talk?.talking ? [{ label: '掛け合いを とばす', onPick: () => { setPaused(false); world.live?.skipTalk(); world.talk?.skipTalk(); } }] : []),
      ...(ctl.length > 1 ? [{ label: '操作の設定', sub: touchOpt.btnsName, onPick: () => buildControls() }] : ctl),
      { label: danmakuOpt.label, onPick: (it) => { danmakuOpt.next(); it.label = danmakuOpt.label; } },
      ...(world.map ? [minimapItem()] : []), // 広域マップの出るステージだけ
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
      { label: '最初からやり直す', onPick: again },
      // チュートリアル：はじめての回は「スキップ」（済みの目印を立てて先へ）、もう一度遊んでいる回は「やめる」
      tut ? { label: params.first ? 'スキップして はじめる' : 'やめる', onPick: () => leaveTutorial(params.first ? 'skip' : 'quit') }
        : world.survival?.extra ? { label: '延長戦を 終える', sub: '結果へ', onPick: () => finishSurvival() } // ゴールはしているので、結果とガチャを見せて終わる
          : { label: params.from === 'editor' ? 'エディタへ戻る' : 'やめる', onPick: () => exitToCaller() },
    ];
    // タッチで9行以上になると（ドパ・デバッグ・マップなどの行が重なったとき）、指で押すには細いので、7行ずつ送る
    const long = TOUCH_UI && items.length > 8, fit = long ? { lineH: 50, maxRows: 7, nav: 'side' } : (items.length > 6 ? { lineH: Math.floor(350 / items.length) } : {});
    pauseMenu = createMenu(app, items, { x: W / 2 - 200, y: items.length > 4 ? 214 : 240, w: 400, ...fit, onCancel: () => setPaused(false) });
    if (at) pauseMenu.index = Math.max(0, items.findIndex((i) => i.label === at));
    pauseMenu.scroll = Math.max(0, pauseMenu.index - pauseMenu.maxRows + 1);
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
      app, world, close: () => buildPause('デバッグ'), resume: () => setPaused(false), clear,
      show: (rows, onCancel, at) => { pauseMenu = createMenu(app, rows, { x: W / 2 - DEBUG_MENU.w / 2, y: 226, ...DEBUG_MENU, maxRows: 7, onCancel }); pauseMenu.index = at; },
      showing: (rows) => app.sceneName === 'play' && world.paused && !!pauseMenu && pauseMenu.items === rows,
    });
  }
  // 演出の切り替えを、いま遊んでいる画面へ反映する
  function syncDopa() { world.dopa?.destroy(); world.dopa = dopaOpt.on ? createDopa(world, app) : null; }
  function exitToCaller() {
    save.store();
    if (params.onExit) params.onExit(); else app.go('home');
  }
  // チュートリアルを出る。how：'clear'（最後までやった）／'skip'（とばした）／'quit'（もう一度遊んでいて、やめた）
  // 済みの目印は、次の画面へ進む前に立てる（立てずに進むと、またここへ回される）。
  // 'quit' は、済ませた人がもう一度遊んでいるときだけ通る道で、目印は変えない。万一まだ立っていなければ、とばした扱いで立てる（出られなくならないように）。
  function leaveTutorial(how) {
    if (how === 'clear' || how === 'skip') tutorialFlag.mark(how);
    else if (!tutorialFlag.done) tutorialFlag.mark('skip');
    exitToCaller();
  }

  // タッチのスティックとボタンを、いま消すか（消し方は src/input.js の setTouchHide）。ポーズと出張布教所のメニューの間は消さない。広域マップも、これで隠れる。
  function touchHide() {
    const w = world;
    if (!w || w.paused || w.stallUI || w.survival?.menu) return '';
    if (w.entry?.busy) return 'cine';         // 登場のムービー（変身）
    if (w.live?.busy || w.talk?.busy) return 'cine'; // 対バン・ラスボスの掛け合いとMV：字幕に重なる。送る・とばすのは画面のタップ。ポーズは残す
    if (w.over || w.cleared) return 'all';    // ゲームオーバーとクリアの演出：操作もポーズも受けない
    if (w.cutin.active && w.cutin.opt && w.cutin.opt.kind === 'full' && !w.cutin.video) return 'veil'; // 超必殺などの全画面の絵（動画は、飛ばすボタンを見せておく）
    if (w.player.dead) return 'veil';         // やられたときの絵
    return '';
  }

  return {
    enter(p) {
      params = p;
      world = build(p);
      warmVoice(world.player.char);
      if (p.stageId === 'special1') world.live = createEriseLive(app.audio, key => assets.img(key), world.player.char);
      if (p.stageId === 's19') world.talk = createUpaTalk(app.audio, key => assets.img(key), world.player.char);
      if (world.turnSay) app.audio.warmVoices([world.turnSay]);
      pauseMenu = null;
      const th = THEMES[world.level.theme];
      app.audio.bgm(p.bgm || th.bgm);
      syncMouse();
    },
    exit() { debug.end(); world?.live?.destroy(); world?.talk?.destroy(); world?.entry?.destroy(); save.store(); if (world && world.tutorial) world.tutorial.destroy(); world = null; pauseMenu = null; syncMouse(); app.input.setUltReady(false); },
    update(dt) {
      const input = app.input;
      if (!world) return;
      if (world.tutorial) {
        const tut = world.tutorial;
        // 札の「スキップ」「修了式へ」など：ここで画面を出る
        if (tut.leave) { const how = tut.leave; tut.leave = null; leaveTutorial(how); return; }
        // Enter（かパッドのポーズのボタン）は、「これで はじめる」「修了式へ」が出ている間、その決定に使う（ポーズより先）
        if (input.confirm && tut.confirm()) return;
      }
      if (world.paused) { if (pauseMenu) pauseMenu.update(input); return; }
      // 出張布教所の画面：開いている間、ゲームは止まる（時間も進まない）
      if (world.stallUI) { world.stallUI.t += dt; if (world.stallUI.t > 0.5) world.stallUI.menu.update(input); return; }
      // 生き残り戦のゴールのあとのメニュー：選ぶまで、ゲームは止まる
      if (world.survival?.menu) { world.survival.menu.update(dt, input); return; }
      // ゲームオーバーの演出中：ゆっくり進める。ポーズは受けない。終わったら、ゲームオーバーの画面へ。
      if (world.over) {
        world.over.t += dt;
        if (world.over.t > OVER_DUR) { gameOver(); return; }
        step(dt * 0.4, input);
        return;
      }
      if (input.pressed('pause') && (world.live?.busy || world.talk?.busy || (!world.cleared && !world.cutin.active))) { setPaused(true); return; }
      if (world.entry?.update(dt)) return; // 変身が終わるまで、時間も敵も進めない
      if (world.live) {
        const hold = world.live.update(dt, readPress(app));
        if (hold || world.live.busy) return; // busy：画面が隠れて掛け合いが止まっている間も、先へ進めない
        if (world.afterLiveResult) { goResult(app, world.afterLiveResult); return; }
      }
      if (world.talk) {
        if (world.talk.update(dt, readPress(app))) return;
        if (world.afterLiveResult) { goResult(app, world.afterLiveResult); return; }
      }
      step(dt, input);
    },
    touchHide,
    draw(g) { if (world) draw(g); },
    get world() { return world; },
  };
}

// 操作説明（PC のポーズ画面で使う。タッチ操作では呼ばない）。キーは「キーの形」で見せる。(x, y) は1行目の左端・行の中央。
// タッチ端末では、キーの代わりに画面のボタンの字（丸い形）で見せる。
const TOUCH_UI = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
// 案内に出すキーの名前（K・pair・MOUSE_DEF・MK）は、src/ctltext.js（チュートリアルの手引きと共通）。
const SIGN_ACT = { Shift: 'dash', Z: 'jump', X: 'attack', C: 'shot', V: 'special', B: 'ultimate' };
// 物語ステージの立て札に書いたキー名を、画面のボタンの字に読み替える（自作ステージの文は変えない）。
// ボタンを減らした配置（4つ・3つ）では、弾・奥義の出し方が違う。3つでは、ダッシュの出し方も違う。
function touchSignText(s) {
  const c = touchOpt.compact, f = touchOpt.few, pad = touchOpt.move === 'dpad' ? '十字キー' : 'スティック';
  const T = { Shift: c ? '同じ向きへ2回' : '「避」', Z: '「跳」', X: '「攻」', C: f ? '「攻」長押し' : '「弾」', V: f ? '「技」' : '「必」', B: f ? '「技」長押し' : '「超」' };
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => T[m]).replace(/←→/g, pad).replace(/↑/g, `${pad}上`).replace(/↓/g, `${pad}下`);
}
// キーボード：割り当てを変えてあれば、立て札のキー名を、割り当てたキーに読み替える。
function keySignText(s) {
  if (keyOpt.isDefault()) return s;
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => K(SIGN_ACT[m])).replace(/←→/g, pair(K('left'), K('right'))).replace(/↑/g, K('up')).replace(/↓/g, K('down'));
}
// マウス操作のとき：キー名を、マウスのボタンと WASD まわりのキーに読み替える。
function mouseSignText(s) {
  const M = { Shift: MK('dash'), Z: MK('jump'), X: '左クリック', C: '右クリック', V: MK('special'), B: MK('ultimate') };
  return s.replace(/\b(Shift|Z|X|C|V|B)\b/g, (m) => M[m]).replace(/←→/g, `${MK('left')} ${MK('right')}`).replace(/↑/g, MK('up')).replace(/↓/g, MK('down'));
}
// opt（題名の画面が、横持ちのスマホで渡す）：{ left, right }＝使ってよい左右の端。入らなければ、その間に収まるまで縮める。
export function drawControls(g, x, y, opt) {
  // しばらく操作が無いと、案内は消える（スクリーンショット用。src/idle.js）
  if (uiIdle.alpha <= 0) return;
  g.save();
  g.globalAlpha *= uiIdle.alpha;
  const MOUSE_UI = mouseOpt.on;
  const padName = touchOpt.move === 'dpad' ? '十字キー' : 'スティック';
  const items = TOUCH_UI
    ? (touchOpt.few
      ? [['移動', [padName]], ['しゃがみ', ['真下']], ['ジャンプ', ['跳']], ['攻撃', ['攻']], ['弾', ['攻 長押し']], ['ダッシュ', [touchOpt.compact ? '同じ向きへ2回' : '避']], ['必殺', ['技']], ['奥義', ['技 長押し']], ['ポーズ', ['Ⅱ']]]
      : [['移動', [padName]], ['しゃがみ', ['真下']], ['ジャンプ', ['跳']], ['攻撃', ['攻']], ['弾', ['弾']], ['ダッシュ', ['避']], ['必殺', ['必']], ['奥義', ['超']], ['ポーズ', ['Ⅱ']]])
    : MOUSE_UI ? [['移動', [MK('left'), MK('right')]], ['しゃがみ', [MK('down')]], ['ジャンプ', [MK('jump')]], ['攻撃', ['左クリック']], ['弾', ['右クリック']], ['ダッシュ', [MK('dash')]], ['必殺', [MK('special')]], ['奥義', [MK('ultimate')]], ['ポーズ', [MK('pause')]], ['戻る', ['右クリック']]]
    : [['移動', [K('left'), K('right')]], ['しゃがみ', [K('down')]], ['ジャンプ', [K('jump')]], ['攻撃', [K('attack')]], ['弾', [K('shot')]], ['ダッシュ', [K('dash')]], ['必殺', [K('special')]], ['奥義', [K('ultimate')]], ['ポーズ', [K('pause')]], ['決定', [K('ok')]], ['戻る', [K('cancel')]]];
  // 1行目の幅を先に測り、右へはみ出すときは左へ寄せる。それでも入らなければ（長い名前のキーを割り当てたとき）、全体を縮める。
  let total = -16;
  for (const [label, keys] of items) {
    g.font = `700 16px ${BODY}`; total += g.measureText(label).width + 8;
    g.font = `900 14px ${BODY}`; for (const k of keys) total += Math.max(28, g.measureText(k).width + 16) + 4;
    total += 16;
  }
  const left = opt ? opt.left : 20, right = opt ? opt.right : W - 20;
  const fit = Math.min(1, Math.max(0.4, (right - left) / total));
  x = Math.max(left, Math.min(x, right - total * fit));
  const tipW = opt ? Math.max(40, (right - x) / fit) : undefined; // 下の2行の文が入る幅（縮めたあとの座標で）
  if (fit < 1) { g.translate(x, y); g.scale(fit, fit); g.translate(-x, -y); }
  let cx = x;
  g.textBaseline = 'middle';
  for (const [label, keys] of items) {
    g.font = `700 16px ${BODY}`; g.textAlign = 'left'; g.fillStyle = '#fff3c4';
    g.fillText(label, cx, y + 1); cx += g.measureText(label).width + 8;
    for (const k of keys) {
      g.font = `900 14px ${BODY}`;
      const kw = Math.max(28, g.measureText(k).width + 16);
      g.fillStyle = '#241d14'; g.beginPath(); g.roundRect(cx, y - 14, kw, 28, TOUCH_UI ? 14 : 6); g.fill();
      g.strokeStyle = '#d4a72c'; g.lineWidth = 1.5; g.stroke();
      if (!TOUCH_UI) { g.fillStyle = 'rgba(212,167,44,0.35)'; g.fillRect(cx + 3, y + 10, kw - 6, 2); }
      g.fillStyle = '#ffd84a'; g.textAlign = 'center'; g.fillText(k, cx + kw / 2, y);
      cx += kw + 4;
    }
    cx += 16;
  }
  g.font = `700 14px ${BODY}`; g.textAlign = 'left'; g.fillStyle = 'rgba(255,243,196,0.72)';
  // 1行目：最初から出せる動作。2行目：布教所で覚える技。
  const A = K('attack'), U = K('up'), D = K('down'), LR = pair(K('left'), K('right')), SP = K('special');
  const mU = MK('up'), mD = MK('down'), mLR = `${MK('left')} ${MK('right')}`, mSP = MK('special');
  g.fillText(TOUCH_UI
    ? (touchOpt.few
      ? '攻 連打で連撃、押しつづけると弾　／　ななめ上＋攻 突き上げ　／　空中でななめ下＋攻 飛び蹴り　／　技は、ゲージが満タンのとき押しつづけると奥義'
      : '攻 連打で連撃　／　ななめ上＋攻 突き上げ　／　空中でななめ下＋攻 飛び蹴り　／　弾は上下・ななめにも撃てる、しゃがむと低く出る')
    : MOUSE_UI ? (mouseOpt.aim
      ? `攻撃と弾はカーソルの側へ出る。押しっぱなしで連撃・連射　／　弾はカーソルの向きへ飛ぶ　／　${mU}＋${mLR}＋左クリック 突き上げ　／　空中で ${mD}＋${mLR}＋左クリック 飛び蹴り`
      : `攻撃と弾は、向いている側へ出る（向きは移動のキー）。押しっぱなしで連撃・連射　／　${mU}＋${mLR}＋左クリック 突き上げ　／　空中で ${mD}＋${mLR}＋左クリック 飛び蹴り`)
    : `${A} 連打で連撃　／　${U}＋${LR}＋${A} 突き上げ　／　空中で ${D}＋${LR}＋${A} 飛び蹴り　／　${K('shot')} の弾は ${pair(U, D)} でその向きへ、しゃがむと低く出る　／　ゲームパッドでも遊べる`, x, y + 34, tipW);
  // 技の呼び名はキャラごと（呼び名を持たないキャラは、共通の言い方）
  const C = currentChar(assets);
  const nm = (id, base) => (C.skillNames && C.skillNames[id]) || base;
  const up = nm('launcher', '打ち上げ'), dn = nm('dive', '急降下'), pl = C.cutin.pillar.title, te = C.cutin.tea.title;
  const tSp = touchOpt.few ? '技' : '必';
  g.fillText(TOUCH_UI
    ? `覚えた技：真上＋攻 ${up}・空中で真下＋攻 ${dn}・上＋${tSp} ${pl}・下＋${tSp} ${te}`
    : MOUSE_UI ? `覚えた技：${mU}＋左クリック ${up}・空中で ${mD}＋左クリック ${dn}（${mLR} は入れない）・${mU}＋${mSP} ${pl}・${mD}＋${mSP} ${te}　／　必殺は中クリックでも出せる`
    : `覚えた技：${U}＋${A} ${up}・空中で ${D}＋${A} ${dn}（左右は入れない）・${U}＋${SP} ${pl}・${D}＋${SP} ${te}`, x, y + 56, tipW);
  g.restore();
}
