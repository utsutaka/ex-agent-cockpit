# cockpit インストール手順

cockpit の `cockpit` フォルダを、`.claude/skills/cockpit/` に置いて入れる手順です。使い方は [README.md](./README.md) を参照してください。

## 1. 前提のソフト

| 名前 | 条件 |
| --- | --- |
| Node.js | 24 以上 |
| Claude Code | skills のフォルダに置いたプラグインを読み込める版 |
| ask-ui | cockpit に対応した版。質問や報告を受信箱へ送る |

## 2. インストール先を決める

| スコープ | 置く場所 | 効く範囲 |
| --- | --- | --- |
| ユーザー | `~/.claude/skills/cockpit/`(Windows では `C:\Users\<名前>\.claude\skills\cockpit\`) | すべてのプロジェクト |
| プロジェクト | `<プロジェクト>/.claude/skills/cockpit/` | そのプロジェクトだけ(最初に、フォルダを信頼する確認に答える) |

## 3. フォルダを置く

1. このリポジトリを取得します(`git clone https://github.com/utsutaka/ex-agent-cockpit.git`。ZIP でダウンロードしてもかまいません)
2. 取得した中の `.claude/skills/cockpit/` フォルダを、インストール先の `skills` フォルダにコピーします(`skills` フォルダがなければ、先に作ります)
3. `.claude/skills/cockpit/.claude-plugin/plugin.json` の形になっていることを確認します
4. Claude Code を再起動します

フックと MCP サーバーの設定は、フォルダに含まれています。`settings.json` を書く必要はありません。

## 4. 動作を確認する

1. ターミナルで `claude plugin list` を実行し、`cockpit@skills-dir` が `loaded` と出ることを確認します
2. Claude に「cockpit を開いて」と頼み、ブラウザに受信箱が出ることを確認します。初回は、cockpit のツールを使う許可を尋ねられます

## 5. 更新と削除

### 更新

1. 受信箱の画面の右上から、サーバーを停止します
2. `.claude/skills/cockpit/` を削除してから、「3. フォルダを置く」をやり直します

保存の形が変わる場合は、起動時に自動で移し替えます。移し替える前に、保存ファイルを複製します

### 削除

1. 受信箱の画面の右上から、サーバーを停止します
2. `.claude/skills/cockpit/` を削除して、Claude Code を再起動します

記録は残ります。消す場合は、保存先のフォルダ([README.md](./README.md) の FAQ)を削除します

## 6. うまくいかない場合

| 症状 | 確認すること |
| --- | --- |
| `claude plugin list` に出ない | フォルダの場所(二重になっていないか)。Claude Code の再起動。組織の設定で、skills のフォルダのプラグインが禁止されていないか |
| 受信箱に届かず、小さな窓やチャットに出る | ask-ui が cockpit に対応した版か。cockpit のツールを使う許可を断っていないか |
| サーバーが起動しない | `node --version` が 24 以上か。[README.md](./README.md) の FAQ |
