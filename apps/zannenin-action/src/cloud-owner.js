// 端末の記録が、だれの物か（アカウントの識別子。どのアカウントの物でもなければ ''）を、端末に覚えておく。cloud.js だけが使う。
// README「アカウントとクラウド保存」の「だれの記録か」。
//
// 記録の本体（zanact.save.v1）の中身の要約と、組にして置く。本体を書いた版・書いたタブが、これを一緒に書いていなければ、要約が合わない。
// だから、開いたままの古い版（0.28.2 まで）のタブが、前の記録を書き戻した事が分かる。記録の形は変えない。クラウドにも入れない（その端末だけの物）
import { restarted, mark, whole } from './save.js';
import { hash } from './cloud-hash.js';

const KEY = 'zanact.cloud.owner'; // { sum（本体の要約）, who }

// 本体の文字 raw が、印を付けたときのままなら、その持ち主。合わなければ null
export function readOwner(raw) {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o.who === 'string' && raw != null && o.sum === hash(raw) ? o.who : null; } catch { return null; }
}
export function writeOwner(raw, who) {
  if (raw == null) return;
  try { localStorage.setItem(KEY, JSON.stringify({ sum: hash(raw), who })); } catch { /* 置けなければ、つぎに開いたときに、中身から見分ける */ }
}
// 記録 rec が、was の続きとは言えないか：遊びの数が減っている、または、終えた話・称号・景品が無くなっている
export function strange(rec, was) {
  const lack = (a, b) => Object.keys(a || {}).some((k) => !(b || {})[k]);
  return restarted(rec, mark(was)) || lack(whole(was).cleared, whole(rec).cleared) || lack(was.medals, rec.medals) || lack(was.gacha.got, rec.gacha.got);
}
