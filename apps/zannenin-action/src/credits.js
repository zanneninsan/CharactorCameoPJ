// 制作者クレジットのデータ（ここ1か所だけに持つ）と、引く関数。2026-12-26 追加。書き方・足し方は README「制作者クレジット」。
//
// いちばん大事な決まり：出すのは、制作者が「出してよい」と返事をした項目を、返事をもらった場所にだけ。
//   - 項目（活動名・リンク1つずつ）ごとに、on に「出してよい場所」を書く。書かなければ、どこにも出ない（はじめは、出さない）
//   - consent.state が 'ok' でない人の物は、on に何を書いても出ない
//   - このファイルは公開のリポジトリとゲームに入る。返事をもらっていない名前・アカウント・リンクは、「出さない」印を付けてでも書かない。
//     すでに公開の書類（README・docs/guests/）に載っているリンクだけは、hold に理由を書いて置いてよい
//   - 画面・道具は MAKERS をじかに読まない。かならず creditOf（か、それを使う src/credits-list.js）を通す
// 形がくずれていないかは、tools/credits.test.mjs と tools/check-coverage.mjs が見る。

// 出してよい場所
export const PLACES = {
  credits: 'ゲームの中のクレジット画面',
  card: 'キャラ選びの札',
  dex: '図鑑の相手役の札',
  work: 'ステージの一覧と、話のはじまり（「作：」）',
  pv: 'PV',
  post: '投稿の文',
  ogp: '告知の絵（OGP）',
};
// 役割。of に書く物：character＝キャラの id、stage＝話（s1〜）とからくり（t1〜）の id、story＝小話の話の id、ほかは画面に出す言葉そのまま（曲の名前など）
export const ROLES = { character: 'キャラクター', story: 'ストーリー', stage: 'ステージ', music: '曲', voice: '声', art: '絵', make: '制作' };
export const LINK_KINDS = ['page', 'site', 'x', 'other'];
const run = (head, n) => Array.from({ length: n }, (_, i) => `${head}${i + 1}`);

