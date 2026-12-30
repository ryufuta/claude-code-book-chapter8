# リポジトリ構造定義書 (Repository Structure Document)

MVP実装時に目指す構造を定義する。`src/` と `tests/` の各ファイルは、実装時に作成する。

## プロジェクト構造

```
claude-code-book-chapter8/
├── src/
│   ├── index.ts               # エントリーポイント
│   ├── cli/                   # CLIレイヤー
│   │   └── commands/          # サブコマンドの定義
│   ├── services/              # サービスレイヤー
│   ├── validators/            # 入力検証
│   ├── repositories/          # データレイヤー: タスクデータ
│   ├── git/                   # データレイヤー: Git操作とフックの設定
│   ├── errors/                # エラークラス
│   └── types/                 # 型定義
├── tests/
│   ├── unit/                  # ユニットテスト
│   ├── integration/           # 統合テスト
│   ├── e2e/                   # E2Eテスト
│   └── fixtures/              # テスト用の補助コード
├── docs/                      # 永続ドキュメント
│   └── ideas/                 # アイデアメモ
├── .steering/                 # 作業単位のドキュメント
├── .claude/                   # Claude Codeの設定
├── .devcontainer/             # 開発コンテナの設定
├── .husky/                    # 本リポジトリ用のGitフック
├── eslint.config.js
├── vitest.config.ts
├── tsconfig.json              # 型検査用
├── tsconfig.build.json        # ビルド用(実装時に追加)
└── package.json
```

## ディレクトリ詳細

### src/ (ソースコードディレクトリ)

#### src/index.ts

**役割**: 各レイヤーのオブジェクトを組み立て、CLIを起動する。業務ルールは書かない。

全レイヤーへの依存が許される唯一のファイル。プロジェクトのルートを求め、`ServiceFactory` を実装する。先頭に `#!/usr/bin/env node` を記述する。

#### cli/

**役割**: 引数の解析、確認プロンプト、結果とエラーの表示

**配置ファイル**:
```
cli/
├── createProgram.ts       # Commander.jsの組み立て
├── ServiceFactory.ts      # サービスを取得するインターフェース
├── CliContext.ts          # コマンドに渡す入出力とサービス
├── style.ts               # 色付けと制御文字の除去
├── TaskFormatter.ts       # 一覧と詳細の整形
├── confirm.ts             # 確認プロンプト
├── handleError.ts         # エラー表示と終了コード
└── commands/
    ├── initCommand.ts
    ├── addCommand.ts
    ├── listCommand.ts
    ├── showCommand.ts
    ├── startCommand.ts
    ├── doneCommand.ts
    ├── archiveCommand.ts
    ├── deleteCommand.ts
    └── hookCommand.ts     # Gitフック用の内部コマンド
```

**命名規則**: コマンドは `[サブコマンド名]Command.ts`

**依存関係**:
- 依存可能: `services/`、`validators/`、`errors/`、`types/`
- 依存禁止: `repositories/`、`git/`

#### services/

**役割**: 状態遷移や、データとGitにまたがる処理

**配置ファイル**:
```
services/
├── ProjectService.ts
├── TaskService.ts
├── CommitHookService.ts
└── generateBranchName.ts
```

**命名規則**: クラスは `[対象]Service.ts`

**依存関係**:
- 依存可能: `repositories/`、`git/`、`validators/`、`errors/`、`types/`
- 依存禁止: `cli/`

#### validators/

**役割**: タイトル、ID、slug、ブランチ名の検証。副作用のない関数だけを置く。どのレイヤーからも利用できる

**配置ファイル**:
```
validators/
├── validateTitle.ts
├── validateSlug.ts
├── isTaskBranchName.ts    # 保存データのブランチ名を検証
└── parseTaskId.ts
```

**依存関係**:
- 依存可能: `errors/`、`types/`
- 依存禁止: `cli/`、`services/`、`repositories/`、`git/`

#### repositories/

**役割**: `.task/` の検索、`tasks.json` の検証と読み書き、ロック、バックアップ

**配置ファイル**:
```
repositories/
├── TaskRepository.ts
├── findProjectRoot.ts
└── parseTaskStore.ts      # 保存データの検証と形式の変換
```

**依存関係**:
- 依存可能: `validators/`、`errors/`、`types/`
- 依存禁止: `cli/`、`services/`、`git/`

#### git/

**役割**: `git` コマンドの実行と、Gitフック・除外設定のファイルの読み書き

**配置ファイル**:
```
git/
├── GitClient.ts
└── GitSetupRepository.ts  # フックと除外設定
```

`git` の子プロセスを起動してよいのは、このディレクトリだけとする。

**依存関係**:
- 依存可能: `validators/`、`errors/`、`types/`
- 依存禁止: `cli/`、`services/`、`repositories/`

#### errors/

**役割**: 利用者に説明できるエラーの定義

**配置ファイル**: `TaskCliError.ts`(基底クラス)、`ValidationError.ts` など、1クラス1ファイル

**依存関係**:
- 依存可能: `types/`
- 依存禁止: その他すべて

#### types/

**役割**: 複数のレイヤーで使う型の定義

**配置ファイル**:
- `Task.ts`: `Task`、`TaskStatus`、`TaskStore`
- `HookSetupResult.ts`: フックの設定結果

**依存関係**: 他のディレクトリに依存しない

### tests/ (テストディレクトリ)

#### unit/

**役割**: `src/` と同じ構造で、クラスや関数を単体で検証する

