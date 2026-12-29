# 機能設計書 (Functional Design Document)

対象は [プロダクト要求定義書](./product-requirements.md) のコア機能(P0)。P1・P2の機能は着手時に設計する。

## システム構成図

```mermaid
graph TB
    User[ユーザー]
    Hook[Gitのcommit-msgフック]

    subgraph CLIレイヤー
        Commands[コマンド定義]
        Formatter[TaskFormatter]
    end

    subgraph サービスレイヤー
        ProjectService
        TaskService
        CommitHookService
    end

    subgraph データレイヤー
        TaskRepository
        GitClient
    end

    JSON[(.task/tasks.json)]
    Git[(Gitリポジトリ)]

    User --> Commands
    Hook --> Commands
    Commands --> Formatter
    Commands --> ProjectService
    Commands --> TaskService
    Commands --> CommitHookService
    ProjectService --> TaskRepository
    ProjectService --> GitClient
    TaskService --> TaskRepository
    TaskService --> GitClient
    CommitHookService --> TaskRepository
    CommitHookService --> GitClient
    TaskRepository --> JSON
    GitClient --> Git
```

## 技術スタック

| 分類 | 技術 | 選定理由 |
|------|------|----------|
| 言語 | TypeScript | 状態遷移やデータ構造の誤りを型で検出できる |
| CLI | Commander.js | 学習コストが低く、サブコマンドとヘルプ生成を備える |
| データ保存 | JSONファイル | 追加のソフトウェアが不要で、想定件数に対して十分速い |
| Git連携 | `git` コマンドの直接実行 | 必要な操作が少なく、起動時間への影響を抑えられる |

バージョンや選定の詳細は [技術仕様書](./architecture.md) に記載する。

## データモデル定義

### エンティティ: Task

```typescript
type TaskStatus = 'open' | 'in_progress' | 'completed' | 'archived';

interface Task {
  id: number;                 // 1からの連番
  title: string;              // 1〜200文字
  description: string | null; // 任意の説明
  status: TaskStatus;
  branch: string | null;      // 紐付くブランチ名
  createdAt: string;          // ISO 8601(UTC)
  updatedAt: string;          // ISO 8601(UTC)
  completedAt: string | null; // ISO 8601(UTC)
}
```

**制約**:
- `id` は一意で、発行後に変更・再利用しない
- `title` は前後の空白を除去し、Unicodeのコードポイント数で数える。改行を含む制御文字は許可しない
- `description` は改行を許可する
- `branch` は `null` を除き一意とする。1つのタスクに紐付くブランチは1つだけ
- `completedAt` は `completed` への遷移時に設定し、再開時に `null` に戻す。アーカイブ時は変更しない
- `updatedAt` はタスクの内容が変わったときだけ更新する

### エンティティ: TaskStore

```typescript
interface TaskStore {
  schemaVersion: 1; // 保存形式のバージョン
  nextId: number;   // 次に発行するID。既存の最大IDより大きい
  tasks: Task[];
}
```

### ER図

```mermaid
erDiagram
    TASK_STORE ||--o{ TASK : contains
    TASK |o--o| GIT_BRANCH : "名前で紐付く"
    TASK_STORE {
        number schemaVersion
        number nextId
    }
    TASK {
        number id PK
        string title
        string description
        string status
        string branch UK
        string createdAt
        string updatedAt
        string completedAt
    }
    GIT_BRANCH {
        string name PK
    }
```

## コンポーネント設計

### CLIレイヤー

**責務**: 引数の解析、サービスの呼び出し、確認プロンプト、結果とエラーの表示、終了コードの設定

```typescript
class TaskFormatter {
  formatList(tasks: Task[], currentBranch: string | null): string;
  formatDetail(task: Task): string;
}

function confirm(message: string): Promise<boolean>;
function handleError(error: unknown): number; // 表示して終了コードを返す
```

**依存関係**: サービスレイヤー

### ProjectService

**責務**: `.task/` の作成、Gitフックの設定、Gitの除外設定

```typescript
type HookSetupResult = 'installed' | 'already_installed' | 'manual_required' | 'no_git';

interface InitResult {
  rootDir: string;
  created: boolean; // false の場合は初期化済み
  hook: HookSetupResult;
}

class ProjectService {
  initialize(cwd: string): Promise<InitResult>;
}
```

