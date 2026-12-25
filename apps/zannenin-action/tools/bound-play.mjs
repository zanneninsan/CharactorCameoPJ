// でたらめなステージで、でたらめに走る・跳ぶ・弾をうつ（本物のゲーム）。そのとき居た所が、全部、src/stage-bound.js で「行けた」ことになっているかを確かめる。
// 1つでも外れたら、検査が「行けない」と言い切ってはいけない所を言い切っている。
// 使い方（apps/zannenin-action で）：node tools/headless-duel.mjs --run tools/bound-play.mjs [--from 1] [--n 40] [--sec 40] [--hill 1]（坂だらけの面で、すべりながら）
import { normalizeLevel } from '../src/level.js';
import { MAX_LOCKS, groups } from '../src/stage-check.js';
import { createBound } from '../src/stage-bound.js';
import { randomStage, hillStage, startSeed, rng } from './stage-fuzz.mjs';

const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const T = 64, KEYS = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'Space', down: 'ArrowDown', up: 'ArrowUp', shot: 'KeyX' };

export default async function run(errors) {
  const app = window.__app, tick = window.__tick;
  const { save, SKILLS } = await import('/src/save.js'), { debug } = await import('/src/debug.js'), { assets } = await import('/src/assets.js'), { CHARACTERS } = await import('/src/characters.js');
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  const from = opt('from', 1), n = opt('n', 40), sec = opt('sec', 40), stage = opt('hill', 0) ? hillStage : randomStage; let bad = 0, seen = 0, clear = 0, lost = 0, slid = 0;
  for (let k = from; k < from + n; k += 1) {
    const ch = CHARACTERS[k % CHARACTERS.length], double = k % 3 === 0, r = rng(k * 7919), level = normalizeLevel(stage(k));
    if (ch.stats?.glide) ch.stats.glide = 0; // ふわり降下は、数えない
    if (ch.key) await assets.loadChar(ch.key);
    save.data.char = ch.id === 'zannenin' ? '' : ch.id; save.data.lv = 1; save.data.exp = 0; save.data.skills = {};
    for (const g of Object.values(save.data.grow || {})) if (g?.skills) g.skills.doubleJump = 0; // 二段跳びは、全キャラで共通
    for (const s of SKILLS) save.data.skills[s.id] = double && s.id === 'doubleJump' ? 1 : 0;
    debug.show(true); debug.set('inv', k % 2 === 0); // 半分は、トゲに当たる
    const b = createBound(level, { seeds: [startSeed(level)], st: { on: 0, any: 0, gate: 0, doors: 0, keys: false }, door: groups(level), maxLocks: MAX_LOCKS, double, all: true });
    while (!b.step(1000));
    if (b.out.lost) { lost += 1; continue; } // ワープの出口が壁の中：行けないとは言い切らない
    app.go('play', { level: normalizeLevel(stage(k)), from: 'editor', onExit: () => app.go('title') });
    const w = window.W(), hill = !!w.terrain, held = {}, set = (key, v) => { if (!!held[key] === v) return; held[key] = v; (v ? window.kd : window.ku)(KEYS[key]); };
    let dir = 1, until = 0, jumpAt = 0, off = null, drop = 0; const log = [];
    for (let f = 0; f < sec * 60 && !w.cleared && app.sceneName === 'play'; f += 1) {
      if (f >= until) { dir = r() < 0.62 ? 1 : r() < 0.75 ? -1 : 0; until = f + 5 + Math.floor(r() * 70); drop = r() < 0.12 ? f + 14 : hill && r() < 0.4 ? f + 20 + Math.floor(r() * 60) : 0; if (drop > f + 14 && r() < 0.6) dir = 0; } // 坂のある面では、長くしゃがんで、すべりもする
      set('left', dir < 0); set('right', dir > 0); set('down', f < drop);
      if (held.jump && f >= jumpAt) { set('jump', false); jumpAt = f + 2 + Math.floor(r() * (r() < 0.5 ? 8 : 40)); } else if (!held.jump && f >= jumpAt) { set('jump', true); jumpAt = f + 2 + Math.floor(r() * 30); }
      if (w.player.onGround) set('shot', f % 40 < 3 && r() < 0.6); else set('shot', false);
      tick(1);
      const p = w.player; seen += 1; if (p.slid) slid += 1; log.push(`${p.x.toFixed(1)},${p.y.toFixed(1)},${p.vy.toFixed(0)}${p.onGround ? '地' : ''}`);
      if (p.dead || p.y > level.h * T + 100 || p.y < -10 * T) continue;
      if (!b.at(p.x, p.y)) { off = f; break; }
    }
    for (const key of Object.keys(KEYS)) set(key, false);
    if (w.cleared) clear += 1;
    if (off != null || (w.cleared && !b.out.goal)) { bad += 1; console.log(`✖ 種 ${k}　${ch.name}${double ? '・二段跳び' : ''}：${off != null ? `${off} コマ目に、行けないことになっている所へ来た　${log.slice(-14).join(' → ')}` : '行けないはずのゴールに着いた'}`); }
    app.go('title');
  }
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); bad += 1; }
  console.log(`${n} 面・${Math.round(seen / 60)} 秒ぶん：ゴール ${clear}、すべっていた ${Math.round(slid / 60)} 秒、言い切らない面 ${lost}、食い違い ${bad}`);
  process.exitCode = bad ? 1 : 0;
}