```
tests/unit/
├── cli/
│   ├── TaskFormatter.test.ts
│   ├── confirm.test.ts
│   ├── handleError.test.ts
│   └── commands/
│       └── addCommand.test.ts # 他のコマンドも同様に作成
├── services/
│   ├── ProjectService.test.ts
│   ├── TaskService.test.ts
│   ├── CommitHookService.test.ts
│   └── generateBranchName.test.ts
└── validators/
    └── validateTitle.test.ts
```

#### integration/

**役割**: 実際の一時ファイルとGitを使った連携を検証する

```
tests/integration/
├── task-repository.test.ts
├── git-client.test.ts
├── git-setup.test.ts
├── project-init.test.ts
└── commit-hook.test.ts
```

#### e2e/

**役割**: ビルド済みのCLIを実行し、利用者の操作を検証する

```
tests/e2e/
├── task-workflow.test.ts
└── non-git-directory.test.ts
```

#### fixtures/

**役割**: 一時Gitリポジトリの作成など、複数のテストで使う補助コードを置く

### docs/ (ドキュメントディレクトリ)

- `product-requirements.md`: プロダクト要求定義書
- `functional-design.md`: 機能設計書
- `architecture.md`: 技術仕様書
- `repository-structure.md`: リポジトリ構造定義書(本ドキュメント)
- `development-guidelines.md`: 開発ガイドライン
- `glossary.md`: 用語集
- `ideas/`: 壁打ちの成果物や調査メモ

## ファイル配置規則

### ソースファイル

| ファイル種別 | 配置先 | 命名規則 | 例 |
|------------|--------|---------|-----|
| サブコマンド | `src/cli/commands/` | `[名前]Command.ts` | `addCommand.ts` |
| サービス | `src/services/` | `[対象]Service.ts` | `TaskService.ts` |
| リポジトリ | `src/repositories/` | `[対象]Repository.ts` | `TaskRepository.ts` |
| 検証 | `src/validators/` | 動詞で始まるcamelCase | `validateTitle.ts` |
| エラー | `src/errors/` | `[種類]Error.ts` | `ValidationError.ts` |
| 共通の型 | `src/types/` | PascalCase | `Task.ts` |

1つのファイルでしか使わない型と定数は、そのファイル内に定義する。

### テストファイル

| テスト種別 | 配置先 | 命名規則 | 例 |
|-----------|--------|---------|-----|
| ユニットテスト | `tests/unit/` | `[対象].test.ts` | `TaskService.test.ts` |
| 統合テスト | `tests/integration/` | `[機能].test.ts` | `commit-hook.test.ts` |
| E2Eテスト | `tests/e2e/` | `[シナリオ].test.ts` | `task-workflow.test.ts` |

### 設定ファイル

ツールの設定は、各ツールの標準の名前でプロジェクトルートに置く。

## 命名規則

- **ディレクトリ**: kebab-case。複数のファイルを分類するディレクトリは複数形とし、`cli/` と `git/` は対象の名前をそのまま使う
- **クラスと型のファイル**: PascalCase(例: `TaskService.ts`)
- **関数のファイル**: 動詞で始まるcamelCase(例: `findProjectRoot.ts`)
- **統合テストとE2Eテスト**: kebab-case(例: `task-workflow.test.ts`)

`utils/`、`helpers/`、`common/` のような、役割が曖昧なディレクトリは作らない。

## 依存関係のルール

```
cli/
  ↓
services/
  ↓
repositories/   git/
```

- 逆方向の依存と、`cli/` からデータレイヤーへの直接の依存を禁止する
- `repositories/` と `git/` は互いに依存しない。両者の連携は `services/` で行う
- `validators/`、`errors/`、`types/` は全レイヤーから利用できる
- 禁止する依存は、ESLintの `no-restricted-imports` で検出する(実装時に設定)
- 循環依存を禁止する

```typescript
// ✅ 良い例: サービスを経由する
import type { TaskService } from '../../services/TaskService.js';

// ❌ 悪い例: CLIからデータレイヤーを直接使う
import { TaskRepository } from '../../repositories/TaskRepository.js';
```

## スケーリング戦略

### 機能の追加

| 機能 | 追加先 |
|------|--------|
| 絞り込み・検索、優先度と期限(P1) | 既存の `TaskService` と `listCommand.ts` を拡張 |
| GitHub連携(P1) | `src/github/GitHubClient.ts` と `src/services/GitHubSyncService.ts` |
| 作業時間の記録、テンプレート(P2) | `src/services/` に専用のサービスを追加 |

### ファイルサイズの管理

- 300行以下を推奨する
- 300行を超えたら責務の分割を検討し、500行を超える前に分割する

## 特殊ディレクトリ

### .steering/ (ステアリングファイル)

作業ごとに `[YYYYMMDD]-[タスク名]/` を作り、`requirements.md`、`design.md`、`tasklist.md` を置く。現在の `.gitignore` では、`.gitkeep` 以外はGitの管理対象外となっている。

### .claude/ (Claude Code設定)

- `commands/`: スラッシュコマンド
- `skills/`: 作業別のスキル
- `agents/`: サブエージェントの定義

### .task/ (TaskCLIのデータ)

利用者のプロジェクトで `task init` が作成する。`task init` がローカルの `.git/info/exclude` に登録するため、本リポジトリでも `.gitignore` への追加は不要。

## 除外設定

- **Git**: `node_modules/`、`dist/`、`coverage/`、`.env`、`*.log`、`.steering/*`、`.claude/settings.local.json`
- **Prettier**: `.claude/`、`.steering/`、`docs/`、`CLAUDE.md`、`*log.json`、`node_modules/`、`dist/`
- **ESLint**: `node_modules/`、`dist/`、`.steering/`(`eslint.config.js` の `ignores` で指定)
- **npmパッケージ**: `package.json` の `files` で、配布対象を `dist/` に限定する
