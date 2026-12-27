// はじめから入っているステージ。小さな組み立て関数で地形を書く（エディタと同じデータ形式になる）。
// ステージ名・文章はすべて仮。
import { reachable, sealSpots, cellSpot } from './seals.js';
import { powerOfIndex, MODE_POWER } from './balance.js';
import { reliefOf } from './relief.js';
import { CHAPTER2 } from './chapter2.js';

function builder(name, theme, h = 14, baseGround = 12) {
  const cols = [];
  const ents = [];
  const later = [];
  let gy = baseGround; // 地面のいちばん上の行
  const b = {
    get cur() { return cols.length; },
    get gy() { return gy; },
    // 地面を n 列。top に '~' を渡すと、いちばん上だけぬるぬる床になる。
    ground(n, top = '#') { for (let i = 0; i < n; i += 1) { const c = new Array(h).fill('.'); for (let y = gy; y < h; y += 1) c[y] = '#'; c[gy] = top; cols.push(c); } return b; },
    // 動く床（幅3マス）。dx 列先に左端を置く。up=0 で地面と同じ高さ。dist マス動く（vertical なら上へ、そうでなければ右へ）。
    lift(dx, up, dist, vertical = false) { ents.push({ t: vertical ? 'liftv' : 'lift', x: cols.length + dx, y: gy - up, dist: String(dist) }); return b; },
    // 穴を n 列
    gap(n) { for (let i = 0; i < n; i += 1) cols.push(new Array(h).fill('.')); return b; },
    up(k = 1) { gy -= k; return b; },
    down(k = 1) { gy += k; return b; },
    // いまの位置から dx 列先、地面から up タイル上に、長さ len のタイルを置く
    plat(dx, up, len, ch = '=') { const x0 = cols.length + dx, y = gy - up; later.push(() => { for (let i = 0; i < len; i += 1) if (cols[x0 + i] && y >= 0 && y < h) cols[x0 + i][y] = ch; }); return b; },
    // 四角く置く（壊せるブロックの壁など）
    box(dx, up, w, hh, ch = 'B') { const x0 = cols.length + dx, y0 = gy - up; later.push(() => { for (let i = 0; i < w; i += 1) for (let j = 0; j < hh; j += 1) if (cols[x0 + i] && y0 - j >= 0) cols[x0 + i][y0 - j] = ch; }); return b; },
    // 地面の上のトゲ（直前の n 列）
    spikes(dx, n) { return b.plat(dx, 1, n, '^'); },
    // 配置物。dx 列先、地面から up タイル上
    ent(t, dx = 0, up = 0, props = {}) { ents.push({ t, x: cols.length + dx, y: gy - 1 - up, ...props }); return b; },
    // 金貨を横に n 枚
    coins(dx, up, n) { for (let i = 0; i < n; i += 1) b.ent('coin', dx + i, up); return b; },
    done() {
      for (const f of later) f();
      const tiles = [];
      for (let y = 0; y < h; y += 1) tiles.push(cols.map((c) => c[y]).join(''));
      return { version: 1, name, theme, w: cols.length, h, tiles, ents: ents.filter((e) => e.x >= 0 && e.x < cols.length && e.y >= 0) };
    },
  };
  return b;
}

function stage1() {
  const b = builder('第一話　下北沢の夕暮れ', 'shimokita');
  b.ent('start', 2).ent('sign', 5, 0, { text: '←→ で移動、Z でジャンプ。\nX を連打すると攻撃がつながる。' });
  b.ground(12).coins(-4, 2, 3);
  b.ent('slime', 2).ent('slime', 6).ground(10);
  b.ent('sign', 0, 0, { text: 'C で「念」を飛ばす。\nShift でダッシュ。ダッシュ中は攻撃をすり抜ける。\nダッシュ中に X で、すべりこみ蹴り。' }).ground(4);
  b.up(1).ground(5).coins(-4, 1, 3).up(1).ent('octo', 2).ground(7).down(2);
  b.plat(1, 3, 3).coins(1, 4, 3).ent('sign', 1, 0, { text: '↓ でしゃがむ。\nしゃがんで C を押すと、弾が低く飛ぶ。\nしゃがんで X で、足払い。' }).ground(6).ent('slime', -3);
  b.gap(3).plat(-3, 0, 3, '=').ground(4).ent('checkpoint', -2);
  b.ent('sign', 1, 0, { text: '木箱は攻撃でこわせる。宝箱もたたくと開く。' }).ground(4);
  b.box(0, 1, 1, 3).box(1, 1, 1, 3).ground(3).ent('chest', 1).ground(5);
  // 墨の関所：飛んでくる墨を3つ消すと、門が開く（墨は弾でも打撃でも消せる、を一度やってもらう）。門は画面の上まで。
  b.ent('sign', 1, 0, { text: '飛んでくる墨は、C の念でも X の打撃でも消せる。\n3つ消すと、門が開く。' }).ground(7);
  b.box(0, 1, 1, 12, 'G').ground(5).ent('inkpost', -3);
  // 出張布教所：金貨で二段跳びを授かり、3マスの壁を越える（金貨で技が増える、を一度やってもらう）。
  // 壁は、ひと跳び（約2.5マス）では越えられず、二段跳び（約4.4マス）なら越えられる高さ。
  b.ground(7).ent('stall', -5).ent('sign', -2, 0, { text: '空中で、もう一度 Z を押すと、二段跳び。\nこの壁は、二段跳びで越える。' });
  b.box(0, 1, 2, 3, '#').ground(2).coins(-2, 4, 2).ground(3);
  b.ent('squid', 2).ent('slime', 5).ground(9).ent('tarako', -4, 1);
  b.ent('sign', 1, 0, { text: 'たらこを拾うと、C が三方向のたらこ弾になる。' }).ground(5);
  b.up(2).ground(4).ent('octo', -2).down(2).ground(3).gap(2).ground(3).spikes(-2, 2).ground(4);
  b.ent('sign', 1, 0, { text: 'V で必殺「満足波」（青いゲージを1本使う）。\nゲージが3本たまったら B で奥義。' }).ground(4).ent('drink', -1, 1);
  b.ent('snail', 3).ground(8).ent('sign', -6, 0, { text: 'よろい貝は殻にこもると攻撃をはじく。\n必殺技や重い一撃なら通る。' });
  b.ent('slime', 2).ent('slime', 4).ent('octo', 6).ent('squid', 8).ent('slime', 10).ground(14).ent('ramen', -2, 1);
  b.plat(-12, 3, 4).coins(-12, 4, 4);
  b.ground(4).ent('goal', -2);
  b.ground(3);
  return b.done();
}

