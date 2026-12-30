// エラーの報告に入れる項目（trouble.js の report が読む。README「遊んでいる途中のエラー」の表と合わせる）。
// 入れない物：Google のメールアドレス・名前・アイコン、アカウントの番号、プレイヤー名、自作ステージの名前と中身、記録の中身。足すときも、だれの物かが分かる物は入れない。
// 値は、1つずつ別に読む（こわれている物があっても、ほかは出るように）。空の文字を返した項目は、出さない。
import { VERSION } from './version.js';
import { TILE } from './level.js';
import { save } from './save.js';
import { charById, colorOf } from './characters.js';
import { mouseOpt, touchOpt, TOUCH_CAPABLE } from './input.js';
import { dopaOpt } from './dopa.js';
import { debug } from './debug.js';
import { tutorialFlag } from './tutorial-flag.js';
import { viewSize } from './zoom.js';

const OWN = ['user', 'share', 'editor']; // 自作・共有のステージ：種類だけを入れる（番号も名前も入れない）
const yes = (list) => list.filter(([v]) => v).map(([, name]) => name).join('・');

// 端末とブラウザの種類（大きな番号まで）。細かい機種名は入れない
export function device(ua = '', touch = 0) {
  const os = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'ほか';
  const osVer = (/(?:iPhone OS|CPU OS|Android) (\d+)/.exec(ua) || [])[1] || '';
  const [name, re] = [['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung', /SamsungBrowser\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)/]].find(([, r]) => r.test(ua)) || ['ほか', null];
  return `${os}${osVer && ` ${osVer}`}／${name}${re ? ` ${re.exec(ua)[1]}` : ''}${/\bLine\/|FBAN|Instagram|Twitter/.test(ua) ? '（アプリの中）' : ''}`;
}

export function troubleFacts(app) {
  const about = () => app.scenes.play?.about || null, w = () => (app.sceneName === 'play' ? app.scenes.play.world : null);
  const me = () => charById(save.data.char);
  return [
    ['version', '版', () => `${VERSION}${window.__za?.build ? `（${window.__za.build}）` : '（組んでいない物）'}`],
    ['scene', '画面', () => app.sceneName || '（まだ無い）'],
    ['stage', 'ステージ', () => { const p = app.sceneName === 'play' && about(); return p ? `${p.from || '？'}${p.stageId && !OWN.includes(p.from) ? ` ${p.stageId}` : ''}` : ''; }],
    ['char', 'キャラ', () => { const c = me(), col = colorOf(c); return `${c.id}${col ? `（${col.id}）` : ''} レベル${save.data.lv}`; }],
    ['mode', '難しさ・演出', () => `${save.diff().id}・${dopaOpt.on ? `ドパ ${dopaOpt.count}` : 'ノーマル'}`],
    ['state', 'ようす', () => { const v = w(); return v ? `${v.time.toFixed(1)}秒 ${yes([[v.paused, 'ポーズ'], [v.stallUI, '布教所'], [v.entry?.busy, '登場'], [v.live?.busy || v.talk?.busy, '掛け合い'], [v.cutin.active, 'カットイン'], [v.player.dead, 'やられ'], [v.over, 'ゲームオーバー'], [v.cleared, 'クリア'], [v.tutorial, 'おけいこ']]) || 'ふつう'}` : ''; }],
    ['world', '数', () => { const v = w(); return v ? `場所${Math.round(v.player.x / TILE)},${Math.round(v.player.y / TILE)} 体力${Math.round(v.player.hp)} 残機${v.lives} 敵${v.enemies.length} 弾${v.shots.length + v.eshots.length} 粒${v.fx.list.length}${v.survival ? ` 波${v.survival.wave}` : ''}${v.live ? ` 段階${v.live.phase}` : ''}` : ''; }],
    ['flags', '印', () => yes([[!tutorialFlag.done, 'おけいこ前'], [!app.restOk, '絵が読みこみ中'], [app.heavyFailed, '絵が足りない'], [!app.heavyReady && app.restOk, 'キャラの絵が無い'], [save.unsaved, '保存できない'], [save.hold, '記録しない回'], [debug.shown, 'デバッグ']])],
    ['debug', 'デバッグの項目', () => debug.marks().join('・')],
    ['input', '操作', () => { const pads = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean).length; return `${TOUCH_CAPABLE ? `タッチ ${touchOpt.move}・${touchOpt.btns}` : `キー・マウス ${mouseOpt.mode}`}${pads ? `・パッド${pads}` : ''}`; }],
    ['device', '端末', () => device(navigator.userAgent, navigator.maxTouchPoints)],
    ['view', '画面の大きさ', () => { const { vw, vh } = viewSize(); return `${Math.round(vw)}×${Math.round(vh)}（${window.devicePixelRatio || 1}倍）${document.fullscreenElement ? '全画面' : ''}${navigator.onLine === false ? '・通信なし' : ''}`; }],
  ];
}
// エラーの文にまぎれていたら消す言葉
export function troubleSecrets(app) {
  const p = app.scenes.play?.about, w = app.scenes.play?.world;
  return [save.data.profile?.name, p && OWN.includes(p.from) ? w?.level?.name || p.level?.name : ''].filter(Boolean);
}
