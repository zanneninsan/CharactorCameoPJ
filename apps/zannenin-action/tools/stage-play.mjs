// ステージを、本物のゲームで、スタートからゴールまで自動で通す（画面は出さない）。
// 使い方（apps/zannenin-action で）:
//   node tools/headless-duel.mjs --run tools/stage-play.mjs --stage t1[,t2] [--char erise|all] [--double] [--foes] [--sec 900] [--trace]
//   node tools/headless-duel.mjs --run tools/stage-play.mjs --file <ステージ.json>
//   node tools/headless-duel.mjs --run tools/stage-play.mjs --fuzz <種のはじめ>,<本数>　でたらめなステージのうち、検査が「行ける」と言う物を、本物でも通せるか（言いすぎが無いか）。--hill を足すと、坂だらけの面で
// 道は src/stage-check.js が見つけた物を使う。技は無し（--double なら二段跳びだけ）。
// 敵の攻撃は、無敵（ゲームの中のデバッグ）で受け流す。だから分かるのは「地形としかけを、本物の動きで通れるか」まで。敵の強さ・手ごたえは分からない。
// --foes：無敵にしない。--trace：1手ごとに書き出す。--falls：穴に落ちた所の、さいごに立っていた列を書き出す。
import fs from 'node:fs';
import { normalizeLevel } from '../src/level.js';
import { CHARACTERS, charById } from '../src/characters.js';
import { decodeShare } from '../src/userlevels.js';
import { findStage } from './stage-list.mjs';
import { randomStage, hillStage } from './stage-fuzz.mjs';
import { planStage, createStageBot } from './stage-bot.js';

const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };

// 墨の関所（第一話）：飛んで来る墨を3つ消す所は、手前まで来たら消したことにする（自動操作は、弾をねらって消せない）
export const ink = (w) => { for (const q of w.props) if (q.t === 'inkpost' && !q.done && w.player.onGround && w.player.x > q.x - 420 && w.player.x < q.x) for (let i = 0; i < q.need; i += 1) w.inkCleared(q); };
// --char の書き方：キャラの id をコンマでつなぐ。all で全キャラ。省くと残念院さん
export const charList = (v) => (v === 'all' ? CHARACTERS : String(v ?? '').split(',').map((id) => charById(id === 'zannenin' ? '' : id)));

