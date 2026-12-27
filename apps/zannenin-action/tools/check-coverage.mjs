// 対応漏れの点検。キャラ・話・スペシャルの一覧を読み、「1つ足したら、ほかの所にも足す物」がそろっているかを表で出す。
// 使い方：node tools/check-coverage.mjs [--root <zannenin-action のフォルダ>] [--md]
//   --root … ほかの枝の写しなど、別のフォルダを調べる（既定は、この道具の1つ上）
//   --md   … 表を Markdown で出す
// 印：○ ある／漏れ ＝ 足し忘れ（終了コード 1）／意図 ＝ 無くてよいと決まっている（下の INTENDED に理由）
//     相談 ＝ 要るかどうかが決まっていない（下の ASK に理由。終了コードには入れない）
// キャラの名前は、この道具に書かない（CHARACTERS から読む）。書くのは、INTENDED・ASK の理由と、教祖の2人だけ。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { playSrc, menuSrc } from './play-src.mjs';

const arg = process.argv.slice(2), md = arg.includes('--md'), at = arg.indexOf('--root');
const root = at >= 0 ? path.resolve(arg[at + 1] || '.') : fileURLToPath(new URL('..', import.meta.url));
const file = (f) => path.join(root, f), here = (f) => fs.existsSync(file(f));
const text = (f) => (here(f) ? fs.readFileSync(file(f), 'utf8') : '');
// フォルダの下（その下のフォルダも。キャラ固有の処理は src/<ID>/ に置いてよい）の、名前が合うファイル
const under = (d, re) => fs.readdirSync(file(d), { recursive: true }).map((n) => `${d}/${n.replaceAll(path.sep, '/')}`).filter((n) => re.test(n));
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const load = async (f) => (here(f) ? import(pathToFileURL(file(f)).href) : {});

// ---- 無くてよい物。'項目:だれ' → 理由（根拠の場所）。もう要らなくなった行は、最後に知らせる ----
const VOICE = 'ゲストの声は、こちらでは作らない。作者の側から届いたら入れる（README「人のキャラの声」、ガイド11章）';
const INTENDED = {
  'color:fio': '色ちがいは任意（ガイドの早見表）。通常衣装のみ',
  'color:zannenin': '色ちがいは任意（ガイドの早見表）',
  'color:mahou': '色ちがいは任意（ガイドの早見表）',
  'color:nike': '公式の色を変えることになるので、作らない（docs/guests/nikechan.md）',
  'color:oto': 'ぬいと相棒は基本色のみ（README「静見おと（ぬい＆いるか）の遊び方」）',
  'color:niku': '実在のご本人の姿なので、服や髪の色を変えた版は作らない（docs/guests/niku.md）',
  'voice:oto': 'ぬいは、しゃべらない。いるかの声は、誰の声にするかを作者と相談してから（docs/guests/oto.md）',
  'voice:hanabi': VOICE,
  'voice:niku': VOICE,
  'voice:vanilla': VOICE,
  'voice:non': VOICE,
  'voice:nike': '公式の決まりで、声を使わない（docs/guests/nikechan.md）',
  'home-voice:nike': '公式の決まりで、声を使わない（docs/guests/nikechan.md）',
  'home-voice:hanabi': VOICE,
  'home-voice:niku': VOICE,
  'home-voice:vanilla': VOICE,
  'danmaku:zannenin': '共通の文が、残念院さんのための文',
  'debug-save:diff': '「行き先」の「難しさ」で替える',
  'debug-save:total': '称号の元の数。称号そのものを「記録と解放」で付け外しできる',
  'debug-save:prologue': 'いまは使っていない欄（古い記録を読むためだけに残してある）',
  'debug-save:profile': 'プレイヤー名・アイコン・ランキングに載るかは、プロフィールとアカウントの画面で、いつでも変えられる',
  'ending-theme:waterway': '道に並べる敵は、はじめて出る話の舞台に立つ。水路が初登場の敵はいない（出てきたら、この行を消す）',
  'part-reach:geyser': '傷を受けるだけで、通れる道は変わらない。検査は、敵と傷を見ない（stage-check.js の REACH_NOTES.unseen）',
};
// ---- 決まっていない物。'項目:だれ' → 何を決めるか ----
const ASK = {
  'tales-voice:fio': '小話の相づちは未収録。VOICE_LATER で字幕表示',
  'talk-voice:fio': 'うーぱの声は未収録。VOICE_LATER で字幕表示',
  'live-voice:fio': '対バンのエリセの声は未収録。LIVE_VOICE_LATER で字幕表示',
  'home-voice:erise': '作者の側で9本を用意してもらえるか（こちらでは作らない）。届くまでは文だけ',
  'home-voice:oto': 'いるかの声を、誰の声にするか（作者と相談してから。docs/guests/oto.md）。それまでは文だけ',
  'home-voice:non': '声を付けるか（作る前に、ユーザーへ確かめる）。それまでは文だけ',
  'credit:zannenin': 'このゲームの作り手の活動名・リンクを、どこに、どう出すか（src/credits.js の owner）',
  'credit:mahou': '同上（src/credits.js の owner）',
  'credit:upa': '同上。「クレジット不要」と聞いているので、出さないなら、出さないと書き分ける（src/credits.js の owner）',
  'credit:fio': '活動名・リンクを出すか、どこに出すかを、作者へ確かめている（docs/guests/fio.md）',
  'credit:vanilla': '活動名・リンクを出すか、どこに出すかを、作者へ確かめている（docs/guests/vanilla.md）',
  'credit:niku': '公式サイトへのリンクを、ゲームの画面にも出すか（いまは README だけ。docs/guests/niku.md）',
  'tales-voice:vanilla': 'うーぱと残念院さんの相づち（小話14行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
  'talk-voice:vanilla': 'うーぱの行（6行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
  'color:vanilla': '色ちがいを作ってよいか・だれが作るかを、作者へ確かめている（docs/guests/vanilla.md）',
  'color:non': '作ってよいと返事がある（docs/guests/non.md）。作るかを、まだ決めていない',
  'talk-voice:non': 'うーぱの行（6行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
  'tales-voice:non': 'うーぱと残念院さんの相づち（小話14行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
  'tales-voice:niku': 'うーぱと残念院さんの相づち（小話14行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
  'talk-voice:niku': 'うーぱの行（6行）の声を、いつ録るか。録ったら、prologue-lines.js の VOICE_LATER から消す',
};
// 教祖ご本人（共通の弾幕の「教祖さま」「満足」などが、そのまま合うキャラ）
const GURU = ['zannenin', 'mahou'];
const speaks = (id) => GURU.includes(id) || VOICED.includes(id); // 小話・掛け合いの行に、声が要る人（prologue-lines.js の VOICED）
const GURU_WORDS = /教祖|入信|満足|昇天|十字|滅|銀髪|ツインテ|おでこ|ティータイム|お茶|浄化|成仏/;