**依存関係**: TaskRepository、GitClient

### TaskService

**責務**: 入力の検証、状態遷移、ブランチとの紐付け

```typescript
interface CreateTaskInput {
  title: string;
  description?: string;
}

interface TaskListResult {
  tasks: Task[];
  currentBranch: string | null;
}

class TaskService {
  create(input: CreateTaskInput): Promise<Task>;
  list(options: { includeArchived: boolean }): Promise<TaskListResult>;
  get(id: number): Promise<Task>;
  start(id: number, options: { slug?: string }): Promise<Task>;
  complete(id: number): Promise<Task>;
  archive(id: number): Promise<Task>;
  delete(id: number): Promise<Task>;
}
```

**依存関係**: TaskRepository、GitClient

### CommitHookService

**責務**: コミットメッセージへの `Task-Id` の追記

```typescript
class CommitHookService {
  appendTaskId(messageFile: string): Promise<void>;
}
```

**依存関係**: TaskRepository、GitClient

### TaskRepository

**責務**: データの検索・検証・読み書き、排他制御、バックアップ

```typescript
class TaskRepository {
  /** 空のデータを作成する。既に存在する場合は検証だけを行い false を返す */
  initialize(): Promise<boolean>;
  read(): Promise<TaskStore>;
  /** ロック中に読み込み、変更関数を適用して保存する */
  update<T>(mutate: (store: TaskStore) => Promise<T> | T): Promise<T>;
}

/** 上位ディレクトリをたどって .task/ のある場所を返す */
function findProjectRoot(cwd: string): Promise<string | null>;
```

**依存関係**: ファイルシステム

### GitClient

**責務**: Gitコマンドの実行と、結果・エラーの変換

```typescript
type HeadState =
  | { type: 'branch'; name: string }
  | { type: 'detached'; commit: string }
  | { type: 'unborn'; name: string }; // コミットがまだない

class GitClient {
  getRootDir(): Promise<string | null>; // Gitリポジトリ外では null
  getHead(): Promise<HeadState>;
  getCurrentBranch(): Promise<string | null>;
  branchExists(name: string): Promise<boolean>;
  createAndSwitch(name: string): Promise<void>;
  switchTo(name: string): Promise<void>;
  /** 元の位置に戻し、作成したブランチを削除する */
  undoCreate(previous: HeadState, created: string): Promise<void>;
  restoreHead(previous: HeadState): Promise<void>;
  getConfig(key: string): Promise<string | null>;
  getGitPath(name: string): Promise<string>;
  stripMessage(message: string): Promise<string>;
  addTrailer(messageFile: string, trailer: string): Promise<void>;
}
```

**依存関係**: `git` コマンド

## ユースケース図

### 初期化(`task init`)

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Project as ProjectService
    participant Repo as TaskRepository
    participant Git as GitClient

    User->>CLI: task init
    CLI->>Project: initialize(cwd)
    Project->>Git: getRootDir()
    Git-->>Project: ルート(リポジトリ外はnull)
    Project->>Repo: initialize()
    Repo-->>Project: 新規作成したか
    opt Gitリポジトリ内
        Project->>Git: getGitPath('info/exclude')
        Project->>Project: 未登録なら .task/ を追記
        Project->>Git: getConfig('core.hooksPath')
        Project->>Project: フックを設定、または手動設定と判定
    end
    Project-->>CLI: InitResult
    CLI-->>User: 結果と次の操作
```

**フックの設定ルール**:

| 状況 | 動作 | 結果 |
|------|------|------|
| `core.hooksPath` が設定されている(Huskyなど) | 変更しない | `manual_required` |
| `commit-msg` がない | フックを作成し、実行権限を付ける | `installed` |
| `commit-msg` に `# managed-by: taskcli` がある | 必要なら最新の内容に更新する | `already_installed` |
| `commit-msg` に `task hook commit-msg` の記述がある | 変更しない | `already_installed` |
| その他の `commit-msg` がある | 変更しない | `manual_required` |

`manual_required` の場合は、既存のフックに次の1行を追加するよう案内する。

```sh
task hook commit-msg "$1" || true
```

