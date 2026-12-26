// 表示なしの Chrome（か Edge）を動かす小さな口。依存パッケージは無い（Node 22 以上の WebSocket を使う）。tools/site-smoke.mjs が使う。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PLACES = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'];

// ブラウザを開く。返す物：page()＝新しい窓を1つ開く（記録は open で空にする。落とした絵や音の控えは、窓どうしで使い回す：公開先から同じ物を何度も落とさないため）、
// bytes()＝ここまでに落とした量、close()＝閉じて、作業用のフォルダを消す
export async function launch({ exe = '', size = '1300,760' } = {}) {
  const bin = exe || PLACES.find((p) => fs.existsSync(p));
  if (!bin) throw new Error('Chrome か Edge が見つからない（--browser で場所を渡す）');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zanact-smoke-'));
  const br = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    '--disable-component-update', '--disable-background-networking', // 起動の直後に裏の更新が走ると、通信が1度切れる（ERR_CERT_VERIFIER_CHANGED）
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--window-size=${size}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.once('exit', () => br.kill()); // 途中でやめても、ブラウザを残さない
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => process.exit(130));
  let log = ''; br.stderr.on('data', (d) => { log = (log + d).slice(-4000); });
  const pf = path.join(profile, 'DevToolsActivePort');
  let addr = [];
  for (let i = 0; i < 300 && addr.length < 2; i += 1) { await sleep(100); if (br.exitCode !== null) break; try { addr = fs.readFileSync(pf, 'utf8').trim().split('\n'); } catch { /* まだ */ } }
  if (addr.length < 2) { br.kill(); throw new Error(`ブラウザが始まらない：${log.slice(-600)}`); }
  const ws = new WebSocket(`ws://127.0.0.1:${addr[0]}${addr[1]}`);
  await new Promise((ok, ng) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', () => ng(new Error('ブラウザにつながらない')), { once: true }); });
  let seq = 0, got = 0; const wait = new Map(), pages = new Map();
  ws.addEventListener('close', () => { for (const [, ng] of wait.values()) ng(new Error('ブラウザが落ちた')); wait.clear(); });
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (w) { if (m.error) w[1](new Error(m.error.message)); else w[0](m.result); } } else if (m.sessionId && pages.has(m.sessionId)) pages.get(m.sessionId)(m.method, m.params);
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, ng) => {
    if (ws.readyState !== 1) { ng(new Error('ブラウザが落ちた')); return; }
    seq += 1; wait.set(seq, [ok, ng]); ws.send(JSON.stringify({ id: seq, method, params, sessionId }));
  });

  // errors：コンソールのエラー・止まった例外・読めなかったファイル（起きた順）
  async function page() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [], to = (method, params) => send(method, params, sessionId);
    pages.set(sessionId, (method, p) => {
      if (method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      else if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(p.type)) errors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
      else if (method === 'Log.entryAdded' && p.entry.level === 'error') errors.push(`${p.entry.text}${p.entry.url ? ` ${p.entry.url}` : ''}`);
      else if (method === 'Network.loadingFinished') got += p.encodedDataLength;
      else if (method === 'Inspector.targetCrashed') errors.push('ページが落ちた');
    });
    for (const d of ['Runtime.enable', 'Page.enable', 'Log.enable', 'Inspector.enable', 'Network.enable']) await to(d);
    const ev = async (expression) => { const r = await to('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const key = (type, code) => to('Input.dispatchKeyEvent', { type, code, key: code });
    return {
      errors, ev, send: to,
      // 置き場（localStorage）を空にして、store（{ 名前: 文字 }）を入れてから開く。入れるのは、はじめの1回だけ（読み直しで上書きしない）
      open: async (url, store = {}) => {
        await to('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'local_storage' });
        await to('Page.addScriptToEvaluateOnNewDocument', { source: `if (!sessionStorage.getItem('smoke')) { sessionStorage.setItem('smoke', '1'); for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v); }` });
        const r = await to('Page.navigate', { url }); if (r.errorText) throw new Error(`開けない：${r.errorText}`);
      },
      down: (code) => key('rawKeyDown', code), up: (code) => key('keyUp', code),
      tap: async (code) => { await key('rawKeyDown', code); await sleep(90); await key('keyUp', code); await sleep(60); },
      click: async (x, y) => { for (const [type, buttons] of [['mouseMoved', 0], ['mousePressed', 1], ['mouseReleased', 0]]) { await to('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 }); await sleep(60); } },
      until: async (expression, ms, what) => { const end = Date.now() + ms; for (;;) { let v = false; try { v = await ev(expression); } catch (e) { if (!/context|navigat/i.test(e.message)) throw e; } if (v) return v; if (Date.now() > end) throw new Error(`${what}（${Math.round(ms / 1000)}秒待った）`); await sleep(120); } },
      shot: async (file) => { const { data } = await to('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(file, Buffer.from(data, 'base64')); },
      close: async () => { pages.delete(sessionId); await send('Target.closeTarget', { targetId }).catch(() => {}); },
    };
  }
  return { page, bytes: () => got, close: async () => {
    send('Browser.close').catch(() => {}); // 返事が来る前に切れることがあるので、待ちつづけない
    for (let i = 0; i < 50 && br.exitCode === null; i += 1) await sleep(100);
    if (br.exitCode === null) br.kill();
    await sleep(300); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 使用中なら残す */ }
  } };
}