// 1人（1組）＝1件。
//   name：{ text, on }　links：[{ kind, label, url, on, hold }]（label は「〜を開く」の前に付く短い名前。url は https だけ）
//   roles：[{ role, of: [id…] }]
//   consent：{ state, date, at, todo }
//     state …… 'ok'（出してよい項目と場所の返事がある）／'none'（出さないと決まっている）／'open'（まだ決まっていない）
//     at …… 根拠の場所（返事の中身は、そちらに書く）　todo …… 'open' のとき、何を決めるか
export const MAKERS = [
  {
    id: 'owner',
    name: { text: '', on: [] }, links: [],
    roles: [
      { role: 'character', of: ['zannenin', 'mahou', 'upa'] },
      { role: 'stage', of: [...run('s', 19), ...run('t', 3), ...run('c2s', 9)] },
      { role: 'story', of: ['s1', 's4', 's7', 's10', 's13', 's16', 's19'] },
    ],
    consent: { state: 'open', date: '2026-12-26', at: 'README「制作者クレジット」', todo: 'このゲームの作り手の活動名・リンクを、どこに、どう出すか（うーぱは「クレジット不要」）' },
  },
  {
    id: 'erise-maker',
    name: { text: '', on: [] }, // 作者名は書かない
    links: [{ kind: 'page', label: 'キャラページ', url: 'https://zanneninsan.github.io/CharactorCameoPJ/erise-vooga/', on: ['credits', 'dex'] }],
    roles: [{ role: 'character', of: ['erise'] }],
    consent: { state: 'ok', date: '2026-12-18', at: 'README「自機を増やす」' },
  },
  {
    id: 'hanabi-maker',
    name: { text: '', on: [] }, links: [], // キャラページは無い。できたら、そのリンクだけ
    roles: [{ role: 'character', of: ['hanabi'] }],
    consent: { state: 'none', date: '2026-12-24', at: 'README「自機を増やす」' },
  },
  {
    // 公式の決まりの「非公式ファンメイド」の明記は、ここではなく、キャラの定義の notice・fanwork（src/characters-guest.js）。どの出し方でも、必ず一緒に出る
    id: 'nike-maker',
    name: { text: '', on: [] },
    links: [{ kind: 'site', label: '公式サイト', url: 'https://nikechan.com/', on: [], hold: 'README には載せてあるが、ゲームの画面には出していない。画面に出すかは、確かめてから' }],
    roles: [{ role: 'character', of: ['nike'] }],
    consent: { state: 'ok', date: '2026-12-25', at: 'docs/guests/nikechan.md' },
  },
  {
    id: 'niku-maker',
    name: { text: '', on: [] },
    links: [{ kind: 'site', label: '公式サイト', url: 'https://niku.studio/', on: [], hold: 'README には載せてあるが、ゲームの画面には出していない。画面に出すかは、確かめてから' }],
    roles: [{ role: 'character', of: ['niku'] }],
    consent: { state: 'ok', date: '2026-12-26', at: 'docs/guests/niku.md' },
  },
  {
    id: 'oto-maker',
    name: { text: '', on: [] }, // 作者名・「非公式」「ファンメイド」は書かない（作者の返事）
    links: [{ kind: 'page', label: 'キャラページ', url: 'https://zanneninsan.github.io/CharactorCameoPJ/shizumi-oto/', on: ['credits', 'card'] }],
    roles: [{ role: 'character', of: ['oto'] }],
    consent: { state: 'ok', date: '2026-12-26', at: 'docs/guests/oto.md' },
  },
  {
    id: 'vanilla-maker',
    name: { text: '', on: [] }, links: [], // 画面は「バニラ」の名前だけ
    roles: [{ role: 'character', of: ['vanilla'] }],
    consent: { state: 'open', date: '2026-12-26', at: 'docs/guests/vanilla.md', todo: '活動名・リンクを出すか、どこに出すか（作者と相談中）' },
  },
  {
    id: 'fio-maker',
    name: { text: '', on: [] }, // 受け取ったのはリンク4つだけ。作者名・肩書き・説明は書かない。リンクの名前は、URL にある字だけで作る
    links: [
      { kind: 'x', label: 'X @Ludi_uni', url: 'https://x.com/Ludi_uni', on: ['credits', 'card'] },
      { kind: 'x', label: 'X @Fio_DOLL', url: 'https://x.com/Fio_DOLL', on: ['credits', 'card'] },
      { kind: 'site', label: 'doll-project.com', url: 'https://doll-project.com/', on: ['credits', 'card'] },
      { kind: 'other', label: 'YouTube @fio_doll', url: 'https://www.youtube.com/@fio_doll', on: ['credits', 'card'] },
    ],
    roles: [{ role: 'character', of: ['fio'] }],
    consent: { state: 'ok', date: '2026-12-29', at: 'docs/guests/fio.md' },
  },
  {
    // work は「ノンの話やステージを作ったとき、活動名だけ」の返事（いまは、当てはまる物が無い）
    id: 'non-maker',
    name: { text: 'is/Non', on: ['credits', 'card', 'dex', 'work', 'pv', 'post', 'ogp'] },
    links: [
      { kind: 'x', label: 'X', url: 'https://x.com/is_r05', on: ['credits', 'card', 'dex', 'pv', 'post', 'ogp'] },
      { kind: 'site', label: '公式サイト', url: 'https://non-diary.pages.dev/', on: ['credits', 'card', 'dex', 'pv', 'post', 'ogp'] },
      { kind: 'page', label: '紹介ページ', url: 'https://non-diary.pages.dev/about/', on: ['credits', 'card', 'dex', 'pv', 'post', 'ogp'] },
    ],
    roles: [{ role: 'character', of: ['non'] }],
    consent: { state: 'ok', date: '2026-12-26', at: 'docs/guests/non.md' },
  },
];

// https の、ふつうのリンクだけを通す（javascript: など・名前とパスワードつき・空白や制御の字が混ざった物は、空の文字にする）
export function safeUrl(url) {
  if (typeof url !== 'string' || /[\s\u0000-\u001f\u007f\\]/.test(url) || !/^https:\/\/[^/]/i.test(url)) return '';
  try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.href : ''; } catch { return ''; }
}

const NONE = Object.freeze({ names: Object.freeze([]), links: Object.freeze([]) });
// この場所に出してよい物だけを返す：{ names: [活動名…], links: [{ kind, label, url }…] }。無ければ、どちらも空
export function creditOf(role, id, place) {
  if (!Object.hasOwn(PLACES, place)) return NONE;
  const names = [], links = [], ok = (x) => !!x && Array.isArray(x.on) && x.on.includes(place);
  for (const m of MAKERS) {
    if (m.consent?.state !== 'ok' || !m.roles.some((r) => r.role === role && r.of.includes(id))) continue;
    if (ok(m.name) && m.name.text && !names.includes(m.name.text)) names.push(m.name.text);
    for (const l of m.links) { const url = ok(l) ? safeUrl(l.url) : ''; if (url && !links.some((x) => x.url === url)) links.push({ kind: l.kind, label: l.label, url }); }
  }
  return names.length || links.length ? { names, links } : NONE;
}
// 「作：◯◯」。出してよい名前が無ければ、空の文字
export function byline(role, id) { const { names } = creditOf(role, id, 'work'); return names.length ? `作：${names.join('・')}` : ''; }
