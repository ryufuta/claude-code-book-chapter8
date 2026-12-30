# TaskCLI

Gitと一体化した、開発者向けのタスク管理CLIツールです(コマンド名: `task`)。
タスクを開始すると専用ブランチに切り替わり、コミットには `Task-Id` が自動で追記されます。

## 必要な環境

- Node.js 24.11.0以上
- Git 2.30以上(Git連携を使わない場合は不要)
- macOS、Linux、Windows(PowerShellまたはGit Bash)

## インストール

npmパッケージはまだ公開していないため、ソースからインストールします。

```bash
git clone https://github.com/ryufuta/claude-code-book-chapter8.git
cd claude-code-book-chapter8
npm install
npm run build
npm link   # task コマンドが使えるようになります
```

Gitリポジトリ外で `task init` した後に `git init` した場合は、Git連携を設定するために `task init` を再実行してください。

`task` という名前の別のコマンド(go-task、Taskwarriorなど)とは併用できません。

## 使い方

タスクを管理したいプロジェクトで実行します。

```bash
task init                               # 初期化
task add "ログイン機能の実装" --description "メールとパスワードでログイン"
task start 1 --slug user-authentication # feature/task-1-user-authentication を作成して切り替え
git commit -m "Add login endpoint"      # 末尾に Task-Id: 1 が追記される
task done 1                             # 完了
task list                               # 一覧
```

| コマンド                                  | 内容                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `task init`                               | `.task/` の作成、Gitフックと除外設定                                 |
| `task add <title> [--description <text>]` | タスクを追加                                                         |
| `task list [--all]`                       | 一覧を表示(`--all` でアーカイブも表示。`*` は現在のブランチのタスク) |
| `task show <id>`                          | 詳細を表示                                                           |
| `task start <id> [--slug <slug>]`         | ブランチを作成または切り替えて `in_progress` にする                  |
| `task done <id>`                          | `completed` にする(マージやプッシュはしません)                       |
| `task archive <id>`                       | `archived` にする                                                    |
| `task delete <id> [--yes]`                | 完全に削除(Gitブランチは残ります)                                    |

各コマンドの説明は `task <command> --help` で確認できます。

### 既存のGitフックがある場合

`task init` は既存のフックや `core.hooksPath`(Huskyなど)を書き換えません。表示されたファイルに次の1行を追加し、`task init` を再実行して確認してください。

```sh
task hook commit-msg "$1" || true
```

## 利用者アンケートへの協力

TaskCLIの改善のため、導入時、1週間後、1ヶ月後、リリースの3ヶ月後のアンケートに協力してくださる方を募集しています。協力いただける方は、[本リポジトリのIssue](https://github.com/ryufuta/claude-code-book-chapter8/issues)でお知らせください。利用状況の自動送信は行いません。

## データについて

- タスクは `.task/tasks.json` に保存し、直前の状態を `.task/tasks.json.bak` に残します。
- `.task/` はGitの管理対象外です。`git clean -fdx` を実行すると、バックアップも含めて削除されます。
- データが破損した場合は、`.task/tasks.json.bak` の内容を確認して `.task/tasks.json` にコピーしてください。
- 外部へのネットワーク通信は行いません。
- 不具合の調査時は、環境変数 `TASKCLI_DEBUG=1` でスタックトレースを表示できます。

---

# claude-code-book-chapter8

本リポジトリは技術評論社より発行されている[「実践Claude Code入門 - 現場で活用するためのAIコーディングの思考法」](https://www.amazon.co.jp/dp/4297153548)のサンプルコードを管理するGitHubリポジトリです。

リポジトリ内のコード・プロンプトに関する詳細な解説は、書籍をご覧ください。

書籍の内容に関するご質問、不備のご指摘については以下のリポジトリのイシューよりお願いいたします。

https://github.com/GenerativeAgents/claude-code-book

## 注意事項

本リポジトリの内容は読者からのフィードバックを受けて、より性能の良いプロンプトに変更されることがあります。差分は随時書籍に反映されますが、お手元の版との差分があることをご承知おきください。

## 使い方

### 1. リポジトリのクローン

```bash
git clone [このリポジトリ] claude-code-book-chapter8
cd claude-code-book-chapter8
```

### 2. Dev Container経由で開く

Visual Studio Codeで「Reopen in Container」を選択すると、自動的に次のように環境構築が行われます。

- Node.js 24環境の構築
- npm installの実行
- TaskCLIのビルドと `task` コマンドの登録(`npm run build`、`npm link`)
- Claude Codeの最新版インストール

※ Dev Containerを利用する際は、事前にDockerのインストールが必要です。
