// 操作UIの自動かくし（スクリーンショットを撮るため）。2026-12-22 ユーザー指定。
// 遊んでいる最中でない画面（題名・メニュー・結果・ポーズ中など）で、IDLE_HIDE_SEC 秒のあいだ何も操作が無く、
// 画面にも触れていなければ、操作のためのUIを隠す。つぎに触る（キー・タッチ・クリック・マウスを動かす・ゲームパッド）と、すぐ戻る。
// 隠すもの：タッチのボタン類（#touch）、キーの案内（play.js の drawControls）、マウスのカーソル。メニューや数字の表示は隠さない。
// 隠れている間、タッチのボタンは押せない（見えないボタンを押してしまわないように）。その場所へのタッチは、下に見えている画面（メニューなど）へ届き、同時にボタンが戻る。
export const IDLE_HIDE_SEC = 5;
const FADE_OUT = 0.4, FADE_IN = 0.12; // 消える・戻る速さ（秒）

// スクリーンショットの操作で戻ってしまわないよう、数えないキー（修飾キーだけ・PrintScreen・ファンクションキー）
const IGNORE_KEY = /^(Meta|OS|Control|Alt|AltGraph|PrintScreen|ContextMenu|CapsLock|NumLock|ScrollLock|F\d{1,2})$/;

export const uiIdle = {
  t: 0,          // 最後の操作からの秒数（隠さない画面では、いつも 0）
  away: 0,       // 最後の操作からの、本当の時計の秒数（どの画面でも数える。src/playtime.js が使う）
  alpha: 1,      // 操作UIの濃さ（1：出ている、0：隠れている）。キャンバスに描く案内が使う
  hidden: false, // 隠している最中か
  _poked: false, _keys: new Set(), _ptrs: new Set(), _mx: -1, _my: -1, _root: null,
  // 操作があった
  poke() { this._poked = true; if (this.hidden) this._apply(false); },
  init(root = document.documentElement) {
    this._root = root;
    const cap = { capture: true, passive: true };
    window.addEventListener('keydown', (e) => {
      if (IGNORE_KEY.test(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
      this._keys.add(e.code); this.poke();
    }, cap);
    window.addEventListener('keyup', (e) => { this._keys.delete(e.code); }, cap);
    window.addEventListener('pointerdown', (e) => { this._ptrs.add(e.pointerId); this.poke(); }, cap);
    const up = (e) => { this._ptrs.delete(e.pointerId); };
    window.addEventListener('pointerup', up, cap);
    window.addEventListener('pointercancel', up, cap);
    // マウスは、実際に動いたときだけ数える（下の要素が変わっただけで届く move は、位置が同じ）
    window.addEventListener('pointermove', (e) => {
      if (e.clientX === this._mx && e.clientY === this._my) return;
      const first = this._mx < 0;
      this._mx = e.clientX; this._my = e.clientY;
      if (!first) this.poke();
    }, cap);
    window.addEventListener('wheel', () => this.poke(), cap);
    window.addEventListener('blur', () => { this._keys.clear(); this._ptrs.clear(); });
  },
  // 描く回ごとに、前の回からの本当の時間を足す（重い端末では、下の update の時間が、本当の時間より遅れるため）。裏から戻った回の、長い間は数えない
  pass(sec) { this.away += Math.min(1, Math.max(0, sec)); },
  // 毎ステップ呼ぶ。eligible：隠してよい画面か（遊んでいる最中・エディタでは false）。active：いま何かの操作が入っているか（ゲームパッドを含む）。
  update(dt, eligible, active) {
    if (this._poked || active || this._keys.size || this._ptrs.size) this.away = 0;
    if (this._poked || active || !eligible || this._keys.size || this._ptrs.size) this.t = 0; else this.t += dt;
    this._poked = false;
    const hide = this.t >= IDLE_HIDE_SEC;
    if (hide !== this.hidden) this._apply(hide);
    this.alpha = Math.max(0, Math.min(1, this.alpha + (hide ? -dt / FADE_OUT : dt / FADE_IN)));
  },
  _apply(hide) {
    this.hidden = hide;
    if (!hide) this.t = 0;
    if (this._root) this._root.classList.toggle('ui-idle', hide);
  },
};
