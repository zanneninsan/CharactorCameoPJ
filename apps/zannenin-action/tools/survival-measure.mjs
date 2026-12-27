// 生き残り戦を、画面なしの自動操作で測る（1波の時間・届く波）。README「生き残り戦のゴール」の数字の元。
// 使い方（apps/zannenin-action で）：
//   node tools/headless-duel.mjs --run tools/survival-measure.mjs --lv 1,10,30 --skills none,some,max --diff normal --dodge 0.5 --runs 4 [--char erise] [--sec 900] [--waves] [--goal]
//   lv と skills は、同じ並びで組にする。dodge：敵の攻めの合図を見て、よけられる割合（0〜1）。combo：連打の速さ（1＝0.15秒に1回）。idle：手が止まっている時間の割合（1秒ごとに決める）
//   5波ごとの確認で「つづける」を選んで、やられるまで続ける（--goal：ゴールで終わり。早い）。--stop 5,10,15：その波で切り上げたときの、1時間あたりのチケット（やられた回は0枚で、時間だけ数える。1回につき、始めと終わりの25秒を足す）
//   timed：時間切れで来た波の数、foes：同時に出ていた敵のいちばん多い数。自動操作なので、人の腕とは合わない。比べるための物さし
const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const DANGER = new Set(['windup', 'prep', 'rattle', 'rise', 'swell', 'aim', 'charge', 'lunge', 'lock', 'tell', 'glow', 'drop', 'roll', 'spike']);

// 1コマぶんの操作を決める物。world を見て、押すキーを返す
export function pilot(dodge, tempo, idle) {
  const seen = new WeakMap(); let jumpT = 0, dashT = 0, i = 0, rest = false;
  return (w) => {
    i += 1; if (i % 60 === 1) rest = Math.random() < idle;
    const p = w.player, live = w.enemies.filter((e) => !e.dead);
    const fresh = (o, k) => { if (seen.get(o) === k) return false; seen.set(o, k); return true; };
    let foe = null, best = 1e9;
    for (const e of live) { const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) * 0.5; if (d < best) { best = d; foe = e; } }
    // よける：攻めの合図は、1回ごとに dodge の割合で気づく
    for (const e of live) if (DANGER.has(e.state) && Math.abs(e.x - p.x) < 230 + e.w / 2 && e.st > 0.12 && fresh(e, `${e.state}${Math.floor(w.time - e.st)}`) && Math.random() < dodge) { if (Math.random() < 0.6) dashT = 3; else jumpT = 14; }
    for (const s of w.eshots) if (Math.abs(s.x - p.x) < 170 && Math.abs(s.y - (p.y - 80)) < 170 && Math.sign(s.vx) === Math.sign(p.x - s.x) && fresh(s, 1) && Math.random() < dodge) { if (Math.random() < 0.5) dashT = 3; else jumpT = 14; }
    // 体力が半分を切ったら、差し入れを取りに行く
    const food = p.hp < p.maxHp * 0.6 ? w.items.find((it) => it.type === 'ramen' || it.type === 'tea') : null;
    const goal = food || foe, dx = goal ? goal.x - p.x : 0, near = foe && Math.abs(foe.x - p.x) < 150 + foe.w / 2 && Math.abs(foe.y - p.y) < 200;
    const keys = {
      ArrowRight: dx > (food ? 10 : 70), ArrowLeft: dx < (food ? -10 : -70),
      KeyX: near && !food && i % tempo < 3, KeyC: !!foe && !near && i % 40 < 3,
      KeyV: !!foe && p.gauge >= 100 && p.gauge < 300 && near && i % 120 < 3, KeyB: !!foe && p.gauge >= 300 && i % 20 < 3,
      KeyZ: jumpT > 0 || (!!foe && foe.y < p.y - 100 && Math.abs(dx) < 260 && i % 50 < 30), ShiftLeft: dashT > 0,
    };
    jumpT -= 1; dashT -= 1;
    if (rest) for (const k of ['ArrowRight', 'ArrowLeft', 'KeyX', 'KeyC', 'KeyV', 'KeyB']) keys[k] = false;
    return keys;
  };
}

