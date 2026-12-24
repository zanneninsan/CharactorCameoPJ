// ステージを、本物のゲームで、スタートからゴールまで自動で通す（画面は出さない）。
// 使い方（apps/zannenin-action で）:
//   node tools/headless-duel.mjs --run tools/stage-play.mjs --stage t1[,t2] [--char erise] [--double] [--foes] [--sec 900] [--trace]
//   node tools/headless-duel.mjs --run tools/stage-play.mjs --file <ステージ.json>
// 道は src/stage-check.js が見つけた物を使う。技は無し（--double なら二段跳びだけ）。
// 敵の攻撃は、無敵（ゲームの中のデバッグ）で受け流す。だから分かるのは「地形としかけを、本物の動きで通れるか」まで。敵の強さ・手ごたえは分からない。
// --foes：無敵にしない。--trace：1手ごとに書き出す。
import fs from 'node:fs';
import { normalizeLevel } from '../src/level.js';
import { decodeShare } from '../src/userlevels.js';
import { findStage } from './stage-list.mjs';
import { planStage, createStageBot } from './stage-bot.js';

const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };

export default async function run(errors) {
  const app = window.__app, tick = window.__tick, T = 64;
  const { save, SKILLS } = await import('/src/save.js');
  const { debug } = await import('/src/debug.js');
  const { assets } = await import('/src/assets.js');
  const { charById } = await import('/src/characters.js');
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const ids = [...String(opt('stage') || '').split(',').filter(Boolean).map((id) => [id, () => findStage(id)]), ...(opt('file') ? [[opt('file'), () => decodeShare(fs.readFileSync(opt('file'), 'utf8'))]] : [])];
  const chars = String(opt('char') ?? '').split(',');
  let bad = 0;
  for (const [id, load] of ids) {
    const raw = await load();
    if (raw.ents.some((e) => e.t === 'goal')) raw.ents = raw.ents.filter((e) => !e.t.startsWith('boss')); // ゴールの門番は、ここでは居ないことにする（強さは見ない）
    for (const cid of chars) {
      const ch = charById(cid === 'zannenin' ? '' : cid);
      if (ch.key) await assets.loadChar(ch.key);
      save.data.char = ch.id === 'zannenin' ? '' : ch.id; save.data.lv = 1; save.data.exp = 0; save.data.skills = {};
      for (const s of SKILLS) save.data.skills[s.id] = opt('double') && s.id === 'doubleJump' ? 1 : 0;
      debug.show(true); debug.set('inv', !opt('foes'));
      app.go('play', { level: normalizeLevel(structuredClone(raw)), from: 'editor', onExit: () => app.go('title') });
      const w = window.W(), t0 = Date.now();
      // 道は、そのキャラの体の大きさで引く
      const plan = planStage(normalizeLevel(structuredClone(raw)), { double: !!opt('double'), body: { w: w.player.w, h: w.player.h } }), t1 = Date.now();
      if (!plan.ok) { console.log(`✖ ${id}　${ch.name}：検査が、ゴールまでの道を見つけられない`); bad += 1; continue; }
      for (let i = 0; i < 400 && (w.introT > 0 || !w.player.onGround); i += 1) tick(1);
      const bot = createStageBot(plan, () => w, { down: window.kd, up: window.ku }, { log: opt('trace') ? console.log : null });
      const it = bot.play(), max = Number(opt('sec') || 900) * 60; let n = 0, fail = '', falls = 0, prev = w.player.y;
      try { while (!w.cleared && n < max && app.sceneName === 'play') { it.next(); tick(1); n += 1; if (prev > (w.level.h + 1) * T && w.player.y < w.level.h * T) falls += 1; prev = w.player.y; } } catch (e) { fail = e.message; }
      bot.free();
      if (!w.cleared && !fail) fail = `時間切れ (${(w.player.x / T).toFixed(1)}, ${(w.player.y / T).toFixed(1)})`;
      console.log(`${fail ? '✖' : '○'} ${id}「${w.level.name}」 ${ch.name}（幅${w.player.w}・高さ${w.player.h}） ${fail || 'ゴール'}　${(n / 60).toFixed(0)}秒・やられ${w.deaths}・穴${falls}　道さがし ${((t1 - t0) / 1000).toFixed(1)}秒`);
      if (fail) bad += 1;
      app.go('title');
    }
  }
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); bad += 1; }
  process.exitCode = bad ? 1 : 0;
}
