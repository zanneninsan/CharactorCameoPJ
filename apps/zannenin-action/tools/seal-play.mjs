// 金の印を、本物のゲームで、1つずつ取りに行く（画面は出さない）。
// 使い方（apps/zannenin-action で）:
//   node tools/headless-duel.mjs --run tools/seal-play.mjs --stage c2s1[,c2s2] [--char all|zannenin,erise] [--trace]
// ものがたりの話（第一章・第二章）と、からくりステージ（t1 など。ゲームでは印を置かないが、もし置いたらどうなるかを見る）に使える。
// やり方：印の真下の床まで、検査（src/stage-check.js）が見つけた道を自動で行き、そこで真上へ跳ぶ。本当に取れたか（seal.got）だけを見る。
// 真下に床が無い印（風の中など）は、印の少し下を目当てに行く（足が印の高さより下へ来れば、体のどこかが触れる）。技は無し。敵の攻撃は受け流す（stage-play.mjs と同じ）。記録は残らない。
import { normalizeLevel } from '../src/level.js';
import { sealPlaces } from '../src/levels.js';
import { findStage } from './stage-list.mjs';
import { planStage, createStageBot } from './stage-bot.js';
import { charList, ink, offPlates } from './stage-play.mjs';

const T = 64, FLOOR = '#=~BCJL1234tTrayRAY', opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };

// 印の真下の、立てるマス（印から6マス下まで）。無ければ null
export function standUnder(level, seal) {
  const x = Math.floor(seal.x / T), y0 = Math.floor(seal.y / T), at = (y) => (level.tiles[y] || [])[x] || '.';
  for (let y = y0; y < Math.min(level.h, y0 + 6); y += 1) if (FLOOR.includes(at(y + 1)) && !FLOOR.includes(at(y))) return { x, y };
  return null;
}

export default async function run(errors) {
  const app = window.__app, tick = window.__tick;
  const { save, SKILLS } = await import('/src/save.js'), { debug } = await import('/src/debug.js'), { assets } = await import('/src/assets.js');
  for (let i = 0; i < 600 && !app.heavyReady; i += 1) await new Promise((r) => setTimeout(r, 10));
  let bad = 0, good = 0;
  const plans = new Map(); // 道さがしは、体の大きさが同じなら同じ答えになるので、使い回す
  for (const id of String(opt('stage') || '').split(',').filter(Boolean)) {
    const raw = await findStage(id); raw.ents = offPlates(raw.ents.filter((e) => !e.t.startsWith('boss')));
    const seals = sealPlaces(id, normalizeLevel(structuredClone(raw)));
    if (seals.length !== 3) { console.log(`✖ ${id}：印が ${seals.length} 個`); bad += 1; }
    for (const ch of charList(opt('char'))) {
      if (ch.key) await assets.loadChar(ch.key);
      const out = [];
      for (const [n, seal] of seals.entries()) {
        save.data.char = ch.id === 'zannenin' ? '' : ch.id; save.data.lv = 1; save.data.exp = 0; save.data.skills = {}; save.data.seals = {};
        for (const s of SKILLS) save.data.skills[s.id] = 0;
        debug.show(true); debug.set('inv', true);
        app.go('play', { level: structuredClone(raw), from: 'story', stageId: id, debug: true, skipOpening: true, onExit: () => app.go('title') });
        const w = window.W(), p = w.player, me = w.seals[n], foot = standUnder(w.level, seal), aim = foot || { x: Math.floor(seal.x / T), y: Math.floor(seal.y / T) + 3 };
        // 道は、印の所をゴールにした写しで引く（endOk：その床に立ってから着く道だけ。下の床から跳んで、頭が触れただけの道は選ばない）。遊ぶのは、もとのまま
        // まず、印より右を24マスまでに切った面で探し（広い面では、ずっと速い）、見つからなければ全体で探す
        const cut = (width) => normalizeLevel({ ...structuredClone(raw), w: Math.min(raw.w, width), tiles: raw.tiles.map((r) => r.slice(0, width)), ents: [...raw.ents.filter((e) => e.t !== 'goal' && e.x < width), { t: 'goal', ...aim }] }), same = `${id}/${n}/${p.w}/${p.h}`;
        const lost = (width) => raw.tiles.some((r) => r.indexOf('K', width) >= 0) || raw.ents.some((e) => e.x >= width && ['key', 'start'].includes(e.t)); // 扉・鍵・開始が切り口の外に出ると、状態の番号が本物とずれる
        const find = (width) => { const q = planStage(cut(width), { body: { w: p.w, h: p.h }, endOk: foot && ((l) => Math.abs(l.node.y - (foot.y + 1) * T) < 40) }); return q.ok && q.left.some((v) => v < Infinity) ? q : null; };
        if (!plans.has(same)) for (const k of plans.keys()) if (!k.endsWith(`/${p.w}/${p.h}`) || !k.startsWith(`${id}/`)) plans.delete(k); // 体の大きさか話が変わったら捨てる（全部ためると、広い面でメモリがあふれる）
        if (!plans.has(same)) plans.set(same, (!lost(aim.x + 24) && find(aim.x + 24)) || (aim.x + 24 < raw.w && find(raw.w)) || { ok: false });
        const plan = plans.get(same);
        if (!plan.ok || !plan.left.some((v) => v < Infinity)) { out.push(`${n + 1}：道が見つからない`); bad += 1; app.go('title'); continue; }
        for (let i = 0; i < 900 && (w.introT > 0 || w.entry || !p.onGround); i += 1) { w.entry?.skip?.(); tick(1); }
        const bot = createStageBot(plan, () => w, { down: window.kd, up: window.ku }, { log: opt('trace') ? console.log : null, used: new WeakMap() }), it = bot.play();
        const near = () => foot && p.onGround && Math.abs(p.x - seal.x) < T * 1.6 && Math.abs(p.y - (foot.y + 1) * T) < T * 0.8;
        let k = 0, fail = '';
        try { while (!me.got && !near() && !w.cleared && k < 60 * 150) { ink(w); if (it.next().done) break; tick(1); k += 1; } } catch (e) { fail = e.message; }
        bot.free();
        // 真下へ寄ってから、真上へ跳ぶ（3回まで）
        for (let r = 0; r < 3 && !me.got && !fail && foot; r += 1) {
          for (let i = 0; i < 180 && Math.abs(p.x - seal.x) > 10; i += 1) { const c = p.x < seal.x ? 'ArrowRight' : 'ArrowLeft'; window.kd(c); tick(2); window.ku(c); tick(3); }
          for (let i = 0; i < 60 && !p.onGround; i += 1) tick(1);
          window.kd('Space'); for (let i = 0; i < 40 && !me.got; i += 1) tick(1); window.ku('Space'); tick(30);
        }
        if (me.got) { good += 1; out.push(`${n + 1}：${(k / 60).toFixed(0)}秒`); } else { bad += 1; out.push(`${n + 1}：取れない（印 ${(seal.x / T).toFixed(1)},${(seal.y / T).toFixed(1)}　自機 ${(p.x / T).toFixed(1)},${(p.y / T).toFixed(1)}${fail ? `　${fail}` : ''}）`); }
        app.go('title');
      }
      console.log(`${out.some((s) => /ない/.test(s)) ? '✖' : '○'} ${id}　${ch.name}　${out.join('　')}`);
    }
  }
  console.log(`印 ${good + bad} 個のうち、取れた ${good}、取れない ${bad}`);
  if (errors.length) { console.log('エラー', errors.slice(0, 3)); bad += 1; }
  process.exitCode = bad || !good ? 1 : 0;
}
