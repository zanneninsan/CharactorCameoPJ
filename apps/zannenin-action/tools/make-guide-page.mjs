// 提供してくれる人への「入口のページ」（guide/index.html）と、AIエージェント向けの索引（guide/llms.txt）を、原本の md から書き出す。
// 使い方（apps/zannenin-action で）:
//   node tools/make-guide-page.mjs           入口のページの「自動」の囲みの中と、索引を作り直す
//   node tools/make-guide-page.mjs --check   作り直した物と、いまの物が同じかを見る（ちがえば終わりの番号が 1）。書体に無い字も知らせる
//
// 原本は docs/contributor-guide.md。題・要約・渡せる物・流れ・目次・手引きの一覧は、ここから取る（取り方は下の readGuide）。
// 原本の形が変わって取れないときは、何が無いかを言って止まる。囲みの外（見出し・案内の文）は、ページに手で書く。
// 公開用の組み立て（tools/make-site.mjs）は、下の guideFiles() が返す物を写す。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(root, '../..');
export const SITE = 'https://zanneninsan.github.io/CharactorCameoPJ/zannenin/action/';
export const BLOB = 'https://github.com/zanneninsan/CharactorCameoPJ/blob/main/';
export const RAW = 'https://raw.githubusercontent.com/zanneninsan/CharactorCameoPJ/main/';
const APP = 'apps/zannenin-action/';
const MAIN = 'docs/contributor-guide.md';
// リンクになっていないファイル名の、取り方
const WHERE = `文の中の \`src/…\`・\`docs/…\`・\`tools/…\`・\`prompts/…\`・\`assets/…\`・README（\`README.md\`）の中身は、${RAW}${APP} のうしろに、その名前を続けると取れる。`;
const PAGE = 'guide/index.html', INDEX = 'guide/llms.txt', OGP = 'guide/ogp.jpg', CHARS = 'guide/fonts/chars.txt';
const GAME = '残念院さんアクション（仮）';

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const must = (v, what) => { if (!v || (Array.isArray(v) && !v.length)) throw new Error(`${MAIN} から取れない：${what}（書き方が変わったなら、tools/make-guide-page.mjs の readGuide を合わせる）`); return v; };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').trim();
const html = (s) => esc(s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
const titleOf = (md, rel) => { const m = /^# (.+)$/m.exec(md); if (!m) throw new Error(`題（# ）が無い：${rel}`); return plain(m[1]); };
// GitHub が見出しに付ける、飛び先の名前（記号を落とし、空白を - にする）
export const slug = (h) => plain(h).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');

// 見出し1つぶんの中身（次の、同じか上の深さの見出しまで）
function section(md, head, depth) {
  const lines = md.split('\n'), from = lines.findIndex((l) => l.startsWith(`${'#'.repeat(depth)} `) && l.includes(head));
  must(from >= 0, `見出し「${head}」`);
  const to = lines.findIndex((l, i) => i > from && /^#+ /.test(l) && /^#+/.exec(l)[0].length <= depth);
  return lines.slice(from + 1, to < 0 ? undefined : to).join('\n');
}

export function readGuide() {
  const md = read(MAIN), title = titleOf(md, MAIN);
  // 要約：題のすぐ下の段落の1行目
  const summary = must(plain((md.split('\n\n')[1] || '').split('\n')[0]), '要約（題のすぐ下の1行目）');
  // 流れ：「することは3つ」の番号の並び
  const steps = must(/\*\*することは.+?\*\*\n\n((?:\d+\. .+\n)+)/.exec(md), '「することは3つ」の並び')[1].trim().split('\n').map((l) => l.replace(/^\d+\. /, ''));
  // 渡せる物：1章の表（渡す物・形・くわしい手引き）
  const rows = must(section(md, '何を渡せるか', 2).split('\n').filter((l) => /^\| \*\*/.test(l)), '1章の表').map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  const things = rows.map(([what, form, where]) => {
    const m = must(/^\*\*(.+?)\*\*(?:（(.+)）)?$/.exec(what), `1章の表の「${what}」`);
    const link = /\]\(([^)#]+\.md)\)/.exec(where);
    return { name: m[1], note: m[2] || '', form: plain(form).split('。')[0], doc: link ? `docs/${link[1]}` : MAIN, where: link ? '' : plain(where) };
  });
  const toc = must([...md.matchAll(/^## (.+)$/gm)].map((m) => m[1]), '章の見出し');
  const order = must(section(md, '読む順番', 3).split('\n').filter((l) => /^\d+\. /.test(l)), '6章の「読む順番」');
  const reply = must(/^### (渡すときの返事の形)$/m.exec(md), '「渡すときの返事の形」')[1];
  // キャラクターだけの順番：1-1章の「順番は、**…**」（全部描いてから票を渡すと、描き直しになるため、索引と渡す文にも出す）
  const drawOrder = must(/^順番は、\*\*(.+?)\*\*/m.exec(section(md, '1-1', 3)), '1-1章の「順番は、」')[1];
  const docs = [MAIN, ...new Set(things.map((t) => t.doc).filter((d) => d !== MAIN))].map((rel) => ({ rel, title: titleOf(read(rel), rel), url: SITE + rel, blob: BLOB + APP + rel, for: things.filter((t) => t.doc === rel && rel !== MAIN).map((t) => t.name) }));
  return { title, summary, steps, things, toc, order, reply, drawOrder, docs };
}

// 公開用の写し：相対リンクを、絶対の URL に書きかえる。一緒に公開する md へは公開サイトの、ほかはリポジトリの、中身がそのまま取れる URL にする
export function absoluteLinks(md, rel, published) {
  let fence = false;
  return md.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) return line;
    return line.replace(/\]\(([^)\s]+)\)/g, (all, to) => {
      if (/^([a-z]+:|#)/i.test(to)) return all;
      const [file, hash] = to.split('#'), abs = path.resolve(root, path.dirname(rel), decodeURI(file));
      if (!fs.existsSync(abs)) throw new Error(`${rel} のリンクの先が無い：${to}`);
      const inApp = path.relative(root, abs).replaceAll('\\', '/'), inRepo = path.relative(repo, abs).replaceAll('\\', '/');
      return `](${encodeURI(published.includes(inApp) ? SITE + inApp : RAW + inRepo)}${hash ? `#${hash}` : ''})`;
    });
  }).join('\n');
}

// 公開サイトへ写す md（置き場所と中身）。ここで作るだけで、リポジトリには写しを置かない。リンクの先が無ければ、ここで止まる
export function guideDocs(g = readGuide()) {
  const published = g.docs.map((d) => d.rel);
  const note = (rel) => `> この文書は公開用の写し（原本：${BLOB}${APP}${rel}）。${WHERE}`;
  return published.map((rel) => { const md = read(rel), out = absoluteLinks(md, rel, published); return { rel, data: out === md ? out : out.replace(/^(# .+\n)/, (m) => `${m}\n${note(rel)}\n`) }; });
}

// 公開サイトへ写す物ぜんぶ
export function guideFiles() {
  const own = [PAGE, INDEX, OGP, 'guide/hero.jpg', ...fs.readdirSync(path.join(root, 'guide/fonts')).filter((n) => n.endsWith('.woff2')).map((n) => `guide/fonts/${n}`)];
  return [...own.map((rel) => ({ rel, data: fs.readFileSync(path.join(root, rel)) })), ...guideDocs()];
}

// AIに渡す文。URL と順番は原本から。空らんは、渡す人が埋める
function handover(g) {
  const names = g.things.map((t) => t.name);
  return [
    `「${GAME}」というゲームに、わたしの作品を提供したいです。`,
    '次の文書を開いて読んでから、手伝ってください。',
    '',
    `1. はじめに全部読む：${g.docs[0].url}`,
    '2. 作る物の手引き（作る物のぶんだけ）',
    ...g.things.map((t) => `   ・${t.name}：${t.doc === MAIN ? `1 の文書の${/\d+-\d+/.exec(t.where)?.[0] || '中'}だけで足りる` : SITE + t.doc}`),
    '',
    `■ 作ってほしい物（${names.join('／')}）：`,
    '■ どんな物にしたいか：',
    '■ もうある物（絵・設定・文など）：',
    '',
    '作りはじめる前に、クレジットの票と、使い方の了承の質問票を、わたしに聞いて埋めてください。かわりに答えを決めないでください。',
    `キャラクターを作るときの順番は「${g.drawOrder}」です。大きさと性能の型は、声をかけてくれた人と決めるので、その前に絵を全部描かないでください。`,
    `できた物は、1 の文書の「${g.reply}」に合わせて、わたしに返してください。`,
    '票とできた物は、わたしから、声をかけてくれた制作チームの人へ返します。公開の場所には書かないでください。',
  ].join('\n');
}

export function llmsText(g) {
  const abs = (s) => absoluteLinks(s, MAIN, g.docs.map((d) => d.rel));
  return `# ${g.title}（${GAME}）

> ${g.summary}この索引は、読む文書と順番の一覧。くわしい決まりは、下の文書にだけある。

## 渡せる物（どれか1つでよい）

${g.things.map((t) => `- ${t.name}${t.note ? `（${t.note}）` : ''}：${t.form}`).join('\n')}

## 進める順番

「◯章」は、1つめの文書の章。

${g.steps.map((t, i) => `${i + 1}. ${plain(t)}`).join('\n')}

キャラクターを作るときの順番は「${g.drawOrder}」。大きさと性能の型は、声をかけてくれた人（依頼主）と決める。その前に、絵を全部描かない。

## 読む文書（この順に）

- [${g.docs[0].title}](${g.docs[0].url}): 1つめの文書。はじめに全部読む。提供の流れ、クレジットの票、使い方の了承の質問票、AIエージェントへの決まり、返すときの形
${g.things.filter((t) => t.doc !== MAIN).map((t) => { const d = g.docs.find((x) => x.rel === t.doc); return `- [${d.title}](${d.url}): ${t.name}を作るときだけ`; }).join('\n')}
${g.things.filter((t) => t.doc === MAIN).map((t) => `- （${t.name}は、別の手引きは無い。1つめの文書の${/\d+-\d+/.exec(t.where)?.[0] || '中'}に、書ける種類・字数・話の筋がある）`).join('\n')}

くわしい読む順番（1つめの文書の6章から）：

${abs(g.order.join('\n')).replace('この文書（全部）', `「${g.docs[0].title}」（全部）`).replaceAll('この文書の', '1つめの文書の').replace(' の頭の説明', ' の頭の説明（ファイルに直接書くときだけ）').replace(/`(src\/[\w./-]+)`/g, (m, f) => `[${m}](${RAW}${APP}${f})`).replace(/README(?= の)/, `[README](${RAW}${APP}README.md)`)}

${WHERE}

## 作って返す物

1. クレジットの票と、使い方の了承の質問票（1つめの文書の2章・3章）。作りはじめる前に、提供する人に聞いて埋める。かわりに答えを決めない。公開の場所に書かない
2. 作品（上の「渡せる物」の形。一緒に渡す物の一覧は、それぞれの手引きにある）
3. 1つめの文書の「${g.reply}」に合わせたまとめ

この案内は、制作チームから声をかけた人に向けた物。票とできた物は、提供する人から、声をかけてくれた人（文書でいう「依頼主」）へ直接返す。だれか分からないときは、提供する人に聞く。

## ほか

- [入口のページ（人が読む用）](${SITE}guide/)
- [ゲーム（ブラウザで遊べる）](${SITE})
`;
}

// 見出しの改行してよい所（「・」と「を」のうしろ）
const breaks = (s) => esc(s).replace(/([・を])/g, '$1<wbr />');
function blocks(g) {
  const ogp = path.join(root, OGP), v = fs.existsSync(ogp) ? crypto.createHash('sha1').update(fs.readFileSync(ogp)).digest('hex').slice(0, 8) : '0';
  const url = `${SITE}guide/`, img = `${SITE}${OGP}?v=${v}`, title = `${g.title}｜${GAME}`, desc = `${g.summary}AIエージェントに、そのまま渡せます。`;
  const meta = (k, n, c) => `  <meta ${k}="${n}" content="${esc(c)}" />`;
  return {
    頭: [`  <title>${esc(title)}</title>`, meta('name', 'description', desc), `  <link rel="canonical" href="${url}" />`,
      meta('property', 'og:type', 'website'), meta('property', 'og:locale', 'ja_JP'), meta('property', 'og:site_name', GAME), meta('property', 'og:title', title), meta('property', 'og:description', desc), meta('property', 'og:url', url),
      meta('property', 'og:image', img), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'), meta('property', 'og:image:type', 'image/jpeg'), meta('property', 'og:image:alt', '残念院さんと、「キャラ・ストーリー・ステージ 提供ガイド」の題字'),
      meta('name', 'twitter:card', 'summary_large_image'), meta('name', 'twitter:title', title), meta('name', 'twitter:description', desc), meta('name', 'twitter:image', img),
      `  <link rel="alternate" type="text/plain" href="${SITE}${INDEX}" title="AIエージェント向けの索引（llms.txt）" />`,
      ...g.docs.map((d) => `  <link rel="alternate" type="text/markdown" href="${d.url}" title="${esc(d.title)}（md）" />`)].join('\n'),
    題: `      <h1>${breaks(g.title)}</h1>\n      <p class="lead">${esc(g.summary)}</p>`,
    渡せる物: g.things.map((t) => `      <li><h3>${esc(t.name)}</h3><p class="note">${esc(t.note)}</p><p class="form"><span>渡す形</span>${esc(t.form)}</p></li>`).join('\n'),
    渡す文: `<textarea id="handover" rows="${handover(g).split('\n').length + 1}" spellcheck="false" aria-label="AIエージェントに渡す文">${esc(handover(g))}</textarea>`,
    流れ: g.steps.map((s) => `      <li>${html(s)}</li>`).join('\n'),
    手引き: g.docs.map((d, i) => `      <li><p class="when">${i ? `${esc(d.for.join('・'))}を作るとき` : 'はじめに'}</p><h3>${esc(d.title)}</h3><p class="ways"><a class="out" href="${d.blob}" target="_blank" rel="noopener">読む<small>GitHub が開きます</small></a><a href="${d.url}" download="${path.posix.basename(d.rel)}">md を保存</a></p></li>`).join('\n'),
    目次: g.toc.map((h) => `        <li><a class="out" href="${g.docs[0].blob}#${encodeURIComponent(slug(h))}" target="_blank" rel="noopener">${esc(plain(h))}</a></li>`).join('\n'),
  };
}

export function buildPage(page, g) {
  let out = page;
  for (const [name, body] of Object.entries(blocks(g))) {
    const re = new RegExp(`(<!-- 自動:${name} -->\\n)[\\s\\S]*?([ \\t]*<!-- /自動 -->)`);
    if (!re.test(out)) throw new Error(`${PAGE} に「自動:${name}」の囲みが無い`);
    out = out.replace(re, (m, a, b) => `${a}${body}\n${b}`);
  }
  return out;
}

// ページに出る字のうち、ページ用の小さい書体（tools/build-guide-fonts.py）に入っていない字
export function missingChars(page) {
  const file = path.join(root, CHARS), have = new Set(fs.existsSync(file) ? read(CHARS) : '');
  return [...new Set(page)].filter((c) => c > '\x7f' && !have.has(c));
}

function main() {
  const check = process.argv.includes('--check'), g = readGuide(), page = read(PAGE);
  const next = { [PAGE]: buildPage(page, g), [INDEX]: llmsText(g) };
  guideDocs(g); // md のリンクの先が在るかも、ここで見る
  const old = Object.entries(next).filter(([rel, text]) => !fs.existsSync(path.join(root, rel)) || read(rel) !== text).map(([rel]) => rel);
  const lack = missingChars(next[PAGE]);
  if (check) {
    if (old.length) console.error(`原本の md とずれている：${old.join('、')}。node tools/make-guide-page.mjs を実行する。`);
    if (lack.length) console.error(`入口のページの書体に無い字：${lack.join('')}。python tools/build-guide-fonts.py を実行する。`);
    if (old.length || lack.length) process.exit(1);
    console.log('提供ガイドの入口のページ：原本の md とそろっている');
    return;
  }
  for (const [rel, text] of Object.entries(next)) fs.writeFileSync(path.join(root, rel), text);
  console.log(old.length ? `直した：${old.join('、')}` : '変更なし');
  if (lack.length) console.log(`書体に無い字：${lack.join('')}。続けて python tools/build-guide-fonts.py を実行する。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
