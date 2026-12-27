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
import { createPlayer, GAUGE_MAX, playerScale } from './player.js';
import { createEnemy } from './enemies.js';
import { stageTough, stagePower } from './levels.js';
import { hitDamage } from './balance.js';
import { reinforce } from './lunatic.js';
import { save } from './save.js';
import { parTime, recordClear, recordSurvival } from './records.js';
import { gachaForClear, goResult } from './gacha.js';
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
import { isRival, meetRival } from './dex-rivals.js';
import { debug } from './debug.js'; // 確かめるための仕掛け。切のときは何もしない（README「デバッグ」）
import { createMinimap } from './minimap.js'; // 広域マップ。上下に広いステージだけ（ほかでは w.map が null）
import { startStory } from './prologue.js';
import { GOAL_WAVE, goalLeft, isStep, leftOk, waveFoes, waveTough, waveHurt } from './survival.js'; // 生き残り戦の決まり
import { createGoalMenu, PRAISE_SEC, BANNER_SEC, GOAL_BANNER_SEC } from './survival-show.js';
import { T, Z, VW, VH, ITEM_FRAME, SWITCH_H, TURN_AT, TURN_LEN, SONIC_H } from './play/const.js';
import { drawProp, signBubble, drawSignBubble } from './play/draw-props.js';
import { drawBoxes, drawShots } from './play/draw-shots.js';
import { drawDark, isPinch, drawPinchEdge, drawPlayerUnder, drawPlayerOver, drawOver, drawHud } from './play/draw-hud.js';
import { openStall, drawStallUI } from './play/stall.js';
import { createPause } from './play/pause.js';
import { setupGround, placeEnts, stepGimmicks, stepGimmicksAfter } from './play/ground.js';

// 当たりの「止め」の間に押しても、明けたコマへ持ち越すボタン
const CARRY_ACTIONS = ['jump', 'attack', 'shot', 'dash', 'special', 'ultimate'];

// クリアのごほうびで金貨を吸い寄せる範囲と速さ（数字は仮）。margin：画面の外へ、画面の幅・高さの何割まで拾うか。
// wait：クリアしてから飛びはじめるまでの秒。v0・acc：飛ぶ速さ（世界の画素／秒）と、その増え方。画面の端からでも1秒ほどで届く。
const CLEAR_SUCK = { margin: 0.25, wait: 0.3, v0: 520, acc: 2600 };
// 画面の外のアイテムは描かない。絵のいちばん外側は、置いた点から上へ51（揺れを含む）なので、画面の端から、この余白より外だけを飛ばす。描くのを省くだけで、動き・当たり・吸い寄せは変えない
const ITEM_PAD = 64;
// ルナティックの撃ち返し：倒した敵がこの距離より近ければ、撃ち返さない
const REVENGE_NEAR = 220;
// ゲームオーバーの演出の長さ（秒）
const OVER_DUR = 2.9;
// 墨の関所（第一話）：墨の高さ（足もとから。立ち姿の弾と打撃が届く、胸の高さ）、撃ちはじめる距離、開いたときに出す金貨
const INKPOST_H = 132;
const INKPOST_RANGE = T * 11;
const INKPOST_COINS = 14;
// 出張布教所：屋台からこの距離（右へ）までにいれば、授かる画面が開く。屋台と壁の間（levels.js の第一話で5マス）より長くしておく。
const STALL_REACH = T * 6;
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

    const { isSolidAt, isSlope, footY } = setupGround(app, w);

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
    function spawnFromEnt(e) {
      const d = ENT_DEFS[e.t], ex = (e.x + (d ? d.w : 1) / 2) * T;
      const en = w.spawnEnemy(e.t, ex, footY(e, ex));
      if (en) en.placed = true;
      return en;
    }
    w.spawnFromEnt = spawnFromEnt;

    const start = placeEnts(app, w, p, { isSolidAt, isSlope, footY, spawnFromEnt });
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
      if (pr.t === 'stall' && !w.stallUI && !p.dead && !w.cleared && p.onGround && !save.skill('doubleJump') && p.x > pr.x - 50 && p.x < pr.x + STALL_REACH && Math.abs(p.y - pr.y) < 40) openStall(app, w, pr, syncMouse);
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
  const pause = createPause(app, { get world() { return world; }, get params() { return params; } }, { syncMouse, again, finishSurvival, clear });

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
      pause.reset();
      const th = THEMES[world.level.theme];
      app.audio.bgm(p.bgm || th.bgm);
      syncMouse();
    },
    exit() { debug.end(); world?.live?.destroy(); world?.talk?.destroy(); world?.entry?.destroy(); save.store(); if (world && world.tutorial) world.tutorial.destroy(); world = null; pause.reset(); syncMouse(); app.input.setUltReady(false); },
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
      // 生き残り戦のゴールのあとのメニュー：選ぶまで、ゲームは止まる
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
  };
}
