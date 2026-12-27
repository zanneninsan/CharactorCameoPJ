// AIエージェント向けのステージ作りの手引き（docs/stage-authoring-for-agents.md）の、数字とカタログを、コードから書き出す。
// 使い方（apps/zannenin-action で）:
//   node tools/make-stage-guide.mjs           手引きの「自動」の囲みの中を作り直す
//   node tools/make-stage-guide.mjs --check   作り直した物と、いまの手引きが同じかを見る（ちがえば終わりの番号が 1）
// 囲みの外（考え方・手順・悪い例など）は、手で書く。囲みは <!-- 自動:名前 --> から <!-- /自動 --> まで。
// 物やマスを足したら：説明（下の NOTE か、src/stage-parts.js の note、src/records.js の DEX_NOTE）が無いと、ここで止まる。
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.window ??= globalThis; globalThis.location ??= { search: '', href: 'http://localhost/' };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const { TILE_DEFS, ENT_DEFS, LEVEL_LIMITS, THEMES, LEVEL_VERSION, ZOOM, normalizeLevel } = await import('../src/level.js');
const { SLIDE } = await import('../src/slopes.js');
const { BEAT, UNSTEADY } = await import('../src/stage-parts.js');
const { MOVE, REACH_NOTES, checkStage, BODY } = await import('../src/stage-check.js');
const { TRICKS } = await import('../src/trick-levels.js');
const { ENEMY_DEFS } = await import('../src/enemies.js');
const { DEX_NOTE } = await import('../src/records.js');
const { CHARACTERS, BASE_STATS } = await import('../src/characters.js');
const farShot = Math.max(...CHARACTERS.map((c) => { const n = { ...BASE_STATS.nen, ...c.stats?.nen }; return n.speed * n.life; })); // いちばん遠くまで届く弾
const { expandDraw } = await import('../src/stage-draw.js');
const { jumpTable, widest } = await import('./jump-table.mjs');
const { playSrc } = await import('./play-src.mjs');

const FILE = fileURLToPath(new URL('../docs/stage-authoring-for-agents.md', import.meta.url));
const T = 64, L = LEVEL_LIMITS, f1 = (n) => (Math.round(n * 10) / 10).toString();
const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const pick = (s, re, what) => { const m = re.exec(s); if (!m) throw new Error(`コードから読めない：${what}`); return Number(m[1]); };
const play = playSrc();
const N = {
  shake: pick(play, /shake: ([\d.]+), gone: false/, '崩れる床の、消えるまで'), back: pick(play, /st\.gone = true; st\.back = ([\d.]+)/, '崩れる床の、戻るまで'),
  pit: pick(play, /w\.dmgOf\((\d+), true\); \/\/ 穴に落ちた傷/, '穴の傷'), spike: pick(play, /w\.dmgOf\((\d+), true\); \/\/ トゲの傷/, 'トゲの傷'),
  geyser: pick(play, /GEYSER_H = T \* (\d+)/, '噴き出し口の高さ'),
};
const springUp = (MOVE.SPRING ** 2) / (2 * MOVE.GRAV) / T;

