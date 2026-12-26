// WebP で読む動きの絵の一覧。tools/make-webp.py が書く（手で直さない）。ここに無い絵は PNG で読む。
// 絵の接頭辞（characters.js の key・色ちがいの key）→ 絵の名前 → [作り方（品質の数字か 'lossless'）, もとの PNG の要約]
export const WEBP_SHEETS = {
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
  }
};
