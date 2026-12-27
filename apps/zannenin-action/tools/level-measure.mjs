// ものがたりを順に自動で遊んで、レベルの上がり方を測る（レベルの曲線＝src/save.js の needExp を変えたときの物さし。README「レベルの曲線」の数字の元）。
// 使い方（apps/zannenin-action で）：
//   node tools/headless-duel.mjs --run tools/level-measure.mjs [--diff normal] [--dodge 0.5] [--combo 0.6] [--idle 0.2] [--from s1] [--to s19] [--lv 1] [--tries 6] [--char erise] [--curve old|x2|x4] [--same]
//   第一話から順に、負けたら勝つまで（--tries 回まで）くり返す。話に入る前に、買える技と強化を、並びの順に買う。--lv：始めのレベル。
//   --same：レベルと強化を、話ごとに --lv へ戻す（1分あたりの経験値を、同じ育ちで比べる）
//   --curve：曲線だけを替えて比べる（old＝0.25.9 までの直線、x2・x4＝採らなかった案。書かなければ、いまのゲームの曲線）
// 道は stage-bot.js、戦いは survival-measure.mjs の pilot。自動操作なので、人の腕とは合わない。詰まる話・話どうし・曲線どうしを比べるための物さし
import { normalizeLevel } from '../src/level.js';
import { planStage, createStageBot } from './stage-bot.js';
import { pilot } from './survival-measure.mjs';

const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const T = 64, step10 = (v) => Math.round(v / 10) * 10, line = (lv) => 50 + lv * 40;
export const CURVES = {
  old: line,
  x2: (lv) => (lv <= 10 ? line(lv) : Math.max(line(lv), step10(450 * 1.073 ** (lv - 10)))),
  x4: (lv) => (lv <= 10 ? line(lv) : step10(450 * 1.101 ** (lv - 10))),
};

