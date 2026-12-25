// ステージ工房の「検査」の窓（2026-12-25、0.17.1）。調べる中身は src/stage-check.js。
// 形と置き方は、すぐ出る。ゴールまで行けるかは、画面を止めないように少しずつ調べて、分かった所で足す。
import { checkStage, REACH_NOTES } from './stage-check.js';

const MARK = { error: '✖', warn: '△', info: '・', ok: '○' };
const LIMIT = 60000; // 調べる長さの上限(ms)
const lineOf = (it) => `${MARK[it.lv]} ${it.x != null && it.y != null ? `(${it.x},${it.y}) ` : ''}${it.text}`;

// 文字にする（「結果をコピー」と、AIへの渡し直しに使う）
export function checkText(level, items, done) {
  return [`ステージ「${level.name}」 ${level.w}×${level.h} の検査`, ...items.map(lineOf), done ? '' : '（ゴールまで行けるかは、まだ調べている途中）',
    '位置は (x,y)。左上が (0,0)、右が x の＋、下が y の＋。', `見ていない物：${REACH_NOTES.unseen.join('／')}`].filter(Boolean).join('\n');
}

// host: { el, btn, open(title, body), isOpen(), jump(x, y), toast, sfx }。level：整えたあとのステージ。raw：受け取ったままのデータ（無くてよい）
export function openCheck(host, level, raw = null, lead = '') {
  const { el, btn } = host;
  const state = el('div', { class: 'ze-note', text: '調べている…' }), list = el('div', { class: 'ze-list' });
  let items = [], done = false;
  const paint = () => {
    const rank = { error: 0, warn: 1, ok: 2, info: 3 };
    list.replaceChildren(...[...items].sort((a, b) => rank[a.lv] - rank[b.lv]).map((it) => el('div', { class: `ze-list-row ze-check-${it.lv}` }, [
      el('b', { class: 'ze-check-mark', text: MARK[it.lv] }), el('div', { class: 'ze-check-text', text: it.text }),
      it.x != null && it.y != null ? btn(`${it.x}, ${it.y}`, 'その場所を地図で見る', () => { host.jump(it.x, it.y); }) : null,
    ])));
  };
  const box = el('textarea', { class: 'ze-code', rows: '3', readonly: true, hidden: true });
  const copy = btn('結果をコピー', 'AIに渡して直してもらうときに使う', async () => {
    const text = checkText(level, items, done);
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { box.hidden = false; box.value = text; box.focus(); box.select(); }
    host.toast(ok ? '検査の結果をコピーしました' : '下の欄に出しました。選んでコピーしてください', 1800, !ok);
  }, 'ze-primary');
  const body = el('div', { class: 'ze-modal-body' }, [
    lead ? el('div', { class: 'ze-sec', text: lead }) : null, state, list, el('div', { class: 'ze-row' }, [copy]), box,
    el('div', { class: 'ze-note', text: `見ている物：${REACH_NOTES.seen.join('／')}` }), el('div', { class: 'ze-note', text: `見ていない物：${REACH_NOTES.unseen.join('／')}` }),
  ]);
  host.open('ステージの検査', body);
  const still = () => body.isConnected, t0 = performance.now();
  const count = () => { const n = (lv) => items.filter((i) => i.lv === lv).length; return `✖ だめな所 ${n('error')}　△ 気になる所 ${n('warn')}`; };
  (async () => {
    items = (await checkStage(level, { raw, reach: false })).items; paint();
    state.textContent = `${count()}　　ゴールまで行けるかを調べている…`;
    const tick = setInterval(() => { if (!still()) clearInterval(tick); else state.textContent = `${count()}　　ゴールまで行けるかを調べている…（${Math.round((performance.now() - t0) / 1000)}秒）`; }, 1000);
    try {
      const res = await checkStage(level, { raw, yieldMs: 12, limitMs: LIMIT, still });
      if (!still()) return;
      items = res.items; done = true; paint(); state.textContent = `${count()}　　（${((performance.now() - t0) / 1000).toFixed(1)}秒）`;
    } catch (e) { console.error(e); if (still()) state.textContent = `${count()}　　ゴールまで行けるかは、調べられなかった`; } finally { clearInterval(tick); }
  })();
}
