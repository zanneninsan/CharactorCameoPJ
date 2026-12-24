// 紹介動画の撮影（ブラウザのコンソールから import して使う）。ゲーム本体からは読み込まない。
// 自動操作で遊んだ画面を1コマずつ PNG にして、tools/frame-receiver.mjs（127.0.0.1:4899）へ送る。
// 効果音は、撮っている間にゲームが鳴らそうとした音を動画の時刻つきで控え、撮り終わりに1本の音（<名前>-se.wav）へ組み立てて送る。
// 動画そのものに音は入らない（あとで ffmpeg で、効果音と曲を付ける。手順は README の「紹介動画を撮る」）。
// 例: await import('/tools/trailer.js'); await trailerStart('trailer-a'); そのあと await trailerStep() を、done が true になるまで繰り返す。
// 画面の取り出しと送信は、待ちの入らない形（toDataURL と同期の送信）にしてある。タブが裏にあると、待ちの入る処理は1コマに1秒以上かかるため。
// 撮っている間は、記録（レベル・金貨・図鑑など）を控えておき、終わったら元へ戻す。
const REC = 'http://127.0.0.1:4899';
const KEY = 'zanact.save.v1';
const BAK = '__trailerBackup2';
const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
const world = () => window.__app.scene && window.__app.scene.world;
const DISP = '"Kaisei Tokumin", "Yu Mincho", serif';

// 見出しを描く（a は濃さ 0〜1）。low：左下（遊びの画面。地面の上に出すので、上の表示やコメントと重ならない）。そうでなければ右上。
function caption(canvas, text, a, low) {
  const g = canvas.getContext('2d'), k = canvas.width / 1280;
  g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = Math.max(0, Math.min(1, a));
  g.font = `800 34px ${DISP}`; g.textBaseline = 'middle';
  const w = g.measureText(text).width;
  let x, y;
  if (low) {
    g.textAlign = 'left'; x = 56; y = 662;
    const grad = g.createLinearGradient(0, 0, x + w + 140, 0);
    grad.addColorStop(0, 'rgba(10,6,20,0.92)'); grad.addColorStop(0.75, 'rgba(10,6,20,0.92)'); grad.addColorStop(1, 'rgba(10,6,20,0)');
    g.fillStyle = grad; g.fillRect(0, y - 30, x + w + 140, 60);
    g.fillStyle = '#d4a72c'; g.fillRect(x - 16, y + 26, w + 60, 2);
  } else {
    g.textAlign = 'right'; x = 1280 - 48; y = 176;
    const grad = g.createLinearGradient(x - w - 120, 0, x + 48, 0);
    grad.addColorStop(0, 'rgba(10,6,20,0)'); grad.addColorStop(0.25, 'rgba(10,6,20,0.92)'); grad.addColorStop(1, 'rgba(10,6,20,0.92)');
    g.fillStyle = grad; g.fillRect(x - w - 120, y - 30, w + 168, 60);
    g.fillStyle = '#d4a72c'; g.fillRect(x - w - 40, y + 26, w + 88, 2);
  }
  g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#1a0f2a'; g.strokeText(text, x, y);
  g.fillStyle = '#ffd84a'; g.fillText(text, x, y);
  g.restore();
}

