// おとの技名・倍率・金額はゲーム用の仮設定。共通の成長データを使う。
import { createPartner } from './partner.js';
import { waterBand } from './water.js';
import { BUS_RATES } from './ride.js';

export const oto = {
  // キャラクターページへのリンクは src/credits.js（クレジットは、そのリンクだけ）。小話と掛け合いで話すのは いるか。ぬいは全編で無言・無表情（docs/guests/oto.md）
  id: 'oto', name: '静見おと（ぬい＆いるか）', key: 'oto/', talkName: 'おと（いるか）', talkFace: 'talk-face',
  stills: ['cutin-defeat', 'title-kv', 'result-over', 'talk-face'],
  lateStills: ['ending'],
  blurb: 'ぬいから、いるかおとが飛び出す。',
  // 道場のぬいの実寸を基準にする。被弾は体の芯だけ、座りの高さは5番から算出。
  // 鍵の扉やリフトに触れる幅は標準の42。被弾幅のみ背丈の２割。
  standH: 161, body: { w: 42, hurtW: 32, h: 113 },
  // 実際の高さは背丈比を掛けて124と104。通常弾が標準の色玉へ届く位置を保つ。
  shotH: { nen: 160, tarako: 135 },
  rel: {
    'p-move': 1, 'p-run': 1, 'p-attack': 1, 'p-attack2': 1, 'p-attack3': 1, 'p-special': 1,
    'p-idle': 1, 'p-trans': 1, 'p-oto-swim': 1, 'p-oto-strike': 1, 'p-oto-low': 1,
  },
  sheets: ['p-idle', 'p-oto-swim', 'p-oto-strike', 'p-oto-low'],
  optSheets: ['p-trans'],
  anim: { idle: { sheet: 'p-idle', fps: 7 }, trans: { sheet: 'p-trans' } },
  stats: { airAtk: 3, melee: .90 },
  color: '#67e3ff', rgb: '103,227,255', core: '224,252,255', ghost: 'rgba(95,227,255,.5)',
  traits: ['ぬいからいるかが飛び出す', 'ななめの攻撃で壁と敵を貫く', '踏むと抱っこでゆっくり降下', '４段目を覚えると、るかも参戦'],
  skillNames: { launcher: '潮吹き', dive: '急潜行', combo4: '波乗り４連とるか', pillar: '潮の柱', tea: 'ひと休み' },
  skillDescs: { combo4: '４段目とシャチの追撃を解放。\n空中攻撃が３回から４回に増える。' },
  extraSkills: [{
    id: 'otoBus', name: '白クジラバス', prices: [130, 380, 1150, 3400], max: BUS_RATES.length - 1, // 段ごとの お代（攻撃力と同じ。BUS_RATES を足したら、ここも足す）
    desc: '奥義で海の仲間が来る確率アップ。\n' + BUS_RATES.join(' → ') + ' ％',
  }],
  cutin: {
    // place：帯に置く絵の [左, 上, 幅]。顔と手（ひと休みはカップも）が帯に入り、左の技名に重ならない所
    beam: { title: '波しぶき', place: [180, -94, 1180], drawBand: waterBand },
    pillar: { title: '潮の柱', place: [250, -37, 1180], drawBand: waterBand },
    tea: { title: 'ひと休み', place: [330, -13, 1080], drawBand: waterBand },
    // 左側のぬいといるかに、技名が重ならない幅にする。
    ultimate: { title: '放課後くじら便', fullY: .42, titleMaxW: 850 },
  },
  fx: {
    heavy: null, motif: 'gem', beam: null, pillarCross: false, shout: '出発！', ultimateWord: '出航！',
    resultWord: 'ステージクリア', overWord: 'ぷかぷか……',
    shot1: 'gem', shot2: 'shard', shot1Color: '#61dbff', shot2Color: '#ff92a0',
    comboWords: [[50, '大海原'], [30, '大波'], [10, '波乗り'], [5, 'ざぶん']],
  },
  danmaku: {
    start: ['おときた', 'ぬいだ！', 'いってらっしゃい', 'ふたりいる！？'],
    idle: ['ぷかぷか', '浮いてる', 'この顔すき', '抱っこしたい', 'ぬいのままだ'],
    combobig: ['なみのり！', 'つながるつながる', 'まだいける！'],
    special: ['水くるぞ', 'ざぶーん', 'びしょぬれだ'],
    pillar: ['高い！', '潮の柱！', '上までいった'],
    tea: ['ひと休み', 'ふーふー', '半分こしよ'],
    ultimate: ['くじら便だ！', '乗せてー', 'でっかい', '出発！'],
    low: ['浮き輪！', 'ひと休みしよ', '気をつけて'],
    boss: ['でっかい', 'がんばれおと！'], boss2: ['よけて！', 'いけるいける'],
    bosskill: ['やった！', 'お見事'], bosskill2: ['やったね', '８８８８'],
    clear: ['おつかれさま', 'ばんざい！', '顔はそのままｗ'],
    kill: ['ナイス', 'いい波きてる', 'おみごと！'],
  },
  moves: {
    up: { hits: [{ box: [-52, -277, 199, 277] }] },
    a3: { hits: [{ box: [-12, -150, 202, 138] }] },
    akick: { hits: [{ box: [0, -100, 150, 148] }] },
    // 遠方は飛んでいる本人の判定。手元は敵弾、スイッチ、木箱にも届く。
    dup: { lunge: 0, hits: [{ box: [5, -170, 106, 148] }] },
    adup: { hits: [{ box: [2, -160, 105, 128] }] },
    air: { hits: [{ box: [0, -151, 109, 127] }] },
  },
  // like：共通の技でいうと、どれに当たるか（対戦相手の見きわめと、おけいこの判定に使う）
  extendMoves(moves) {
    moves.through = { ...moves.dup, like: 'a1', fx: null, hits: [{ ...moves.dup.hits[0], box: [0, -111, 97, 109], launcher: false }] };
    moves.rush = { ...moves.a1, like: 'a1', lunge: 0, fx: null };
    moves.airUp = { ...moves.up, like: 'up', air: true, cancel: .16 };
    moves.airThrough = { ...moves.through, like: 'akick', air: true };
  },
  createPartner,
};
