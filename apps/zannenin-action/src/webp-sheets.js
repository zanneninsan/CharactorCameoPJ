// WebP で読む動きの絵の一覧。tools/make-webp.py が書く（手で直さない）。ここに無い絵は PNG で読む。
// 絵の接頭辞（characters.js の key・色ちがいの key）→ 絵の名前 → [作り方（品質の数字・'sharp95'＝色のにじみを抑えた品質95・'lossless'）, もとの PNG の要約]
export const WEBP_SHEETS = {
  "": {
    "p-attack": ["sharp95", "20655a8a47"],
    "p-attack2": ["sharp95", "11da994697"],
    "p-attack3": ["sharp95", "d276ba3920"],
    "p-idle": ["sharp95", "6c882a3573"],
    "p-kick": ["sharp95", "7e0f70ca3e"],
    "p-move": ["sharp95", "234358fc73"],
    "p-palm": ["sharp95", "7dec39b71f"],
    "p-palm2": ["sharp95", "a897b4a842"],
    "p-run": ["sharp95", "e7a95084d8"],
    "p-shot": ["sharp95", "1c33c403e9"],
    "p-special": ["sharp95", "334061ce21"],
    "p-trans": ["sharp95", "80fe12a2a6"]
  },
  "erise-2p/": {
    "p-attack": ["sharp95", "c140e4812d"],
    "p-attack2": ["sharp95", "b9a8ec4d87"],
    "p-attack3": ["sharp95", "675fdb4f0e"],
    "p-idle": ["sharp95", "931db2f785"],
    "p-move": ["sharp95", "9c3f175183"],
    "p-note": ["sharp95", "f88e90610c"],
    "p-run": ["sharp95", "b8a91ea6b6"],
    "p-special": ["sharp95", "cb70df6a76"],
    "p-trans": ["sharp95", "806a5e35a4"]
  },
  "erise/": {
    "p-attack": ["sharp95", "0a38471fd1"],
    "p-attack2": ["sharp95", "a30c3f3197"],
    "p-attack3": ["sharp95", "736918a0ab"],
    "p-idle": ["sharp95", "3da0a97224"],
    "p-move": ["sharp95", "fad7d79835"],
    "p-note": ["sharp95", "7dcdf698de"],
    "p-run": ["sharp95", "529561072f"],
    "p-special": ["sharp95", "ff52c79532"],
    "p-trans": ["sharp95", "13f17325f3"]
  },
  "hanabi-2p/": {
    "p-attack": ["sharp95", "b5905422ba"],
    "p-attack2": ["sharp95", "29582cde0d"],
    "p-attack3": ["sharp95", "b01ebd5bc6"],
    "p-card": ["sharp95", "98c5f86c45"],
    "p-idle": ["sharp95", "9c9cc3701e"],
    "p-move": ["sharp95", "755b971828"],
    "p-run": ["sharp95", "cfb3d87907"],
    "p-special": ["sharp95", "91bee9e3ca"],
    "p-trans": ["sharp95", "12c87c3813"]
  },
  "hanabi/": {
    "p-attack": ["sharp95", "e9929e21f3"],
    "p-attack2": ["sharp95", "7547f96100"],
    "p-attack3": ["sharp95", "41c5c76d05"],
    "p-card": ["sharp95", "99541e17a1"],
    "p-idle": ["sharp95", "3f9125079d"],
    "p-move": ["sharp95", "1e7e5a8c92"],
    "p-run": ["sharp95", "3a102608de"],
    "p-special": ["sharp95", "9818e300a5"],
    "p-trans": ["sharp95", "8cfdb231cf"]
  },
  "mahou/": {
    "p-attack": [95, "f737bd1e6d"],
    "p-attack2": [95, "4c9ebad664"],
    "p-attack3": [95, "098b558715"],
    "p-glide": [95, "4f596e68ed"],
    "p-idle": [95, "2f773f7ae4"],
    "p-move": [95, "bf31e5d96e"],
    "p-run": [95, "def3bcbcf8"],
    "p-special": [95, "922038dd06"],
    "p-trans": [95, "0297e03b77"],
    "p-wand": [95, "0fa365a7f0"],
    "p-wand2": [95, "92a1b9eb92"],
    "p-wand3": [95, "7ee7eed585"]
  },
  "nike/": {
    "p-attack": ["sharp95", "29e131490f"],
    "p-attack2": ["sharp95", "d135042388"],
    "p-attack3": ["sharp95", "d95b57cb56"],
    "p-idle": ["sharp95", "5d01915bce"],
    "p-move": ["sharp95", "85d9a38273"],
    "p-run": ["sharp95", "15b3fb12a9"],
    "p-special": ["sharp95", "563cd633a3"],
    "p-throw": ["sharp95", "df8f08a570"],
    "p-trans": ["sharp95", "aa0cba07e9"]
  },
  "niku/": {
    "p-attack": [95, "3cd0d968af"],
    "p-attack2": [95, "2ba80c7aad"],
    "p-attack3": [95, "4f336e69cf"],
    "p-idle": [95, "8816900573"],
    "p-launch": [95, "c7164be638"],
    "p-move": [95, "181580d2eb"],
    "p-run": [95, "e6639c7e4f"],
    "p-special": [95, "7177438828"],
    "p-trans": [95, "1a3699ab0e"]
  },
  "non/": {
    "p-attack": ["sharp95", "851d93afc8"],
    "p-attack2": ["sharp95", "942beb9908"],
    "p-attack3": ["sharp95", "9afb3c9baa"],
    "p-idle": ["sharp95", "530a258491"],
    "p-move": ["sharp95", "5578a614fb"],
    "p-run": ["sharp95", "2414929a4e"],
    "p-special": ["sharp95", "aee8e3976a"],
    "p-trans": ["sharp95", "94ec9cb638"]
  },
  "vanilla/": {
    "p-attack": ["sharp95", "b96a27e95b"],
    "p-attack2": ["sharp95", "c11047d425"],
    "p-attack3": ["sharp95", "a7017b8b8f"],
    "p-idle": ["sharp95", "b1bf3c6c3e"],
    "p-move": ["sharp95", "891cb14c89"],
    "p-run": ["sharp95", "588692f519"],
    "p-special": ["sharp95", "2c52f0cc0a"],
    "p-trans": ["sharp95", "f851701d9f"]
  }
};