// ---- 読む ----
const { CHARACTERS, HIDDEN_CHARS = [], colorsOf } = await load('src/characters.js');
const { STAGES, stageLevel } = await load('src/levels.js');
const CHAPTER2 = here('src/chapter2.js') ? (await load('src/chapter2.js')).CHAPTER2 : [];
const { THEMES, ENT_DEFS, TILE_DEFS } = await load('src/level.js');
const { PART_TILES = [], PART_ENTS = {} } = await load('src/stage-parts.js');
const { TRICKS = [] } = await load('src/trick-levels.js');
const { ENEMY_DEFS } = await load('src/enemies.js');
const { WEBP_SHEETS } = await load('src/webp-sheets.js');
const { TALES, TURNS, STORY, panelsOf, turnVoice, VOICED = [] } = await load('src/prologue-lines.js');
const { PRIZES, NEEDS = {} } = await load('src/gacha-prizes.js');
const { typeOf: prizeType } = await load('src/gacha-types.js');
const { GACHA_ICONS = [] } = await load('src/icons-gacha.js');
const noIcon = (id) => { const l = GACHA_ICONS.filter((i) => i.of === id); return l.length ? need(l.map((i) => i.img)) : 'icons-gacha.js の表に無い'; };
const { MEDALS } = await load('src/records.js');
const { MODE_POWER } = await load('src/balance.js');
const { HISTORY } = await load('src/version.js');
const { SPECIAL } = await load('src/debug-menu.js');
const { save } = await load('src/save.js');
const { EXCHANGES, talkLines } = await load('src/upa-talk.js');
const { dialogue, LIVE_VOICE_LATER = [] } = await load('src/erise-live.js');
const { HOME_LINES = {}, homeVoices } = await load('src/home-lines.js');
const { shareData, drawCard } = await load('src/share.js');
const { RIVALS, rivalArt } = await load('src/dex-rivals.js');
const { MAKERS = [], PLACES = {}, creditOf } = await load('src/credits.js');
const { workName } = await load('src/credits-list.js');
const { lintMakers } = creditOf ? await load('tools/credits-lint.mjs') : {};
// export されていない表は、書いてある所を切り出して読む。形が変わって読めなければ、黙って飛ばさずに止める
const literal = (f, name) => {
  const src = text(f), i = src.search(new RegExp(`^(export )?const ${name} = \\{`, 'm')), j = src.indexOf('\n};', i);
  if (i < 0 || j < 0) throw new Error(`${f} の ${name} を読めない（書き方が変わった？ この道具も直す）`);
  return Function(`return (${src.slice(src.indexOf('{', i), j + 2)});`)(); // 自分のリポジトリの、文字だけの表
};
const LINES = literal('src/danmaku.js', 'LINES'), LIVE_TALK = literal('src/erise-live.js', 'exchanges');
const MANIFEST = JSON.parse(text('assets/audio/manifest.json') || '{}');

// 制作者クレジット（src/credits.js）：記録があって、「どこかに出す」か「出さない（根拠つき）」が決まっているか
const makersOf = (role, id) => MAKERS.filter((m) => m.roles.some((r) => r.role === role && r.of.includes(id)));
function noCredit(role, id, note) {
  const l = makersOf(role, id);
  if (!l.length) return half('クレジットの記録が無い（src/credits.js の MAKERS）'); // 相談（ASK）では通さない
  if (l.some((m) => m.consent.state === 'open')) return '出すかどうかが、決まっていない（consent.state が open）';
  if (note || l.every((m) => m.consent.state === 'none')) return '';
  return Object.keys(PLACES).some((p) => { const c = creditOf(role, id, p); return c.names.length || c.links.length; }) ? '' : '了承はあるのに、どこにも出していない';
}

// ---- 結果をためる ----
const NAME = Object.fromEntries([...CHARACTERS, ...HIDDEN_CHARS].map((c) => [c.id, c.name]));
const groups = [], ready = new Set(), bad = [], asks = [], fine = [];
let cur = null;
const group = (title, cols) => { cur = { title, cols, rows: [] }; groups.push(cur); };
// key：INTENDED・ASK を引く名前。lack：足りない物の説明（空なら、ある）
// 許可（INTENDED・ASK）が効くのは、まるごと無いときだけ。持っているのに一部が欠けている（half）なら、許可があっても漏れにする
const HALF = 'あるのに、欠けている。', half = (s) => (s ? HALF + s : '');
function judge(key, label, who, lack) {
  const id = `${key}:${who}`, name = NAME[who] || who;
  if (!lack) { ready.add(id); return '○'; }
  const whole = !lack.startsWith(HALF);
  if (whole && INTENDED[id]) { fine.push(`${name}　${label}：${INTENDED[id]}`); return '意図'; }
  if (whole && ASK[id]) { asks.push(`${name}　${label}：${ASK[id]}`); return '相談'; }
  bad.push(`${name}　${label}：${lack}`);
  return '漏れ';
}
// 表の1行。test(だれ) は、足りない物の説明を返す（ある：''、関係ない：null）
const row = (key, label, test) => cur.rows.push([label, ...cur.cols.map((c) => { const v = test(c); return v === null ? '―' : judge(key, label, c.id, v); })]);
const lost = (list) => list.filter((f) => !here(f));
const need = (list) => { const l = lost(list); return l.length ? `無い：${l.join('、')}` : ''; };
// もとの PNG と切り出しの JSON。軽い写し（WebP）で読む絵は、その写しも要る（src/webp-sheets.js）
const sheet = (key, n) => [`assets/sprites/${key}${n}.png`, `assets/sprites/${key}${n}.json`, ...(WEBP_SHEETS[key]?.[n] ? [`assets/sprites/${key}${n}.webp`] : [])];

const SIX = ['p-move', 'p-run', 'p-attack', 'p-attack2', 'p-attack3', 'p-special'];
const CUTS = ['cutin-special', 'cutin-pillar', 'cutin-tea', 'cutin-ultimate'];
const SOLO = ['result-clear', 'result-over', 'cutin-defeat', 'title-kv'];
const allSheets = (c) => [...SIX, ...(c.sheets || []), ...(c.optSheets || [])];

// 選べるキャラと、相手役だけのキャラ（かくしキャラ）の両方で見る物
const noRel = (c) => { const l = allSheets(c).filter((n) => !(c.rel?.[n] > 0)); return l.length ? `rel に無い：${l.join('、')}` : ''; };
const noVoice = (c) => { const l = [...new Set(Object.values(c.voice).flat())].filter((n) => n && (!MANIFEST.voice?.[n] || !here(MANIFEST.voice[n]))); return half(l.length ? `音声が無い：${l.join('、')}` : ''); };

