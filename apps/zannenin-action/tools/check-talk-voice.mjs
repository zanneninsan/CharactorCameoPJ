// 台詞が順に出る場面（うーぱ戦の前後・対バン・ザンネーン博士・操作のおけいこ）の、声と送り方の点検（ブラウザなしで動く）。
// 使い方：node tools/check-talk-voice.mjs
// 見る所：画面の文と、録った台詞（tools/voice-lines.mjs）が同じか、音声があるか、余った声が無いか、声の無い人の行に声が付いていないか。
//         一押しで次の台詞へ進むか、押しっぱなし・連打で流れないか、送ると前の声が止まるか、言い終わるまで待つか、ポーズで止まって言い直すか、
//         「とばす」で終わるか、ボイスの音量 0 で鳴らないか。キャラ専用の声が、はじめの読み込みに入っていないか。大きさの直しの表が、ある声だけを指すか。
//         ホームのひとこと（src/home-lines.js）の声が、画面の文と同じか、1人分そろっているか、選んだだけ・起動しただけでは読まないか。小話は check-prologue.mjs が見る。
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { talkLines, createUpaTalk } = await import('../src/upa-talk.js');
const { VOICE_LATER } = await import('../src/prologue-lines.js');
const { dialogue, LIVE_VOICE_LATER } = await import('../src/erise-live.js');
const { DOCTOR_SETS } = await import('../src/doctor-lines.js');
const { LESSON_VOICES } = await import('../src/tutorial-lines.js');
const { TALK_HEAD, lateVoice, createTalk, createSpeaker } = await import('../src/talk.js');
const { VOICED } = await import('../src/prologue-lines.js');
const { CHARACTERS, voiceOwner } = await import('../src/characters.js');
const { audio: realAudio } = await import('../src/audio.js');
const { VOICE_GAIN_DB, voiceGain } = await import('../src/voice-gain.js');
const { VOICE_LINES } = await import('./voice-lines.mjs');
const { HOME_VOICE, homeVoices } = await import('../src/home-lines.js');
const { warmVoice } = await import('../src/voice.js');

const root = fileURLToPath(new URL('..', import.meta.url));
const files = JSON.parse(readFileSync(`${root}/assets/audio/manifest.json`, 'utf8')).voice, used = new Set();
const bad = []; let count = 0;
const ok = (name, cond) => { count += 1; if (!cond) bad.push(name); };
// want：声が要る行か
const voiced = (at, want, name, text) => {
  ok(`${at}：${want ? '声の名前がある' : '声の無い人の行に、声が付いていない'}`, !!name === want);
  if (!name) return;
  ok(`${at}：声の名前 ${name} が、ほかの行と重ならない`, !used.has(name)); used.add(name);
  const l = VOICE_LINES.find((x) => x.id === name);
  ok(`${at}：声 ${name} の台詞が、画面の文「${text}」と同じ（声「${l ? l.line : '無い'}」）`, !!l && l.line === text);
  ok(`${at}：声 ${name} の音声がある`, !!files[name] && existsSync(`${root}/${files[name]}`));
};
for (const c of [...CHARACTERS, { id: 'だれでもない', name: '？' }]) {
  const known = CHARACTERS.includes(c), mine = known && VOICED.includes(c.id);
  for (const scene of ['before', 'after']) talkLines(c.id, scene).forEach((l, i) => voiced(`うーぱ戦 ${c.id} ${scene} ${i + 1}行め`, !VOICE_LATER.includes(c.id) && (l[1] === 'upa' ? known : mine), l[4], l[2]));
  dialogue(c).forEach((rows, n) => rows.forEach((l, k) => voiced(`対バン ${c.id} ${n + 1}場面めの ${k + 1}行め`, !LIVE_VOICE_LATER.includes(c.id) && (l[1] === 'エリセ' || (mine && l[1] === (c.id === 'erise' ? 'エリセ（あなた）' : c.name))), l[3], l[2])));
}
for (const [key, list] of Object.entries(DOCTOR_SETS)) list.forEach((p, i) => voiced(`博士 ${key} ${i + 1}`, true, p.voice, p.text.join('')));
for (const [text, name] of LESSON_VOICES) voiced(`おけいこ「${text}」`, true, name, text);
// ホームのひとこと。声は任意なので、1本も無いキャラはよい（だれの声が無いかは check-coverage.mjs が出す）。あるなら、9本そろっていて、画面の文と同じ
const homeHave = (name) => !!files[name] || VOICE_LINES.some((l) => l.id === name);
for (const c of CHARACTERS) {
  const list = homeVoices(c.id);
  if (list.some(([name]) => homeHave(name))) list.forEach(([name, l]) => voiced(`ホームのひとこと ${c.id}`, true, name, l.join('')));
}
for (const name of new Set([...Object.keys(files), ...VOICE_LINES.map((l) => l.id)])) if (name.includes(HOME_VOICE)) ok(`ホームの声 ${name} に、合う文がある（src/home-lines.js）`, used.has(name));
// キャラを選んだとき・遊ぶときに まとめて読む声（voice.js の warmVoice）に、ホームの声が入らない
{ const load = realAudio.loadVoices, got = []; realAudio.loadVoices = (...a) => got.push(a); CHARACTERS.forEach((c) => warmVoice(c)); realAudio.loadVoices = load;
  ok('キャラの声をまとめて読むとき、ホームの声を外している', got.length === CHARACTERS.length && got.every(([head, but], i) => head === `${CHARACTERS[i].id}_` && but === HOME_VOICE)); }
