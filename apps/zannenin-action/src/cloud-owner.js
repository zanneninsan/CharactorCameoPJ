// 端末の記録が、だれの物か（アカウントの識別子。どのアカウントの物でもなければ ''）を、端末に覚えておく。cloud.js だけが使う。
// README「アカウントとクラウド保存」の「だれの記録か」。
//
// 記録の本体（zanact.save.v1）の中身の要約と、組にして置く。本体を書いた版・書いたタブが、これを一緒に書いていなければ、要約が合わない。
// だから、開いたままの古い版（0.28.4 まで）のタブが、前の記録を書き戻した事が分かる。記録の形は変えない。クラウドにも入れない（その端末だけの物）
import { restarted, mark, whole } from './save.js';
import { hash } from './cloud-hash.js';

const KEY = 'zanact.cloud.owner'; // { sum（本体の要約）, who, turn（付けたときの番号。cloud.js の turn）}

// 本体の文字 raw が、印を付けたときのままなら、その持ち主。合わなければ null。そのあとでログインの状態が変わっていれば（番号がちがう）、その印は古いので null
export function readOwner(raw, turn) {
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o.who === 'string' && raw != null && o.sum === hash(raw) && (o.turn || '') === (turn || '') ? o.who : null; } catch { return null; }
}
export function writeOwner(raw, who, turn) {
  if (raw == null) return;
  try { localStorage.setItem(KEY, JSON.stringify({ sum: hash(raw), who, turn: turn || '' })); } catch { /* 置けなければ、つぎに開いたときに、中身から見分ける */ }
}
// 記録の見分けに使う、目じるしの並び：終えた話・称号・景品・名前・ガチャの種と、話ごとのいちばん速い時間（人によって、まず同じにならない）。始めたばかりの記録では、空のことがある
export const signs = (rec) => [...Object.keys(whole(rec).cleared).map((k) => `c${k}`), ...Object.keys(rec.medals).map((k) => `m${k}`), ...Object.keys(rec.gacha.got).map((k) => `g${k}`), ...(rec.profile.name ? [`n${rec.profile.name}`] : []), ...(rec.gacha.seed ? [`s${rec.gacha.seed}`] : []),
  ...Object.entries(rec.by).flatMap(([c, r]) => Object.entries(r.best).map(([k, v]) => `b${c}${k}${v.time}`))];
// 2つの並びが、どれだけ似ているか（0〜1）と、同じ人の物に見えるか（少ないほうの4分の1より多くを、もう片方も持っている。迷ったら、同じ人の物とみなす側へ倒す）。印の無い記録が、だれの物の書き戻しかを見分けるときだけに使う
export function near(a, b) {
  const x = new Set(a), y = new Set(b), both = [...x].filter((k) => y.has(k)).length, all = x.size + y.size - both;
  return { n: all ? both / all : 0, kin: both > 0 && both * 4 >= Math.min(x.size, y.size) };
}
// 2つの記録が、同じ遊びから出た物と言い切れるか：同じキャラの同じ話で、いちばん速い時間（丸めていない）と連撃が、どちらも同じ。
// 数の合計や、ガチャの種（引く前は、中身の数から決まる）は、始めたばかりなら別の人でも同じになるので、根拠にしない。記録を外す・持ち主を付けかえるときに使う
export const sameRun = (a, b) => Object.entries(a.by).some(([c, r]) => Object.entries(r.best).some(([k, v]) => { const o = b.by[c] && b.by[c].best[k]; return !!o && o.time === v.time && o.maxCombo === v.maxCombo; }));
// 記録 a が、b の前の姿か（b は a の続きで、数もぜんぶ同じか進んでいる）
export function behind(a, b) {
  const less = Object.keys(b.total).map((k) => (b.total[k] || 0) - (a.total[k] || 0));
  return !strange(b, a) && less.every((n) => n >= 0) && less.some((n) => n > 0);
}
// 記録 rec が、was の続きとは言えないか：遊びの数が減っている、または、終えた話・称号・景品が無くなっている
export function strange(rec, was) {
  const lack = (a, b) => Object.keys(a || {}).some((k) => !(b || {})[k]);
  return restarted(rec, mark(was)) || lack(whole(was).cleared, whole(rec).cleared) || lack(was.medals, rec.medals) || lack(was.gacha.got, rec.gacha.got);
}