// 台詞の字幕（声が鳴っている間、画面の下の中央に出す）。a は濃さ 0〜1。
function subtitle(canvas, text, a) {
  const g = canvas.getContext('2d'), k = canvas.width / 1280;
  g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = Math.max(0, Math.min(1, a)); g.globalCompositeOperation = 'source-over';
  const line = `「${text}」`;
  g.font = `800 38px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = g.measureText(line).width, x = 640, y = 598;
  const grad = g.createLinearGradient(x - w / 2 - 150, 0, x + w / 2 + 150, 0);
  grad.addColorStop(0, 'rgba(10,6,20,0)'); grad.addColorStop(0.2, 'rgba(10,6,20,0.82)'); grad.addColorStop(0.8, 'rgba(10,6,20,0.82)'); grad.addColorStop(1, 'rgba(10,6,20,0)');
  g.fillStyle = grad; g.fillRect(x - w / 2 - 150, y - 31, w + 300, 62);
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#1a0f2a'; g.strokeText(line, x, y);
  g.fillStyle = '#ffffff'; g.fillText(line, x, y);
  g.restore();
}

// 自動で遊ぶ。mode 'run'：右へ進みながら戦う。'fight'：いちばん近い敵へ寄って戦う（ボス・生き残り戦）。
// o.sp：必殺技を出す時刻（秒。1回だけ）、o.spUp：↑を入れて出す（別の技になる）、o.ult：奥義を出す時刻（秒）。指定が無ければ出さない。
function makeBot(mode = 'run', o = {}) {
  const spAt = o.sp != null ? Math.round(o.sp * 60) : -1, ultAt = o.ult != null ? Math.round(o.ult * 60) : -1;
  let spG = null, spDone = false;
  const down = new Set();
  const set = (k, v) => { if (v && !down.has(k)) { kd(k); down.add(k); } else if (!v && down.has(k)) { ku(k); down.delete(k); } };
  let i = 0, wallT = 0, gT = 0, gPhase = 0, gRel = 0;
  const waitN = o.wait != null ? Math.round(o.wait * 60) : 0; // wait：はじめのこの秒数は、何もしない（攻めを受ける場面）
  return {
    step() {
      const w = world();
      if (!w || window.__app.sceneName !== 'play') { for (const k of [...down]) set(k, false); return; }
      const p = w.player;
      if (i < waitN) { for (const k of [...down]) set(k, false); i += 1; return; }
      // bannerMax：ボスの「警告」の帯を、この秒数までに縮める（帯が長いと、技のカットインと重なるため）
      if (o.bannerMax != null && w.bossBanner > o.bannerMax) w.bossBanner = o.bannerMax;
      let near = null, nd = 1e9;
      for (const e of w.enemies) { if (e.dead) continue; const d = Math.abs(e.x - p.x) + (mode === 'fight' ? Math.abs(e.y - p.y) * 0.5 : 0); if (d < nd && (mode === 'fight' || Math.abs(e.y - p.y) < 260)) { nd = d; near = e; } }
      const dx = near ? near.x - p.x : 0;
      const reach = 190 + (near && near.isBoss ? 160 : 0);
      const fight = !!near && Math.abs(dx) < reach;
      const dir = mode === 'fight' ? (near ? Math.sign(dx) || 1 : 0) : (fight ? Math.sign(dx) || 1 : 1);
      const close = fight && Math.abs(dx) < 90;
      // ranged：前に敵が見えたら、立ち止まって弾を撃つ（近づかれたら打撃）
      const shoot = !!o.ranged && !!near && dx > 0 && Math.abs(dx) < 640 && !fight;
      set('ArrowRight', dir > 0 && !close && !shoot); set('ArrowLeft', dir < 0 && !close);
      // 壁（木箱など）で止まったら、たたいて壊す
      wallT = p.hitWall !== 0 ? wallT + 1 : 0;
      set('KeyX', (fight || wallT > 12) && i % 9 < 3);
      set('KeyC', shoot ? i % 18 < 3 : (!fight && !!near && Math.abs(dx) < 600 && i % 30 < 3));
      // 必殺技は1回だけ：ゲージが減ったら「出た」と見る
      if (spG != null && p.gauge < spG - 50) spDone = true;
      const sp = spAt >= 0 && i >= spAt && !spDone && !!near && Math.abs(dx) < 500 && p.gauge >= 100;
      if (sp && spG == null) spG = p.gauge;
      set('ArrowUp', sp && !!o.spUp);
      set('ArrowDown', sp && !!o.spDown && !o.spUp); // ↓＋必殺（お茶の時間）
      set('KeyV', sp && i % 12 < 3);
      set('KeyB', ultAt >= 0 && i >= ultAt && !!near && p.gauge >= 300 && i % 20 < 3);
      const tx = Math.floor((p.x + p.facing * 50) / 64), ty = Math.floor((p.y + 10) / 64);
      const hole = mode === 'run' && !w.solidOrPlat(tx, ty) && !w.solidOrPlat(tx, ty + 1) && !w.solidOrPlat(tx, ty + 2);
      const above = !!near && near.y < p.y - 90 && Math.abs(dx) < 280;
      if (o.glide) {
        // ふわり降下を見せる：跳ぶ → てっぺんで押し直す（二段跳びを覚えていれば、もう一段）→ 落ちる間は押しつづける
        let z;
        if (p.onGround) { gT += 1; gPhase = 0; z = gT > 8; }
        else { gT = 0; if (gPhase === 0 && p.vy >= -40) { gPhase = 1; gRel = 3; } if (gRel > 0) { gRel -= 1; z = false; } else z = true; }
        set('KeyZ', z);
      } else set('KeyZ', (hole || (mode === 'run' && p.hitWall !== 0 && wallT <= 12) || (!p.onGround && p.vy < 0) || above) && i % 40 < 30);
      set('ShiftLeft', mode === 'run' && !fight && !shoot && !o.glide && !o.noDash && i % 97 === 0);
      i += 1;
    },
    release() { for (const k of [...down]) ku(k); down.clear(); },
  };
}

// 撮る中身。sec は秒。stage：ものがたりの話。boss：ボスの手前から始める。survival：生き残り戦。char：使うキャラ。cap：はじめの2秒あまり出す見出し。
// 2026-12-22 追加：still（扉・締めの1枚絵。drawStill を参照）、chars（キャラを選ぶ画面）、special（スペシャルステージ）、
// ranged（弾を主に使う）、glide（跳んで、ふわり降下を見せる）、noIntro（話の題の帯を出さない）、bannerMax（ボスの警告の帯を縮める秒数）。キャラの紹介用の中身は tools/trailer-mahou.js。
// sp / spUp / ult：必殺技・奥義を出す時刻（makeBot を参照）。カットインが続くと見づらいので、出すクリップをしぼってある。
// 2026-12-22 追加（声の入ったムービー用。中身は tools/trailer-voice.js）：
//   voice：[{ at, name }]。その場面の at 秒に、声を鳴らす（話の始まりの声は、場面の準備の間に鳴るので控えに入らない。扉・締めの1枚絵でも使える）
//   spDown（↓＋必殺＝お茶の時間）、wait（はじめのこの秒数は自動操作を止める）、hp（始めの体力。最大に対する割合）、lives（残機）、
//   items（[{ type, dx, at }]。at 秒に、自機の dx 先へアイテムを落とす）、goal（ゴールの何マス手前から始めるか）、gameover（ゲームオーバーの画面）、
//   hits（[{ at, frac }]。at 秒に、自機へ最大体力の frac ぶんの傷を入れる）、bossHp（ボスの体力。最大に対する割合）、noDash（ダッシュしない）、noFoes（敵を出さない）。
const PLAN = [
  { title: true, sec: 3 },
  { stage: 's1', sec: 7, sp: 4.2 },
  { stage: 's2', sec: 5 },
  { stage: 's3', boss: true, sec: 8, ult: 2.8 },
  { stage: 's8', sec: 5 },
  { stage: 's10', sec: 5 },
  { stage: 's12', boss: true, sec: 8, sp: 2.6, spUp: true },
  { stage: 's13', sec: 6 },
  { stage: 's15', boss: true, sec: 8, ult: 2.8 },
  { survival: true, sec: 6, ult: 2.6, cap: 'うでだめし　生き残り戦' },
  { stage: 's5', char: 'erise', sec: 6, ult: 2.4, cap: 'キャラクター　エリセ' },
  { title: true, sec: 3, cap: 'ブラウザで遊べます（開発中）' },
];

// 扉・締めの1枚絵を描く（still）。t：その場面が始まってからの秒、sec：場面の長さ、imgs：先に読んでおいた絵。
// s.img：下に敷く絵（画面を覆う大きさで、zoom0 → zoom1 へゆっくり寄る。fx・fy は切り出しの寄せ 0〜1）
// s.veil：左から掛ける色面（'r,g,b'。字を読みやすくする）、s.layers：重ねるもの（絵 {img,x,y,w,at} ／ 字 {text,x,y,size,at,color}。x・y は中心、at は出る時刻）
// s.fadeOut：終わりに黒へ消える秒数。絵そのものは変えない（切り出し・拡大・重ねるだけ）。
function drawStill(canvas, s, t, sec, imgs) {
  const g = canvas.getContext('2d'), k = canvas.width / 1280;
  g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#0c1030'; g.fillRect(0, 0, 1280, 720);
  const im = imgs[s.img];
  const z0 = s.zoom0 || 1, z1 = s.zoom1 || 1.08, z = z0 + (z1 - z0) * (t / sec);
  const sc = Math.max(1280 / im.width, 720 / im.height) * z, dw = im.width * sc, dh = im.height * sc;
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, (1280 - dw) * (s.fx == null ? 0.5 : s.fx), (720 - dh) * (s.fy == null ? 0.5 : s.fy), dw, dh);
  if (s.veil) {
    const grad = g.createLinearGradient(0, 0, 820, 0);
    grad.addColorStop(0, `rgba(${s.veil},0.9)`); grad.addColorStop(0.55, `rgba(${s.veil},0.6)`); grad.addColorStop(1, `rgba(${s.veil},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 820, 720);
  }
  for (const L of s.layers || []) {
    const u = (t - (L.at || 0)) / 0.3;
    if (u <= 0) continue;
    const e = Math.min(1, u), pop = 1 + 0.25 * (1 - e) * (1 - e);   // 少し大きく出て、落ち着く
    g.save(); g.globalAlpha = e; g.translate(L.x, L.y); g.scale(pop, pop);
    if (L.img) {
      const li = imgs[L.img], w = L.w, h = w * li.height / li.width;
      g.shadowColor = 'rgba(6,8,30,0.7)'; g.shadowBlur = 18; g.shadowOffsetY = 5;
      g.drawImage(li, -w / 2, -h / 2, w, h);
    } else {
      g.font = `800 ${L.size || 40}px ${DISP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = Math.max(4, (L.size || 40) * 0.2); g.strokeStyle = '#141a44'; g.strokeText(L.text, 0, 0);
      g.fillStyle = L.color || '#ffffff'; g.fillText(L.text, 0, 0);
    }
    g.restore();
  }
  // はじめは白から入り、fadeOut があれば黒へ消える
  if (t < 0.3) { g.fillStyle = `rgba(255,255,255,${1 - t / 0.3})`; g.fillRect(0, 0, 1280, 720); }
  if (s.fadeOut && t > sec - s.fadeOut) { g.fillStyle = `rgba(0,0,0,${Math.min(1, (t - (sec - s.fadeOut)) / s.fadeOut)})`; g.fillRect(0, 0, 1280, 720); }
  g.restore();
}
function loadImg(url) {
  return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error(`絵を読めない: ${url}`)); im.src = url; });
}

// 画面1枚を PNG にして送る（待ちの入らない形）。
function shot(canvas) {
  const url = canvas.toDataURL('image/png');
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) u8[i] = bin.charCodeAt(i);
  const x = new XMLHttpRequest();
  x.open('POST', `${REC}/frame`, false);
  x.setRequestHeader('Content-Type', 'image/png');
  x.send(u8);
  if (x.status !== 200) throw new Error(`frame: ${x.status} ${x.responseText}`);
}
// AudioBuffer を、16ビットの WAV にする（左右2チャンネル）。
function toWav(buf) {
  const n = buf.length, ch = Math.min(2, buf.numberOfChannels), rate = buf.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, t) => { for (let i = 0; i < t.length; i += 1) out.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, rate, true);
  out.setUint32(28, rate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c += 1) d.push(buf.getChannelData(c));
  let o = 44, peak = 0;
  for (let i = 0; i < n; i += 1) for (let c = 0; c < ch; c += 1) {
    const v = Math.max(-1, Math.min(1, d[c][i]));
    if (Math.abs(v) > peak) peak = Math.abs(v);
    out.setInt16(o, Math.round(v * 32767), true); o += 2;
  }
  return { bytes: new Uint8Array(out.buffer), peak };
}
function post(path, data, type) {
  const x = new XMLHttpRequest();
  x.open('POST', `${REC}${path}`, false);
  if (type) x.setRequestHeader('Content-Type', type);
  // 受け口が動いていないと、送信が例外になる
  try { x.send(data); } catch (e) { return { ok: false, status: 0, body: { error: `受け口（${REC}）へつながらない。tools/frame-receiver.mjs を起動する。` } }; }
  let body = null;
  try { body = JSON.parse(x.responseText); } catch { body = { raw: x.responseText }; }
  return { ok: x.status === 200, status: x.status, body };
}

let rec = null; // 撮っている間の状態

// 撮り始める。name：できあがるファイルの名前（英数字）。plan：撮る中身。opt.fps（既定30。60 を割り切れる整数だけ）、opt.scale（1280×720 の何倍で描くか。既定1.5）。
// opt.sfx：false で、効果音を控えない（既定は控える。2026-12-22 ユーザー指定：ムービーには効果音も入れる）。
// opt.subs：{ 声の名前: 台詞 }。渡すと、声が鳴っている間、台詞の字幕を出す。opt.voiceDur：{ 声の名前: 長さ（秒） }。opt.splitVoice：声だけを <名前>-voice.wav に分ける。
window.trailerStart = async (name = 'trailer', plan = PLAN, opt = {}) => {
  if (rec) throw new Error('すでに撮っている');
  const app = window.__app, canvas = document.getElementById('game');
  const L = await import('/src/levels.js');
  const SV = (await import('/src/save.js')).save;
  const CH = await import('/src/characters.js');
  const AS = (await import('/src/assets.js')).assets;
  const st = window.__trailer = { state: 'running', frames: 0, clip: 0, of: plan.length, log: [] };
  // ゲームは1秒に60回進み、撮るコマは「何回に1枚」でしか選べない。60 を割り切れない数（24・25 など）だと、
  // 動画の速さと長さが変わってしまうので、何も変えずに断る。
  const fps = opt.fps == null ? 30 : opt.fps;
  if (!Number.isInteger(fps) || fps < 1 || 60 % fps !== 0) { st.state = 'error'; st.error = `opt.fps は、60 を割り切れる整数（60・30・20・15 など）にする: ${fps}`; return st; }
  // 記録の控え。前の撮影が途中で止められていたら、そのとき控えたものを使う（ページを読み直しても残るよう sessionStorage に置く）。
  // 控えるのは2つ。ブラウザに保存された記録（raw。無ければ null）と、メモリ上の記録（mem）。
  // 保存の無いブラウザでは、読み直しても（save.load）メモリ上の中身は変わらないので、メモリ上の中身もそのまま戻す必要がある。
  const left = sessionStorage.getItem(BAK);
  const bak = left != null ? JSON.parse(left) : { raw: localStorage.getItem(KEY), mem: JSON.parse(JSON.stringify(SV.data)) };
  // 記録を、撮る前へ戻す。場面を出るとき（play の exit）にメモリ上の記録が保存されるので、
  // 先にメモリ上の中身を戻してから題名へ戻り、そのあとでブラウザの保存を撮る前のとおりにする。
  const restore = () => {
    SV.data = JSON.parse(JSON.stringify(bak.mem));
    app.go('title');
    if (bak.raw != null) localStorage.setItem(KEY, bak.raw); else localStorage.removeItem(KEY);
    sessionStorage.removeItem(BAK);
  };
  post('/end'); // 前の撮りかけが開いたままなら閉じる（無ければ何も起きない）
  const every = 60 / fps, scale = opt.scale || 1.5;
  // 使うキャラの絵を、先に読んでおく（撮っている間は待てないので）
  const ids = plan.map((c) => c.char || 'zannenin');
  if (plan.some((c) => c.special)) ids.push('erise'); // 対バンの相手の絵
  const chars = [...new Set(ids)].map((id) => CH.CHARACTERS.find((x) => x.id === id) || CH.CHARACTERS[0]);
  for (const ch of chars) await AS.loadChar(ch.key);
  // 扉・締めの絵も、先に読んでおく
  const imgs = {};
  try {
    for (const c of plan) if (c.still) for (const u of [c.still.img, ...(c.still.layers || []).map((l) => l.img)]) if (u && !imgs[u]) imgs[u] = await loadImg(u);
  } catch (e) { st.state = 'error'; st.error = String(e.message || e); return st; }
  // 先に受け口へ知らせる。断られたら（同じ名前がある・動いていない）、何も変えずに返す。
  const r0 = post(`/start?name=${encodeURIComponent(name)}&fps=${fps}`);
  if (!r0.ok) { st.state = 'error'; st.error = JSON.stringify(r0.body); if (left != null) restore(); return st; }
  // ここから先は記録が変わる。控えを sessionStorage に置く（ページを読み直しても、次の trailerStart で戻せる）。
  sessionStorage.setItem(BAK, JSON.stringify(bak));
  // opt.allSkills：技をすべて覚えた状態で撮る（撮り終わると、控えから元へ戻る）
  // 成長はキャラごとなので、出てくる全キャラに授ける
  if (opt.allSkills) { const SM = await import('/src/save.js'), keep = SV.data.char; for (const ch of CH.CHARACTERS) { SV.data.char = ch.id; for (const sk of SM.SKILLS) SV.learn(sk.id, sk.max); } SV.data.char = keep; }
  // 効果音の控え。ticks：動画に入った進行の回数（1回＝60分の1秒）。seOn：動画に入る進行の間だけ true（場面の準備で鳴る音は入れない）。
  const se = [];
  let ticks = 0, seOn = false;
  const wantSe = opt.sfx !== false;
  if (wantSe) app.audio.record(se, () => (seOn ? ticks / 60 : null));
  const freeze0 = window.__freeze;
  window.__freeze = true;
  canvas.width = Math.round(1280 * scale); canvas.height = Math.round(720 * scale); app.renderScale = canvas.width / 1280;
  st.file = r0.body.file;
  // いま動かしている自動操作。押したままのキーを、失敗して終わるときにも離せるように覚えておく。
  let curBot = null;
  // その場面で鳴らす声（c.voice）と、落とすアイテム（c.items）を、時刻が来たら出す。i：その場面が始まってからの進行の回数。
  const cues = (c, i) => {
    for (const v of c.voice || []) if (Math.round(v.at * 60) === i) {
      seOn = true;
      try { app.audio.voice(v.name, { pri: v.pri == null ? 3 : v.pri }); } finally { seOn = false; }
    }
    const w = world();
    if (!w || app.sceneName !== 'play') return;
    for (const it of c.items || []) if (Math.round(it.at * 60) === i) w.spawnItem(it.type, w.player.x + it.dx, w.player.y - 330, 0, 0);
    // hits：その時刻に、自機へ傷を入れる（frac：最大体力に対する割合。声と効果音は、ふだんの被弾と同じに鳴る）
    for (const h of c.hits || []) if (Math.round(h.at * 60) === i) {
      const p = w.player;
      seOn = true;
      try { p.inv = 0; p.damage(Math.ceil(p.maxHp * h.frac), p.x + p.facing * 80); } finally { seOn = false; }
    }
  };
  // 字幕：いま鳴っている声（控えの中で、いちばん新しく始まった声）の台詞を出す。声の長さ＋0.3秒で消える。
  // 出だしは SUB_LAG 秒だけ遅らせる（鳴ってすぐ別の声に切られた掛け声の字幕が、一瞬だけ出るのを防ぐ）。
  const SUB_LAG = 0.2;
  const subs = opt.subs || null, durs = opt.voiceDur || {};
  const drawSub = () => {
    if (!subs) return;
    const now = ticks / 60;
    let cur = null;
    for (const e of se) if (e.voice && e.t <= now && (!cur || e.t >= cur.t)) cur = e;
    if (!cur || !subs[cur.name]) return;
    const age = now - cur.t, life = (durs[cur.name] || 1.2) + 0.3;
    if (age >= SUB_LAG && age < life) subtitle(canvas, subs[cur.name], Math.min(1, (age - SUB_LAG) / 0.08 + 0.4, (life - age) / 0.2));
  };
  function* run(sec, bot, cap, c = {}) {
    const n = Math.round(sec * 60);
    curBot = bot;
    try {
      for (let i = 0; i < n; i += 1) {
        cues(c, i);
        if (bot) bot.step();
        seOn = true;
        try { window.__tick(1); } finally { seOn = false; }
        ticks += 1;
        if (i % every === every - 1) {
          // 見出しは、はじめの0.3秒で出て、2.4秒から消える
          if (cap && i < 168) caption(canvas, cap, Math.min(i / 18, (168 - i) / 24), !!bot);
          drawSub();
          shot(canvas); st.frames += 1;
        }
        yield;
      }
    } finally {
      // コマの送信に失敗して抜けるときも、押したままのキーを離す
      if (bot) bot.release();
      curBot = null;
    }
    window.__tick(1);
  }
  // 扉・締めの1枚絵。ゲームは進めず、画面へじかに描く。
  function* runStill(c) {
    const n = Math.round(c.sec * 60);
    for (let i = 0; i < n; i += 1) {
      cues(c, i);
      ticks += 1;
      if (i % every === every - 1) { drawStill(canvas, c.still, i / 60, c.sec, imgs); drawSub(); shot(canvas); st.frames += 1; }
      yield;
    }
  }
  function* script() {
    for (const c of plan) {
      st.clip += 1;
      const ch = CH.CHARACTERS.find((x) => x.id === (c.char || 'zannenin')) || CH.CHARACTERS[0];
      if (CH.currentChar(AS).id !== ch.id) CH.setChar(ch.id);
      if (c.still) { yield* runStill(c); continue; }
      if (c.title) { app.go('title'); yield* run(c.sec, null, c.cap, c); continue; }
      // キャラを選ぶ画面（char のキャラにカーソルが合った状態で開く）
      if (c.chars) { app.go('chars'); yield* run(c.sec, null, c.cap, c); continue; }
      // ゲームオーバーの画面（数字は仮のもの。見出しの声を聞かせる）
      if (c.gameover) {
        app.go('gameover', { stats: { name: '', time: 0, kills: 0, coins: 0, maxCombo: 0, diff: SV.diff().id }, from: 'challenge', onExit: () => app.go('title'), retry: () => app.go('title') });
        yield* run(c.sec, null, c.cap, c); continue;
      }
      const back = () => app.go('title');
      if (c.special) {
        // スペシャルステージ（対バン）。at：始める列（書かなければ、相手の近く）
        app.go('play', { level: L.specialLevel(), from: 'challenge', stageId: 'special1', skipEntry: true, par: L.SPECIAL_PAR, onExit: back });
        window.__tick(30);
        const w = world(), p = w.player;
        p.x = (c.at != null ? c.at : 18) * 64 + 32; p.y = 12 * 64; p.vx = 0; p.vy = 0; w.camX = Math.max(0, p.x - 640);
        window.__tick(20);
        p.gauge = c.gauge != null ? c.gauge : (c.ult != null ? 300 : 200);
        if (c.skip) window.__tick(Math.round(c.skip * 60));
        yield* run(c.sec, makeBot('fight', c), c.cap, c);
        st.log.push(['special', app.sceneName, Math.round(p.hp)]);
        continue;
      }
      if (c.survival) {
        app.go('play', { level: L.survivalLevel(), from: 'survival', skipEntry: true, bgm: 'survival', onExit: back });
        window.__tick(2);
        const w = world(); w.survival.wave = 6; w.survival.wait = 0.4; w.player.gauge = c.ult != null ? 300 : 200;
        yield* run(c.sec, makeBot('fight', c), c.cap, c);
        st.log.push(['survival', app.sceneName, Math.round(world() ? world().player.hp : -1)]);
        continue;
      }
      app.go('play', { level: c.daily ? L.dailyLevel() : L.stageLevel(c.stage), from: c.daily ? 'challenge' : 'story', stageId: c.daily ? null : c.stage, skipEntry: true, onExit: back });
      window.__tick(2);
      const w = world(), p = w.player;
      if (c.noIntro) w.introT = 0; // 話の題の帯を出さない
      if (c.at != null) { p.x = c.at * 64 + 32; p.vx = 0; p.vy = 0; const s = w.safeSpot ? w.safeSpot(p.x, p.y) : null; if (s) { p.x = s.x; p.y = s.y; } w.camX = Math.max(0, p.x - 400); }
      if (c.boss && w.boss) { p.x = w.boss.x - 640; p.y = w.boss.y; p.vx = 0; p.vy = 0; w.camX = Math.max(0, p.x - 400); window.__tick(1); }
      // goal：ゴールの手前（マス数）から始める
      if (c.goal != null) {
        const gp = w.props.find((q) => q.t === 'goal');
        if (gp) { p.x = gp.x - c.goal * 64; p.y = gp.y; p.vx = 0; p.vy = 0; const s = w.safeSpot ? w.safeSpot(p.x, p.y) : null; if (s) { p.x = s.x; p.y = s.y; } w.camX = Math.max(0, p.x - 400); window.__tick(1); }
      }
      p.gauge = c.gauge != null ? c.gauge : (c.ult != null ? 300 : 200);
      if (c.hp != null) p.hp = Math.max(1, Math.round(p.maxHp * c.hp));
      if (c.lives != null) w.lives = c.lives;
      if (c.noFoes) w.enemies.length = 0; // 敵を出さない（敵が落とすアイテムで、声の順が変わらないように）
      if (c.bossHp != null && w.boss) w.boss.hp = Math.max(1, Math.round(w.boss.maxHp * c.bossHp));
      if (c.skip) window.__tick(Math.round(c.skip * 60));
      yield* run(c.sec, makeBot(c.boss ? 'fight' : 'run', c), c.cap, c);
      st.log.push([c.stage || 'daily', app.sceneName, Math.round(p.hp), w.lives]);
    }
  }
  // 控えた効果音を1本の音にして、受け口へ送る（<名前>-se.wav）。長さは動画と同じ。
  const sendAudio = async () => {
    if (!wantSe) return { skipped: true };
    const sec = st.frames / fps;
    if (!se.length || sec <= 0) return { events: se.length };
    // opt.splitVoice：声だけを別の音（<名前>-voice.wav）にする（曲と混ぜるとき、声に合わせて曲を下げられるように）
    // 鳴ってから SUB_LAG 秒たたずに別の声に切られた声は、外す（音にすると、頭の一瞬だけが残って耳ざわりなので）
    const allVo = se.filter((e) => e.voice).sort((a, b) => a.t - b.t);
    const vo = opt.splitVoice ? allVo.filter((e, i) => !(allVo[i + 1] && allVo[i + 1].t - e.t < SUB_LAG)) : [];
    const fxList = opt.splitVoice ? se.filter((e) => !e.voice) : se;
    const wav = toWav(await app.audio.renderSfx(fxList, sec));
    const r = post(`/audio`, wav.bytes, 'audio/wav');
    const out = { events: fxList.length, seconds: sec, peak: Math.round(wav.peak * 1000) / 1000, ok: r.ok, ...r.body };
    if (vo.length) {
      const vw = toWav(await app.audio.renderSfx(vo, sec));
      const r2 = post(`/audio?kind=voice`, vw.bytes, 'audio/wav');
      out.voice = { events: vo.length, peak: Math.round(vw.peak * 1000) / 1000, ok: r2.ok, ...r2.body, list: vo.map((e) => [e.t, e.name]) };
      out.ok = out.ok && r2.ok;
    }
    return out;
  };
  const finish = () => {
    // 効果音を、ふだんどおり鳴る状態へ戻す
    app.audio.record(null);
    // 押したままのキーが残っていれば離す（途中で止まったとき）。記録を元へ戻し、画面の細かさも戻す
    if (curBot) { curBot.release(); curBot = null; }
    restore();
    window.dispatchEvent(new Event('resize'));
    window.__tick(1);
    window.__freeze = freeze0; // 止めていた進行を、撮る前の状態へ戻す
    rec = null;
  };
  rec = { it: script(), st, finish, sendAudio };
  return st;
};

// 続きを撮る。budgetMs ミリ秒ぶん進めて、進み具合を返す。done が true になるまで、1回ずつ順に呼ぶ。
// 1回が30秒を超えると、呼び出した道具の側で打ち切られて撮影が壊れるので、既定は24秒。
// 最後の1回だけは、効果音を組み立てて送るのを待つので、Promise を返す（いつも await trailerStep() で呼べば良い）。
window.trailerStep = (budgetMs = 24000) => {
  if (!rec) return JSON.stringify({ done: true, st: window.__trailer || null });
  const { it, st, finish, sendAudio } = rec;
  // 送信の待ちの間に、次の呼び出しが割り込むことがある。重なったら何もしないで返す。
  if (rec.busy) return JSON.stringify({ done: false, busy: true, frames: st.frames });
  rec.busy = true;
  const t0 = performance.now();
  try {
    while (performance.now() - t0 < budgetMs) {
      if (it.next().done) {
        // 撮り終わり。効果音を送ってから、動画を閉じる（busy のままにして、重ねて呼ばれても何もしない）
        return (async () => {
          try { st.audio = await sendAudio(); } catch (e) { st.audio = { ok: false, error: String((e && e.message) || e) }; }
          const r1 = post('/end');
          st.result = r1.body; st.state = r1.ok ? 'done' : 'error';
          finish();
          return JSON.stringify({ done: true, st });
        })();
      }
    }
  } catch (e) {
    st.state = 'error'; st.error = String((e && e.stack) || e);
    try { post('/end'); } catch { /* 受け側が止まっているときは何もしない */ }
    finish();
    return JSON.stringify({ done: true, st });
  }
  rec.busy = false;
  return JSON.stringify({ done: false, frames: st.frames, clip: st.clip, of: st.of, ms: Math.round(performance.now() - t0) });
};
