// はじめから入っているステージ。小さな組み立て関数で地形を書く（エディタと同じデータ形式になる）。
// ステージ名・文章はすべて仮。

function builder(name, theme, h = 14, baseGround = 12) {
  const cols = [];
  const ents = [];
  const later = [];
  let gy = baseGround; // 地面のいちばん上の行
  const b = {
    get cur() { return cols.length; },
    get gy() { return gy; },
    // 地面を n 列
    ground(n) { for (let i = 0; i < n; i += 1) { const c = new Array(h).fill('.'); for (let y = gy; y < h; y += 1) c[y] = '#'; cols.push(c); } return b; },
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
  b.ent('sign', 0, 0, { text: 'C で「念」を飛ばす。\nShift でダッシュ。ダッシュ中は攻撃をすり抜ける。' }).ground(4);
  b.up(1).ground(5).coins(-4, 1, 3).up(1).ent('octo', 2).ground(7).down(2);
  b.plat(1, 3, 3).coins(1, 4, 3).ent('sign', 1, 0, { text: '↓ でしゃがむ。\nしゃがんで C を押すと、弾が低く飛ぶ。' }).ground(6).ent('slime', -3);
  b.gap(3).plat(-3, 0, 3, '=').ground(4).ent('checkpoint', -2);
  b.ent('sign', 1, 0, { text: '木箱は攻撃でこわせる。宝箱もたたくと開く。' }).ground(4);
  b.box(0, 1, 1, 3).box(1, 1, 1, 3).ground(3).ent('chest', 1).ground(5);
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

// 技を試す場所。敵は倒しても湧き直し、ゲージは自然にたまる（play.js の training）。
export function trainingLevel() {
  const b = builder('修行場', 'cathedral');
  b.ent('start', 3).ent('sign', 6, 0, { text: 'ここは修行場。敵は何度でも湧く。\nゲージは自然にたまるので、技を好きなだけ試そう。' });
  b.ground(34).plat(-22, 3, 4).plat(-12, 4, 4);
  b.ent('slime', -24).ent('slime', -21).ent('octo', -17).ent('snail', -12).ent('squid', -9, 2).ent('slime', -6);
  return b.done();
}

export const STAGES = [
  { id: 's1', make: stage1 },
  { id: 's2', make: stage2 },
  { id: 's3', make: stage3 },
  { id: 's4', make: stage4 },
  { id: 's5', make: stage5 },
  { id: 's6', make: stage6 },
];
export function stageLevel(id) {
  const s = STAGES.find((x) => x.id === id);
  return s ? s.make() : null;
}
