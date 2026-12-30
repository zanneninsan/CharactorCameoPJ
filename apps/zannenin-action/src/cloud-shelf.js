// しまった記録（ログアウトした人の記録を、持ち主つきで、この端末に置いておく場所）。cloud.js だけが使う。README「アカウントとクラウド保存」の「しまう」。
//
// 同じアカウントでログインするまで、遊べない・ほかのアカウントに入らない。アカウントごとに1つ。
// 古い版（0.28.4 まで）は、この名前を知らないので、読まない・消さない。クラウドには入れない（その端末だけの物。中身はクラウドの記録と、まだ上げていない分）
import { trouble } from './trouble.js';

const KEY = 'zanact.cloud.shelf'; // [{ uid, at, text（記録）, base（前に合わせた記録。無ければ ''）, meta（番号など）, sent（ぜんぶ上げてあるか）}]。新しい順
const ok = (e) => e && typeof e.uid === 'string' && e.uid && typeof e.text === 'string' && e.meta && typeof e.meta === 'object';

// この端末で使ったアカウントの、記録の目じるし（cloud-owner.js の signs）。古いタブが書き戻した記録が、だれの物かを見分けるためだけに使う。新しい順に5人まで。
// 消した・選ばなかった前の記録も、古いタブが持っていることがあるので、置きかえずに足していく（1人 800個まで）
const KNOWN = 'zanact.cloud.known'; // [{ uid, signs }]
export const known = {
  all() { try { const l = JSON.parse(localStorage.getItem(KNOWN) || 'null'); return Array.isArray(l) ? l.filter((e) => e && typeof e.uid === 'string' && Array.isArray(e.signs)) : []; } catch { return []; } },
  of(uid) { return (this.all().find((e) => e.uid === uid) || { signs: [] }).signs; },
  put(uid, signs) { if (!uid || !signs.length) return; try { localStorage.setItem(KNOWN, JSON.stringify([{ uid, signs: [...new Set([...signs, ...this.of(uid)])].slice(0, 800) }, ...this.all().filter((e) => e.uid !== uid)].slice(0, 5))); } catch (e) { trouble.note('記録の目じるし', e); } },
  drop(uid) { const l = this.all(); if (!l.some((e) => e.uid === uid)) return; try { localStorage.setItem(KNOWN, JSON.stringify(l.filter((e) => e.uid !== uid))); } catch (e) { trouble.note('記録の目じるし', e); } },
};

export const shelf = {
  all() { try { const l = JSON.parse(localStorage.getItem(KEY) || 'null'); return Array.isArray(l) ? l.filter(ok) : []; } catch { return []; } },
  of(uid) { return this.all().find((e) => e.uid === uid) || null; },
  // 置く（同じ人の前の分とは入れかわる）。空きが足りなければ、ぜんぶ上げてある、ほかの人の分から外す（クラウドから戻るため）。置けなければ false
  put(e) {
    let rest = this.all().filter((o) => o.uid !== e.uid);
    for (;;) {
      if (this._write([e, ...rest])) return true;
      const i = rest.map((o) => !!o.sent).lastIndexOf(true); // 古い順に
      if (i < 0) return false;
      rest = rest.filter((_, k) => k !== i);
    }
  },
  drop(uid) { const l = this.all(); if (l.some((e) => e.uid === uid)) this._write(l.filter((e) => e.uid !== uid)); },
  _write(l) { try { if (l.length) localStorage.setItem(KEY, JSON.stringify(l)); else localStorage.removeItem(KEY); return true; } catch (e) { trouble.note('記録をしまう', e); return false; } },
};