export default async function run(errors) {
  const app = window.__app, W = window.W, tick = window.__tick;
  const { save, SKILLS } = await import('/src/save.js');
  const L = await import('/src/levels.js');
  const { stepTickets, stepSure, leftOk } = await import('/src/survival.js');
  const { charById } = await import('/src/characters.js');
  const { assets } = await import('/src/assets.js');
  const char = opt('char', ''), diff = opt('diff', 'normal'), dodges = String(opt('dodge', '0.5')).split(',').map(Number), runs = Number(opt('runs', 3)), maxSec = Number(opt('sec', 900)), tempo = Math.round(9 / Number(opt('combo', 1))), idle = Number(opt('idle', 0));
  const lvs = String(opt('lv', '1,10,30')).split(',').map(Number), sks = String(opt('skills', 'none,some,max')).split(',');
  for (let i = 0; i < 800 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  save.data.char = char; save.data.diff = diff;
  app.scenes.play.draw = () => {}; // 描かない（進み方は変わらず、速くなる）
  let sum = 0; const add = save.addExp; save.addExp = function (n) { sum += n; return add.call(this, n); };
  if (charById(char).key && !(await assets.loadChar(charById(char).key))) throw new Error('自機の絵を読めない');
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
  for (const [n, lv] of lvs.entries()) for (const dodge of dodges) {
    const res = [], at = {}, ex = {};
    for (let r = 0; r < runs; r += 1) {
      const kind = sks[Math.min(n, sks.length - 1)], grow = () => { save.data.lv = lv; save.data.exp = 0; save.data.skills = {}; for (const s of SKILLS) save.data.skills[s.id] = kind === 'max' ? s.max : (kind === 'some' ? (s.max > 1 ? 1 : (['doubleJump', 'launcher', 'dive', 'airDash'].includes(s.id) ? 1 : 0)) : 0); };
      grow(); sum = 0;
      app.go('play', { level: L.survivalLevel(), from: 'survival', skipEntry: true, onExit: () => app.go('home') }); tick(2);
      const act = pilot(dodge, tempo, idle), down = new Set(); let wave = 0, sec = 0, goal = 0, timed = 0, foes = 0, last = 0, coins = 0; const steps = {};
      for (let i = 0; i < 60 * maxSec && app.sceneName === 'play'; i += 1) {
        const w = W();
        if (w.survival.menu) { // 5波ごとの確認：先頭の「つづける」（手を離して、メニューが受けつけるまで待つ）。--goal なら、ゴールで終わり
          steps[w.survival.wave] = w.time;
          if (w.survival.goal && !w.survival.extra) { goal = Math.round(w.time); if (opt('goal', false)) break; }
          for (const k of down) window.ku(k); down.clear(); tick(60); window.tapk('Enter'); continue;
        }
        foes = Math.max(foes, w.enemies.length);
        if (w.survival.wave !== wave) {
          if (wave && last > leftOk(wave)) timed += 1; wave = w.survival.wave; (at[wave] ||= []).push(w.time); (ex[wave] ||= []).push(sum); }
        sec = w.time; last = w.enemies.length; coins = w.coinsGot;
        const keys = act(w);
        for (const [k, v] of Object.entries(keys)) { if (v && !down.has(k)) { window.kd(k); down.add(k); } else if (!v && down.has(k)) { window.ku(k); down.delete(k); } }
        tick(1);
      }
      for (const k of down) window.ku(k);
      res.push({ wave, sec: Math.round(sec), lv: save.data.lv, goal, exp: sum, coins, timed, foes, steps });
      app.go('home'); tick(2);
    }
    const w = res.map((x) => x.wave);
    console.log(JSON.stringify({ char: char || 'zannenin', diff, lv, skills: sks[Math.min(n, sks.length - 1)], dodge, waves: w, med: med(w), goals: `${res.filter((x) => x.goal).length}/${runs}`, goalSec: res.filter((x) => x.goal).map((x) => x.goal), sec: res.map((x) => x.sec), endLv: res.map((x) => x.lv), exp: res.map((x) => x.exp), coins: res.map((x) => x.coins), coinsPerMin: Math.round(res.reduce((a, x) => a + x.coins, 0) / Math.max(1, res.reduce((a, x) => a + x.sec, 0)) * 60), perMin: Math.round(res.reduce((a, x) => a + x.exp, 0) / Math.max(1, res.reduce((a, x) => a + x.sec, 0)) * 60) }));
    console.log(`  時間切れで来た波：${res.map((x) => x.timed).join(' ')}　同時の敵の最大：${res.map((x) => x.foes).join(' ')}`);
    for (const s of String(opt('stop', '5,10,15,20,25')).split(',').map(Number)) {
      const won = res.filter((x) => x.steps[s]).length, spent = res.reduce((a, x) => a + (x.steps[s] || x.sec) + 25, 0);
      console.log(`  第${s}波で切り上げ：${won}/${runs} 回　${won ? `${Math.round(med(res.filter((x) => x.steps[s]).map((x) => x.steps[s])))}秒　` : ''}1時間に ${Math.round((won * stepTickets(s) / spent) * 3600)}枚（1回 ${stepTickets(s)}枚、うち確定 ${stepSure(s)}）　極満足 ${(won * stepTickets(s) * 0.1 / spent * 3600).toFixed(1)}　大満足いじょう ${(won * ((stepTickets(s) - stepSure(s)) * 0.28 + stepSure(s)) / spent * 3600).toFixed(1)}`);
    }
    if (opt('waves', false)) console.log(`  波の始まり（秒、まん中の値）：${Object.keys(at).map((k) => `${k}:${Math.round(med(at[k]))}`).join(' ')}\n  それまでの経験値：${Object.keys(ex).map((k) => `${k}:${med(ex[k])}`).join(' ')}`);
  }
  if (errors.length) { console.log([...new Set(errors)].slice(0, 4).join('\n')); process.exitCode = 1; }
}