TaskCLIが作成するフック:

```sh
#!/bin/sh
# managed-by: taskcli
task hook commit-msg "$1" || echo "TaskCLI: Task-Idを追記できませんでした" >&2
exit 0
```

### タスク追加(`task add`)

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Service as TaskService
    participant Repo as TaskRepository

    User->>CLI: task add "タイトル"
    CLI->>Service: create(input)
    Service->>Service: 入力を検証
    Service->>Repo: update(mutate)
    Repo->>Repo: ロックと読み込み
    Repo->>Service: mutate(store)
    Service-->>Repo: nextIdでタスクを追加
    Repo->>Repo: バックアップと保存、ロック解除
    Repo-->>Service: Task
    Service-->>CLI: Task
    CLI-->>User: タスクを作成しました: #1 タイトル
```

`done`、`archive`、`delete` も同じ流れで更新する。`delete` は、CLIが対象を表示して確認を得てから実行する。

### タスク開始(`task start`)

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Service as TaskService
    participant Repo as TaskRepository
    participant Git as GitClient

    User->>CLI: task start 1
    CLI->>Service: start(1, options)
    Service->>Repo: update(mutate)
    Repo->>Service: mutate(store)
    Service->>Service: 存在と状態遷移を検証
    Service->>Git: getHead()
    alt 紐付け済み
        Service->>Git: branchExists(branch)
        Service->>Git: switchTo(branch)
    else 未紐付け
        Service->>Service: ブランチ名を生成
        Service->>Git: branchExists(name)
        Service->>Git: createAndSwitch(name)
    end
    Service-->>Repo: ステータスと紐付けを更新
    Repo->>Repo: 保存
    alt 保存に成功
        Repo-->>Service: Task
        Service-->>CLI: Task
        CLI-->>User: 開始したタスクとブランチ
    else 保存に失敗
        Repo-->>Service: StorageError
        Service->>Git: 元の位置に戻す
        Service-->>CLI: StorageError
        CLI-->>User: エラー
    end
```

**補足**:
1. Git操作が失敗した場合は保存に進まないため、タスクは変更されない
2. 保存に失敗した場合は、元のブランチに戻し、今回作成したブランチだけを `git branch -d` で削除する。戻せなかった場合は、現在の状態と手動での復旧方法を表示する
3. 対象のブランチに既にいる場合は、切り替えを省略する
4. 紐付け済みのタスクに `--slug` を指定するとエラーにする
5. コミットが1つもないリポジトリでは、最初のコミットの作成を促すエラーにする
6. `git switch` を強制オプションなしで使い、未コミットの変更の扱いはGitの判定に従う

### コミットへの追記(`task hook commit-msg`)

```mermaid
sequenceDiagram
    participant User
    participant Git
    participant CLI
    participant Service as CommitHookService

    User->>Git: git commit
    Git->>CLI: task hook commit-msg <file>
    CLI->>Service: appendTaskId(file)
    Service->>Service: 現在のブランチからタスクを検索
    alt 紐付くタスクがあり、本文が空でない
        Service->>Git: interpret-trailersでTask-Idを追記
    else それ以外
        Service->>Service: 何もしない
    end
    CLI-->>Git: 終了
    Git-->>User: コミット完了
```

**設計上の判断**:
- `prepare-commit-msg` ではなく `commit-msg` を使う。エディタでの編集後に実行され、入力画面に余計な行を出さないため
- コメントなどを除いた本文が空の場合は追記しない。追記すると、Gitが本来中止する空メッセージのコミットが成立してしまうため
- 未初期化、detached HEAD、紐付くタスクなしの場合は、正常終了として何もしない
- 紐付くタスクのステータスは問わない

`task hook` は内部用コマンドのため、通常のヘルプには表示しない。

## 状態遷移図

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

`delete` はどのステータスからも実行できる。

## コマンド設計

| コマンド | オプション | 成功時の出力 |
|----------|------------|--------------|
| `task init` | - | 作成場所、フックの設定結果、次の操作 |
| `task add <title>` | `--description <text>` | `タスクを作成しました: #1 <title>` |
| `task list` | `--all` | タスクの一覧表 |
| `task show <id>` | - | タスクの全項目 |
| `task start <id>` | `--slug <slug>` | `タスクを開始しました: #1 <title>` とブランチ名 |
| `task done <id>` | - | `タスクを完了しました: #1 <title>` |
| `task archive <id>` | - | `タスクをアーカイブしました: #1 <title>` |
| `task delete <id>` | `--yes` | `タスクを削除しました: #1 <title>` |