// 説明の無い物があったら止める
const NOTE = {
  '.': '空き', '#': '固い地面。下・横・上から当たる', '=': '下から跳びぬけて上に乗れる、うすい床。下を押しながらジャンプで、下へ降りられる',
  '^': `ふれると ${N.spike} の傷を受けて、はね上がる。中は通りぬけられる。固い床のすぐ上のマスに置く`, B: '打撃か弾で壊れる固いブロック。壊れたら戻らない',
  '~': 'すべる地面。止まりにくい。坂のすぐ下に敷くと、立っていても いきおいよく すべる坂になる',
  C: `乗って ${N.shake} 秒で落ちて消え、${N.back} 秒で戻る。1マスずつ別に崩れる。走りぬければ落ちない。ここへは、やられた後に戻らない`,
  G: '門。スイッチ（switch）をたたくと、ステージの全部の門が、いっせいに開く・閉まる',
};
const PUT = {
  start: 'はじまりの場所。1つだけ。必ず要る', goal: 'ここにふれるとクリア。1つだけ', checkpoint: 'ふれると、やられた後の戻り場所になる。色の入・切も覚える',
  sign: '近づくと text が出る。1行は全角20字まで、2行まで（改行は \\n）',
  spring: `乗ると、高く跳ね上がる（およそ ${f1(springUp)} マス）。`, lift: '左右に往復する床。dist は動くマス数。上からだけ乗れる。幅3', liftv: '上下に往復する床。dist は動くマス数（上が＋）。幅3',
  switch: '打撃か弾を当てると、門（G）を開け閉めする', geyser: `1.5秒休む → 0.6秒 泡で知らせる → 1.1秒 真上へ ${N.geyser} マス噴く（ふれると 12 の傷）`,
  coin: '金貨。道しるべに使う', ramen: '体力を35％回復', drink: '必殺技のゲージ＋1', tea: '全回復', tarako: '強い弾を12発', kiku: '経験値30', chest: 'たたくと開く。金貨と、道具が1つ出る',
};
const FLY = new Set(['squid', 'jelly', 'puffer', 'flyfish', 'seahorse', 'clione', 'boss2', 'boss4']);
const need = (v, what) => { if (!v) throw new Error(`説明が無い：${what}（make-stage-guide.mjs の NOTE・PUT か、stage-parts.js の note を書く）`); return v; };
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map((r) => `| ${r.map((c) => String(c).replaceAll('|', '／')).join(' | ')} |`)].join('\n');
const propText = (d) => Object.entries(d.props || {}).map(([k, p]) => (p.type === 'num' ? `\`${k}\` ${p.label}：${p.min}〜${p.max}（省くと ${p.default}）` : p.type === 'pick' ? `\`${k}\` ${p.label}：${p.options.map(([v, n]) => `\`"${v}"\` ${n}`).join('、')}（省くと \`"${p.default}"\`）` : `\`${k}\` ${p.label}`)).join('<br>');
const json = (o) => JSON.stringify(o);

// 塗る指示のデータを、読みやすい行に分けて書く（1行に、いくつかずつ）
function pretty(d) {
  const chunk = (a, n) => { const out = []; for (let i = 0; i < a.length; i += n) out.push(`    ${a.slice(i, i + n).map(json).join(', ')}`); return out.join(',\n'); };
  const { draw, ents, ...head } = d;
  return `{\n  ${json(head).slice(1, -1)},\n  "draw": [\n${chunk(draw, 6)}\n  ],\n  "ents": [\n${chunk(ents, 4)}\n  ]\n}`;
}

const SAMPLE = {
  version: 2, name: '見本：赤い橋', theme: 'shimokita', w: 40, h: 14,
  draw: [['#', 0, 11, 39, 13], ['.', 14, 11, 19, 13], ['R', 14, 11, 19, 11], ['slope', 24, 10, 3, 'J', '#', 10], ['#', 27, 8, 39, 10]],
  ents: [{ t: 'start', x: 2, y: 10 }, { t: 'sign', x: 5, y: 10, text: '赤い玉に弾を当てると、\n橋が出る。' }, { t: 'orb', x: 11, y: 8, color: 'r', by: 'both', sec: 0 }, { t: 'coin', x: 15, y: 9, repeat: [4, 1, 0] }, { t: 'orb', x: 22, y: 8, color: 'r', by: 'both', sec: 0 }, { t: 'goal', x: 36, y: 7 }],
};
async function sampleOk() {
  const raw = expandDraw(SAMPLE), r = await checkStage(normalizeLevel(raw), { raw });
  const ng = r.items.filter((i) => i.lv !== 'ok');
  if (ng.length || !r.reach?.ok) throw new Error(`見本が検査に通らない：${ng.map((i) => i.text).join(' / ')}`);
}

