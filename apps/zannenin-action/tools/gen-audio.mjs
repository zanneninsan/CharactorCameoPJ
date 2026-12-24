// ElevenLabs で効果音とBGMを作り、assets/audio/ へ置く。既にあるファイルは作り直さない。
// 使い方: node tools/gen-audio.mjs [sfx|bgm|all] [名前...]
// 鍵はリポジトリ直下の .env.local の ELEVENLABS_API_KEY を読む（画面やログには出さない）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envText = fs.readFileSync(path.resolve(root, '../../.env.local'), 'utf8');
const key = (/^ELEVENLABS_API_KEY=(.+)$/m.exec(envText) || [])[1]?.trim().replace(/^["']|["']$/g, '');
if (!key) { console.error('ELEVENLABS_API_KEY がありません'); process.exit(1); }

// [名前, 秒, 指示]
const SFX = [
  ['swing1', 0.5, 'fast light whoosh of a hand swiping through the air, single short swish, no voice'],
  ['swing2', 0.5, 'quick rising whoosh of an arm swinging upward, airy, single short swish, no voice'],
  ['swing3', 0.6, 'heavy fast whoosh of a powerful spinning kick cutting the air, single swish, no voice'],
  ['hit1', 0.5, 'sharp anime fighting game hit impact, crisp slap with a small spark, very short'],
  ['hit2', 0.5, 'punchy anime fighting game hit impact, tight thwack, very short'],
  ['hit_heavy', 0.7, 'heavy anime fighting game finishing blow impact, deep bass thump with a bright crack'],
  ['enemy_die', 0.7, 'cute cartoon slime popping and vanishing in a soft poof'],
  ['explode', 1.2, 'punchy cartoon explosion boom with debris'],
  ['special_start', 1.3, 'anime super move activation: sharp metallic shing followed by a shimmering holy chime and low power hum'],
  ['special_hit', 1.6, 'massive holy light energy beam blast, bright roaring laser with sparkles, anime'],
  ['ultimate', 2.8, 'epic anime ultimate attack: angelic choir swell rising into an enormous divine explosion with ringing bells'],
  ['boss_roar', 1.8, 'giant sea monster octopus roar, low wet gurgling growl, menacing but slightly comical'],
  ['checkpoint', 1.8, 'single clear small temple bell chime with a long gentle shimmer'],
  ['goal', 3.2, 'short triumphant victory fanfare jingle with brass, bells and a final chord'],
  ['levelup', 1.4, 'bright ascending magical chime arpeggio, level up sound'],
  ['gameover', 2.2, 'short sad descending jingle on a soft harpsichord, game over'],
  ['slime', 0.5, 'wet slimy squish, cartoon blob jumping'],
  ['ink', 0.6, 'wet cartoon spit splat, squid spitting ink'],
  ['break_block', 0.7, 'wooden crate smashing into pieces, short'],
  ['heal', 1.2, 'gentle healing sparkle with soft rising chimes'],
  ['gauge_full', 1.0, 'bright sharp twinkle, power meter full notification'],
  ['tarako', 0.5, 'comical squirt pop, toy squeeze tube shooting a blob'],
  ['shot', 0.5, 'small magical energy bullet firing, light zap with sparkle'],
  ['guard', 0.5, 'metallic clink of an attack bouncing off hard armor'],
  // 2026-12-21 追加（しかけ・敵・結果画面）
  ['spring', 0.6, 'cartoon metal spring boing, bouncy launch, single short twang'],
  ['switch', 0.8, 'heavy stone lever clunk followed by a short iron chain rattle, dungeon gate mechanism'],
  ['crumble', 0.9, 'stone floor cracking and crumbling into small rocks, short'],
  ['geyser', 0.9, 'pressurized wet jet burst, thick liquid spraying upward with a hiss, short'],
  ['snip', 0.5, 'big crab claw snapping shut, sharp hard clack, single'],
  ['puff', 0.6, 'cartoon pufferfish inflating fast with a rubbery stretch and pop'],
  ['bite', 0.5, 'quick wet chomp bite of a small sea creature, single'],
  ['cannon', 0.7, 'loud cartoon cannon shot, punchy thump with a wet splat, single shot'],
  ['zip', 0.5, 'very fast sharp whoosh of a small fish darting through the air, single'],
  ['bubble', 0.7, 'cluster of soft watery bubbles blub blub, cartoon, short'],
  ['slam', 0.9, 'giant heavy claw slamming the ground, deep boom with cracking stone'],
  ['whirl', 0.7, 'fast spinning whirr of a small object rolling, cartoon, short'],
  ['prick', 0.5, 'sharp spiky prick sting, quick high metallic ping, single'],
  ['rank', 0.9, 'big taiko drum hit with a bright shimmering chime, result stamp impact'],
  ['medal', 1.3, 'short bright reward jingle, small bells and harp gliss, achievement unlocked'],
  ['wave', 1.2, 'single deep temple gong hit with a short ring, round start'],
  ['lamp', 0.9, 'magical glowing lantern shimmer, soft rising sparkle chime, short'],
  ['dark', 1.1, 'lights going out, low power-down whoosh with a deep dull thud, short'],
  ['relic', 1.0, 'bright mystical pickup chime, small bell and sparkle, treasure found'],
  // 2026-12-22 追加（残機・ゲームオーバー）
  ['miss', 1.0, 'short soft two-note descending chime on a small bell, losing one life in an arcade game, gentle, no voice'],
  ['over_stamp', 1.5, 'single deep dull taiko drum hit with a low dark temple gong tail, heavy stamp impact, somber, no voice'],
  // 2026-12-22 追加（スペシャルステージ：ライブハウスの歓声）
  ['cheer', 2.4, 'excited crowd cheering and clapping in a small indoor live music club, quick swell then fading, no music, no single distinct voice'],
];
// [名前, 秒, 指示]
const BGM = [
  ['title', 70, 'Solemn yet playful gothic anime game title theme. Pipe organ, harpsichord and soft choir pads over a slow elegant groove in a minor key, mysterious and noble with a hint of mischief. Instrumental only, no vocals, seamless loop.'],
  // 2026-12-22 追加（スペシャルステージ：ライブハウスでの対決）
  ['livehouse', 80, 'Backstage of a small live music club before the show, action game stage music. Laid-back funky groove, muted palm guitar chops, warm electric bass riff, tight light drums with rimshots, soft electric piano chords, a little anticipation and excitement building, 118 bpm, major key, cool and stylish. Instrumental only, no vocals, seamless loop.'],
  ['rival', 100, 'High-energy anime idol pop-rock battle theme for a one-on-one rival duel on a live concert stage in an action game. Sparkling bright synth lead melody, driving four-on-the-floor kick with fast hi-hats, slap bass, crunchy electric guitar riffs, hand claps and bright stabs, 168 bpm, mostly major key with a tense dramatic bridge, catchy and competitive, heroic and fun. Instrumental only, no vocals, seamless loop.'],
  ['shimokita', 96, 'Upbeat stylish Japanese city pop funk instrumental for a side-scrolling action game stage at sunset in a Tokyo backstreet shopping district. Slap bass, bright electric piano, tight drums, brass stabs, catchy lead melody, 124 bpm. Instrumental only, no vocals, seamless loop.'],
  ['neosaitama', 96, 'Fast synthwave cyberpunk action game stage music on neon-lit megacity rooftops at night. Driving bass arpeggios, punchy electronic drums, heroic lead synth melody, 150 bpm, minor key. Instrumental only, no vocals, seamless loop.'],
  ['cathedral', 96, 'Dark gothic action game stage music inside a black and gold cathedral. Pipe organ and harpsichord melodies over driving rock drums and bass, dramatic strings, baroque flourishes, 132 bpm, minor key. Instrumental only, no vocals, seamless loop.'],
  ['boss', 96, 'Intense boss battle music for an action game. Fast symphonic metal with pipe organ, choir stabs, double-kick drums and shredding guitar riffs, 170 bpm, minor key, urgent and heroic. Instrumental only, no vocals, seamless loop.'],
  ['shop', 64, 'Relaxed cozy cafe bossa nova for a game shop menu. Nylon guitar, soft harpsichord, brushed drums and upright bass, light and playful, 100 bpm. Instrumental only, no vocals, seamless loop.'],
  ['result', 48, 'Warm triumphant yet calm stage-clear results screen music for an anime action game. Gentle pipe organ chords, harpsichord arpeggios, soft bells and light strings, satisfied and peaceful mood in a major key, 96 bpm. Instrumental only, no vocals, seamless loop.'],
  ['harbor', 96, 'Breezy energetic morning seaside action game stage music at a small fishing harbor at dawn. Bright ska-flavored jazz fusion: upstroke guitar, punchy brass section, marimba and steel pan melody, walking slap bass, lively drums, 148 bpm, major key with a touch of adventure. Instrumental only, no vocals, seamless loop.'],
  ['survival', 90, 'Relentless high-energy arena battle music for an endless wave survival mode in an anime action game. Driving taiko drums, fast harpsichord and pipe organ ostinato, electric guitar power chords, rising tension, 160 bpm, minor key. Instrumental only, no vocals, seamless loop.'],
  ['aquarium', 96, 'Mysterious cool night aquarium action game stage music. Liquid electric piano arpeggios, glassy bells and vibraphone melody, deep sub bass, crisp funky breakbeat drums, dreamy pads like underwater light, 132 bpm, minor key with a wondrous mood. Instrumental only, no vocals, seamless loop.'],
  ['gameover', 48, 'Quiet melancholic game over screen music for an anime action game, gentle and resigned rather than tragic, with a faint wry humor. Slow solo music box and soft harpsichord melody over low sustained pipe organ pads and sparse deep bell tolls, lots of space, 66 bpm, minor key. Instrumental only, no vocals, seamless loop.'],
  // 2026-12-24 追加（第一章のエンディング。帰り道を走る出演紹介から、一枚絵まで）
  ['ending', 84, 'Gentle heartfelt ending credits music for an anime action game: walking home at sunset after a long journey. Warm mellow city pop ballad that feels like a slower, tender reprise of an upbeat stage theme. Soft electric piano, nylon guitar, round electric bass, brushed drums, light strings and small bells, a nostalgic singable lead melody, satisfied and peaceful with a little bittersweetness, 92 bpm, major key. Starts quietly with electric piano alone, builds gently, and settles on a calm warm final chord. Instrumental only, no vocals.'],
  ['editor', 80,'Calm unobtrusive lo-fi background music for a level editor. Soft electric piano, gentle beat, warm bass, minimal melody, 90 bpm. Instrumental only, no vocals, seamless loop.'],
];

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

const mode = process.argv[2] || 'all';
const only = process.argv.slice(3);
const jobs = [];
if (mode === 'sfx' || mode === 'all') for (const [name, sec, text] of SFX) jobs.push({ kind: 'sfx', name, sec, text });
if (mode === 'bgm' || mode === 'all') for (const [name, sec, text] of BGM) jobs.push({ kind: 'bgm', name, sec, text });

async function run(job) {
  const dir = path.join(root, 'assets/audio', job.kind);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${job.name}.mp3`);
  if (fs.existsSync(file)) return `${job.kind}/${job.name}: あり`;
  try {
    const buf = job.kind === 'sfx'
      ? await post('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', { text: job.text, duration_seconds: job.sec, prompt_influence: 0.5 })
      : await post('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128', { prompt: job.text, music_length_ms: Math.round(job.sec * 1000) });
    fs.writeFileSync(file, buf);
    return `${job.kind}/${job.name}: 作成 ${buf.length} bytes`;
  } catch (e) { return `${job.kind}/${job.name}: 失敗 ${e.message}`; }
}

const todo = jobs.filter((j) => !only.length || only.includes(j.name));
// 同時に2つまで（契約の同時実行数の上限）
let i = 0;
async function worker() { while (i < todo.length) { const j = todo[i]; i += 1; console.log(await run(j)); } }
await Promise.all([worker(), worker()]);
