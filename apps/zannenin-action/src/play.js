// プレイ画面。ステージの読み込み、当たり判定、アイテム、カメラ、HUD。
import { createEriseLive } from './erise-live.js';
import { readPress } from './talk.js';
import { createEntry } from './entry.js'; // 登場のムービー（変身）。持たないキャラでは null で、呼び出し口（w.entry?.…）は何もしない
import { createUpaTalk } from './upa-talk.js';
import { W, H, THEMES, ENT_DEFS, normalizeLevel, tileAt, setTile, drawTile, drawSlopeAt, drawBackground } from './level.js';
import { UNSTEADY } from './stage-parts.js';
import { createGimmicks } from './gimmicks.js';
import { assets, drawFrame } from './assets.js';
import { createFx, MINCHO } from './fx.js';
import { drawDefeatCutin, RESPAWN_DELAY } from './defeat.js';
import { createCutin } from './cutin.js';
import { createPlayer, GAUGE_MAX } from './player.js';
import { stageTough, stagePower } from './levels.js';
import { reinforce } from './lunatic.js';
import { save } from './save.js';
import { goResult } from './gacha.js';
import { drawSeal } from './seals.js';
import { drawAmbient } from './ambient.js';
import { createDanmaku } from './danmaku.js';
import { currentChar } from './characters.js';
import { mouseOpt } from './input.js';
import { say, voiceOpt, warmVoice } from './voice.js';
import { MOUSE_DEF } from './ctltext.js';
import { createTutorial } from './tutorial.js';
import { tutorialFlag } from './tutorial-flag.js';
import { createDopa, dopaOpt } from './dopa.js'; // ドパモード（演出を大きく盛る設定）。w.dopa はノーマルでは null で、呼び出し口（w.dopa?.…）は何もしない
import { turnLine, turnVoice } from './prologue-lines.js';
import { byline } from './credits.js';
import { debug } from './debug.js'; // 確かめるための仕掛け。切のときは何もしない（README「デバッグ」）
import { createMinimap } from './minimap.js'; // 広域マップ。上下に広いステージだけ（ほかでは w.map が null）
import { EXP_RATE, COIN_RATE } from './survival.js'; // 生き残り戦の決まり
import { T, Z, VW, VH, ITEM_FRAME, TURN_AT, TURN_LEN, CLEAR_SUCK } from './play/const.js';
import { drawProp, signBubble, drawSignBubble } from './play/draw-props.js';
import { drawBoxes, drawShots } from './play/draw-shots.js';
import { drawDark, isPinch, drawPinchEdge, drawPlayerUnder, drawPlayerOver, drawOver, drawHud } from './play/draw-hud.js';
import { drawStallUI } from './play/stall.js';
import { createPause } from './play/pause.js';
import { setupGround, placeEnts, stepGimmicks, stepGimmicksAfter } from './play/ground.js';
import { setupCombat, stepShots } from './play/combat.js';
import { stepItems, pickup, clear } from './play/items.js';
import { createOutcome } from './play/outcome.js';
import { trouble } from './trouble.js';

// 当たりの「止め」の間に押しても、明けたコマへ持ち越すボタン
const CARRY_ACTIONS = ['jump', 'attack', 'shot', 'dash', 'special', 'ultimate'];

// 画面の外のアイテムは描かない。絵のいちばん外側は、置いた点から上へ51（揺れを含む）なので、画面の端から、この余白より外だけを飛ばす。描くのを省くだけで、動き・当たり・吸い寄せは変えない
const ITEM_PAD = 64;
// 途中でやめても、手に入れた分がそのまま残る遊び：修行場（終わりが無く、やめるのが出口）、エディタの試し遊び（作る途中の行き来）、チュートリアル。どれも仮
const STAY = ['training', 'editor', 'tutorial'];
// ゲームオーバーの演出の長さ（秒）
const OVER_DUR = 2.9;
// 当たりの表示（調整用）。URL に ?box を付けるか、コンソールで window.__boxes = true。
// 青＝地形との当たり、緑＝攻撃を受ける範囲、赤＝自機の攻撃と弾、黄＝敵が攻撃を受ける範囲。
const SHOW_BOXES = typeof location !== 'undefined' && /[?&]box\b/.test(location.search);

// 連撃の合いの手・弾の見た目・クリアの字・顔アイコンは、キャラごと（src/characters.js）。

