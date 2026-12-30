// 端末にある控え（デバッグ前・キャラごとに分ける前・丸ごと置きかえる前）が、だれの物か。README「アカウントとクラウド保存」の「控えの持ち主」。
// 控えの中身と形は変えない。中身の要約と持ち主を、別の名前（zanact.cloud.tags）に組で置く（src/cloud-owner.js と同じ考え方）。
// 決まり：控えへ戻せるのは、いまの記録と、持ち主が同じときだけ。ちがう人の物を戻すと、同じ記録が、2つのアカウントに入る。
//
// save.js・debug.js・cloud.js が使うので、ここからは、どれも読みこまない
import { hash } from './cloud-hash.js';
import { trouble } from './trouble.js';

const TAGS = 'zanact.cloud.tags'; // { 控えの名前: { sum（中身の要約）, who（持ち主。だれの物でもなければ ''。分からなければ '?'）} , freed }
export const KEEPS = ['zanact.debug.backup', 'zanact.save.before-by', 'zanact.save.backup'];
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const read = () => { try { const t = JSON.parse(get(TAGS) || 'null'); return t && typeof t === 'object' && !Array.isArray(t) ? t : null; } catch { return null; } };
const write = (t) => { try { localStorage.setItem(TAGS, JSON.stringify(t)); } catch (e) { trouble.note('控えの持ち主', e); } // 持ち主が分からない控えになる（戻せない）
};

export const keepOwner = {
  on: false, // クラウド保存を使うか（設定が空なら、持ち主を見ない）
  who: '',   // いまの記録の持ち主（cloud.js が入れる）
  // 持ち主。控えが無い・印が合わない（古い版のタブが書いた）なら null
  of(name) { const raw = get(name), t = (read() || {})[name]; return raw != null && t && typeof t.who === 'string' && t.sum === hash(raw) ? t.who : null; },
  // 戻してよいか
  mine(name) { return !this.on || this.of(name) === this.who; },
  // いまの記録の控えを置いたあとに呼ぶ
  mark(name, who = this.who) { const raw = get(name); if (this.on && raw != null) write({ ...read(), [name]: { sum: hash(raw), who } }); },
  // 持ち主を付けかえる（連携した・アカウントを消した）
  move(from, to) { for (const k of KEEPS) if (this.of(k) === from) this.mark(k, to); },
  // 起動のとき：印の無い控えに、持ち主を付ける。judge(文字, はじめてか) が、持ち主を返す
  adopt(judge) { const first = !read(); for (const k of KEEPS) { const raw = get(k); if (raw != null && this.of(k) === null) this.mark(k, judge(raw, first)); } if (first) write({ ...read() }); },
  // この端末で消したアカウント。ほかのタブが、その人の物として書き戻しても、だれの物でもない
  get freed() { const t = read(); return (t && t.freed) || ''; },
  free(who) { write({ ...read(), freed: who }); },
};