// ---- 1. キャラごとの絵 ----
group('絵', CHARACTERS);
row('six', '動きの絵 6枚', (c) => need(SIX.flatMap((n) => sheet(c.key, n))));
row('idle', '待機 p-idle', (c) => need(sheet(c.key, 'p-idle')) || (c.sheets?.includes('p-idle') && c.anim?.idle ? '' : '絵はあるが、sheets・anim.idle に書いていない'));
row('trans', '動きのつなぎ p-trans', (c) => need(sheet(c.key, 'p-trans')) || (c.optSheets?.includes('p-trans') && c.anim?.trans ? '' : '絵はあるが、optSheets・anim.trans に書いていない'));
// 「あれば使う絵」（optSheets）のうち、つなぎは上の行で見る。ほかの物（エリセの p-note など）は、欠けても動くが、ここで知らせる
const extras = (c) => [...(c.sheets || []), ...(c.optSheets || []).filter((n) => n !== 'p-trans')];
row('extra', '追加の動きの絵', (c) => (extras(c).length ? need(extras(c).flatMap((n) => sheet(c.key, n))) : null));
row('rel', '絵ごとの倍率 rel', noRel);
row('face', '顔 hud-face', (c) => need([`assets/ui/${c.key}hud-face.jpg`]));
row('cutin', 'カットイン 4枚', (c) => need(CUTS.map((n) => `assets/ui/${c.key}${n}.jpg`)));
// 残念院さんの一枚絵は assets.js の IMAGES に、ほかのキャラは stills に書く（result-clear は全員が持つ決まりなので、書かない）
const IMAGES = literal('src/assets.js', 'IMAGES');
for (const n of SOLO) row(n, n, (c) => need([`assets/ui/${c.key}${n}.jpg`]) || (n === 'result-clear' || (c.key ? c.stills?.includes(n) : IMAGES[n]) ? '' : '絵はあるが、stills に書いていない（読まれない）'));
row('ending', 'ending', (c) => need([`assets/ui/${c.key}ending.jpg`]) || (!c.key || c.lateStills?.includes('ending') ? '' : '絵はあるが、lateStills に書いていない（読まれない）'));
row('color', '色ちがい', (c) => {
  const cols = colorsOf(c);
  // 色ちがいは、つなぎ（optSheets）が無くても動くが、欠けると動きが硬くなるので、全部あるかを見る
  return cols.length ? half(need(cols.flatMap((k) => allSheets(c).flatMap((n) => sheet(k.key, n))))) : '色ちがいが無い';
});

// ---- 2. ガチャ ----
group('ガチャ', CHARACTERS);
{
  // 景品にする絵：エンディング（先に見せない）のほかの、横長の一枚絵ぜんぶ
  const arts = [...CUTS, ...SOLO], ids = new Set(PRIZES.map((p) => p.id));
  row('gacha', '景品 8点（表・絵・小さい絵）', (c) => {
    const l = arts.filter((n) => !ids.has(`${c.id}-${n}`));
    return l.length ? `景品の表に無い：${l.join('、')}` : need(PRIZES.filter((p) => p.id.startsWith(`${c.id}-`)).flatMap((p) => [p.data.url, `assets/gacha/th/${p.id}.jpg`]));
  });
  row('gacha-icon', 'プレイヤーのアイコン（景品。1つ以上）', (c) => noIcon(c.id));
  // 登場のムービー（変身など）を持つキャラは、その全編を、景品のムービーにもする（条件 need は、キャラの id）
  row('gacha-entry', '登場のムービーの全編が、景品にある', (c) => (c.entry ? (PRIZES.some((p) => p.type === 'movie' && p.need === c.id) ? '' : 'gacha-prizes.js の media に無い') : null));

  // ムービーと曲（全画面で流せる種類。src/gacha-types.js の play）。曲・動画のファイルは、公開用のフォルダへ写す場所に置く
  const media = PRIZES.filter((p) => prizeType(p).play), site = text('tools/make-site.mjs');
  group('ガチャのムービーと曲', media.map((p) => ({ id: p.id, p })));
  for (const p of media) NAME[p.id] = p.name;
  const files = ({ p }) => [p.data.video, p.data.audio, p.data.url].filter(Boolean);
  row('media-file', '動画・曲・絵のファイル', (m) => need(files(m)));
  row('media-thumb', '一覧の小さい絵（make-gacha-art.py）', (m) => (m.p.data.url ? need([`assets/gacha/th/${m.id}.jpg`]) : null)); // YouTube にだけあって、絵が届いていない物には無い
  row('media-site', '公開用のフォルダへ写す（make-site.mjs）', (m) => { const l = files(m).filter((f) => !site.includes(`copyDir('${f.split('/').slice(0, 2).join('/')}'`) || path.basename(f).startsWith('_')); return l.length ? `写していない：${l.join('、')}` : ''; });
  row('media-need', '先に見せない条件（need）', ({ p }) => (p.need && (Object.hasOwn(NEEDS, p.need) || STAGES.some((s) => s.id === p.need)) ? '' : '条件が無い（だれにでも出てよいなら、INTENDED に理由を書く）'));
  row('media-readme', 'README に、名前が出ている', ({ p }) => (text('README.md').includes(p.name) ? '' : '「クリアのガチャ」の節に無い'));
}