- 引数の `<id>` は正の整数だけを受け付ける。`#1`、`1.5`、`01` はエラーにする
- 通常の結果は標準出力、エラーと警告は標準エラー出力に表示する

**終了コード**:

| コード | 条件 |
|--------|------|
| 0 | 成功、確認プロンプトで「いいえ」を選択 |
| 1 | 入力の誤り、処理の失敗 |
| 130 | Ctrl+Cによる中断 |

## アルゴリズム設計

### ブランチ名の生成

**目的**: タイトルから、Gitで安全に使えるブランチ名を作る

1. タイトルを小文字にする
2. `a-z` と `0-9` 以外の連続を、ハイフン1つに置き換える
3. 先頭と末尾のハイフンを除去する
4. 50文字に切り詰め、末尾のハイフンを再度除去する
5. 結果が空なら `feature/task-<id>`、それ以外は `feature/task-<id>-<slug>` とする

```typescript
const MAX_SLUG_LENGTH = 50;

function generateBranchName(id: number, source: string): string {
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '');

  return slug ? `feature/task-${id}-${slug}` : `feature/task-${id}`;
}
```

| 入力 | 結果(ID: 1) |
|------|--------------|
| `Initial setup` | `feature/task-1-initial-setup` |
| `ユーザー認証機能の実装` | `feature/task-1` |
| `OAuth2 認証の追加` | `feature/task-1-oauth2` |

`--slug` の値は変換せずに検証する。`^[a-z0-9]+(-[a-z0-9]+)*$` に一致し、50文字以内であること。

### プロジェクトの検索

1. カレントディレクトリに `.task/` があれば、その場所をルートとする
2. なければ、`.git`(ディレクトリまたはファイル)があるか確認する。あれば検索を終了し、未初期化とする
3. なければ親ディレクトリに移り、ファイルシステムのルートまで繰り返す

`.git` を境界とすることで、別のリポジトリのタスクを誤って操作しない。

### 安全な保存

1. `.task/tasks.lock` でロックを取得する。取得できなければ最大3秒間再試行する
2. `tasks.json` を読み込んで検証する。不正ならここで停止する
3. メモリ上で変更を適用する。タスクに変更がなければ書き込まない
4. 読み込んだ内容を `tasks.json.bak` に保存する
5. 同じディレクトリの一時ファイルに書き込み、`fsync` で同期する
6. 一時ファイルを `tasks.json` にリネームして置き換える
7. ロックを解除する。保存後の解除失敗は警告にとどめ、処理は成功とする

`tasks.json.bak` も一時ファイル経由で置き換える。異常終了で残ったロックは、更新が10秒間途絶えた時点で無効とみなす。

## UI設計

### テーブル表示

```text
   ID  Status       Title                   Branch
*  1   in_progress  ユーザー認証機能の実装  feature/task-1-user-authentication
   2   open         データエクスポート機能  -
```

| 項目 | 説明 | フォーマット |
|------|------|-------------|
| 目印 | 現在のブランチに紐付くタスク | `*` または空白 |
| ID | タスクID | 数値 |
| Status | ステータス | 英語の値をそのまま表示 |
| Title | タイトル | 省略せずに表示 |
| Branch | 紐付くブランチ | ない場合は `-` |

- 列幅は、全角文字を2桁として計算した最大幅に合わせる
- 日時は `task show` で、ローカル時刻の `YYYY-MM-DD HH:mm` 形式で表示する
- 表示時に、改行以外の制御文字を取り除く

### カラーコーディング

| ステータス | 色 |
|------------|----|
| `open` | 既定色 |
| `in_progress` | 黄 |
| `completed` | 緑 |
| `archived` | グレー |

エラーは赤、警告は黄で表示する。端末以外への出力時や `NO_COLOR` の設定時は色を付けない。

### 確認プロンプト

```text
タスク #1「ユーザー認証機能の実装」を完全に削除します。よろしいですか? (y/N)
```

