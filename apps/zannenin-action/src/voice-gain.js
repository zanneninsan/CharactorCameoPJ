// 声の1本ごとの大きさの直し（dB）。録った声のファイルは作り直さずに、鳴らすときの倍率でそろえる。2026-12-27 追加
// 決め方：公開用の声ぜんぶの大きさの中央（-19.6 LUFS）から 4 LU を超えて外れた声を、4 LU の所まで寄せる（叫ぶ声と、ささやく声の差は残す）。
// 測り方・足し方は README「人のキャラの声」。声のファイルを差し替えたら、測り直して、ここも直す。
export const VOICE_GAIN_DB = {
  erise_combo30: -2.4,        // 測った大きさ -13.2 LUFS
  erise_combo5: -1.8,         // -13.8
  erise_combo50: -1.8,        // -13.8
  erise_combo10: -1.6,        // -14.0
  erise_ramen: -1.5,          // -14.1
  erise_pillar: -1.1,         // -14.5
  erise_atk1: -1.0,           // -14.6
  erise_tarako: -1.0,         // -14.6
  erise_hurt1: -0.9,          // -14.7
  erise_ultimate: -0.8,       // -14.8
  talk_live_nike_3_4: -0.8,   // -14.8
  talk_live_vanilla_3_5: -0.7, // -14.9
  erise_heavy: -0.6,          // -15.0
  erise_bosskill: -0.5,       // -15.1
  fio_levelup: -1.9,          // -13.7
  fio_atk3: -1.0,             // -14.6
  fio_bosskill: -0.5,         // -15.1
  fio_icetea: -0.3,           // -15.3
  fio_boss: -0.2,             // -15.4
  fio_ramen: -0.2,            // -15.4
  fio_result: -0.2,           // -15.4
  talk_live_common_3_4: 0.8,  // -24.4
};
// 鳴らすときに掛ける倍率（表に無い声は1）
export const voiceGain = (name) => 10 ** ((VOICE_GAIN_DB[name] || 0) / 20);
