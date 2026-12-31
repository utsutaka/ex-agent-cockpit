# cockpit インストール手順

cockpit を Claude Code に入れる手順です。プラグインとして入れる方法(推奨)と、リポジトリを取得してフォルダをコピーする方法があります。どちらか一方を使ってください。使い方は [README.md](./README.md) を参照してください。

## 1. 前提のソフト

| 名前 | 条件 |
| --- | --- |
| Node.js | 24 以上 |
| Claude Code | プラグインを読み込める版 |
| ask-ui | cockpit に対応した版。質問や報告を受信箱へ送る |

## 2. インストール先を決める

| スコープ | 効く範囲 |
| --- | --- |
| ユーザー | すべてのプロジェクト(自分の端末だけ) |
| プロジェクト | そのプロジェクトだけ |

## 3. cockpit を入れる

### 3.1 プラグインとして入れる(推奨)

Claude Code で、次の 2 つを実行します。

```text
/plugin marketplace add utsutaka/ex-agent-cockpit
/plugin install cockpit@ex-agent-cockpit
```

画面でスコープを選び、表示に従って `/reload-plugins` を実行するか、Claude Code を再起動します。

### 3.2 リポジトリを取得してコピーする

1. このリポジトリを取得します(`git clone https://github.com/utsutaka/ex-agent-cockpit.git`。ZIP でダウンロードしてもかまいません)
2. 取得した中の `plugins/cockpit/` フォルダを、次のどちらかの `skills` フォルダに、フォルダごとコピーします(`skills` フォルダがなければ、先に作ります)
    - ユーザースコープ: `~/.claude/skills/`(Windows では `C:\Users\<名前>\.claude\skills\`)
    - プロジェクトスコープ: `<プロジェクト>/.claude/skills/`(最初に、フォルダを信頼する確認に答える)
3. `.claude/skills/cockpit/.claude-plugin/plugin.json` の形になっていることを確認します
4. Claude Code を再起動します

### 3.3 コピーからプラグインに切り替える

両方があると、プラグインとして入れたものだけが読み込まれます。受信箱の画面の右上からサーバーを停止し、`.claude/skills/cockpit/` を削除してから、「3.1 プラグインとして入れる(推奨)」を実施してください。記録は残ります。

## 4. フックと MCP サーバー

どちらの方法でも、フックと MCP サーバーの設定は含まれています。`settings.json` を書く必要はありません。

## 5. 動作を確認する

1. ターミナルで `claude plugin list` を実行し、`cockpit@ex-agent-cockpit`(コピーで入れた場合は `cockpit@skills-dir`)が出ることを確認します
2. Claude に「cockpit を開いて」と頼み、ブラウザに受信箱が出ることを確認します。初回は、cockpit のツールを使う許可を尋ねられます

## 6. 更新と削除

どちらの場合も、先に、受信箱の画面の右上からサーバーを停止します。保存の形が変わる場合は、起動時に自動で移し替えます。移し替える前に、保存ファイルを複製します

### 更新

コピーで入れた場合は、新しい版を取得し、`.claude/skills/cockpit/` を削除してから、コピーし直します。

プラグインとして入れた場合は、次を実行します。

```text
claude plugin marketplace update ex-agent-cockpit
claude plugin update cockpit@ex-agent-cockpit
```

### 削除

コピーで入れた場合は、`.claude/skills/cockpit/` を削除して、Claude Code を再起動します。

プラグインとして入れた場合は、次を実行します。

```text
/plugin uninstall cockpit@ex-agent-cockpit
```

記録は残ります。記録も消す場合は、サーバーを停止してから、保存先のフォルダを削除します。保存先は、Windows は `%LOCALAPPDATA%\cockpit`、macOS と Linux は `~/.cockpit` です(環境変数 `COCKPIT_HOME` を指定した場合は、そのフォルダ)。フォルダがなければ、次にサーバーが起動するときに、空の状態で自動で作られます

## 7. うまくいかない場合

| 症状 | 確認すること |
| --- | --- |
| `claude plugin list` に出ない | プラグインの場合は `/plugin` の Errors のタブ。コピーの場合はフォルダの場所(二重になっていないか) |
| 受信箱に届かず、小さな窓やチャットに出る | ask-ui が cockpit に対応した版か。cockpit のツールを使う許可を断っていないか |
| サーバーが起動しない | `node --version` が 24 以上か。[README.md](./README.md) の FAQ |
