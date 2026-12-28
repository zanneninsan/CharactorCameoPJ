// 制作者クレジットのデータ（src/credits.js の MAKERS）の形と、決まりの点検。tools/credits.test.mjs と tools/check-coverage.mjs が使う。
// 返す物：だめな所の文の並び（空なら、よい）
import { PLACES, ROLES, LINK_KINDS, safeUrl } from '../src/credits.js';

const wide = (s) => [...s].reduce((n, c) => n + (/[\u0020-\u007e]/.test(c) ? 0.5 : 1), 0); // 全角で何字ぶんか

export function lintMakers(makers, workName = () => 'ある') {
  const bad = [], ids = new Set();
  for (const m of makers) {
    const say = (s) => bad.push(`${m.id}：${s}`), c = m.consent || {};
    if (!m.id || ids.has(m.id)) say('id が無いか、重なっている');
    ids.add(m.id);
    if (!['ok', 'none', 'open'].includes(c.state)) say('consent.state は ok・none・open のどれか');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date || '') || !c.at) say('了承の記録（consent の date と at）が無い');
    if (c.state === 'open' && !c.todo) say('何を決めるか（consent.todo）が無い');
    const places = (x, what) => {
      if (!Array.isArray(x?.on)) { say(`${what} に on（出してよい場所の並び）が無い`); return []; }
      for (const p of x.on) if (!Object.hasOwn(PLACES, p)) say(`${what} の on に、知らない場所「${p}」`);
      if (x.on.length && c.state !== 'ok') say(`${what} に出す印があるのに、了承が ok でない`);
      return x.on;
    };
    const on = places(m.name, '活動名'), text = m.name?.text || '';
    // このファイルは公開される。出さない名前は、書かずに空にしておく
    if (text && !on.length) say('活動名が書いてあるのに、出す場所が無い（公開のファイルなので、出さない名前は書かない）');
    if (!text && on.length) say('活動名が空なのに、出す印がある');
    if (text !== text.trim() || [...text].length > 24 || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(text)) say('活動名は24字まで、前後の空き・見えない字は無し');
    for (const l of m.links || []) {
      const w = `リンク「${l.label || l.url}」`;
      if (!LINK_KINDS.includes(l.kind)) say(`${w} の kind は ${LINK_KINDS.join('・')} のどれか`);
      if (!l.label || wide(l.label) > 10) say(`${w} の label が無いか、全角10字ぶんより長い（半角は半分に数える）`);
      if (!safeUrl(l.url)) say(`${w} が、https のふつうのリンクでない`);
      if (l.kind === 'x' && !/^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/?$/.test(l.url)) say(`${w} が、X のアカウントのページでない`);
      if (!places(l, w).length && !l.hold) say(`${w} に出す場所が無い（返事をもらっていないリンクは書かない。公開の書類にもう載っている物だけ、hold に理由を書いて置く）`);
    }
    if (!m.roles?.length) say('役割（roles）が無い');
    for (const r of m.roles || []) {
      if (!Object.hasOwn(ROLES, r.role)) say(`知らない役割「${r.role}」`);
      if (!r.of?.length) say(`役割「${r.role}」の of が空`);
      for (const id of r.of || []) if (!workName(r.role, id)) say(`役割「${r.role}」の「${id}」が、ゲームに無い`);
    }
  }
  return bad;
}