export function createPlayScene(app) {
  let world = null;
  let params = null;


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
      tough: stageTough(p.stageId), // 話ごとの強さの倍率（levels.js の STAGES）。敵の体力は enemies.js、受ける傷（敵・トゲ・穴）と稼ぎは play/combat.js で掛ける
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

    const { isSolidAt, isSlope, footY } = setupGround(app, w);

    const { spawnFromEnt } = setupCombat(app, w, { footY });

    const start = placeEnts(app, w, p, { isSolidAt, isSlope, footY, spawnFromEnt });
    w.hasGoal = w.props.some((q) => q.t === 'goal');
    w.training = p.from === 'training';
    // ゴールもボスも無いステージは、敵を全部たおすとクリア
    w.clearByKills = !w.hasGoal && !w.boss && w.enemies.length > 0 && !w.training;
    w.trainT = 0;
    // 生き残り戦：敵を波ごとに出す。wave：いまの波、wait：次の波までの秒、banner：「第N波」を出す残り秒、praise：「突破！」の字 { big, sub, t }、told：突破を知らせた波
    //   clock：時間で次の波が来るまでの秒（null なら、時間では来ない）、ask：区切りの波のあと、確認を出すまでの秒（0 なら出さない）、menu：その確認「つづける／ここで 切り上げる」
    //   goal：ゴールの波を倒し切ったか、extra：延長戦か、kept：ゴールのときに残した記録 { stats, rec }
    //   p.startWave：デバッグの行き先（その波から始める）
    w.survival = p.from === 'survival' ? { wave: p.debug && p.startWave ? p.startWave - 1 : 0, wait: 2.4, banner: 0, floorY: start.y, praise: null, told: 0, clock: null, ask: 0, goal: false, menu: null, extra: false, kept: null } : null;
    w.expRate = w.survival ? EXP_RATE : 1; // もらえる経験値の倍率（敵もアイテムも。combat.js の gainExp）
    w.coinRate = w.survival ? COIN_RATE : 1; // 敵が落とす金貨の倍率（combat.js の killed）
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

    stepGimmicks(w, dt);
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
    stepGimmicksAfter(app, w, dt);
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
      if (w.survival) { if (w.deadT > RESPAWN_DELAY && !w.done) { finishSurvival(); return; } }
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
    if (w.survival && !p.dead && !w.cleared) stepWaves(dt); // 生き残り戦：波の進み（play/outcome.js）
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

    stepShots(w, dt, edt);

    stepItems(app, w, p, dt, params, syncMouse);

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
        for (const it of w.items) if (it.suck != null && !it.dead) { pickup(app, w, it); w.clearCoins += 1; }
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

  // いま遊んでいる物の窓口。部品は、読むたびにここから取り直す（やり直しで中身が入れ替わるため、控えて持たない）
  const play = { get world() { return world; }, get params() { return params; } };
  const { stepWaves, openGoal, again, gameOver, finishSurvival, finish } = createOutcome(app, play, { syncMouse });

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
    drawShots(g, w, p);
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
    drawHud(g, w);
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
    pause.draw(g, w);
  }

  // マウス操作を、遊んでいる間だけ効かせる（ポーズ中のクリックで攻撃が出ないように）。カーソルは十字にする。
  function syncMouse() {
    const on = mouseOpt.on && !!world && !world.paused && !world.stallUI && !world.survival?.menu;
    app.input.setMouse(on);
    if (app.canvas) app.canvas.style.cursor = on && mouseOpt.aim ? 'crosshair' : '';
  }
  const pause = createPause(app, play, { syncMouse, again, finishSurvival, clear: () => clear(app, world) });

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
      if (!STAY.includes(p.from)) save.tripStart(); // ここから手に入れる物は、話が終わるまで記録へ書かない
      warmVoice(world.player.char);
      if (p.stageId === 'special1') world.live = createEriseLive(app.audio, key => assets.img(key), world.player.char);
      if (p.stageId === 's19') world.talk = createUpaTalk(app.audio, key => assets.img(key), world.player.char);
      if (world.turnSay) app.audio.warmVoices([world.turnSay]);
      pause.reset();
      const th = THEMES[world.level.theme];
      app.audio.bgm(p.bgm || th.bgm);
      syncMouse();
    },
    // 終わりの形（play/outcome.js の tripKeep）を通らずに出たら、途中でやめた回：手に入れた分を戻す（debug.end が記録を戻したあとに）
    // 1つが落ちても、残りは済ませる：記録の控え（save.hold・trip）が残ると、そのあとの保存が、ずっと効かなくなるため
    exit() {
      const w = world;
      for (const f of [() => debug.end(), () => w?.live?.destroy(), () => w?.talk?.destroy(), () => w?.entry?.destroy(), () => save.tripDrop(), () => save.store(), () => w?.tutorial?.destroy(), () => { world = null; pause.reset(); }, syncMouse, () => app.input.setUltReady(false)]) {
        try { f(); } catch (e) { console.error(e); trouble.note('遊びの片づけ', e); }
      }
    },
    update(dt) {
      const input = app.input;
      if (!world) return;
      if (world.tutorial) {
        const tut = world.tutorial;
        // 札の「スキップ」「修了式へ」など：ここで画面を出る
        if (tut.leave) { const how = tut.leave; tut.leave = null; pause.leaveTutorial(how); return; }
        // Enter（かパッドのポーズのボタン）は、「これで はじめる」「修了式へ」が出ている間、その決定に使う（ポーズより先）
        if (input.confirm && tut.confirm()) return;
      }
      if (world.paused) { pause.update(input); return; }
      // 出張布教所の画面：開いている間、ゲームは止まる（時間も進まない）
      if (world.stallUI) { world.stallUI.t += dt; if (world.stallUI.t > 0.5) world.stallUI.menu.update(input); return; }
      // 生き残り戦の、5波ごとの確認：選ぶまで、ゲームは止まる（次の波までの時間も進まない）
      if (world.survival?.menu) { world.survival.menu.update(dt, input); return; }
      // ゲームオーバーの演出中：ゆっくり進める。ポーズは受けない。終わったら、ゲームオーバーの画面へ。
      if (world.over) {
        world.over.t += dt;
        if (world.over.t > OVER_DUR) { gameOver(); return; }
        step(dt * 0.4, input);
        return;
      }
      if (input.pressed('pause') && (world.live?.busy || world.talk?.busy || (!world.cleared && !world.cutin.active))) { pause.setPaused(true); return; }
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
    get about() { return params; }, // どのステージか（エラーの報告が見る。src/trouble-facts.js）
  };
}