// はじめの読み込みに入る声：残念院さんと魔法少女が使う物だけ。ほかのキャラ専用の声は、名前を「<キャラのID>_」で始める（main.js・voice.js の warmVoice）
const early = new Set(CHARACTERS.filter((c) => ['zannenin', 'mahou'].includes(c.id)).flatMap((c) => Object.values(c.voice).flat()));
for (const name of Object.keys(files)) if (!early.has(name)) ok(`声 ${name} が、はじめの読み込みに入らない（名前の頭が、tale_・talk_・キャラのID のどれか）`, lateVoice(name));
for (const c of CHARACTERS) if (c.voice) for (const name of Object.values(c.voice).flat()) ok(`${c.id} の声 ${name} が、はじめに読む声か、そのキャラの専用の声`, early.has(name) || voiceOwner(name) === c);
// 声の大きさの直し（src/voice-gain.js）：無い声の名前が残っていないか、大きく変えすぎていないか
for (const [name, db] of Object.entries(VOICE_GAIN_DB)) ok(`大きさの直し ${name}（${db} dB）が、ある声の、6 dB までの直し`, !!files[name] && Number.isFinite(db) && db !== 0 && Math.abs(db) <= 6);
ok('大きさの直しの倍率（表に無い声は1、ある声は dB どおり）', voiceGain('erise_tea') === 1 && Math.abs(voiceGain('erise_combo30') - 10 ** (VOICE_GAIN_DB.erise_combo30 / 20)) < 1e-9);
for (const id of VOICE_LATER) ok(`${id}：声の台詞が入ったので、VOICE_LATER（src/prologue-lines.js）から消す`, CHARACTERS.some((c) => c.id === id) && !VOICE_LINES.some((l) => l.id.startsWith(`${TALK_HEAD}upa_${id}_`)));
for (const id of LIVE_VOICE_LATER) ok(`${id}：対バンの声が入ったので、LIVE_VOICE_LATER（src/erise-live.js）から消す`, CHARACTERS.some((c) => c.id === id) && !VOICE_LINES.some((l) => l.id.startsWith(`${TALK_HEAD}live_${id}_`)));
for (const l of VOICE_LINES) if (l.id.startsWith(TALK_HEAD)) ok(`声 ${l.id} が、どこかで使われている`, used.has(l.id));