function stage2() {
  const b = builder('第二話　ネオサイタマの屋上', 'neosaitama');
  b.ent('start', 2).ground(8).coins(-3, 1, 3);
  b.gap(2).ground(5).ent('octo', -3).gap(3).plat(-3, 1, 3).coins(-3, 3, 3);
  b.up(2).ground(6).ent('squid', -3).ent('tarako', -5, 1).gap(3).down(1).ground(5).ent('slime', -3).ent('slime', -2);
  b.plat(0, 3, 3).plat(4, 5, 3).coins(4, 6, 3).plat(8, 3, 3).ent('chest', 9, 3);
  b.gap(4).down(1).ground(7).spikes(-5, 2).ent('octo', -2).ent('checkpoint', -1);
  b.up(1).ground(3).up(1).ground(3).up(1).ground(4).ent('snail', -3).coins(-9, 2, 3);
  b.gap(3).plat(-3, -1, 3).down(3).ground(6).ent('squid', -4).ent('squid', -1).ent('drink', -3, 1);
  b.box(0, 1, 2, 4, 'B').ground(2).ground(6).ent('octo', -4).ent('octo', -2).ent('kiku', -3, 2);
  b.gap(2).plat(-2, 2, 2).gap(2).plat(-2, 3, 2).gap(2).plat(-2, 2, 2).coins(-6, 5, 6);
  b.ground(8).ent('checkpoint', -6).ent('ramen', -4, 1);
  b.ent('slime', 2).ent('slime', 4).ent('slime', 6).ent('squid', 5).ent('snail', 9).ent('octo', 12).ground(16);
  b.plat(-14, 3, 4).plat(-8, 4, 4).coins(-8, 5, 4).ent('tarako', -13, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage3() {
  const b = builder('第三話　黒と金の大聖堂', 'cathedral', 16, 14);
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('slime', -2);
  b.up(1).ground(4).up(1).ground(4).ent('snail', -3).up(1).ground(5).ent('squid', -2).coins(-4, 2, 3);
  b.gap(3).plat(-3, 1, 3).down(3).ground(6).spikes(-4, 2).ent('octo', -1);
  b.plat(0, 3, 3).plat(4, 5, 3).plat(0, 7, 3).ent('chest', 1, 7).ent('tea', 5, 5);
  b.ground(8).ent('octo', -6).ent('octo', -3).ent('checkpoint', -1);
  b.box(0, 1, 1, 5, 'B').box(1, 1, 1, 5, 'B').ground(2);
  b.ent('slime', 2).ent('slime', 3).ent('slime', 5).ent('slime', 6).ent('squid', 4).ent('squid', 8).ent('snail', 10).ground(14).ent('drink', -8, 1).ent('tarako', -3, 1);
  b.gap(2).plat(-2, 1, 2).gap(2).plat(-2, 2, 2).up(2).ground(6).ent('kiku', -4, 1).ent('kiku', -3, 1).ent('octo', -2);
  b.down(2).ground(4).ent('checkpoint', -2).ent('ramen', -1, 1).ent('drink', -3, 1);
  b.ent('sign', 0, 0, { text: 'この先、ぬるぬるの親玉。\nゲージをためて奥義をたたき込もう。' }).ground(3);
  // ボスの広間
  b.ground(26).ent('boss', -9).plat(-24, 3, 3).plat(-18, 4, 3).plat(-6, 3, 3);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

function stage4() {
  const b = builder('第四話　商店街ぬるぬる祭り', 'shimokita');
  b.ent('start', 2).ground(8).coins(-4, 1, 3);
  b.ent('slime', 2).ent('slime', 4).ent('slime', 6).ent('octo', 9).ground(12);
  b.up(1).ground(4).ent('squid', -2).up(1).ground(4).coins(-3, 1, 3).down(2);
  b.ground(7).spikes(-5, 2).ent('tarako', -1, 1);
  b.gap(3).plat(-3, 1, 3).ground(5).ent('checkpoint', -3);
  b.ent('sign', 0, 0, { text: 'でかいのが来る。\n↑＋攻撃で打ち上げて、空中で追いかけよう。' }).ground(3);
  b.ground(16).ent('bigslime', -9).ent('slime', -13).ent('slime', -4).plat(-14, 3, 3).coins(-14, 4, 3);
  b.box(0, 1, 2, 3).ground(2).ent('chest', 1).ground(4);
  b.up(1).ground(5).ent('octo', -3).ent('jelly', -1).gap(3).plat(-3, 0, 3).coins(-3, 2, 3);
  b.down(1).ground(8).ent('snail', -5).ent('drink', -2, 1).ent('checkpoint', -7);
  b.gap(2).plat(-2, 1, 2).gap(2).plat(-2, 2, 2).gap(2).plat(-2, 1, 2).coins(-6, 4, 6);
  b.ground(18).ent('bigslime', -12).ent('bigslime', -6).ent('squid', -9).ent('octo', -3).ent('ramen', -15, 1).plat(-10, 3, 4).ent('kiku', -9, 4).ent('kiku', -8, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}
function stage5() {
  const b = builder('第五話　屋上の飛び石', 'neosaitama');
  b.ent('start', 2).ground(7).coins(-3, 1, 3);
  b.gap(3).plat(-3, 1, 2).ground(4).ent('squid', -2);
  b.gap(2).ground(3).gap(2).ground(3).ent('octo', -2).gap(3).plat(-3, 0, 3).coins(-3, 2, 3);
  b.up(1).ground(6).ent('snail', -4).ent('drink', -1, 1);
  b.up(1).ground(4).ent('squid', -3).ent('squid', -1).up(1).ground(4).ent('checkpoint', -2);
  b.gap(2).down(1).ground(3).gap(2).down(1).ground(3).ent('slime', -2).gap(2).down(1).ground(6).ent('octo', -3).ent('tarako', -1, 1);
  b.ground(16).ent('bigocto', -7).ent('jelly', -11).ent('squid', -3).plat(-14, 3, 3).plat(-5, 3, 3).ent('ramen', -13, 4);
  b.box(0, 1, 2, 4).ground(2).ground(6).ent('chest', -4).ent('checkpoint', -2);
  b.gap(2).plat(-2, 2, 2).gap(2).plat(-2, 2, 2).gap(2).plat(-2, 1, 2).coins(-6, 4, 6);
  b.ground(7).spikes(-5, 2).ent('squid', -2);
  b.up(1).ground(14).ent('slime', -12).ent('slime', -10).ent('bigsnail', -8).ent('octo', -3).ent('kiku', -5, 2).ent('kiku', -4, 2);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}
function stage6() {
  const b = builder('第六話　大聖堂の奥', 'cathedral', 16, 14);
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('octo', -2);
  b.ground(12).ent('slime', -10).ent('slime', -8).ent('bigslime', -5).ent('squid', -9).ent('jelly', -2);
  b.up(1).ground(4).up(1).ground(5).ent('snail', -3).coins(-4, 2, 3);
  b.gap(3).plat(-3, 0, 3).ground(5).ent('checkpoint', -3).ent('tea', -1, 1);
  b.box(0, 1, 2, 5).ground(2);
  b.ground(15).ent('bigsnail', -9).ent('octo', -12).ent('octo', -3).plat(-13, 3, 3).ent('tarako', -12, 4);
  b.down(2).ground(7).spikes(-5, 2).ent('squid', -2);
  b.gap(2).plat(-2, 1, 2).gap(2).plat(-2, 2, 2).up(2).ground(5).ent('kiku', -3, 1).ent('kiku', -2, 1).ent('checkpoint', -4);
  b.ground(14).ent('bigocto', -7).ent('slime', -10).ent('slime', -3).ent('squid', -8).ent('jelly', -5);
  b.down(2).ground(5).ent('checkpoint', -3).ent('ramen', -1, 1).ent('drink', -2, 1);
  b.ent('sign', 0, 0, { text: '親玉が、手下を連れて待っている。\nお茶の時間（↓＋必殺）で体力を戻せる。' }).ground(3);
  // ボスの広間（手下つき）
  b.ground(28).ent('boss2', -9).ent('bigslime', -21).ent('octo', -17).plat(-26, 3, 3).plat(-19, 4, 3).plat(-6, 3, 3);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

// ---- 第七話〜第九話：しかけと、新しい敵（名前・文章・並びはすべて仮） ----
function stage7() {
  const b = builder('第七話　路地裏のからくり', 'shimokita');
  b.ent('start', 2).ent('sign', 5, 0, { text: 'ばねに乗ると、高く跳ねる。\n跳ねたあとは、空中の技がもう一度使える。' });
  b.ground(11).coins(-4, 1, 3).ent('spring', -1);
  // ばねでないと登れない段
  b.up(4).ground(7).coins(-6, 1, 3).ent('slime', -2).down(4);
  b.ent('sign', 1, 0, { text: 'はさみガニは、はさみで正面をふせぐ。\n後ろへ回るか、重い一撃で。' }).ground(10).ent('crab', -4);
  b.ent('sign', 1, 0, { text: 'ひびの入った床は、乗るとすぐ崩れる。\n止まらずに渡ろう。' }).ground(4);
  b.gap(6).plat(-6, 0, 6, 'C').coins(-5, 2, 4);
  b.ground(8).ent('checkpoint', -7).ent('crab', -4).ent('slime', -1);
  b.ent('sign', 1, 0, { text: '動く床は、上からだけ乗れる。\n↓ と Z で、下へ降りる。' }).ground(4);
  b.gap(8).lift(-8, 0, 5).coins(-6, 2, 4);
  b.ground(9).ent('sign', -8, 0, { text: 'つぼウツボは、近づくとかみついてくる。\nしゃがめば、頭の上を通る。\n伸びきった所が、ねらい目。' }).ent('eel', -4);
  // ばねで上の足場へ（宝箱）
  b.ground(6).ent('spring', -5).plat(-3, 5, 3).ent('chest', -2, 5).coins(-3, 6, 3);
  b.ground(7).ent('crab', -5).ent('octo', -2);
  // トゲの上を、崩れる足場で渡る
  b.ground(9).spikes(-8, 7).plat(-8, 2, 2, 'C').plat(-5, 3, 2, 'C').plat(-2, 2, 2, 'C');
  b.ground(5).ent('checkpoint', -3).ent('ramen', -1, 1);
  // 上下に動く床で、上の段へ
  b.gap(3).lift(-3, 0, 4, true).up(4).ground(9).ent('eel', -6).ent('crab', -3).coins(-8, 1, 3).down(4);
  b.ground(3);
  b.ground(17).ent('crab', -13).ent('eel', -9).ent('squid', -10).ent('crab', -5).ent('slime', -2).plat(-15, 3, 3).ent('tarako', -14, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage8() {
  const b = builder('第八話　ぬるぬる高架', 'neosaitama');
  b.ent('start', 2).ground(8).coins(-3, 1, 3);
  b.ent('sign', 0, 0, { text: 'ぬるぬるの床は、すべって止まりにくい。\n早めに向きを変えよう。' }).ground(3);
  b.ground(9, '~').ent('slime', -6).ent('slime', -2).coins(-8, 1, 3);
  b.gap(2).ground(5, '~').gap(2).ground(5).ent('octo', -2);
  b.ent('sign', 1, 0, { text: 'やりトビウオは、ねらってから突っこむ。\n赤い線が見えたら、しゃがむか跳ぶ。' }).ground(4);
  b.ground(13).ent('flyfish', -7).ent('flyfish', -2, 1).coins(-10, 1, 3);
  b.ground(4).ent('checkpoint', -3);
  b.ent('sign', 0, 0, { text: '貝の口から、墨が噴き出す。\n泡が出たら、次に噴く。\n止んだすきに通ろう。' }).ground(3);
  b.ground(10).ent('geyser', -9).ent('geyser', -7).ent('geyser', -5).ent('geyser', -3).coins(-8, 4, 2).coins(-4, 4, 2);
  b.ground(8).ent('sign', -7, 0, { text: 'はりふぐは、近づくとふくらむ。\nトゲが飛んだあと、しぼんだ所がねらい目。' }).ent('puffer', -3);
  // 上下に動く床で屋上へ。ふじつぼ砲が待っている
  b.gap(3).lift(-3, 0, 3, true).up(3).ground(11).ent('sign', -10, 0, { text: 'ふじつぼ砲は、口を閉じている間はかたい。\n墨の弾は、攻撃で落とせる。' }).ent('turret', -3).ent('tarako', -7, 1);
  b.gap(8).lift(-8, 0, 5).ent('flyfish', -4, 1);
  b.ground(6).ent('checkpoint', -4).ent('drink', -2, 1);
  // すべる床の先にトゲ
  b.ground(8, '~').spikes(-4, 2).ent('puffer', -7, 1);
  b.gap(2).ground(4, '~').ent('geyser', -2).gap(2).ground(4).ent('ramen', -2, 1);
  b.down(3).ground(16).ent('turret', -3).ent('puffer', -11, 1).ent('octo', -8).ent('flyfish', -6, 1).ent('slime', -13).plat(-14, 3, 3).ent('kiku', -13, 4).ent('kiku', -12, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage9() {
  const b = builder('第九話　地下水路の門', 'cathedral', 16, 14);
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('crab', -2);
  b.ent('sign', 1, 0, { text: '玉のスイッチをたたくと、鉄の門が開く。\nもう一度たたくと閉じる。弾でも動く。' }).ground(6).ent('switch', -2);
  // 門1：開けて通る
  b.ground(1).box(-1, 1, 1, 9, 'G');
  b.ground(9).ent('eel', -6).ent('slime', -2).coins(-8, 1, 3);
  // 門の橋：閉じている間だけ渡れる
  b.ent('sign', 1, 0, { text: '門は、閉じていれば足場になる。\n手前のスイッチで閉じてから渡ろう。' }).ground(5).ent('switch', -2);
  b.gap(5).plat(-5, 0, 5, 'G');
  // 門2：渡った先のスイッチで開ける
  b.ground(5).ent('switch', -3).ent('checkpoint', -4).box(-1, 1, 1, 9, 'G');
  b.ground(12).ent('turret', -3).ent('puffer', -8, 1).coins(-10, 1, 3);
  // 高い所のスイッチ：ばねで跳ぶか、上へ撃つ（↑＋C）
  b.ent('sign', 1, 0, { text: '高い所のスイッチは、ばねで跳んでたたく。\n↑ と C で、上へ撃てる。' }).ground(7).ent('spring', -4).plat(-3, 5, 2).ent('switch', -2, 5);
  // 長い門の橋（スイッチは上）
  b.gap(6).plat(-6, 0, 6, 'G');
  b.ground(6).ent('crab', -3).ent('drink', -1, 1);
  // 門3：スイッチは門の向こう。すき間から弾で撃つ
  b.ent('sign', 1, 0, { text: 'スイッチが門の向こうにある。\n格子のすき間から、弾で撃とう。' }).ground(4);
  b.ground(1).box(-1, 1, 1, 9, 'G').ground(3).ent('switch', -2);
  b.ground(5).ent('checkpoint', -3).ent('ramen', -1, 1);
  // 動く床と噴き出し口
  b.gap(9).lift(-9, 0, 6).plat(-5, -1, 1, '#').ent('geyser', -5, -1);
  b.ground(8).ent('eel', -5).ent('flyfish', -3, 1);
  // 崩れる床の階段で上へ
  b.gap(2).plat(-2, 1, 2, 'C').gap(2).plat(-2, 2, 2, 'C').up(3).ground(8).ent('crab', -5).ent('kiku', -3, 1).ent('kiku', -2, 1).down(3);
  b.ground(4).ent('checkpoint', -2).ent('tea', -1, 1);
  b.ent('sign', 0, 0, { text: 'この先、ぬるぬるの群れ。\nゲージをためて、まとめて片づけよう。' }).ground(3);
  b.ground(24).ent('bigsnail', -15).ent('turret', -3).ent('crab', -19).ent('crab', -8).ent('puffer', -12, 1).ent('flyfish', -6, 1).ent('eel', -22).plat(-21, 3, 3).plat(-11, 4, 3).ent('tarako', -10, 5);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

// ---- 第十話〜第十二話：朝の港（2026-12-21 追加。名前・文章・並びはすべて仮） ----
// 屋根（地面から5マス上の固いタイル）の真下に置いたヒトデは、屋根の裏に張りつく。
function stage10() {
  const b = builder('第十話　朝の港', 'harbor');
  b.ent('start', 2).ent('sign', 5, 0, { text: '朝の港に着いた。\nここの連中は、近づき方にこつがいる。' });
  b.ground(11).coins(-4, 1, 3).ent('slime', -2);
  b.ent('sign', 1, 0, { text: 'とげウニは、とげを立てている間、\nじかにたたくと、こちらが痛い。\n弾（C）で撃つか、ひと休みを待とう。' }).ground(11).ent('urchin', -4);
  b.ground(9).ent('urchin', -6).ent('crab', -2).coins(-8, 2, 3);
  b.ent('sign', 1, 0, { text: 'はりつきヒトデは、屋根の裏で眠っている。\n真下を通ると落ちてきて、転がって追ってくる。\n目を回した所が、ねらい目。' }).ground(4);
  b.ground(13).plat(-12, 5, 11, '#').ent('star', -9).ent('star', -4).coins(-10, 1, 4);
  b.ground(5).ent('checkpoint', -3);
  // 桟橋（すり抜け床）
  b.gap(4).plat(-4, 0, 4, '=').ground(4).ent('urchin', -2).gap(4).plat(-4, 0, 4, '=').coins(-4, 2, 4);
  b.ground(8).ent('chest', -6).ent('octo', -3);
  // 積み荷の箱を壊して進む。その先に、床で眠るヒトデ
  b.ground(3).box(-2, 1, 2, 3).ground(9).ent('star', -4).ent('slime', -2);
  b.up(2).ground(6).ent('urchin', -3).coins(-5, 1, 3).down(2);
  b.ground(4).ent('checkpoint', -2).ent('ramen', -1, 1);
  // 倉庫の軒下：ヒトデとウニ
  b.ground(16).plat(-15, 5, 14, '#').ent('star', -13).ent('urchin', -10).ent('star', -7).ent('crab', -4).ent('tarako', -11, 1);
  b.gap(3).lift(-3, 0, 3, true).up(3).ground(8).ent('squid', -4, 1).ent('kiku', -3, 1).ent('kiku', -2, 1).down(3);
  b.ground(14).ent('urchin', -11).ent('urchin', -7).ent('star', -9).ent('octo', -4).plat(-12, 3, 3).coins(-12, 4, 3);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage11() {
  const b = builder('第十一話　桟橋の朝市', 'harbor');
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('crab', -2);
  // 崩れる桟橋
  b.gap(7).plat(-7, 0, 7, 'C').coins(-6, 2, 5);
  b.ground(7).ent('urchin', -4).ent('flyfish', -2, 1);
  // 軒下のヒトデ、足もとはぬるぬる
  b.ground(12, '~').plat(-11, 5, 10, '#').ent('star', -8).ent('star', -4).coins(-9, 1, 3);
  b.ground(4).ent('checkpoint', -2);
  // 動く床で海を渡る。途中に、はりふぐ
  b.gap(9).lift(-9, 0, 6).ent('puffer', -4, 2).coins(-7, 2, 4);
  b.ground(8).ent('urchin', -5).ent('turret', -2);
  // ばねで、積み荷の上へ
  b.ground(6).ent('spring', -5).plat(-3, 5, 3).ent('chest', -2, 5).coins(-3, 6, 3);
  b.ground(10).ent('geyser', -8).ent('geyser', -5).ent('urchin', -3).coins(-8, 4, 2);
  b.ground(4).ent('checkpoint', -2).ent('drink', -1, 1);
  // トゲの上を、崩れる足場で渡る
  b.ground(10).spikes(-9, 8).plat(-9, 2, 2, 'C').plat(-6, 3, 2, 'C').plat(-3, 2, 2, 'C').ent('flyfish', -5, 3);
  // 倉庫の中：屋根つきの長い通路
  b.ground(18).plat(-17, 5, 16, '#').ent('star', -15).ent('urchin', -12).ent('star', -9).ent('eel', -6).ent('star', -3).ent('tarako', -13, 1);
  b.ground(4).ent('checkpoint', -2).ent('ramen', -1, 1);
  b.gap(3).lift(-3, 0, 4, true).up(4).ground(9).ent('urchin', -6).ent('crab', -3).coins(-8, 1, 3).down(4);
  b.ground(18).ent('bigslime', -12).ent('urchin', -15).ent('urchin', -5).ent('star', -8).ent('flyfish', -4, 1).ent('puffer', -10, 2).plat(-16, 3, 3).ent('kiku', -15, 4).ent('kiku', -14, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage12() {
  const b = builder('第十二話　大はさみの波止場', 'harbor');
  b.ent('start', 2).ground(9).coins(-4, 1, 3);
  b.ground(10).ent('urchin', -6).ent('star', -3);
  b.ground(12).plat(-11, 5, 10, '#').ent('star', -8).ent('crab', -5).ent('star', -3);
  b.gap(4).plat(-4, 0, 4, 'C').ground(6).ent('urchin', -3).ent('flyfish', -2, 1);
  b.ground(5).ent('checkpoint', -3).ent('ramen', -1, 1);
  b.up(1).ground(8).ent('crab', -5).ent('urchin', -2).down(1);
  b.ground(4).ent('checkpoint', -2).ent('tea', -1, 1).ent('drink', -3, 1);
  b.ent('sign', 0, 0, { text: 'この先、波止場の主。\nはさみを振り上げたら、離れるか後ろへ回ろう。\n突進のあとの息切れが、ねらい目。' }).ground(3);
  // ボスの広間
  b.ground(32).ent('boss3', -11).plat(-28, 3, 3).plat(-20, 4, 3).plat(-6, 3, 3);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

// 技を試す場所。敵は倒しても湧き直し、ゲージは自然にたまる（play.js の training）。
export function trainingLevel() {
  const b = builder('修行場', 'cathedral');
  b.ent('start', 3).ent('sign', 6, 0, { text: 'ここは修行場。敵は何度でも湧く。\nゲージは自然にたまるので、技を好きなだけ試そう。' });
  b.ground(34).plat(-22, 3, 4).plat(-12, 4, 4);
  b.ent('slime', -24).ent('slime', -21).ent('octo', -17).ent('snail', -12).ent('squid', -9, 2).ent('slime', -6);
  return b.done();
}

// ---- 夜の水族館（2026-12-21 追加。名前・並び・立て札の文は仮） ----
function stage13() {
  const b = builder('第十三話　夜の水族館', 'aquarium');
  b.ent('start', 2).ent('sign', 5, 0, { text: '閉館後の水族館。\n水槽から抜け出した連中が、うろついている。' });
  b.ground(11).coins(-4, 1, 3).ent('slime', -2);
  b.ent('sign', 1, 0, { text: 'たつのこは、頭の高さへ水でっぽうを撃つ。\n赤い線が見えたら、しゃがむ（↓）か、とびこえよう。\n近づくと、あわてて逃げる。' }).ground(12).ent('seahorse', -3);
  b.ground(9).ent('seahorse', -3).ent('crab', -6).coins(-8, 2, 3);
  b.ent('sign', 1, 0, { text: 'ふりむきクリオネは、見ている間は動かない。\n背中を向けると、頭を開いて追ってくる。\nふりむいて、たたこう。' }).ground(4);
  b.ground(13).ent('clione', -8).ent('clione', -3).coins(-10, 1, 4);
  b.ground(5).ent('checkpoint', -3);
  // ガラスの渡り板
  b.gap(4).plat(-4, 0, 4, '=').ground(4).ent('seahorse', -1).gap(4).plat(-4, 0, 4, '=').coins(-4, 2, 4);
  b.ground(8).ent('chest', -6).ent('octo', -3);
  // ひびの入ったガラスを割って進む
  b.ground(3).box(-2, 1, 2, 3).ground(10).ent('clione', -6).ent('jelly', -3, 1).ent('slime', -2);
  b.up(2).ground(6).ent('seahorse', -2).coins(-5, 1, 3).down(2);
  b.ground(4).ent('checkpoint', -2).ent('ramen', -1, 1);
  // 大水槽の前：前からたつのこ、後ろからクリオネ
  b.ground(18).ent('clione', -16).ent('seahorse', -8).ent('seahorse', -3).ent('crab', -11).ent('tarako', -13, 1).plat(-12, 3, 3).coins(-12, 4, 3);
  b.gap(3).lift(-3, 0, 3, true).up(3).ground(8).ent('jelly', -4, 1).ent('kiku', -3, 1).ent('kiku', -2, 1).down(3);
  b.ground(14).ent('clione', -12).ent('seahorse', -4).ent('urchin', -8).ent('octo', -6).plat(-10, 3, 3).coins(-10, 4, 3);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage14() {
  const b = builder('第十四話　大水槽の回廊', 'aquarium');
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('seahorse', -1);
  // 崩れるガラスの橋
  b.gap(7).plat(-7, 0, 7, 'C').coins(-6, 2, 5).ent('jelly', -3, 2);
  b.ground(7).ent('clione', -5).ent('urchin', -2);
  // ぬるぬるの床に、水でっぽう
  b.ground(12, '~').ent('seahorse', -8).ent('seahorse', -2).coins(-9, 1, 3).ent('crab', -5);
  b.ground(4).ent('checkpoint', -2);
  // 動く床で、深い水槽の上を渡る。後ろからクリオネ
  b.ent('clione', -1).gap(9).lift(-9, 0, 6).ent('puffer', -4, 2).coins(-7, 2, 4);
  b.ground(8).ent('urchin', -5).ent('turret', -2);
  // ばねで、展示台の上へ
  b.ground(6).ent('spring', -5).plat(-3, 5, 3).ent('chest', -2, 5).coins(-3, 6, 3);
  b.ground(10).ent('geyser', -8).ent('geyser', -5).ent('seahorse', -2).coins(-8, 4, 2);
  b.ground(4).ent('checkpoint', -2).ent('drink', -1, 1);
  // 珊瑚のトゲの上を、崩れる足場で渡る
  b.ground(10).spikes(-9, 8).plat(-9, 2, 2, 'C').plat(-6, 3, 2, 'C').plat(-3, 2, 2, 'C').ent('clione', -5, 3);
  // 天井の低い通路：ヒトデとたつのこ
  b.ground(18).plat(-17, 5, 16, '#').ent('star', -15).ent('seahorse', -11).ent('star', -8).ent('eel', -5).ent('clione', -2).ent('tarako', -13, 1);
  b.ground(4).ent('checkpoint', -2).ent('ramen', -1, 1);
  b.gap(3).lift(-3, 0, 4, true).up(4).ground(9).ent('seahorse', -5).ent('crab', -3).coins(-8, 1, 3).down(4);
  b.ground(18).ent('bigocto', -12).ent('clione', -16).ent('clione', -4).ent('seahorse', -7).ent('jelly', -9, 2).plat(-16, 3, 3).ent('kiku', -15, 4).ent('kiku', -14, 4);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

function stage15() {
  const b = builder('第十五話　ちょうちんの間', 'aquarium');
  b.ent('start', 2).ground(9).coins(-4, 1, 3);
  b.ground(10).ent('seahorse', -5).ent('clione', -2);
  b.ground(12).ent('clione', -10).ent('crab', -6).ent('seahorse', -2).plat(-8, 3, 3).coins(-8, 4, 3);
  b.gap(4).plat(-4, 0, 4, 'C').ground(6).ent('urchin', -3).ent('jelly', -2, 1);
  b.ground(5).ent('checkpoint', -3).ent('ramen', -1, 1);
  b.up(1).ground(8).ent('seahorse', -5).ent('clione', -2).down(1);
  b.ground(4).ent('checkpoint', -2).ent('tea', -1, 1).ent('drink', -3, 1);
  b.ent('sign', 0, 0, { text: 'この先、深海の主。\n口を閉じてためたら、突進が来る。\nダッシュ（Shift）ですり抜けるか、足場の上へ。\nまっくらになったら、提灯の明かりを目印に。' }).ground(3);
  b.ground(34).ent('boss4', -11).plat(-30, 3, 3).plat(-21, 4, 3).plat(-7, 3, 3);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

// ---- 第十六話〜第十八話：帰り道（2026-12-21 追加。名前・並び・立て札の文は仮） ----
// 新しい舞台・敵は無い。これまでの舞台に、港と水族館の敵と、門・ばね・動く床を組み合わせる。
function stage16() {
  const b = builder('第十六話　帰りの高架', 'neosaitama');
  b.ent('start', 2).ent('sign', 5, 0, { text: '帰り道。\n港と水族館の連中が、街まで出てきている。\nここからの敵は、これまでより手ごわい。' });
  b.ground(11).coins(-4, 1, 3).ent('urchin', -2);
  b.ground(10).ent('seahorse', -3).ent('crab', -6).ent('flyfish', -8, 2).coins(-8, 2, 3);
  // すべる床：後ろからクリオネ、まん中にトゲ、出口に水でっぽう
  b.ground(14, '~').ent('clione', -12).ent('urchin', -4).ent('seahorse', -1).spikes(-8, 1).coins(-10, 1, 3);
  // 崩れる橋。上にくらげ
  b.gap(5).plat(-5, 0, 5, 'C').ent('jelly', -3, 2).ground(5).ent('checkpoint', -3);
  // 看板の下（屋根）：ヒトデと、うにと、かに
  b.ground(16).plat(-15, 5, 14, '#').ent('star', -13).ent('seahorse', -9).ent('urchin', -7).ent('star', -4).ent('crab', -2).ent('tarako', -11, 1);
  // 動く床で、ビルの谷間を渡る。とびうおと、はりふぐ
  b.gap(9).lift(-9, 0, 6).ent('flyfish', -4, 2).ent('puffer', -2, 2).coins(-7, 2, 4);
  b.ground(9).ent('turret', -2).ent('puffer', -5, 1).ent('crab', -7);
  b.ground(4).ent('checkpoint', -2);
  // 墨の噴き出し口：後ろからクリオネ、先に水でっぽうと、うに
  b.ground(13).ent('clione', -12).ent('geyser', -10).ent('geyser', -7).ent('geyser', -4).ent('urchin', -2).ent('seahorse', -1).coins(-9, 4, 2);
  // ばねで、給水塔の上へ（回復は、ここにだけ置く）
  b.ground(6).ent('spring', -5).plat(-3, 5, 3).ent('chest', -2, 5).ent('ramen', -3, 5).coins(-3, 6, 3);
  // 崩れる飛び石（足場のあいだが1マスあく）。とびうおが横切る
  b.gap(3).plat(-3, 1, 2, 'C').gap(3).plat(-3, 2, 2, 'C').gap(3).plat(-3, 1, 2, 'C').ent('flyfish', -5, 3).coins(-8, 4, 6);
  b.ground(6).ent('checkpoint', -4).ent('drink', -2, 1);
  b.gap(3).lift(-3, 0, 3, true).up(3).ground(11).ent('clione', -9).ent('star', -6).ent('seahorse', -3).ent('kiku', -7, 1).ent('kiku', -5, 1).down(3);
  b.ground(20).ent('bigocto', -11).ent('urchin', -16).ent('crab', -14).ent('star', -7).ent('flyfish', -4, 1).ent('seahorse', -2).ent('clione', -19).plat(-17, 3, 3).coins(-17, 4, 3);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

// 門の開け閉めは、第九話と同じ順（開ける → 閉じて橋にする → すき間から撃って開ける → 高い所のスイッチで閉じて橋にする）。
function stage17() {
  const b = builder('第十七話　水路の門、ふたたび', 'cathedral', 16, 14);
  b.ent('start', 2).ground(9).coins(-4, 1, 3).ent('seahorse', -2);
  b.ground(7).ent('urchin', -5).ent('switch', -2);
  // 門1：開けて通る
  b.ground(1).box(-1, 1, 1, 9, 'G');
  b.ground(11).ent('clione', -9).ent('crab', -6).ent('urchin', -3).coins(-9, 1, 3);
  // 門の橋：閉じている間だけ渡れる。向こう岸から水でっぽう、橋の上に、はりふぐ
  b.ground(5).ent('switch', -2);
  b.gap(6).plat(-6, 0, 6, 'G').ent('puffer', -3, 2);
  b.ground(6).ent('seahorse', -2).ent('checkpoint', -4);
  // 天井の低い通路：ヒトデと、うにと、出口に水でっぽう
  b.ground(15).plat(-14, 5, 13, '#').ent('star', -12).ent('urchin', -9).ent('star', -7).ent('crab', -4).ent('seahorse', -1).ent('tarako', -10, 1);
  // 門2：スイッチは門の向こう。すき間から弾で撃つ
  b.ground(4);
  b.ground(1).box(-1, 1, 1, 9, 'G').ground(3).ent('switch', -2);
  b.ground(5).ent('checkpoint', -3);
  // 動く床と噴き出し口。とびうおが横切る
  b.gap(9).lift(-9, 0, 6).plat(-5, -1, 1, '#').ent('geyser', -5, -1).ent('flyfish', -3, 2);
  b.ground(10).ent('eel', -7).ent('clione', -4).ent('jelly', -5, 2).ent('turret', -2);
  // 高い所のスイッチで閉じてから、長い門の橋を渡る。橋の上にくらげ、向こう岸から水でっぽう
  b.ground(7).ent('spring', -4).plat(-3, 5, 2).ent('switch', -2, 5);
  b.gap(7).plat(-7, 0, 7, 'G').ent('jelly', -4, 2);
  b.ground(6).ent('urchin', -3).ent('seahorse', -1).ent('drink', -2, 1);
  // 崩れる床の階段で上へ
  b.gap(2).plat(-2, 1, 2, 'C').gap(2).plat(-2, 2, 2, 'C').up(3).ground(10).ent('seahorse', -7).ent('star', -5).ent('turret', -3).ent('kiku', -6, 1).ent('kiku', -4, 1).down(3);
  b.ground(4).ent('checkpoint', -2).ent('tea', -1, 1);
  b.ground(24).ent('bigsnail', -14).ent('clione', -22).ent('crab', -18).ent('seahorse', -4).ent('urchin', -9).ent('puffer', -11, 1).ent('star', -6).ent('turret', -2).plat(-21, 3, 3).plat(-10, 4, 3).ent('tarako', -9, 5);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}

function stage18() {
  const b = builder('第十八話　夕暮れ、ふたたび', 'shimokita');
  b.ent('start', 2).ent('sign', 5, 0, { text: 'ここまでの連中が、そろって待っている。\n中間の鐘を、こまめに鳴らそう。' });
  b.ground(11).coins(-4, 1, 3).ent('slime', -3).ent('octo', -1).ent('squid', -5, 2);
  b.ground(10).ent('crab', -6).ent('urchin', -4).ent('squid', -2).coins(-8, 2, 3);
  b.up(1).ground(6).ent('urchin', -3).up(1).ground(6).ent('star', -4).ent('seahorse', -2).down(2);
  // 崩れる橋。上にくらげ
  b.gap(4).plat(-4, 0, 4, 'C').ent('jelly', -2, 2).ground(5).ent('checkpoint', -3);
  // ばねで屋根の上へ
  b.ground(6).ent('octo', -4).ent('spring', -1);
  b.up(4).ground(10).ent('clione', -8).ent('eel', -3).ent('seahorse', -1).coins(-9, 1, 3).down(4);
  b.ground(13).ent('urchin', -11).ent('bigslime', -6).ent('puffer', -9, 1).ent('flyfish', -2, 1).plat(-10, 3, 3).ent('tarako', -9, 4);
  b.ground(4).ent('checkpoint', -2);
  // アーケードの下：ヒトデと、すべる床。まん中にトゲ、出口に水でっぽう
  b.ground(18, '~').plat(-17, 5, 16, '#').ent('star', -15).ent('urchin', -12).ent('star', -8).ent('crab', -5).ent('seahorse', -1).spikes(-10, 1);
  // 動く床。くらげと、はりふぐ
  b.gap(9).lift(-9, 0, 6).coins(-7, 2, 4).ent('jelly', -5, 2).ent('puffer', -2, 2);
  b.ground(9).ent('crab', -7).ent('seahorse', -5).ent('turret', -2);
  // トゲの上を、崩れる足場で渡る。とびうおが2匹
  b.ground(11).spikes(-10, 9).plat(-10, 2, 2, 'C').plat(-7, 3, 2, 'C').plat(-4, 2, 2, 'C').ent('flyfish', -6, 3).ent('flyfish', -3, 4);
  b.ground(5).ent('checkpoint', -3).ent('drink', -1, 1);
  b.gap(3).lift(-3, 0, 4, true).up(4).ground(11).ent('squid', -9).ent('bigsnail', -5).ent('seahorse', -1).ent('kiku', -3, 1).ent('kiku', -2, 1).down(4);
  b.ground(4).ent('checkpoint', -2).ent('tea', -1, 1).ent('drink', -3, 1);
  b.ent('sign', 0, 0, { text: 'この先、大物が三体。\nゲージをためて、まとめて片づけよう。' }).ground(3);
  // 大物の広場
  b.ground(32).ent('bigslime', -26).ent('bigocto', -17).ent('bigsnail', -8).ent('star', -23).ent('urchin', -21).ent('flyfish', -14, 3).ent('puffer', -12, 2).ent('seahorse', -4).ent('clione', -29).plat(-28, 3, 3).plat(-19, 4, 3).plat(-6, 3, 3).ent('ramen', -18, 5);
  b.up(1).ground(4).ent('goal', -2).ground(3);
  return b.done();
}

// ---- 第十九話：第一章のラスボス（2026-12-25 追加。名前・並び・立て札の文・役どころは仮） ----
// 町のぬるぬるの元、地下の水路。短い道中のあと、広間で「うーぱ」と戦う。ゴールは置かない（倒して、掛け合いが済むと終わる）。
// 相手の中身は src/boss-upa.js、動ける範囲は enemies.js の boss7 の arena（置いた所から左へ20マス、右へ5マス）。
export const LAST_BOSS_PAR = 220; // めやすの時間（秒）。長くかかる相手なので、横幅からは決めない
function stage19() {
  const b = builder('第十九話　ぬるぬるの元', 'waterway');
  b.ent('start', 2).ent('sign', 5, 0, { text: '町の ぬるぬるは、ここから あふれている。\n奥で、だれかが 待っている。' });
  b.ground(10).coins(-3, 1, 3);
  b.ground(8, '~').ent('slime', -4).plat(-6, 3, 3).coins(-6, 4, 3);
  b.gap(3).plat(-3, 1, 3, '=');
  b.up(1).ground(7).ent('slime', -4).ent('slime', -2).plat(-6, 3, 3).down(1);
  b.ground(3).ent('sign', -2, 0, { text: '床の輪と 赤い帯は、技の合図。帯は 跳ぶ。\n輪は 外へ。泡と水は、たたき落とせる。' });
  b.ground(8).ent('checkpoint', -6).ent('ramen', -4, 1).ent('drink', -3, 1);
  b.ent('sign', -1, 0, { text: '体が光ったら「再生」。たたいて止めよう。\n大波は、跳びこすか、足場の上へ。' });
  b.ground(28).ent('boss7', -7).plat(-25, 3, 4).plat(-10, 3, 4);
  b.ground(2).box(-2, 1, 2, 11, '#');
  return b.done();
}

// ---- うでだめし（2026-12-21 追加。名前・並びは仮） ----
// ボス連戦：4体のボスと、順に戦う。あいだの通路に、回復と中間の鐘。
export function rushLevel() {
  const b = builder('ボス連戦', 'cathedral');
  b.ent('start', 2).ground(8).ent('drink', -3, 1);
  b.ground(26).ent('boss', -9).plat(-24, 3, 3).plat(-18, 4, 3).plat(-6, 3, 3);
  b.ground(22).ent('checkpoint', -12).ent('ramen', -10, 1).ent('drink', -8, 1);
  b.ground(28).ent('boss2', -9).plat(-26, 3, 3).plat(-19, 4, 3).plat(-6, 3, 3);
  b.ground(24).ent('checkpoint', -13).ent('ramen', -11, 1).ent('drink', -9, 1);
  b.ground(32).ent('boss3', -11).plat(-28, 3, 3).plat(-20, 4, 3).plat(-6, 3, 3);
  b.ground(24).ent('checkpoint', -13).ent('ramen', -11, 1).ent('drink', -9, 1);
  b.ground(32).ent('boss4', -10).plat(-28, 3, 3).plat(-19, 4, 3).plat(-6, 3, 3);
  b.ground(4).ent('goal', -2).ground(2);
  return b.done();
}
// スペシャルステージ（2026-12-22 追加。名前・並び・立て札の文は仮）：ゲストのエリセ・ヴーガと、1対1で戦う。
// 手前に短い通路（中間の鐘と回復）、奥がステージ（両わきに足場、右端は壁）。ゴールは置かない（勝てばクリア）。
// 相手の中身は src/rival.js、動ける範囲は enemies.js の boss5 の arena（置いた所から左へ16マス、右へ5マス）。
export const SPECIAL_PAR = 200; // めやすの時間（秒）。ほかのボス（1体45秒）より、ずっと長くかかる相手なので、別に決める
export function specialLevel() {
  const b = builder('スペシャルステージ　対バン！', 'livehouse');
  // 立て札は3枚、どれも2行（3行だと、吹き出しが左上の残機の表示に重なる。2026-12-24 に、2枚×3行から直した）。となりの立て札とは5マス以上あける。
  // 1行は全角20字くらいまで（吹き出しの幅 420 を超えると折り返して、行が増える。tools/check-levels.mjs が見る）。
  b.ent('start', 2).ent('sign', 4, 0, { text: 'この先のステージで、ゲストが待っている。\n相手は、こちらと同じ技を使う。' });
  b.ground(9).coins(-3, 1, 3);
  b.ent('sign', 0, 0, { text: '音符の弾は、跳ぶか、しゃがんでよける。\n声の波は、跳びこすか、ダッシュで抜ける。' });
  b.ground(8).ent('checkpoint', -6).ent('ramen', -4, 1).ent('drink', -3, 1);
  b.ent('sign', -1, 0, { text: '足もとが光ったら、光の柱が立つ。外へ。\n大技をためはじめたら、たたいて止めよう。' });
  b.ground(24).ent('boss5', -7).plat(-22, 3, 4).plat(-8, 3, 4);
  b.ground(2).box(-2, 1, 2, 11, '#');
  return b.done();
}
// 2つ目のスペシャルステージ（2026-12-24 追加。名前・並び・立て札の文は仮）：ゲストの夜桜はなびと、1対1で戦う。
// 作りは「対バン！」と同じ（短い通路 → 広間。ゴールは無い）。舞台は、夜空の見える屋上（ネオサイタマの夜）。
// 相手の中身は src/rival-hanabi.js、動ける範囲は enemies.js の boss6 の arena（置いた所から左へ18マス、右へ5マス）。
export const SPECIAL2_PAR = 200; // めやすの時間（秒）
export function special2Level() {
  const b = builder('スペシャルステージ　対戦！', 'neosaitama');
  // 立て札は3枚、どれも2行（3行を超えると、吹き出しが左上の体力の表示に重なる）。となりの立て札とは5マス以上あける（吹き出しが同時に出ないように）。
  b.ent('start', 2).ent('sign', 4, 0, { text: 'カードは、たたき落とせる。\n高い札は しゃがむ。低い札は 跳ぶ。' });
  b.ground(9).coins(-3, 1, 3);
  b.ent('sign', 0, 0, { text: '赤い点線は、戻ってくる扇のカードの合図。\nダッシュ（Shift）で すり抜けよう。' });
  b.ground(8).ent('checkpoint', -6).ent('ramen', -4, 1).ent('drink', -3, 1);
  b.ent('sign', -1, 0, { text: '地面の輪は、花火の合図。輪の外へ。\n大技をためはじめたら、たたいて止めよう。' });
  b.ground(26).ent('boss6', -7).plat(-24, 3, 4).plat(-9, 3, 4);
  b.ground(2).box(-2, 1, 2, 11, '#');
  return b.done();
}
// 生き残り戦：広場（ゴールの置き物は無い）。敵は play/outcome.js が波ごとに出し、決まった波を倒し切るとゴール（survival.js）。
export function survivalLevel() {
  const b = builder('生き残り戦', 'harbor');
  b.ent('start', 17);
  b.ground(34).plat(-29, 3, 4).plat(-19, 4, 4).plat(-9, 3, 4);
  return b.done();
}

// ---- 日替わりの道・気まぐれの道（2026-12-21 追加。名前・部品・並べ方は仮） ----
// 種（seed）から、毎回同じステージを組み立てる。決まった形の部品（区間）を並べるだけなので、通れない形にはなりにくい。
// 念のため、できあがりを seals.js の reachable（二段跳びなしで歩いて行けるか）で確かめ、ゴールへ行けなければ種をずらして作り直す。
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// きょうの種（その端末の日付）。例：20261221
export function dailySeed(d = new Date()) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
const GEN_THEMES = ['shimokita', 'neosaitama', 'cathedral', 'harbor', 'aquarium'];
// 敵は、先へ進むほど手ごわい組から選ぶ
const GEN_WALK = [['slime', 'octo'], ['squid', 'crab', 'snail', 'urchin'], ['eel', 'turret', 'crab', 'squid']];
const GEN_FLY = [['jelly'], ['puffer', 'flyfish'], ['seahorse', 'clione', 'flyfish']];
const GEN_BIG = ['bigslime', 'bigocto', 'bigsnail'];

function buildRandom(seed, name) {
  const r = rng(seed);
  const int = (a, c) => a + Math.floor(r() * (c - a + 1));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const b = builder(name, pick(GEN_THEMES));
  const N = int(9, 11);
  let k = 0, lastCp = 0;
  const tier = () => Math.min(2, Math.floor((k / N) * 2.4 + r() * 0.9));
  // 敵を1体置く。4回に1回は飛ぶ敵（地面から1〜2マス上）。
  const foe = (dx) => { if (r() < 0.25) b.ent(pick(GEN_FLY[tier()]), dx, int(1, 2)); else b.ent(pick(GEN_WALK[tier()]), dx); };
  const SEG = {
    flat() { const n = int(8, 12); b.ground(n); const m = int(1, 3); for (let i = 0; i < m; i += 1) foe(-n + 2 + Math.floor(((n - 4) * (i + 0.5)) / m)); if (r() < 0.6) b.coins(-n + 1, int(1, 2), 3); },
    stepsUp() { const s = Math.max(1, Math.min(int(1, 3), b.gy - 8)); for (let i = 0; i < s; i += 1) b.up(1).ground(int(3, 4)); foe(-2); if (r() < 0.5) b.coins(-3, 1, 2); },
    stepsDown() { const s = Math.max(1, Math.min(int(1, 2), 12 - b.gy)); for (let i = 0; i < s; i += 1) b.down(1).ground(int(3, 5)); foe(-2); },
    pit() { const g = int(2, 3); b.gap(g); if (r() < 0.5) b.plat(-g, 1, g).coins(-g, 3, g); b.ground(int(4, 6)); foe(-2); },
    stones() { b.gap(2).plat(-2, 1, 2).gap(2).plat(-2, 2, 2).gap(2).plat(-2, 1, 2).coins(-6, 4, 6); b.ground(5); foe(-2); },
    spikes() { b.ground(8).spikes(-6, int(2, 3)); foe(-2); },
    crates() { b.box(0, 1, 2, int(3, 4)).ground(2).ground(6).ent('chest', -4); foe(-2); },
    tower() { b.ground(10).plat(-9, 3, 3).plat(-5, 5, 3).coins(-5, 6, 3); if (r() < 0.5) b.ent('chest', -4, 5); foe(-7); foe(-2); },
    lift() { const g = int(6, 8); b.gap(g).lift(-g, 0, g - 3); if (r() < 0.6) b.coins(-g + 1, 2, 4); b.ground(5); foe(-2); },
    spring() { b.ground(7).ent('spring', -6).plat(-4, 5, 3).coins(-4, 6, 3); if (r() < 0.5) b.ent('chest', -3, 5); foe(-1); },
    crumble() { const g = int(5, 7); b.gap(g).plat(-g, 0, g, 'C').coins(-g + 1, 2, g - 2); b.ground(5); foe(-2); },
    slick() { const n = int(8, 10); b.ground(n, '~'); foe(-n + 3); foe(-2); },
    geysers() { b.ground(9).ent('geyser', -7).ent('geyser', -5).ent('geyser', -3).coins(-7, 4, 2); b.ground(3); },
    arena() {
      const n = int(14, 17); b.ground(n);
      const m = int(3, 5); for (let i = 0; i < m; i += 1) foe(-n + 2 + Math.floor(((n - 4) * i) / m));
      if (tier() >= 1 && r() < 0.6) b.ent(pick(GEN_BIG), -Math.floor(n / 2));
      b.plat(-n + 2, 3, 4).coins(-n + 2, 4, 4).ent(pick(['ramen', 'tarako', 'drink']), -2, 1);
    },
    // ここから3つは 2026-12-21 に追加（ものがたりで使っている形から。部品を足すと、同じ種でも前とは違う道になる）
    // 屋根つきの通り：頭の上がふさがっていて、跳びこえにくい。半分は、すべる床
    arcade() { const n = int(12, 15); b.ground(n, r() < 0.5 ? '~' : '#').plat(-n + 1, 5, n - 2, '#'); foe(-n + 3); b.ent('star', -Math.floor(n / 2)); foe(-3); if (r() < 0.6) b.coins(-n + 4, 1, 3); },
    // トゲの上を、崩れる足場で渡る
    spikeBridge() { b.ground(10).spikes(-9, 8).plat(-9, 2, 2, 'C').plat(-6, 3, 2, 'C').plat(-3, 2, 2, 'C').coins(-6, 4, 2); b.ground(4); foe(-2); },
    // 縦のリフトで高台へ上がり、先で下りる（地面が低い所でだけ使う）
    ledge() { b.gap(3).lift(-3, 0, 4, true).up(4).ground(int(8, 10)); foe(-5); if (r() < 0.6) b.coins(-7, 1, 3); if (r() < 0.4) b.ent('chest', -3); b.down(4).ground(4); },
  };
  const EASY = ['flat', 'pit', 'stepsUp', 'stepsDown', 'crates', 'tower', 'spikes'];
  const ALL = [...EASY, 'stones', 'lift', 'spring', 'crumble', 'slick', 'geysers', 'arena', 'arcade', 'spikeBridge', 'ledge'];
  b.ent('start', 2).ground(8).coins(-4, 1, 3);
  let prev = '';
  for (k = 0; k < N; k += 1) {
    // 中間の鐘：およそ35列ごと
    if (b.cur - lastCp > 34) { b.ground(4).ent('checkpoint', -2); if (r() < 0.5) b.ent('ramen', -1, 1); lastCp = b.cur; }
    let id = k === N - 1 ? 'arena' : pick(k < 2 ? EASY : ALL);
    // 使えない所：上がりすぎ・下がりすぎになる段、地面が高い所での高台（4マス上がるので、天井に近くなりすぎる）
    const unfit = () => (id === 'stepsUp' && b.gy <= 9) || (id === 'stepsDown' && b.gy >= 12) || (id === 'ledge' && b.gy < 11);
    for (let t = 0; t < 6 && (id === prev || unfit()); t += 1) id = pick(k < 2 ? EASY : ALL);
    if (unfit()) id = 'flat';
    SEG[id]();
    prev = id;
  }
  b.ground(5).ent('goal', -2).ground(3);
  return b.done();
}
function goalReachable(level) {
  const can = reachable(level);
  const goal = level.ents.find((e) => e.t === 'goal');
  if (!goal) return false;
  for (let dy = 1; dy <= 3; dy += 1) if (can.has((goal.y + dy) * level.w + goal.x)) return true;
  return false;
}
// 種からステージを作る。ゴールへ行けない形になったら、種をずらして作り直す（6回まで）。
export function randomLevel(seed, name = '気まぐれの道') {
  let lv = null;
  for (let i = 0; i < 6; i += 1) {
    lv = buildRandom((seed + i * 7919) >>> 0, name);
    if (goalReachable(lv)) return lv;
  }
  return lv;
}
// きょうの「日替わりの道」
export function dailyLevel(d = new Date()) {
  return randomLevel(dailySeed(d), `日替わりの道　${d.getMonth() + 1}月${d.getDate()}日`);
}

export const STAGES = [
  { id: 's1', make: stage1 },
  { id: 's2', make: stage2 },
  { id: 's3', make: stage3 },
  { id: 's4', make: stage4 },
  { id: 's5', make: stage5 },
  { id: 's6', make: stage6 },
  { id: 's7', make: stage7 },
  { id: 's8', make: stage8 },
  { id: 's9', make: stage9 },
  { id: 's10', make: stage10 },
  { id: 's11', make: stage11 },
  { id: 's12', make: stage12 },
  { id: 's13', make: stage13 },
  { id: 's14', make: stage14 },
  { id: 's15', make: stage15 },
  // tough：その話だけ、敵の体力・受ける傷（敵・トゲ・穴）・もらえる経験値と金貨に掛ける倍率（2026-12-21 追加。数字は仮）。
  // 受ける傷には、これとは別に、話の進みの倍率（stagePower）も掛かる（2026-12-22）。
  // 育った自機には、これまでと同じ敵を並べるだけでは歯ごたえが出ないので、終わりの3話は敵そのものを強くする。
  { id: 's16', make: stage16, tough: 1.4 },
  { id: 's17', make: stage17, tough: 1.5 },
  { id: 's18', make: stage18, tough: 1.6 },
  // par：めやすの時間（秒）を決め打ちする話（書かなければ、横幅とボスの数から決まる。records.js の parTime）
  { id: 's19', make: stage19, tough: 1.6, par: LAST_BOSS_PAR },
].map((s) => ({ ...s, flat: s.make, make: () => reliefOf(s.id, s.make()) })); // 坂と高低差は、ここで付ける（relief.js）。flat：付ける前の形（見比べ用）
// 番号から話を引く（第一章と第二章）。どちらでもなければ undefined。章の並びと、数に入れるかは chapters.js
const storyOf = (id) => STAGES.find((x) => x.id === id) || CHAPTER2.find((x) => x.id === id);
// その話の敵の強さの倍率。ものがたりの話でなければ 1。
export function stageTough(id) {
  const s = storyOf(id);
  return (s && s.tough) || 1;
}
// その話の、敵の攻めの強さ（balance.js）。ものがたりは話が進むほど強い（第二章は、話ごとに書いた値）。ボス連戦・日替わりは決まった値、それ以外は 1。
export function stagePower(id) {
  const i = STAGES.findIndex((x) => x.id === id);
  return i >= 0 ? powerOfIndex(i) : (storyOf(id)?.power || MODE_POWER[id] || 1);
}
// めやすの時間を決め打ちした話の秒数（無ければ undefined。play/outcome.js の params.par へ渡す）
export function stagePar(id) {
  const s = storyOf(id);
  return (s && s.par) || undefined;
}
export function stageLevel(id) {
  const s = storyOf(id);
  return s ? s.make() : null;
}
// 金の印の置き場所（世界の座標）。話に seals: [[x, y]…]（マス）があればそこ、無ければステージの形から決める（seals.js）
export function sealPlaces(id, level) {
  const s = storyOf(id);
  return s && s.seals ? s.seals.map(cellSpot) : sealSpots(level);
}
