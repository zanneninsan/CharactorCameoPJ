// assets/audio/sfx・bgm・voice にある音声を一覧にして assets/audio/manifest.json を書く。
// 効果音は、頭の無音を切り、音量をそろえた版を assets/audio/sfx-trim/ へ作ってそちらを使う（元ファイルは残す）。
// 使い方: node tools/build-audio-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = (d) => path.join(root, 'assets/audio', d);
const list = (d) => (fs.existsSync(dir(d)) ? fs.readdirSync(dir(d)).filter((f) => /\.(mp3|ogg|wav|m4a)$/i.test(f)) : []);
fs.mkdirSync(dir('sfx-trim'), { recursive: true });

const manifest = { sfx: {}, bgm: {}, voice: {} };
for (const f of list('sfx')) {
  const name = f.replace(/\.[^.]+$/, '');
  const out = path.join(dir('sfx-trim'), `${name}.mp3`);
  const src = path.join(dir('sfx'), f);
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
    // 最大音量を測り、-2dB になるように上げ下げする（短い音に loudnorm は向かない）
    let gain = 0;
    try {
      const r = spawnSync('ffmpeg', ['-hide_banner', '-i', src, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
      const m = /max_volume: (-?[0-9.]+) dB/.exec(r.stderr || '');
      if (m) gain = Math.max(-12, Math.min(18, -2 - Number(m[1])));
    } catch { gain = 0; }
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src,
        '-af', `silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.005,volume=${gain.toFixed(1)}dB`,
        '-ar', '44100', '-b:a', '128k', out]);
    } catch { fs.copyFileSync(src, out); console.log(`${name}: 加工に失敗したので元のまま使う`); }
  }
  manifest.sfx[name] = `assets/audio/sfx-trim/${name}.mp3`;
}
fs.mkdirSync(dir('bgm-norm'), { recursive: true });
for (const f of list('bgm')) {
  // BGM は効果音より小さめの音量にそろえる
  const name = f.replace(/\.[^.]+$/, '');
  const out = path.join(dir('bgm-norm'), `${name}.mp3`);
  const src = path.join(dir('bgm'), f);
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-af', 'loudnorm=I=-22:TP=-2:LRA=11', '-ar', '44100', '-b:a', '160k', out]);
  }
  manifest.bgm[name] = `assets/audio/bgm-norm/${name}.mp3`;
}
// 声（キャラのボイス）：頭と終わりの無音を切り、台詞どうしの大きさをそろえる（元ファイルは残す）。
// 大きさは、最大音量を -3dB にそろえたうえで、短い掛け声が飛び出さないよう、聞こえの大きさ（平均）が -16dB を超える分は下げる。
fs.mkdirSync(dir('voice-trim'), { recursive: true });
for (const f of list('voice')) {
  const name = f.replace(/\.[^.]+$/, '');
  const out = path.join(dir('voice-trim'), `${name}.mp3`);
  const src = path.join(dir('voice'), f);
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(src).mtimeMs) {
    let gain = 0;
    try {
      const r = spawnSync('ffmpeg', ['-hide_banner', '-i', src, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
      const mx = /max_volume: (-?[0-9.]+) dB/.exec(r.stderr || '');
      const mean = /mean_volume: (-?[0-9.]+) dB/.exec(r.stderr || '');
      if (mx) gain = -3 - Number(mx[1]);
      if (mean && Number(mean[1]) + gain > -16) gain = -16 - Number(mean[1]);
      gain = Math.max(-18, Math.min(18, gain));
    } catch { gain = 0; }
    try {
      // 終わりの無音は、逆さにして頭の無音として切る（終わりは 0.12 秒だけ残して、切れた感じにしない）
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src,
        '-af', `silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.01,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,volume=${gain.toFixed(1)}dB`,
        '-ac', '1', '-ar', '44100', '-b:a', '96k', out]);
    } catch { fs.copyFileSync(src, out); console.log(`${name}: 加工に失敗したので元のまま使う`); }
  }
  manifest.voice[name] = `assets/audio/voice-trim/${name}.mp3`;
}
fs.writeFileSync(path.join(root, 'assets/audio/manifest.json'), JSON.stringify(manifest, null, 1), 'utf8');
console.log(`sfx ${Object.keys(manifest.sfx).length} / bgm ${Object.keys(manifest.bgm).length} / voice ${Object.keys(manifest.voice).length}`);