// 送り方と、声の止め方。声は、1本4秒の作り物
const DT = 1 / 60, LEN = 4;
function rig() {
  const a = { log: [], left: -99, voiceReady: () => true, voice(n) { a.log.push(n); a.left = LEN; return true; }, stopVoice() { if (a.left > 0) a.log.push('止'); a.left = -99; }, voiceLeft: () => a.left };
  const talk = createTalk(a);
  talk.begin([{ at: 0.4, voice: 'A' }, { at: 2, voice: 'B' }, { at: 4, voice: '' }], 6);
  let going = true;
  const step = (sec, press) => { for (let k = 0; k < Math.round(sec / DT) && going; k += 1) { a.left -= DT; going = talk.update(DT, press); } return going; };
  return { a, talk, step, tap: () => { a.left -= DT; going = talk.update(DT, { go: true }); return going; } };
}
{
  const r = rig(); r.step(1);
  ok('台詞が出たら、声が鳴る', r.a.log.join() === 'A' && r.talk.i === 0);
  r.tap(); ok('一押しで、次の台詞へ進む（まるごと飛ばない）', r.talk.busy && r.talk.i === 1);
  ok('送ると、前の声が止まって、次の声が鳴る', r.a.log.join() === 'A,止,B');
  r.tap(); ok('続けて押しても、流れない', r.talk.i === 1);
  for (let k = 0; k < 6; k += 1) { r.step(0.2); r.tap(); } ok('連打の間は、進まない', r.talk.i === 1);
  r.step(1, { held: true }); r.tap(); ok('押しっぱなしのあとの一押しでは、進まない', r.talk.i === 1);
  r.step(0.6); r.tap(); ok('手を止めてからの一押しで、進む', r.talk.i === 2);
  r.step(0.6); ok('最後の台詞での一押しで、終わる', r.tap() === false && !r.talk.busy);
}
{
  const r = rig(); r.step(3.5); ok('言い終わるまでは、次の台詞へ進まない', r.talk.i === 0);
  r.step(1.8); ok('言い終わったら、次の台詞へ進む', r.talk.i === 1);
  let n = 0; while (r.step(DT) && n < 60 * 40) n += 1; ok('放っておいても、終わる', !r.talk.busy);
}
{
  const r = rig(); r.step(1); r.a.log.length = 0;
  r.talk.pause(true); ok('ポーズで、声が止まる', r.a.log.join() === '止');
  r.talk.pause(false); r.step(0.1); ok('ポーズから戻ると、その台詞を言い直す', r.a.log.join() === '止,A');
  r.step(0.6); r.talk.update(DT, { off: true }); ok('「とばす」で、まるごと終わって、声も止まる', !r.talk.busy && r.a.log.join() === '止,A,止');
}
{
  const r = rig(); r.step(3); r.a.log.length = 0; // 次の台詞の時刻は過ぎて、言い終わるのを待っているところ
  r.talk.pause(true); r.talk.pause(false); r.step(LEN - 0.2);
  ok('言い終わりを待つ間のポーズから戻っても、次へ進まず、言い直す', r.talk.i === 0 && r.a.log.join() === '止,A');
  r.step(1); ok('言い直しが済んだら、次へ進む', r.talk.i === 1);
}
{
  // 前から鳴っている声（ボスの前のひとこと など）を、はじめの台詞がすぐに切らない
  const open = (voice, left) => { const { a } = rig(), talk = createTalk(a); a.voice('前の声'); a.left = left; talk.begin([{ at: 0, voice }, { at: 3, voice: 'B' }], 6); return { a, talk, run: (sec, press) => { for (let k = 0; k < Math.round(sec / DT); k += 1) { a.left -= DT; talk.update(DT, press); } } }; };
  let r = open('A', 0.8); r.run(0.6); ok('時刻0の、声のある台詞は、前の声が済むのを待つ', r.talk.i === -1 && r.a.log.join() === '前の声');
  r.run(0.4); ok('前の声が済んだら、はじまる', r.talk.i === 0 && r.a.log.join() === '前の声,A');
  r = open('A', 5); r.run(1.4); ok('前の声が長くても、待ちつづけない', r.talk.i === 0 && r.a.log.join() === '前の声,止,A');
  r = open('', 2); r.run(1); ok('時刻0の、声の無い台詞は、すぐ出て、前の声も切らない', r.talk.i === 0 && r.a.log.join() === '前の声');
  r.run(DT, { go: true }); ok('そこで送れば、前の声は止まる', r.talk.i === 1 && r.a.log.join() === '前の声,止,B');
}
{
  const v = realAudio.getVolume('voice'); realAudio.setVolume('voice', 0);
  const r = rig(); r.step(1); ok('ボイスの音量が 0 なら、鳴らさない', r.a.log.length === 0 && r.talk.i === 0);
  r.step(1.2); ok('音量 0 なら、書いてある時刻どおりに進む', r.talk.i === 1);
  realAudio.setVolume('voice', v);
}
{
  // 遊びの途中のひとこと（おけいこの やり直し・待ち）も、ポーズで止まって、戻ると言い直す
  const { a } = rig(), sp = createSpeaker(a), run = (sec) => { for (let k = 0; k < Math.round(sec / DT); k += 1) { a.left -= DT; sp.tick(DT); } };
  sp.aside('ひとこと', { polite: true }); run(1); sp.pause(true);
  ok('途中のひとことも、ポーズで止まる', a.log.join() === 'ひとこと,止');
  sp.pause(false); run(0.1); ok('途中のひとことも、戻ると言い直す', a.log.join() === 'ひとこと,止,ひとこと');
  run(LEN + 1); a.log.length = 0; a.voice('掛け声'); sp.pause(true); sp.pause(false); run(0.1);
  ok('言い終えたあとの、ほかの声（技の掛け声など）は、ポーズで言い直しに変わらない', a.log.join() === '掛け声');
  ok('言い終えたら、ほかの声が鳴っていても、次へ進むのを待たせない', !sp.busy);
  sp.cut(); ok('この台詞だけを止める操作は、ほかの声を切らない', a.log.join() === '掛け声');
  a.stopVoice(); a.log.length = 0; sp.say('ほめ言葉'); run(0.1); const v = a.voice; a.voice = () => false; sp.aside('ひとこと', { polite: true }); a.voice = v; sp.pause(true); sp.pause(false); run(0.1);
  ok('ひとことが断られたら、鳴っている台詞のほうを覚えている', a.log.join() === 'ほめ言葉,止,ほめ言葉');
}
{
  const a = { bgm() {}, hasBgm: () => true }, talk = createUpaTalk(a, () => null, CHARACTERS[0]);
  talk.begin('before'); talk.update(DT); talk.skipTalk(); ok('ポーズのメニューの「掛け合いを とばす」で、終わる', talk.update(DT) === false && !talk.busy);
}

if (bad.length) {
  console.error(`台詞の声と送り方：${count} 項目のうち ${bad.length} 項目が合わない`);
  for (const b of bad) console.error(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`台詞の声と送り方：${count} 項目、すべて合う（声 ${used.size}本）`);
if (VOICE_LATER.length) console.log(`  うーぱの行の声を、まだ録っていないキャラ：${VOICE_LATER.join('、')}（src/prologue-lines.js の VOICE_LATER。いまは文だけで進む）`);