// ふみ板のそば（同じ高さで、左右6マスまで）の、地上の敵を外す。検査（src/stage-check.js）は、敵が板を踏むことを数えないので、居ると、引いた道と本物が食いちがう。
// 敵が居るときの進み方は、話ごとに見る（tools/chapter-play.mjs の「乗ったのは だれ」）
const WALKERS = ['slime', 'octo', 'snail', 'crab', 'eel', 'turret', 'urchin', 'bigslime', 'bigocto', 'bigsnail'];
export const offPlates = (ents) => ents.filter((e) => !WALKERS.includes(e.t) || !ents.some((p) => p.t === 'plate' && p.y === e.y && Math.abs(p.x - e.x) <= 6));

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, T = 64;
  const { save, SKILLS } = await import('/src/save.js');
  const { debug } = await import('/src/debug.js');
  const { assets } = await import('/src/assets.js');
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const ids = [...String(opt('stage') || '').split(',').filter(Boolean).map((id) => [id, () => findStage(id)]), ...(opt('file') ? [[opt('file'), () => decodeShare(fs.readFileSync(opt('file'), 'utf8'))]] : [])];
  const [fz, fzN = 1] = String(opt('fuzz') || '').split(',').map(Number); if (opt('fuzz')) for (let k = fz; k < fz + fzN; k += 1) ids.push([`種${k}`, () => (opt('hill') ? hillStage : randomStage)(k)]);
  const chars = charList(opt('char'));
  let bad = 0, good = 0;
  const plans = new Map(); // 道さがしは、体の大きさが同じなら同じ答えになるので、使い回す（動く床の多い面では、1回に1分かかる）。覚えておくのは、いまの1つだけ（全部ためると、広い面でメモリがあふれる）
  for (const [id, load] of ids) {
    const raw = await load();
    if (raw.ents.some((e) => e.t === 'goal')) raw.ents = raw.ents.filter((e) => !e.t.startsWith('boss')); // ゴールの門番は、ここでは居ないことにする（強さは見ない）
    if (!opt('fuzz')) raw.ents = offPlates(raw.ents);
    for (const ch of chars) {
      if (ch.key) await assets.loadChar(ch.key);
      save.data.char = ch.id === 'zannenin' ? '' : ch.id; save.data.lv = 1; save.data.exp = 0; save.data.skills = {};
      for (const s of SKILLS) save.data.skills[s.id] = opt('double') && s.id === 'doubleJump' ? 1 : 0;
      debug.show(true); debug.set('inv', !opt('foes'));
      const go = () => { app.go('play', { level: normalizeLevel(structuredClone(raw)), from: 'editor', onExit: () => app.go('title') }); return window.W(); };
      let w = go(); const t0 = Date.now();
      // 道は、そのキャラの体の大きさで引く
      const same = `${id}/${w.player.w}/${w.player.h}`;
      if (!plans.has(same)) { plans.clear(); plans.set(same, planStage(normalizeLevel(structuredClone(raw)), { double: !!opt('double'), body: { w: w.player.w, h: w.player.h } })); }
      const plan = plans.get(same), t1 = Date.now();
      if (!plan.ok && opt('fuzz')) { app.go('title'); continue; }
      if (!plan.ok) { console.log(`✖ ${id}　${ch.name}：検査が、ゴールまでの道を見つけられない`); bad += 1; continue; }
      // でたらめなステージでは、操作のしくじりで戻れない所へ落ちることがあるので、3回まで、はじめからやり直す（前に使った跳び方は後回し）
      const used = new WeakMap(); let n = 0, fail = '', falls = 0, edge = 0; // edge：さいごに立っていた列（--falls で、穴に落ちた所を出す）
      for (let k = opt('fuzz') ? 3 : 1; k > 0; k -= 1) {
      if (fail) w = go();
      for (let i = 0; i < 400 && (w.introT > 0 || !w.player.onGround); i += 1) tick(1);
      const bot = createStageBot(plan, () => w, { down: window.kd, up: window.ku }, { log: opt('trace') ? console.log : null, used });
      const it = bot.play(), max = Number(opt('sec') || 900) * 60; let prev = w.player.y; n = 0; fail = ''; falls = 0;
      try { while (!w.cleared && n < max && app.sceneName === 'play') { ink(w); it.next(); tick(1); n += 1; if (prev > (w.level.h + 1) * T && w.player.y < w.level.h * T) { falls += 1; if (opt('falls')) console.log(`　穴 x${edge.toFixed(0)}（${(n / 60).toFixed(0)}秒）`); } if (w.player.onGround || w.player.ride) edge = w.player.x / T; prev = w.player.y; } } catch (e) { fail = e.message; }
      bot.free();
      if (!w.cleared && !fail) fail = `時間切れ (${(w.player.x / T).toFixed(1)}, ${(w.player.y / T).toFixed(1)})`;
      if (!fail) break;
      }
      if (!fail) good += 1;
      if (fail || !opt('fuzz')) console.log(`${fail ? '✖' : '○'} ${id}「${w.level.name}」 ${ch.name}（幅${w.player.w}・高さ${w.player.h}） ${fail || 'ゴール'}　${(n / 60).toFixed(0)}秒・やられ${w.deaths}・穴${falls}　道さがし ${((t1 - t0) / 1000).toFixed(1)}秒`);
      if (fail) bad += 1;
      app.go('title');
    }
  }
  if (opt('fuzz')) console.log(`検査が「行ける」と言った ${good + bad} 面のうち、本物で通せた ${good}、通せなかった ${bad}`);
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); bad += 1; }
  process.exitCode = bad ? 1 : 0;
}