export default async function run(errors) {
  const app = window.__app, W = window.W, tick = window.__tick;
  const { save, SKILLS, priceOf, LV_MAX } = await import('/src/save.js');
  const { STAGES } = await import('/src/levels.js');
  const { storyParams } = await import('/src/debug-menu.js');
  const { assets } = await import('/src/assets.js');
  const { charById } = await import('/src/characters.js');
  const char = opt('char', ''), dodge = Number(opt('dodge', 0.5)), tempo = Math.round(9 / Number(opt('combo', 0.6))), idle = Number(opt('idle', 0.2));
  const tries = Number(opt('tries', 6)), lv0 = Number(opt('lv', 1)), same = !!opt('same', false), maxSec = Number(opt('sec', 600)), curve = CURVES[opt('curve', '')];
  for (let i = 0; i < 800 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  if (charById(char).key && !(await assets.loadChar(charById(char).key))) throw new Error('自機の絵を読めない');
  await assets.loadChar('upa/');
  app.scenes.play.draw = () => {}; // 描かない（進み方は変わらず、速くなる）
  save.data.char = char; save.data.diff = opt('diff', 'normal');
  if (curve) save.expNext = function () { return curve(this.data.lv); };
  let sum = 0; const add = save.addExp; save.addExp = function (n) { sum += n; return add.call(this, n); };
  const grow = () => { save.data.lv = lv0; save.data.exp = 0; save.data.skills = {}; save.data.coins = 0; save.learn('doubleJump'); };
  // 買える物を、並びの順に買う（いちばん安い物から、ではなく、布教所の並び）
  const shop = () => { for (let more = true; more;) { more = false; for (const s of SKILLS) if (save.skill(s.id) < s.max && save.data.coins >= priceOf(s)) { save.data.coins -= priceOf(s); save.learn(s.id, save.skill(s.id) + 1); more = true; } } };
  grow();
  const ids = STAGES.map((s) => s.id), a = ids.indexOf(opt('from', 's1')), b = ids.indexOf(opt('to', 's19')), all = { sec: 0, exp: 0, coins: 0, clear: 0 };
  const held = new Set(), put = (keys) => { for (const [k, v] of Object.entries(keys)) { if (v && !held.has(k)) { window.kd(k); held.add(k); } else if (!v && held.has(k)) { window.ku(k); held.delete(k); } } }, free = () => { for (const k of [...held]) { window.ku(k); held.delete(k); } };

  for (const id of ids.slice(a, b + 1)) {
    if (same) grow(); else shop();
    const lvIn = save.data.lv, sum0 = sum, st = { sec: 0, deaths: 0, tries: 0, clear: false, stuck: 0, clearSec: 0, clearExp: 0, coins: 0, clearCoins: 0 };
    const raw = storyParams(id, () => app.go('home')); let plan = null;
    for (; st.tries < tries && !st.clear;) {
      st.tries += 1;
      app.go('play', { ...storyParams(id, () => app.go('home')), skipEntry: true }); tick(2);
      const w = W(), s1 = sum;
      if (!plan) { const lv = structuredClone(raw.level); lv.ents = lv.ents.filter((e) => !e.t.startsWith('boss')); if (!lv.ents.some((e) => e.t === 'goal')) { const e = raw.level.ents.find((q) => q.t.startsWith('boss')); lv.ents.push({ t: 'goal', x: e.x, y: e.y }); } plan = planStage(normalizeLevel(lv), { double: true, body: { w: w.player.w, h: w.player.h } }); if (!plan.ok) { st.stuck = '道が無い'; break; } }
      const act = pilot(dodge, tempo, idle); let walk = null, bot = null, fight = 0, skip = 0, kills = 0, n = 0;
      for (; n < 60 * maxSec && !w.cleared && app.sceneName === 'play'; n += 1) {
        const p = w.player;
        for (const q of w.props) if (q.t === 'inkpost' && !q.done && p.onGround && p.x > q.x - 420 && p.x < q.x) for (let i = 0; i < q.need; i += 1) w.inkCleared(q);
        if (w.live?.talking || w.talk?.talking) { free(); w.live?.skipTalk?.(); w.talk?.skipTalk?.(); tick(1); continue; }
        // 近くに敵がいれば戦う。15秒たっても1体も倒せなければ、6秒は先へ進む（届かない所の敵）
        const boss = w.boss && w.boss.awake && !w.boss.dead, near = w.enemies.some((e) => !e.dead && Math.abs(e.x - p.x) < 460 && Math.abs(e.y - p.y) < 190);
        if (w.kills !== kills) { kills = w.kills; fight = 0; }
        if (skip > 0) skip -= 1; else if (fight > 900 && !boss) { skip = 360; fight = 0; }
        if ((boss || near) && !skip) { if (walk) { bot.free(); walk = null; } fight += 1; put(act(w)); } else {
          if (!walk) { free(); bot = createStageBot(plan, W, { down: window.kd, up: window.ku }); walk = bot.play(); }
          try { walk.next(); } catch (e) { bot.free(); walk = null; st.stuck += 1; if (st.stuck > 40) break; p.x = w.lastSafe.x; p.y = w.lastSafe.y; }
        }
        tick(1);
      }
      if (walk) bot.free(); free();
      st.sec += w.time; st.deaths += w.deaths + (w.over ? 1 : 0);
      if (w.cleared) { st.clear = true; for (let i = 0; i < 150; i += 1) tick(1); st.clearSec = w.time; st.clearExp = sum - s1; st.clearCoins = w.coinsGot; }
      st.coins += w.coinsGot;
      app.go('home'); tick(2);
    }
    all.sec += st.sec; all.exp += sum - sum0; all.coins += st.coins; all.clear += st.clearCoins;
    console.log(JSON.stringify({ id, lvIn, lvOut: save.data.lv, clear: st.clear, tries: st.tries, deaths: st.deaths, sec: Math.round(st.clearSec), exp: st.clearExp, coins: st.clearCoins, coinsAll: st.coins, perMin: Math.round(st.clearExp / Math.max(1, st.clearSec) * 60), ...(st.stuck ? { stuck: st.stuck } : {}) }));
  }
  shop(); console.log(JSON.stringify({ skills: Object.fromEntries(SKILLS.map((s) => [s.id, save.skill(s.id)])), left: save.data.coins })); // 終わりに持っている技と強化の段・残った金貨
  let rest = 0; for (let l = 1; l < LV_MAX; l += 1) { save.data.lv = l; rest += save.expNext(); }
  console.log(JSON.stringify({ diff: save.data.diff, curve: opt('curve', 'いま'), min: +(all.sec / 60).toFixed(1), exp: all.exp, coins: all.clear, coinsAll: all.coins, perMin: Math.round(all.exp / all.sec * 60), toMax: rest }));
  if (errors.length) { console.log([...new Set(errors)].slice(0, 4).join('\n')); process.exitCode = 1; }
}
