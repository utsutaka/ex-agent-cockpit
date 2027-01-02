# cockpit

Claude Code の AskUI が出す質問、議論、報告、説明を、ブラウザの受信箱で受けて答えるための道具

![受信箱の画面](images/inbox.png)

## まとめて導入する

このプラグインは、関連するプラグインをまとめた [ex-plugins](https://github.com/utsutaka/ex-plugins) からも導入できます。このリポジトリから導入する方法も、これまでどおり使えます。どちらか一方を使ってください。

## できること

- 複数のプロジェクトの項目を、1 つの画面で見る
- 質問と議論に答えて、Claude の作業を再開させる
- 項目を、プロジェクトのフォルダの中に HTML で保存する
- 要らない項目をゴミ箱に入れ、戻す、または完全に消す

Claude Code で次の 2 つを実行すると入る。フォルダをコピーして使う方法もある。詳しくは [INSTALL.md](INSTALL.md)

```text
/plugin marketplace add utsutaka/ex-agent-cockpit
/plugin install cockpit@ex-agent-cockpit
```

## 使い方

- 画面を開くには、Claude に「cockpit を開いて」と頼む
- サーバーは必要なときに自動で起動する。停止は、画面の右上の「稼働中」から行う
- 上下キーで項目を移り、Space か Enter で選ぶ

## 対応する環境

Windows で作っている。macOS と Linux は未検証。画面の確認は Chrome だけで行っている(Safari と Firefox では回答を送れないおそれがある)

## FAQ

### データベースの初期化

「データベースに書き込めないため、保存に失敗しました」と出て、再起動しても直らない場合の手順

1. 画面の右上から、サーバーを停止する(起動できない場合は不要)
2. 保存先の `cockpit.db` を、削除するか別の場所へ移す。保存先は、Windows では `%LOCALAPPDATA%\cockpit`、macOS と Linux ではホームフォルダの `.cockpit`
3. Claude に「cockpit を開いて」と頼み、起動し直す

削除すると、過去の項目と回答は消える

### 画面に「この画面は使えません」と出る

画面の URL は 1 回だけ使える。Claude に「cockpit を開いて」と頼み、開き直す

## ライセンス

MIT([LICENSE](LICENSE))。アイコンは Google の Material Symbols(Apache License 2.0)