const ents = Object.entries(ENT_DEFS).filter(([, d]) => !d.hidden);
const at = (d) => `${d.w}×${d.h}`;
const jt = jumpTable(), cell = (n) => (n < 0 ? '届かない' : n === 0 ? '0（となりへ上がるだけ）' : `${n}マス`);
const BLOCKS = {
  上限: () => table(['項目', '値'], [
    ['`version`', LEVEL_VERSION], ['`w`（幅）', `${L.minW}〜${L.maxW} マス`], ['`h`（高さ）', `${L.minH}〜${L.maxH} マス`], ['幅×高さ', `${L.maxCells} まで`], ['置く物（`repeat` を広げたあとの数）', `${L.maxEnts} まで`],
    ['`name`', '40字まで（題名らしく、16字くらいまでが読みやすい）'], ['画面に見える範囲', `横 約${f1(1280 / ZOOM / T)} マス × 縦 約${f1(720 / ZOOM / T)} マス。自機は、画面の横のまん中あたり`],
  ]),
  舞台: () => table(['`theme`', '名前'], Object.entries(THEMES).map(([k, v]) => [`\`${k}\``, v.name])),
  マス: () => table(['文字', '名前', 'ふるまい'], TILE_DEFS.map((t) => [`\`${t.ch}\``, t.ch === '.' ? '空き' : t.name, need(t.note || NOTE[t.ch], `マス ${t.ch}`)])),
  仕組み: () => table(['`t`', '名前', '大きさ', 'ふるまい', '値'], ents.filter(([, d]) => d.group === 'system' || d.group === 'gimmick').map(([k, d]) => [`\`${k}\``, d.name, at(d), need(d.note || PUT[k], k), propText(d) || 'なし'])),
  拾う物: () => table(['`t`', '名前', 'ふるまい'], ents.filter(([, d]) => d.group === 'item').map(([k, d]) => [`\`${k}\``, d.name, need(PUT[k], k)])),
  敵: () => table(['`t`', '名前', '大きさ', '体力', '置き方', '動き', '倒し方'], ents.filter(([, d]) => d.group === 'enemy').map(([k, d]) => [`\`${k}\``, d.name, at(d), ENEMY_DEFS[k].hp, k === 'star' ? '真上2〜8マスに天井' : FLY.has(k) ? '宙' : '床の上', ...need(DEX_NOTE[k], `敵 ${k}`)])),
  体: () => {
    const c = CHARACTERS.map((ch) => ch.stats || {});
    return table(['事', '数字'], [
      ['自機の体（いちばん大きいキャラ）', `幅 ${f1(BODY.w / T)} マス、高さ ${f1(BODY.h / T)} マス。**通り道は、高さ3マス以上あける**`],
      ['走る速さ', `1秒に ${f1(MOVE.RUN / T)} マス（キャラによって ${f1(Math.max(...c.map((s) => s.run ?? 1)))} 倍まで）。3マスほどで、いちばん速くなる`],
      ['1回のジャンプの高さ', `${f1(MOVE.JUMP ** 2 / (2 * MOVE.GRAV) / T)} マス（**登れるのは2マスまで**）。滞空は約 ${f1((2 * MOVE.JUMP) / MOVE.GRAV)} 秒`],
      ['ばねの高さ', `約 ${f1(springUp)} マス（**5マス上の床まで**）`],
      ['上向きの風', `1秒に ${f1(-MOVE.WIND_UP / T)} マスずつ上がる`], ['横向きの風', `1秒に ${f1(MOVE.WIND_SIDE / T)} マス分、押される`],
      ['弾の高さ（立って撃つ）', `足もとから ${f1(MOVE.SHOT_H[0] / T)}〜${f1(MOVE.SHOT_H[1] / T)} マス（キャラでちがう）。届くのは約 ${f1(MOVE.SHOT_RANGE / T)} マス（いちばん遠くまで届くキャラは、約 ${f1(farShot / T)} マス）。斜め・真上にも撃てる`],
      ['穴に落ちたとき', `${N.pit} の傷を受けて、最後に立っていた動かない床へ戻る（やられた扱いではない）`],
      ['体力が無くなったとき', '最後にふれた中間の鐘へ戻る。残機が無くなると、ゲームオーバー'],
    ]);
  },
  跳ぶ表: () => `${table(['渡った先の高さ', '1回のジャンプで跳べる幅', '二段跳び（覚えた人だけ）'], jt.map((r) => [r.rise > 0 ? `${r.rise}マス上` : r.rise < 0 ? `${-r.rise}マス下` : '同じ高さ', cell(r.one), cell(r.two)]))}\n\n頭の上の空きが少ないと、跳べる幅がへる（同じ高さへ渡るとき）：${[3, 4, 5].map((h) => `空き${h}マスなら ${cell(widest(0, { head: h })) === '0（となりへ上がるだけ）' ? '跳べない' : cell(widest(0, { head: h }))}`).join('、')}。**跳ばせる所の上は、5マス以上あける**。`,
  時間: () => table(['事', '秒'], [['崩れる床が、乗ってから消えるまで', N.shake], ['崩れる床が、消えてから戻るまで', N.back], ['出たり消えたりする床（t と T が入れかわる間）', BEAT], ['1マス走る', (T / MOVE.RUN).toFixed(2)], ['10マス走る', f1((T * 10) / MOVE.RUN)]]),
  すべり: () => table(['坂', '何も押さない', 'しゃがむ（いちばん速いとき。走りは1秒に ' + f1(MOVE.RUN / T) + ' マス）'], [
    ['ゆるい坂（`12` `34`）', '動かない', `1秒に ${f1(SLIDE.soft.max / T)} マス`],
    ['急な坂（`J` `L`）', `1秒に ${f1(SLIDE.drift / T)} マスずつ流される（左右を入れれば、止まれる・登れる）`, `1秒に ${f1(SLIDE.hard.max / T)} マス`],
    ['すべる坂（すぐ下が `~`）', `すべる（1秒に ${f1(pick(read('player.js'), /SLIDE_MAX = (\d+)/, 'すべる坂の速さ') / T)} マスまで）。急なら登れない`, `1秒に ${f1(SLIDE.slick.max / T)} マス`],
  ]),
  戻らない床: () => `やられた後・落ちた後に戻る場所にならない床：\`${[...UNSTEADY].join('` `')}\` と、動く床・すり抜け床（\`=\`）。最後に立っていた所・中間の鐘の所が、出てきた床や門でふさがっているときは、近くの別の地面へ戻る（出たり消えたりする物が体に重なる所は、ほかに地面があれば選ばれない）。`,
  検査: () => `見ている物：\n${REACH_NOTES.seen.map((s) => `- ${s}`).join('\n')}\n\n見ていない物（人が遊んで確かめる）：\n${REACH_NOTES.unseen.map((s) => `- ${s}`).join('\n')}\n\n言い切るとき・言い切らないとき：\n${REACH_NOTES.sure.map((s) => `- ${s}`).join('\n')}`,
  見本: () => `\`\`\`json\n${pretty(SAMPLE)}\n\`\`\``,
  手本: () => TRICKS.map((t, i) => `### 手本${i + 1}「${t.name}」（${t.draw().w}×${t.draw().h}、めやす ${t.par} 秒）\n\n- **主題**：${t.design.主題}\n- **区間**：\n${t.design.区間.map((s) => `  - ${s}`).join('\n')}\n- **気をつけた事**：\n${t.design.気をつけた事.map((s) => `  - ${s}`).join('\n')}\n\n\`\`\`json\n${pretty(t.draw())}\n\`\`\``).join('\n\n'),
};

await sampleOk();
const src = fs.readFileSync(FILE, 'utf8'), nl = src.includes('\r\n') ? '\r\n' : '\n';
const used = new Set();
const out = src.replaceAll('\r\n', '\n').replace(/<!-- 自動:(\S+) -->\n[\s\S]*?<!-- \/自動 -->/g, (_, k) => {
  if (!BLOCKS[k]) throw new Error(`知らない囲み：${k}`);
  used.add(k);
  return `<!-- 自動:${k} -->\n${BLOCKS[k]()}\n<!-- /自動 -->`;
});
const lost = Object.keys(BLOCKS).filter((k) => !used.has(k));
if (lost.length) throw new Error(`手引きに囲みが無い：${lost.join('、')}`);
if (process.argv.includes('--check')) {
  if (out !== src.replaceAll('\r\n', '\n')) { console.log('✖ 手引きが、いまのコードとずれている。node tools/make-stage-guide.mjs で作り直す'); process.exitCode = 1; } else console.log(`○ 手引きの数字とカタログは、いまのコードと同じ（囲み ${used.size} か所）`);
} else { fs.writeFileSync(FILE, out.replaceAll('\n', nl)); console.log(`手引きを作り直した（囲み ${used.size} か所、${out.length} 字）`); }