`y` または `yes`(大文字も可)だけを同意とみなす。標準入力が端末でない場合は、`--yes` を求めるエラーにする。

## ファイル構造

```
.task/
├── tasks.json      # タスクデータ
├── tasks.json.bak  # 直前の変更前のデータ
└── tasks.lock/     # 更新中のみ存在するロック
```

```json
{
  "schemaVersion": 1,
  "nextId": 2,
  "tasks": [
    {
      "id": 1,
      "title": "ユーザー認証機能の実装",
      "description": null,
      "status": "in_progress",
      "branch": "feature/task-1-user-authentication",
      "createdAt": "2026-01-15T01:00:00.000Z",
      "updatedAt": "2026-01-15T01:30:00.000Z",
      "completedAt": null
    }
  ]
}
```

## パフォーマンス最適化

- **Gitの起動を最小限にする**: `list` は現在のブランチの取得だけ、`add` と `show` はGitを呼び出さない
- **遅延読み込み**: ロック用ライブラリは、更新するコマンドでだけ読み込む
- **一括読み書き**: 1回のコマンドで、ファイルの読み込みと保存をそれぞれ1回に抑える

## セキュリティ考慮事項

- **コマンドインジェクション**: シェルを介さず、引数を配列で渡して `git` を実行する
- **端末エスケープの混入**: タイトルの制御文字を拒否し、保存済みデータの表示時にも除去する
- **不正なデータファイル**: 読み込み時にスキーマを検証し、`branch` は生成規則に合うものだけを許可する
- **ファイル権限**: `.task/` 内のファイルは、所有者のみ読み書きできるようにする(Windowsを除く)

## エラーハンドリング

### エラーの分類

| エラー種別 | 発生条件 | ユーザーへの表示 |
|-----------|----------|-----------------|
| `ValidationError` | タイトル、ID、slugが不正 | タイトルは1〜200文字で入力してください |
| `NotInitializedError` | `.task/` がない | 初期化されていません。`task init` を実行してください |
| `TaskNotFoundError` | IDのタスクがない | タスク #99 が見つかりません。`task list --all` で確認してください |
| `InvalidTransitionError` | 許可されない状態遷移 | タスク #1 は archived のため開始できません |
| `GitError` | リポジトリ外、ブランチの重複・消失、切り替えの拒否 | Gitの出力と、状況に応じた対処方法 |
| `StorageError` | データの破損、読み書きやロックの失敗 | 対象ファイルと、復旧または再実行の方法 |

予期しないエラーは、簡潔なメッセージと終了コード1で終了する。環境変数 `TASKCLI_DEBUG=1` を設定した場合だけ、スタックトレースを表示する。

### 主な対処方法の表示

| 状況 | 案内 |
|------|------|
| 作成予定のブランチが既にある | `--slug` で別の名前を指定する |
| 紐付け済みのブランチがない | `git branch <ブランチ名>` で作り直してから再実行する |
| 未コミットの変更で切り替えられない | コミットまたは `git stash` の後に再実行する |
| `tasks.json` が破損している | `tasks.json.bak` の内容を確認し、`tasks.json` にコピーする |
| 新しい `schemaVersion` のデータ | TaskCLIを更新する |

## 既知の制約

- TaskCLIを使わずにブランチ名を変更すると、紐付けは失われる
- `git worktree` で追加した作業ツリーとは、タスクデータを共有しない
- `task` という名前の別のコマンド(go-task、Taskwarriorなど)とは、同時に使用できない

## テスト戦略

### ユニットテスト
- ブランチ名の生成、入力検証、すべての状態遷移の可否
- 一覧と詳細の整形(全角文字、0件、色なし)
- データの検証、保存失敗時に元のブランチへ戻す処理

### 統合テスト
- 一時ディレクトリでの保存、バックアップ、破損検知、同時更新
- 実際の一時Gitリポジトリでのブランチ作成、切り替え、失敗時の状態
- フックの新規作成と、既存フックやHuskyとの共存

### E2Eテスト
- `init → add → start → git commit → done → list` の一連の流れ
- Gitリポジトリ外での利用と、対話できない環境での削除
- 空のコミットメッセージがフックによって成立しないこと
