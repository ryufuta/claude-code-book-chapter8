# プロジェクト用語集 (Glossary)

## 概要

TaskCLIのドキュメントとコードで使用する用語を定義する。

**更新日**: 2026-12-29

## ドメイン用語

### タスク

**定義**: 開発者が完了させる作業の単位

**説明**: ID、タイトル、ステータスなどを持ち、最大1つのブランチと紐付く。GitHub Issueや、`.steering/` の `tasklist.md` に書く作業項目とは区別する。

**関連用語**: [タスクID](#タスクid)、[タスクステータス](#タスクステータス)、[紐付け](#紐付け)

**使用例**: 「タスクを追加する」「タスクを開始する」

**英語表記**: Task

### タスクID

**定義**: プロジェクト内でタスクを識別する、1からの連番

**説明**: 削除後も再利用しない。画面では `#1` と表示し、コマンドの引数では `1` と入力する。GitHubのIssue番号とは無関係。

**英語表記**: Task ID

### 紐付け

**定義**: タスクとGitブランチを1対1で関連付けること

**説明**: `task start` の初回実行時に作られ、ブランチ名として保存される。タスクを完了しても解除されない。

**関連用語**: [タスクブランチ](#タスクブランチ)

**英語表記**: Link

### タスクブランチ

**定義**: `task start` が作成する、タスク専用のGitブランチ

**説明**: 名前は `feature/task-<id>-<slug>`、またはslugがない場合に `feature/task-<id>` となる。

**使用例**: `feature/task-1-user-authentication`

**英語表記**: Task Branch

### slug

**定義**: ブランチ名のうち、作業内容を表す部分

**説明**: 小文字の英数字とハイフンで構成し、最大50文字。タイトルから生成するか、`--slug` で指定する。

**使用例**: `user-authentication`

**英語表記**: Slug

### Task-Id

**定義**: コミットメッセージの末尾に追記する、タスクIDの記録

**説明**: Gitトレーラーの形式で `Task-Id: 1` と書く。`#1` はGitHubでIssueへのリンクになるため使わない。

**関連用語**: [Gitトレーラー](#gitトレーラー)、[commit-msgフック](#commit-msgフック)

**英語表記**: Task-Id Trailer

### プロジェクト

**定義**: 1つの `.task/` でタスクを管理する範囲

**説明**: 通常は1つのGitリポジトリに対応する。Gitリポジトリ外では、`.task/` があるディレクトリとその配下を指す。

**英語表記**: Project

### 初期化

**定義**: `task init` で `.task/` を作成し、Git連携を設定すること

**英語表記**: Initialization

### アーカイブと削除

**定義**: アーカイブは、タスクを残したまま通常の一覧から隠すこと。削除は、タスクのデータを完全に取り除くこと

**説明**: どちらもGitブランチには影響しない。MVPでは、アーカイブしたタスクを元に戻せない。

**英語表記**: Archive / Delete

### ステアリングファイル

**定義**: 開発作業ごとに `.steering/` に作成する計画文書

**説明**: `requirements.md`、`design.md`、`tasklist.md` で構成する。本プロジェクトの開発手法に関する用語で、TaskCLIの機能ではない。

**英語表記**: Steering File

### 永続ドキュメント

**定義**: `docs/` に置く、プロダクト全体の要求と設計を定めた文書

**英語表記**: Persistent Document

## ステータス・状態

### タスクステータス

**英語表記**: Task Status

| ステータス | 意味 | この状態になる操作 | 次の状態 |
|----------|------|---------|---------|
| `open` | 新規。まだ開始していない | `task add` | `in_progress`、`completed`、`archived` |
| `in_progress` | 作業中 | `task start` | `in_progress`(再度の `start`)、`completed`、`archived` |
| `completed` | 完了 | `task done` | `in_progress`、`archived` |
| `archived` | アーカイブ済み | `task archive` | なし |

```mermaid
stateDiagram-v2
    [*] --> open: add
    open --> in_progress: start
    open --> completed: done
    open --> archived: archive
    in_progress --> in_progress: start
    in_progress --> completed: done
    in_progress --> archived: archive
    completed --> in_progress: start
    completed --> archived: archive
    archived --> [*]
```

コマンド名は `done` だが、ステータス名は `completed` を使う。`task delete` は、どのステータスのタスクにも実行できる。

### 優先度(P0・P1・P2)

**定義**: PRDにおける機能の優先順位

| 優先度 | 意味 |
|--------|------|
| P0 | 必須。MVPに含める |
| P1 | 重要。MVPの後に追加する |
| P2 | できれば追加する |

Post-MVPで検討している、タスク自体の優先度(`--priority`)とは区別する。

## データモデル用語

### Task

**定義**: 1つのタスクを表すデータ

**主要フィールド**:
- `id`: タスクID
- `title`: タイトル(1〜200文字)
- `description`: 任意の説明
- `status`: タスクステータス
- `branch`: 紐付くブランチ名
- `createdAt`、`updatedAt`、`completedAt`: 作成・更新・完了日時

**制約**: `id` と、`null` 以外の `branch` は一意

### TaskStore

**定義**: `tasks.json` 全体を表すデータ

**主要フィールド**:
- `schemaVersion`: 保存形式のバージョン
- `nextId`: 次に発行するタスクID
- `tasks`: タスクの配列

## アーキテクチャ用語

### レイヤードアーキテクチャ

**定義**: 役割ごとに層を分け、依存を一方向に保つ構成

**本プロジェクトでの適用**: CLIレイヤー → サービスレイヤー → データレイヤーの順に依存する

**関連コンポーネント**:

| レイヤー | コンポーネント |
|----------|----------------|
| CLI | 各コマンド、`TaskFormatter` |
| サービス | `ProjectService`、`TaskService`、`CommitHookService` |
| データ | `TaskRepository`、`GitClient`、`GitSetupRepository` |

### ServiceFactory

**定義**: CLIレイヤーが、必要な時点でサービスを取得するためのインターフェース

**本プロジェクトでの適用**: `src/index.ts` で実装し、データレイヤーの組み立てをCLIレイヤーから隠す

### 不可分な更新

**定義**: 途中で中断されても、変更前または変更後の完全な状態だけが残る更新

**本プロジェクトでの適用**: `TaskRepository` が一時ファイルに書き込み、リネームで置き換える

**英語表記**: Atomic Update

### 排他制御

**定義**: 複数の処理が同時にデータを変更しないようにする仕組み

**本プロジェクトでの適用**: 更新時に `.task/tasks.lock` でロックを取得する

**英語表記**: Locking

## 技術用語

### Gitフック

**定義**: Gitの特定の操作に合わせて自動実行されるスクリプト

**公式サイト**: https://git-scm.com/docs/githooks

**本プロジェクトでの用途**: 製品としては `Task-Id` の追記、開発環境としてはコミット前の検査に使う

### commit-msgフック

**定義**: コミットメッセージの入力後、コミットの確定前に実行されるGitフック

**本プロジェクトでの用途**: `task hook commit-msg` を呼び出し、`Task-Id` を追記する

### Gitトレーラー

**定義**: コミットメッセージの末尾に `キー: 値` の形式で書く付加情報

**公式サイト**: https://git-scm.com/docs/git-interpret-trailers

**本プロジェクトでの用途**: `Task-Id` の追記

### scissors行

**定義**: `git commit -v` などで、コミットメッセージと参考情報の境目を示す行。Gitはこの行以降をメッセージに含めない

**本プロジェクトでの扱い**: メッセージが空かどうかを判定するときに、この行以降を取り除く

### detached HEAD

**定義**: ブランチではなく、特定のコミットを直接チェックアウトしている状態

**本プロジェクトでの扱い**: 紐付くタスクはないものとし、`Task-Id` を追記しない

### Commander.js

**定義**: Node.js向けのCLIフレームワーク

**公式サイト**: https://github.com/tj/commander.js

**本プロジェクトでの用途**: サブコマンドとオプションの解析、ヘルプの生成

**バージョン**: ^15.1.0

### Vitest

**定義**: TypeScriptとESMに対応したテストフレームワーク

**公式サイト**: https://vitest.dev/

**本プロジェクトでの用途**: すべての自動テストとカバレッジの測定

**バージョン**: ^2.0.0

### Husky

**定義**: Gitフックをリポジトリで管理するためのツール

**公式サイト**: https://typicode.github.io/husky/

**本プロジェクトでの用途**: 本リポジトリのコミット前の検査。利用者の環境でTaskCLIのフックと共存する対象でもある

**バージョン**: ^9.0.0

## 略語・頭字語

| 略語 | 正式名称 | 意味 |
|------|----------|------|
| CLI | Command Line Interface | 文字のコマンドで操作するインターフェース |
| E2E | End to End | 利用者の操作全体を通したテスト |
| ESM | ECMAScript Modules | JavaScriptの標準モジュール方式 |
| KPI | Key Performance Indicator | 目標の達成度を測る指標 |
| MVP | Minimum Viable Product | 価値を検証できる最小限の製品 |
| NPS | Net Promoter Score | 他者に薦めたい度合いを測る指標 |
| PR | Pull Request | 変更の確認と統合を依頼する仕組み |
| PRD | Product Requirements Document | プロダクト要求定義書 |

## エラー・例外

利用者に説明できるエラーは、基底クラス `TaskCliError` を継承する。終了コードはいずれも1とする。

| クラス名 | 発生条件 | 対処方法 |
|----------|----------|----------|
| `ValidationError` | タイトル、ID、slugなどの入力が不正 | 表示された条件に合わせて入力し直す |
| `NotInitializedError` | `.task/` が見つからない | `task init` を実行する |
| `TaskNotFoundError` | 指定したIDのタスクがない | `task list --all` でIDを確認する |
| `InvalidTransitionError` | 許可されない状態遷移 | 現在のステータスを確認する |
| `GitError` | Git操作に失敗 | 表示された案内に従い、Gitの状態を解消する |
| `StorageError` | データの破損、読み書きやロックの失敗 | バックアップを確認する、または再実行する |

## 計算・アルゴリズム

### ブランチ名の生成

**定義**: タスクIDとタイトル、または `--slug` の値から、タスクブランチの名前を決める処理

**実装箇所**: `src/services/generateBranchName.ts`(予定)

**例**:
```
入力: ID 1、タイトル "Initial setup"
出力: feature/task-1-initial-setup

入力: ID 2、タイトル "データエクスポート機能"
出力: feature/task-2
```