// ---- 3. 台詞 ----
group('台詞と文', CHARACTERS);
{
  const own = (kind, all) => (c) => { const l = all.filter((s) => !STORY[c.id]?.[kind]?.[s]?.length); return l.length ? `無い（共通の文になる）：${l.join('、')}` : ''; };
  row('tales', `小話 ${Object.keys(TALES).length}本`, own('tales', Object.keys(TALES)));
  row('turns', `話のはじめのひとこと ${TURNS.length}本`, own('turns', TURNS));
  // 小話の掛け合い（0.16.3）：うーぱは全キャラの小話に、残念院さんはゲストの小話に、1話に1コマ以上。声は、声のある人（VOICED）の行だけ（文と台詞の一致は check-prologue.mjs が見る）
  if (turnVoice) {
    const ids = Object.keys(TALES), chat = (by) => (c) => { const l = ids.filter((s) => !panelsOf(c.id, s).some((p) => p.by === by)); return l.length ? `行が無い：${l.join('、')}` : ''; };
    row('tales-upa', '小話に、うーぱの行', chat('upa'));
    row('tales-guru', '小話に、残念院さんの行（ゲストだけ）', (c) => (GURU.includes(c.id) ? null : chat('zannenin')(c)));
    row('tales-voice', '小話の声（声のある人の行）', (c) => {
      // 声の付く行なのに名前が無い／一覧（manifest.json）かファイルが無い
      const lines = ids.flatMap((s) => panelsOf(c.id, s).map((p, i) => ({ at: `${s} の ${i + 1}コマめ`, who: p.by || p.as || c.id, voice: p.voice })));
      for (const s of TURNS) lines.push({ at: `${s} のひとこと`, who: c.id, voice: turnVoice(c.id, s) });
      const need = lines.filter((x) => speaks(x.who));
      if (need.length && need.every((x) => !x.voice)) return 'まだ1本も録っていない'; // まるごと無い（VOICE_LATER）
      const l = need.filter((x) => !(MANIFEST.voice?.[x.voice] && here(MANIFEST.voice[x.voice]))).map((x) => `${x.at}（${x.voice || '声の名前が無い'}）`);
      return half(l.length ? `音声が無い：${l.join('、')}` : '');
    });
  }
  row('live', '対バンの掛け合い（erise-live.js）', (c) => (LIVE_TALK[c.id] ? '' : '無い（共通の文になる）'));
  if (EXCHANGES) row('upa-talk', 'うーぱとの掛け合い（upa-talk.js）', (c) => (EXCHANGES[c.id] ? '' : '無い（共通の文になる）'));
  // 掛け合いの声。前の版のフォルダ（声の名前が無い）では、見ない
  if (EXCHANGES && dialogue && talkLines('zannenin', 'before')[0].length > 4) row('talk-voice', '掛け合い・対バンの声（うーぱと自機の行）', (c) => {
    const lines = ['before', 'after'].flatMap((s) => talkLines(c.id, s).map((l, i) => ({ at: `うーぱ戦の${s === 'before' ? '前' : 'あと'} ${i + 1}行め`, need: l[1] === 'upa' || speaks(c.id), voice: l[4] })));
    dialogue(c).forEach((rows, n) => rows.forEach((l, k) => lines.push({ at: `対バン ${n + 1}場面めの ${k + 1}行め`, need: speaks(c.id) && (l[1] === c.name || l[1] === 'エリセ（あなた）'), voice: l[3] })));
    const l = lines.filter((x) => x.need && !(MANIFEST.voice?.[x.voice] && here(MANIFEST.voice[x.voice]))).map((x) => `${x.at}（${x.voice || '声の名前が無い'}）`);
    // 要る行に、声の名前が1つも無い ＝ まだ1本も録っていない（まるごと無い）
    return l.length && lines.every((x) => !x.need || !x.voice) ? 'まだ1本も録っていない' : half(l.length ? `音声が無い：${l.join('、')}` : '');
  });
  // 対バンの相手（エリセ）の行の声。前の版のフォルダ（エリセの声が無い）では、見ない
  if (dialogue && VOICED.includes('erise')) row('live-voice', '対バンの声（相手のエリセの行）', (c) => {
    if (LIVE_VOICE_LATER.includes(c.id) && dialogue(c).flat().every((x) => !x[3])) return 'まだ1本も録っていない';
    const l = dialogue(c).flatMap((rows, n) => rows.map((x, k) => ({ at: `${n + 1}場面めの ${k + 1}行め`, who: x[1], voice: x[3] })))
      .filter((x) => x.who === 'エリセ' && !(MANIFEST.voice?.[x.voice] && here(MANIFEST.voice[x.voice]))).map((x) => `${x.at}（${x.voice || '声の名前が無い'}）`);
    return half(l.length ? `音声が無い：${l.join('、')}` : '');
  });
  if (creditOf) row('credit', '制作者クレジットの記録', (c) => noCredit('character', c.id, c.fanwork));
  row('danmaku', '弾幕コメントの差し替え', (c) => (c.danmaku ? '' : '無い'));
  row('danmaku-guru', '弾幕に、教祖あての文が混ざらない', (c) => {
    if (GURU.includes(c.id)) return null;
    const l = Object.keys(LINES).filter((k) => !c.danmaku?.[k] && LINES[k].some((s) => GURU_WORDS.test(s)));
    return l.length ? l.map((k) => `${k}「${LINES[k].filter((s) => GURU_WORDS.test(s)).join('」「')}」`).join('、') : '';
  });
  row('voice', '声', (c) => (c.voice ? noVoice(c) : '無い'));
  row('words', '名前・特長4行・技の題・見出し', (c) => {
    const l = [!c.blurb && 'blurb', c.traits?.length !== 4 && 'traits（4行）', ...['beam', 'pillar', 'tea', 'ultimate'].map((k) => !c.cutin?.[k]?.title && `cutin.${k}.title`), ...['ultimateWord', 'shout', 'resultWord', 'comboWords'].map((k) => !c.fx?.[k] && `fx.${k}`)].filter(Boolean);
    return l.length ? `無い：${l.join('、')}` : '';
  });
  // ホームで大きく立つキャラの吹き出し（src/home-lines.js。文の長さは home.test.mjs が見る）
  row('home-lines', 'ホームのひとこと（ふだん5つ以上と、はじめ・チケット・全話のあと）', (c) => { const h = HOME_LINES[c.id]; return h ? [(h.lines || []).length < 5 && `lines が ${(h.lines || []).length}つ`, ...['start', 'ticket', 'done'].map((k) => !h[k] && `${k} が無い`)].filter(Boolean).join('、') : 'home-lines.js に無い'; });
  // その声（任意。名前は文の置き場所から決まる。1本も無ければ「無い」、一部だけなら欠け）
  if (homeVoices) row('home-voice', 'ホームのひとことの声（9本）', (c) => { const l = homeVoices(c.id), no = l.filter(([n]) => !(MANIFEST.voice?.[n] && here(MANIFEST.voice[n]))).map(([n]) => n); return no.length && no.length === l.length ? '1本も無い' : half(no.length ? `音声が無い：${no.join('、')}` : ''); });
  // 結果の画面の見出しは、すぐ右にガチャの札が出る（gacha-scene.js の drawGachaNote）。8字目から、札の下に入る
  row('result-word', '結果の見出しが、ガチャの札に隠れない（7字まで）', (c) => { const w = c.fx?.resultWord || ''; return [...w].length > 7 ? `「${w}」が ${[...w].length}字` : ''; });
  row('entry', '登場のムービー（持つキャラだけ）', (c) => { const l = c.entry ? [c.entry.long, c.entry.short].filter((f) => f && !here(f) && !here(`assets/entry/${f}`)) : []; return c.entry ? (l.length ? `動画が無い：${l.join('、')}` : '') : null; });
  // 公式の決まりで「非公式ファンメイド」などの明記が要るキャラ：キャラ選びの札（notice）、シェアのカードと投稿の文・題名とホームの画面・公開ページ（fanwork）
  const marked = (f) => (c) => (c.notice || c.fanwork ? half(f(c)) : null);
  if (CHARACTERS.some((c) => c.notice || c.fanwork)) {
    row('notice-select', 'ことわり書き：キャラ選びの札（notice）', marked((c) => (!c.notice ? 'notice が無い' : /fillText\(c\.notice/.test(menuSrc(root)) ? '' : 'scenes/chars.js が、描いていない')));
    row('notice-share', 'ことわり書き：シェアのカードと投稿の文（fanwork）', marked((c) => {
      if (!c.fanwork) return 'fanwork が無い';
      if (!shareData) return 'share.js が、まだ無い';
      const d = shareData({ from: 'story', stageId: 's1', stats: { name: '点検', time: 1, kills: 1, maxCombo: 1, diff: 'normal' }, rec: { rank: 'S', score: 1 } }, c.name, undefined, c.fanwork);
      const drawn = []; // カードを描かせて、出た字を集める（measureText・グラデーションのほかは、何もしない）
      drawCard(new Proxy({}, { get: (_, k) => (k === 'fillText' ? (t) => drawn.push(String(t)) : k === 'measureText' ? () => ({ width: 1 }) : () => ({ addColorStop() {} })), set: () => true }), d, null, null);
      return [!drawn.includes(c.fanwork) && 'カードに出ない', !d.text.includes(c.fanwork) && '投稿の文に入らない', !/shareData\([^\n]*\.fanwork[,)]/.test(text('src/share.js')) && '結果の画面が、渡していない'].filter(Boolean).join('、');
    }));
    row('notice-page', 'ことわり書き：題名とホームの画面、公開ページ（fanwork）', marked((c) => (!c.fanwork ? 'fanwork が無い'
      : [!/\.filter\(\(c\) => c\.fanwork\)/.test(menuSrc(root)) && '題名の画面（scenes/title.js）に出ない', !/fillText\([^\n]*\.fanwork|outlined\([^\n]*\.fanwork/.test(text('src/home.js')) && 'ホームの画面（home.js）に出ない', !text('index.html').includes(c.fanwork) && 'index.html に無い'].filter(Boolean).join('、'))));
  }
}

// ---- 4. 相手役（ボスとして出るキャラ） ----
{
  const foes = Object.entries(ENEMY_DEFS).filter(([, d]) => d.char).map(([v, d]) => ({ v, c: [...CHARACTERS, ...HIDDEN_CHARS].find((x) => x.id === d.char), id: d.char }));
  group('相手役', foes.map((f) => ({ ...f.c, id: f.id, v: f.v, hid: HIDDEN_CHARS.some((h) => h.id === f.id) })));
  row('foe-def', 'キャラの設定がある', (f) => (f.name ? '' : 'CHARACTERS にも、かくしキャラにも無い'));
  row('foe-art', '動きの絵・顔・カットイン', (f) => (f.name ? need([...allSheets(f).flatMap((n) => sheet(f.key, n)), ...['hud-face', ...CUTS, ...(f.stills || [])].map((n) => `assets/ui/${f.key}${n}.jpg`)]) : null));
  row('foe-rel', '絵ごとの倍率 rel', (f) => (f.name ? noRel(f) : null));
  row('foe-voice', '声（持つキャラだけ）', (f) => (f.voice ? noVoice(f) : null));
  row('foe-ent', '置き物の表（level.js の ENT_DEFS）', (f) => (ENT_DEFS[f.v] ? '' : '無い'));
  row('foe-danmaku', '弾幕：登場・本気・勝ったとき', (f) => { const n = f.v.slice(4), l = [`boss${n}`, `awake${n}`, `bosskill${n}`].filter((k) => !LINES[k]); return l.length ? `無い：${l.join('、')}` : ''; });
  row('foe-medal', '勝つともらえる称号', (f) => (MEDALS.some((m) => m.desc.includes(f.name)) ? '' : '無い'));
  row('foe-debug', 'デバッグの行き先（入る前に絵を読む）', (f) => (!SPECIAL ? null : new RegExp(`['"]${f.key}['"]`).test(text('src/debug-menu.js')) ? '' : 'debug-menu.js に、絵の接頭辞が無い'));
  // 図鑑の「相手役」の段（文の長さ・段階・記録は check-dex.mjs が見る）
  if (creditOf) row('credit', '制作者クレジットの記録', (f) => noCredit('character', f.id, f.fanwork));
  if (RIVALS) row('foe-dex', '図鑑の相手役（表・絵）', (f) => { const r = RIVALS.find((x) => x.id === f.v); return r ? need([rivalArt(r).url]) : 'dex-rivals.js の RIVALS に無い'; });
  row('foe-icon', 'プレイヤーのアイコン（景品。1つ以上）', (f) => noIcon(f.id));
  row('gacha-hidden', 'カットインが景品にある', (f) => (PRIZES.some((p) => p.data?.url?.startsWith(`assets/ui/${f.key}cutin`)) ? '' : '無い'));
}

// ---- 5. 話・舞台・スペシャル ----
{
  const themes = Object.keys(THEMES).map((id) => ({ id }));
  const inStory = new Set(STAGES.map((s) => stageLevel(s.id).theme));
  group('舞台', themes);
  row('theme-art', '背景・床の絵', (t) => need([`assets/bg/${THEMES[t.id].bg}.jpg`, ...sheet('', `tiles-${t.id}`)]));
  row('theme-bgm', '曲', (t) => { const f = MANIFEST.bgm?.[THEMES[t.id].bgm]; return f ? need([f]) : `manifest に無い：${THEMES[t.id].bgm}`; });
  row('theme-gacha', '背景が、景品にある', (t) => (PRIZES.some((p) => p.id === `bg-${t.id}`) ? need([`assets/gacha/th/bg-${t.id}.jpg`]) : 'gacha-prizes.js の places に無い'));
  row('ending-theme', 'エンディングの帰り道（ものがたりの舞台だけ）', (t) => {
    const src = (text('src/ending.js').match(/^const ORDER = \[(.*?)\]/m) || [])[1] || '';
    return inStory.has(t.id) ? (src.includes(`'${t.id}'`) ? '' : 'ending.js の ORDER に無い') : null;
  });

  const menus = [...menuSrc(root).matchAll(/id: '(special\d+)'/g)].map((m) => m[1]);
  const special = [...new Set([...menus, ...Object.keys(SPECIAL || {}).map((k) => `special${k}`)])];
  if (SPECIAL) {
    group('スペシャル', special.map((id) => ({ id })));
    row('sp-menu', 'うでだめしの行', (s) => (menus.includes(s.id) ? '' : 'scenes/challenge.js の SPECIALS に無い'));
    row('sp-debug', 'デバッグの行き先', (s) => { const p = SPECIAL[s.id.slice(7)]; return p && p.params(() => {}).stageId === s.id ? '' : 'debug-menu.js の SPECIAL に無い'; });
    row('sp-power', '敵の強さ（balance.js）', (s) => (MODE_POWER[s.id] ? '' : 'MODE_POWER に無い'));
    row('sp-medal', '称号', (s) => (MEDALS.some((m) => m.id === s.id) ? '' : 'MEDALS に無い'));
    row('sp-feat', 'キャラ別の実績（対バン勝ち）', (s) => (text('src/feats.js').includes(`'${s.id}'`) ? '' : 'feats.js の recordFeats に無い'));
  }

  // 記録の欄は、デバッグの「記録と解放」などで、付けたり消したりできること
  if (SPECIAL) {
    const src = text('src/debug-menu.js') + text('src/debug.js'), top = new Set(Object.keys(save.data));
    group('記録の欄とデバッグ', [...top].map((id) => ({ id })));
    row('debug-save', 'デバッグで書きかえられる', (k) => (new RegExp(`(save\\.data|\\bd)\\.${k.id}\\b`).test(src) || (k.id === 'skills' && /save\.learn/.test(src)) || (k.id === 'met' && /setRivals\(/.test(src)) ? '' : 'debug-menu.js に出てこない'));
  }
}

// ---- 坂としかけ（ステージの部品）。1つ足したら、工房の一覧・絵・動き・説明・見本・点検にも足す ----
if (PART_TILES.length) {
  const { demoLevel } = await load('tools/parts-demo.js');
  const demo = demoLevel ? demoLevel() : { tiles: [], ents: [] }, play = text('tools/parts-play.mjs'), rd = text('README.md'), ed = text('src/editor.js');
  const rows0 = demo.tiles.join(''), tile = (id) => TILE_DEFS.find((t) => `tile-${t.id}` === id);
  group('坂としかけ', [...PART_TILES.map((t) => ({ id: `tile-${t.id}`, name: `${t.ch}　${t.name}`, ch: t.ch })), ...Object.entries(ENT_DEFS).filter(([, d]) => d.group === 'gimmick' && !d.hidden).map(([id, d]) => ({ id, name: `${id}　${d.name}`, part: !!PART_ENTS[id] }))]);
  // 工房の一覧は、定義の group ごとの段でできる。段に無い group は、どこにも出ない
  row('part-editor', '工房の一覧に出る', (p) => {
    const g = p.ch ? tile(p.id)?.group : ENT_DEFS[p.id].group, l = (ed.match(p.ch ? /^const TILE_GROUPS = .*$/m : /^const ENT_GROUPS = .*$/m) || [''])[0];
    return g && l.includes(`'${g}'`) ? '' : 'editor.js の段に無い';
  });
  row('part-art', '絵', (p) => {
    if (p.ch) return null; // タイルの絵は、色と坂の形からプログラムで描く
    const d = ENT_DEFS[p.id];
    if (p.part) return new RegExp(`type === '${p.id}'|case '${p.id}'`).test(text('src/parts-draw.js')) ? '' : 'parts-draw.js の drawPartIcon に無い';
    return need(sheet('', d.sheet)) || (JSON.parse(text(`assets/sprites/${d.sheet}.json`)).bbox?.[d.frame] ? '' : `${d.sheet} の ${d.frame} 番のコマが無い`);
  });
  row('part-move', '動き', (p) => (p.ch ? null : new RegExp(`['"]${p.id}['"]`).test(p.part ? text('src/gimmicks.js') : playSrc(root)) ? '' : `${p.part ? 'gimmicks.js' : 'play.js'} に無い`));
  // 坂とからくりは「坂とからくり」の節に、記号・id で（`J`、`r a y` など）。前からあるしかけは、名前で書いてある
  const at0 = rd.indexOf('### 坂とからくり'), words = new Set([...rd.slice(at0, rd.indexOf('\n### ', at0 + 5)).matchAll(/`([^`\n]+)`/g)].flatMap((m) => m[1].split(/[\s/]+/)).flatMap((x) => (/^\d+$/.test(x) ? [...x] : [x])));
  row('part-readme', 'README の説明', (p) => (p.ch || p.part ? (words.has(p.ch || p.id) ? '' : '「坂とからくり」の節に無い') : rd.includes(ENT_DEFS[p.id].name.split('（')[0]) ? '' : '名前が出てこない'));
  row('part-demo', '見本のステージ（parts-demo.js）', (p) => (p.ch ? (rows0.includes(p.ch) ? '' : '置いていない') : p.part ? (demo.ents.some((e) => e.t === p.id) ? '' : '置いていない') : null));
  row('part-play', '本物のゲームでの点検（parts-play.mjs）', (p) => (p.part ? (play.includes(`t: '${p.id}'`) ? '' : 'parts-play.mjs に出てこない') : null));
  const guide = text('docs/stage-authoring-for-agents.md'), reach = text('src/stage-check.js');
  if (guide) row('part-guide', 'AI向けの手引き', (p) => (guide.includes(`| \`${p.ch || p.id}\` |`) ? '' : '表に無い（make-stage-guide.mjs を回す）'));
  if (reach) row('part-reach', '到達の検査（stage-check.js）が知っている', (p) => (p.ch ? null : new RegExp(`['"]${p.id}['"]`).test(reach) ? '' : 'stage-check.js に出てこない'));
}

// ---- からくりステージ（うでだめし）。ゴールまで行けるかは、tools/stage-check.mjs と tools/stage-play.mjs が見る ----
if (TRICKS.length) {
  const guide = text('docs/stage-authoring-for-agents.md'), rd = text('README.md'), of = (c) => TRICKS.find((t) => t.id === c.id);
  group('からくりステージ', TRICKS.map((t) => ({ id: t.id, name: `${t.id}　${t.name}` })));
  row('tk-menu', 'うでだめしの入口と一覧', () => (/go\('tricks'\)/.test(menuSrc(root)) && /scenes\.tricks\b/.test(text('src/main.js')) && /\bTRICKS\b/.test(text('src/trick-scene.js')) ? '' : '一覧の画面へ行けない'));
  row('tk-debug', 'デバッグの行き先と、記録の付け外し', () => ((text('src/debug-menu.js').match(/\bTRICKS\.(map|filter)/g) || []).length >= 2 ? '' : 'debug-menu.js に無い'));
  row('tk-power', '敵の強さ（balance.js）', (c) => (MODE_POWER[c.id] ? '' : 'MODE_POWER に無い'));
  row('tk-medal', '称号（文に、ステージの名前がある）', (c) => { const m = MEDALS.find((x) => x.id === c.id); return !m ? 'MEDALS に無い' : m.desc.includes(of(c).name) ? '' : '称号の文の名前が、ステージの名前とちがう'; });
  row('tk-words', 'めやすの時間・一言・説明・区間の表', (c) => { const t = of(c), l = [!(t.par > 0) && 'par', !t.one && 'one', !t.note && 'note', !t.design?.区間?.length && 'design.区間'].filter(Boolean); return l.length ? `無い：${l.join('、')}` : ''; });
  row('tk-guide', '手引きの手本', (c) => (guide.includes(`「${of(c).name}」（`) ? '' : '手引きに無い（make-stage-guide.mjs を回す）'));
  // 作り手（owner）のステージは、記録があればよい。提供された物は、出すかどうかまで決まっていること
  if (creditOf) row('tk-credit', '制作者クレジットの記録', (c) => (makersOf('stage', c.id).some((m) => m.id === 'owner') ? '' : noCredit('stage', c.id)));
  row('tk-readme', 'README の説明', (c) => (rd.includes(of(c).name) ? '' : '名前が出てこない'));
}

// ---- ものがたりの第二章（src/chapter2.js）。ゴールまでと金の印は、tools/stage-check.mjs・stage-play.mjs・seal-play.mjs が見る ----
if (CHAPTER2.length) {
  const of = (c) => CHAPTER2.find((s) => s.id === c.id);
  group('ものがたりの第二章', CHAPTER2.map((s) => ({ id: s.id, name: `${s.id}　${stageLevel(s.id).name}` })));
  row('c2-debug', 'デバッグの行き先（章ごと）', () => (/\bCHAPTERS\.flatMap/.test(text('src/debug-menu.js')) ? '' : 'debug-menu.js に無い'));
  row('c2-words', 'めやすの時間・強さ・主題・区間の表・金の印3つ', (c) => { const s = of(c), l = [!(s.par > 0) && 'par', !(s.power > 0) && 'power', !s.design?.主題 && 'design.主題', !s.design?.区間?.length && 'design.区間', s.seals?.length !== 3 && 'seals'].filter(Boolean); return l.length ? `無い：${l.join('、')}` : ''; });
  if (creditOf) row('c2-credit', '制作者クレジットの記録', (c) => (makersOf('stage', c.id).some((m) => m.id === 'owner') ? '' : noCredit('stage', c.id)));
}

// ---- 6. ほかの道具・公開・書類 ----
group('道具・公開・書類', [{ id: 'all' }]);
NAME.all = '全体';
{
  const ids = CHARACTERS.map((c) => c.id);
  row('save-ids', 'check-save.mjs の、キャラの一覧', () => {
    const m = text('tools/check-save.mjs').match(/const IDS = \[(.*?)\]/);
    if (!m) return ''; // 一覧を直書きしなくなった
    const l = ids.filter((id) => !m[1].includes(`'${id}'`)); return l.length ? `無い：${l.join('、')}` : '';
  });
  row('site', '公開用のフォルダへ写す物（make-site.mjs）', () => {
    const src = text('tools/make-site.mjs'), l = fs.readdirSync(file('assets'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'audio' && !src.includes(`copyDir('assets/${d.name}'`)).map((d) => d.name);
    return l.length ? `写していない：${l.map((n) => `assets/${n}`).join('、')}` : ''; // 音は manifest から写す
  });
  row('audio', '音の一覧（manifest.json）のファイルが、全部ある', () => need(['bgm', 'sfx', 'voice'].flatMap((k) => Object.values(MANIFEST[k] || {}))));
  row('orphan', '絵のフォルダに、持ち主がいる', () => {
    const keys = new Set([...CHARACTERS, ...HIDDEN_CHARS].flatMap((c) => [c.key, ...(c.colors || []).map((k) => k.key)]).map((k) => k.replace(/\/$/, '')));
    for (const x of RIVALS || []) keys.add(rivalArt(x).url.split('/').at(-2)); // 図鑑の相手役の絵（assets/ui/dex）。使っていない絵は check-dex.mjs が見る
    const l = ['assets/sprites', 'assets/ui'].flatMap((d) => fs.readdirSync(file(d), { withFileTypes: true }).filter((e) => e.isDirectory() && !keys.has(e.name)).map((e) => `${d}/${e.name}`));
    return l.length ? `どのキャラの物でもない：${l.join('、')}` : '';
  });
  const say = JSON.stringify(HISTORY), rd = text('README.md');
  row('history', '更新履歴に、名前が出ている', () => { const l = CHARACTERS.filter((c) => c.key && !say.includes(c.name)).map((c) => c.name); return l.length ? `無い：${l.join('、')}` : ''; });
  row('readme', 'README に、名前が出ている', () => { const l = [...CHARACTERS, ...HIDDEN_CHARS].filter((c) => !rd.includes(c.name)).map((c) => c.name); return l.length ? `無い：${l.join('、')}` : ''; });
  row('notice', 'ことわり書きのあるキャラは、README にも「非公式」とある', () => { const l = CHARACTERS.filter((c) => c.notice && !new RegExp(`${c.name}[^\\n]*非公式|非公式[^\\n]*${c.name}`).test(rd)).map((c) => c.name); return l.length ? `無い：${l.join('、')}` : ''; });
  row('conflict', '取り込みの印（<<<<<<<）が残っていない', () => {
    const l = ['README.md', 'index.html', 'docs/new-character-art-guide.md', ...['src', 'tools'].flatMap((d) => under(d, /\.(m?js|json|py|sh)$/))].filter((f) => /^(<{7}|>{7}) /m.test(text(f)));
    return l.length ? `残っている：${l.join('、')}` : '';
  });

  if (creditOf) {
    row('credit-form', '制作者クレジットの形（https・了承の記録・出す印）', () => lintMakers(MAKERS, workName).join('、'));
    row('credit-story', 'ものがたりの話と小話に、クレジットの記録がある', () => {
      const l = [...STAGES.map((s) => ['stage', s.id]), ...Object.keys(TALES).map((id) => ['story', id])].filter(([r, id]) => !makersOf(r, id).length || (!makersOf(r, id).some((m) => m.id === 'owner') && noCredit(r, id)));
      return l.length ? `無いか、決まっていない：${l.map((x) => x.join(' ')).join('、')}` : '';
    });
    row('credit-way', '画面が、クレジットの関数を通している', () => {
      const l = under('src', /\.js$/).filter((f) => !/src\/credits(-list)?\.js$/.test(f) && /\bMAKERS\b/.test(text(f))).map((f) => `${f} が MAKERS をじかに読む`);
      for (const c of [...CHARACTERS, ...HIDDEN_CHARS, ...(RIVALS || [])]) if ('link' in c) l.push(`${c.name} の定義に link がある（src/credits.js へ移す）`);
      return [...l, ...(/scenes\.credits\b/.test(text('src/main.js')) && /go\('credits'/.test(menuSrc(root) + ['settings', 'home'].map((n) => text(`src/${n}.js`)).join('')) ? [] : ['クレジットの画面へ行けない'])].join('、');
    });
  }

  // 書体：src の字が、原本にはあるのに、絞った woff2 に無い（tools/build-fonts.py の回し忘れ）
  row('font', '画面の字が、書体に入っている（build-fonts.py）', () => {
    const cs = new Set(); for (const f of [...under('src', /\.js$/), 'index.html']) for (const c of text(f)) if (c.codePointAt(0) > 0x7f) cs.add(c.codePointAt(0));
    const out = [];
    for (const f of fs.readdirSync(file('assets/fonts')).filter((n) => /^(Kaisei|Reggae|ZenKaku).*\.woff2$/.test(n))) {
      const raw = `fonts-src/${f.replace('.woff2', '.ttf')}`; if (!here(raw)) continue;
      const a = cmap(sfnt(fs.readFileSync(file(raw)))), b = cmap(woff2(fs.readFileSync(file(`assets/fonts/${f}`))));
      const l = [...cs].filter((c) => a.has(c) && !b.has(c));
      if (l.length) out.push(`${f}：${l.slice(0, 20).map((c) => String.fromCodePoint(c)).join('')}（${l.length}字）`);
    }
    return out.length ? `入っていない：${out.join('、')}` : '';
  });
}

// ---- 7. ガイドの早見表（docs/new-character-art-guide.md）が、いまのゲームと合うか ----
{
  const g = text('docs/new-character-art-guide.md'), tbl = g.slice(g.indexOf('早見表'), g.indexOf('\n## 1.'));
  const cells = (l) => l.split('|').slice(1, -1).map((s) => s.trim()), lines = tbl.split('\n').filter((l) => l.startsWith('|')).map(cells);
  const head = lines.find((l) => l[0] === '項目') || [];
  // 見出しは、短い名前（「魔法少女」）のことがある
  const col = (c) => head.findIndex((h, i) => i > 1 && h && (c.name === h || (c.name.includes(h) && !CHARACTERS.some((x) => x.name === h))));
  const foes = new Set(Object.values(ENEMY_DEFS).map((d) => d.char).filter(Boolean)), ex = (c, n) => here(`assets/ui/${c.key}${n}.jpg`);
  const WANT = [
    [/^待機/, (c) => !!c.anim?.idle], [/つなぎ/, (c) => !!c.anim?.trans], [/result-clear/, (c) => ex(c, 'result-clear')], [/result-over/, (c) => ex(c, 'result-over')],
    [/cutin-defeat/, (c) => ex(c, 'cutin-defeat')], [/title-kv/, (c) => ex(c, 'title-kv')], [/`ending`/, (c) => ex(c, 'ending')],
    [/^色ちがい/, (c) => colorsOf(c).length > 0], [/^声/, (c) => !!c.voice], [/^ホームのひとことの声/, (c) => !!homeVoices && homeVoices(c.id).every(([n]) => MANIFEST.voice?.[n])], [/^弾幕/, (c) => !!c.danmaku], [/^ボスとして/, (c) => foes.has(c.id)],
    [/^技の動きを増やす/, (c) => extras(c).some((n) => n !== 'p-idle' && n !== 'p-glide')],
    ...(CHARACTERS.some((c) => c.entry) ? [[/^登場のムービー/, (c) => !!c.entry]] : []),
  ];
  group('ガイドの早見表', CHARACTERS);
  row('guide-col', '列がある', (c) => (col(c) >= 0 ? '' : '早見表に、このキャラの列が無い'));
  row('guide', '○×が、いまのゲームと合う', (c) => {
    if (col(c) < 0) return null;
    const i = col(c), out = [];
    for (const [re, f] of WANT) {
      const l = lines.find((x) => re.test(x[0])), v = l && l[i];
      if (!l) { if (c === CHARACTERS[0]) out.push(`行が無い ${re.source}`); continue; }
      const m = /^○/.test(v) ? true : /^×/.test(v) ? false : null;
      if (m !== null && m !== f(c)) out.push(`「${l[0].split('（')[0]}」が ${v || '空'}（いまは ${f(c) ? '○' : '×'}）`);
      if (v === undefined || v === '') out.push(`「${l[0].split('（')[0]}」が空`);
    }
    return out.join('、');
  });
}

// ---- 書体の中の字の一覧（cmap）を読む ----
function sfnt(b) {
  const n = b.readUInt16BE(4);
  for (let i = 0; i < n; i += 1) { const p = 12 + i * 16; if (b.toString('latin1', p, p + 4) === 'cmap') return b.subarray(b.readUInt32BE(p + 8), b.readUInt32BE(p + 8) + b.readUInt32BE(p + 12)); }
  throw new Error('cmap が無い');
}
function woff2(b) {
  const n = b.readUInt16BE(12); let p = 48, off = 0, hit = null;
  const num = () => { let v = 0; for (;;) { const x = b[p]; p += 1; v = v * 128 + (x & 127); if (!(x & 128)) return v; } };
  for (let i = 0; i < n; i += 1) {
    const flag = b[p]; p += 1; const k = flag & 63; let tag = k;
    if (k === 63) { tag = b.toString('latin1', p, p + 4); p += 4; }
    const orig = num(), glyf = k === 10 || k === 11, moved = glyf ? flag >> 6 !== 3 : flag >> 6 !== 0; // 10・11＝glyf・loca（0 が「変換あり」）
    const len = moved ? num() : orig;
    if (tag === 0 || tag === 'cmap') hit = [off, len];
    off += len;
  }
  const data = zlib.brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20)));
  return data.subarray(hit[0], hit[0] + hit[1]);
}
function cmap(t) {
  const out = new Set(), n = t.readUInt16BE(2);
  for (let i = 0; i < n; i += 1) {
    const s = t.subarray(t.readUInt32BE(4 + i * 8 + 4)), fmt = s.readUInt16BE(0);
    if (fmt === 12) for (let g = 0; g < s.readUInt32BE(12); g += 1) { const q = 16 + g * 12; for (let c = s.readUInt32BE(q); c <= s.readUInt32BE(q + 4); c += 1) out.add(c); }
    if (fmt === 4) {
      const k = s.readUInt16BE(6) / 2, u = (a) => s.readUInt16BE(a);
      for (let g = 0; g < k; g += 1) {
        const end = u(14 + g * 2), start = u(16 + k * 2 + g * 2), d = u(16 + k * 4 + g * 2), r = 16 + k * 6 + g * 2, ro = u(r);
        for (let c = start; c <= end && c < 0xffff; c += 1) { const gid = ro ? u(r + ro + (c - start) * 2) : (c + d) & 0xffff; if (gid) out.add(c); }
      }
    }
  }
  return out;
}

// ---- 出す ----
const width = (s) => [...s].reduce((n, c) => n + (c.codePointAt(0) > 0xff ? 2 : 1), 0), padTo = (s, n) => s + ' '.repeat(Math.max(0, n - width(s)));
for (const g of groups) {
  // 列が多く、行が少ない表は、縦横を入れ替えて出す
  let head = ['項目', ...g.cols.map((c) => c.name || c.id)], rows = g.rows;
  if (g.cols.length > 6 || g.cols[0]?.id === 'all') { const h = ['', ...g.rows.map((r) => r[0])]; rows = g.cols.map((c, i) => [c.name || c.id, ...g.rows.map((r) => r[i + 1])]); head = h; }
  if (g.cols[0]?.id === 'all') { head = ['項目', '全体']; rows = g.rows; }
  if (md) { console.log(`\n### ${g.title}\n\n| ${head.join(' | ')} |\n|${head.map(() => ' --- |').join('')}\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`); continue; }
  const w = head.map((h, i) => Math.max(width(h), ...rows.map((r) => width(r[i]))));
  console.log(`\n■ ${g.title}`);
  for (const r of [head, ...rows]) console.log(`  ${r.map((s, i) => padTo(s, w[i])).join('  ')}`);
}
const list = (title, l) => { if (l.length) { console.log(`\n${md ? '### ' : ''}${title} ${l.length} 件${md ? '\n' : ''}`); for (const s of l) console.log(`${md ? '- ' : '  '}${s}`); } };
list('意図どおり（理由は INTENDED）', fine);
list('決まっていない（ASK）', asks);
// 許可の行のうち、もう物がそろっていて要らなくなった物
list('もう要らない許可の行（消してよい）', [...Object.keys(INTENDED), ...Object.keys(ASK)].filter((k) => ready.has(k)));
list('対応漏れ', bad);
if (!bad.length) console.log('\n対応漏れは無い。');
process.exit(bad.length ? 1 : 0);
