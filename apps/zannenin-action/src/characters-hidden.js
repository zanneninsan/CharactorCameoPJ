// かくしキャラ：ものがたりのボスなどで姿が出るが、まだ自機としては選べないキャラの設定（2026-12-25 追加）。
// 書き方は src/characters.js・characters-guest.js と同じ。違うのは置き場所だけ：
//   ・キャラを選ぶ画面・実績・成長・エンディングの出演には出ない（CHARACTERS に入れない）。
//   ・charById では見つからない（記録に名前が入っていても、選ばれない）。ボスの組み立ては hiddenChar('upa') を使う。
// 自機にするとき：下の1人ぶんを characters-guest.js へ移すと、選べるようになる。先に、足りない物をそろえる（README「うーぱ」の「自機にするとき」）。
export default [
  // うーぱ：ユーザー本人のオリジナルキャラ。画像生成で絵を作ること・公開することの了承を得ている（2026-12-25）。クレジットは要らない。
  // ユーザーが決めたのは、名前「うーぱ」・語尾「うぱ」・性格（クールで、ちょっぴり毒舌）・設定画の見た目だけ。
  // 背丈、性能、技の中身と名前、役どころ、台詞は、すべてゲームの中だけの仮。
  // 絵は、設定画をもとに画像生成で作った（指示文は tools/build-prompts-upa.mjs、切り出しは tools/slice-upa.sh）。
  // 右向きの動きの絵は、設定画の左右反転で描いてある（左を向くと設定画どおり）。
  {
    id: 'upa',
    key: 'upa/',
    sheets: ['p-idle', 'p-tail'],
    optSheets: ['p-trans'],
    stills: ['cutin-defeat', 'talk-before', 'talk-after'],
    lacks: ['result-clear'], // まだ描いていない一枚絵（自機にするときに要る。描いたら、ここから消す）
    name: 'うーぱ',
    blurb: 'ウーパールーパーの少女。長い袖と、太いしっぽで戦う。',
    standH: 214,
    body: { w: 44, h: 150 },
    // 性能（BASE_STATS への上書き）。ここから下の性能・必殺技の割り当ては、自機にするときに決め直す（仮）。
    stats: { run: 0.98, reach: 1.06, melee: 0.98, nen: { dmg: 7, speed: 860, life: 0.8, r: 18 } },
    special: { beam: { type: 'beam' }, pillar: { type: 'pillar' }, tea: { heal: 0.5 } },
    anim: { idle: { sheet: 'p-idle', fps: 5 }, trans: { sheet: 'p-trans' } },
    moves: {},
    traits: ['長い袖が、遠くまで届く', '泡の弾は、大きくてゆっくり', '回復が大きい'],
    // シートごとの倍率（頭の大きさが p-move と合う比率。tools/slice-upa.sh のあとに測って決めた）
    rel: { 'p-move': 1, 'p-run': 0.88, 'p-attack': 0.94, 'p-attack2': 1, 'p-attack3': 0.98, 'p-special': 0.88, 'p-idle': 0.96, 'p-tail': 0.94, 'p-trans': 1 },
    color: '#ff9fc6',
    rgb: '255,159,198',
    core: '255,240,248',
    ghost: 'rgba(255,170,205,0.5)',
    skillNames: {},
    cutin: {
      beam: { title: 'ちょっと本気うぱ', bandY: 0.36 },
      pillar: { title: 'うちの子たち', bandY: 0.36 },
      tea: { title: '再生', bandY: 0.36 },
      ultimate: { title: 'おおぬるなみ', sub: '― もう しらないうぱ ―' },
    },
    fx: {
      heavy: null, motif: 'gem', beam: 'notes', pillarCross: false,
      ultimateWord: 'おおぬるなみ', shout: 'おおぬるなみ！！！',
      clear: null, bossKill: null, resultWord: 'おわりうぱ', overWord: 'もう1回うぱ',
      shot1: 'gem', shot2: 'gem', shot1Color: '#ffb3d1', shot2Color: '#9fd8ff',
      comboWords: [[50, '神'], [30, 'やばい'], [20, 'すごい'], [10, 'いい調子'], [5, 'その調子']],
    },
  },
];
