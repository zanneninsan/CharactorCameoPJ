# 引き継ぎの一覧（残念院さんアクション）

実作業を別のセッション（担当）へ振って進めている。担当の会話は、終わったら片づける。片づける前に、会話の中にしか無い知識を、ここの4つの一覧と README・手引きへ移す。流れは [README の「作業の進め方」](../../README.md#作業の進め方実作業は-opus-56高の別セッションへ) の「引き継ぎとアーカイブ」。

| 一覧 | 入れる物 | 番号 | 項目の欄 |
| --- | --- | --- | --- |
| [課題](issues.md) | 範囲外で見つけた不具合、やり残し | `課題-001` | 中身・次の一手 |
| [未確認](unverified.md) | 動くはずだが、まだ見ていない事 | `未確認-001` | 中身・確かめ方 |
| [仮の決定](provisional.md) | 担当が自分で置いた数字・名前・文・並び | `仮-001` | 中身・次の一手 |
| [返事待ち](waiting.md) | 作者の返事、ユーザーの判断 | `待ち-001` | 中身・待つ相手・次の一手 |

どの項目にも、状態（開・閉）、日付、出どころ（担当の名前と PR 番号まで）が付く。

```
### 課題-001 題（1行で中身が分かるように）
- 状態: 開
- 日付: 2026-01-31
- 出どころ: za-example / PR 157
- 中身: 何が、どの条件で、どうなるか
- 次の一手: 次の人が最初にやる事
```

## 決まり

- **ここは公開のリポジトリ。** セッションの ID、会話の記録の場所、個人のフォルダの場所、メールアドレス、鍵、声の ID を書かない。作者とのやりとりは、文面を写さず「何を待っているか」だけを書く
- 番号は使い直さない。片づいた物は消さずに「閉じた物」へ移し、結果と、直した PR や書いた場所を残す
- 書くのは一度に1人（メインか、メインに頼まれた1人）。担当は自分の引き継ぎ票に書き、ここには書かない（番号が重なるため）
- 仮の決定のうち、README の節に「仮」と書いてあって見直しの予定も無い物は、二重に載せない

## 道具

置き場所はこの PC のユーザーのスキル（`session-handoff`）で、このリポジトリには入っていない。`handoff.mjs` は、そのフォルダの `scripts/handoff.mjs`。手で書いてもよいが、終わりに `lists lint` を通す。

```
node handoff.mjs lists show  --project zannenin-action
node handoff.mjs lists add   --project zannenin-action --list 課題 --title … --body … --next … --from "za-example / PR 157"
node handoff.mjs lists close --project zannenin-action 課題-001 --reason "直した。PR 160"
node handoff.mjs lists dupes --project zannenin-action
node handoff.mjs lists lint  --project zannenin-action
```

- 未確認は `--next` の代わりに `--how`（確かめ方）、返事待ちは `--who`（待つ相手）も要る
- まとめて足すときは `--file 項目.json`（`[{"list":"課題","title":"…","body":"…","next":"…","from":"…"}]`）。1件でも足りない所があれば、1件も書かない
- この案件の設定（退避先、台帳の場所、足した検査）は、[handoff.config.json](../../handoff.config.json)
