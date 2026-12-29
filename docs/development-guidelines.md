# 開発ガイドライン (Development Guidelines)

## コーディング規約

### 命名規則

| 対象 | 規則 | 例 |
|------|------|-----|
| 変数 | camelCase、名詞 | `currentBranch` |
| 関数 | camelCase、動詞で始める | `generateBranchName` |
| 真偽値 | `is`、`has`、`should`、`can` で始める | `isArchived` |
| 定数 | UPPER_SNAKE_CASE | `MAX_TITLE_LENGTH` |
| クラス・型 | PascalCase。`I` 接頭辞は付けない | `TaskService` |

```typescript
// ✅ 良い例
const linkedTask = findTaskByBranch(store.tasks, currentBranch);

// ❌ 悪い例: 何を表すか分からない
const data = find(arr, b);
```

用語は [用語集](./glossary.md) に合わせる。たとえばステータスの `completed` を、コード内で `done` や `finished` と呼ばない。

### コードフォーマット

Prettierの設定に従う: 2スペース、80文字、シングルクォート、セミコロンあり。手作業では調整せず、`npm run format` を使う。

### TypeScript

- `strict` を有効にし、`any` は使わない。外部から来た値は `unknown` で受け取って検証する
- 公開する関数とメソッドには戻り値の型を書く
- 上の2つとレイヤーの依存ルールは、ESLintでエラーとして検出する。現在の設定では検出できないため、実装開始時に [技術仕様書](./architecture.md) の設定変更を適用する
- オブジェクトの構造には `interface`、ユニオン型には `type` を使う
- 相対importには拡張子 `.js` を付ける。ビルド後にNode.jsが直接解決するため
- 型だけを使う場合は `import type` を使う
- Node.jsの標準モジュールには `node:` を付ける

```typescript
import { execFile } from 'node:child_process';
import type { Task } from '../types/Task.js';
import { ValidationError } from '../errors/ValidationError.js';
```

### 関数設計

- 1つの関数は1つの責務とし、20行以内を目標、50行以内を目安とする
- 引数が4つ以上になる場合は、オブジェクトにまとめる
- 現在時刻など実行ごとに変わる値は、テストで固定できるように外から渡す

### コメント規約

コードから分かる「何をしているか」ではなく、「なぜそうするか」を日本語で書く。

```typescript
// ✅ 良い例: 理由を説明する
// 空のメッセージに追記すると、Gitが中止するはずのコミットが成立してしまう
if (body === '') return;

// ❌ 悪い例: コードの言い換え
// bodyが空ならreturnする
if (body === '') return;
```

公開するクラスや関数には、名前と型だけでは伝わらない制約がある場合にTSDocを書く。

### エラーハンドリング

- 利用者に説明できるエラーは `TaskCliError` を継承し、原因と対処方法を含める
- 予期しないエラーは握りつぶさず、上位に伝える
- 表示と終了コードの決定は `handleError` だけで行う
- 元のエラーは `cause` に残す

```typescript
export class TaskNotFoundError extends TaskCliError {
  constructor(readonly taskId: number) {
    super(
      `タスク #${taskId} が見つかりません`,
      '`task list --all` で確認してください'
    );
    this.name = 'TaskNotFoundError';
  }
}
```

例外として、Gitフックの処理はコミットを妨げないよう、失敗しても警告にとどめる。

### ファイルとGitの操作

- タスクの更新は必ず `TaskRepository.update` を通す。`read` の結果を書き戻すと、同時に行われた更新が失われるため
- `git` の実行は `GitClient` だけで行い、引数は配列で渡す
- サービスからファイルを直接読み書きしない。Gitフックと除外設定の書き込みは `GitSetupRepository` で行う
- `git switch --force` など、未コミットの変更を失う可能性のある操作は使わない

```typescript
// ✅ 良い例: シェルを介さない
await execFileAsync('git', ['switch', '-c', branchName]);

// ❌ 悪い例: 入力値がシェルで解釈される
exec(`git switch -c ${branchName}`);
```

## Git運用ルール

### ブランチ戦略

小規模な開発のため、`main` と短期間の作業ブランチだけを使う。リリース管理が複雑になった時点で `develop` の導入を検討する。

- `main`: 常にテストが通り、リリースできる状態
- `feature/[機能名]`: 新機能
- `fix/[修正内容]`: バグ修正
- `refactor/[対象]`: リファクタリング
- `docs/[対象]`: ドキュメント

`main` には直接コミットせず、PRを通してsquash mergeする。リリースは `main` に `v0.1.0` 形式のタグを付けて管理する。

### コミットメッセージ規約

Conventional Commitsに従う。

```
<type>(<scope>): <subject>

<body>

<footer>
```

- **type**: `feat`、`fix`、`docs`、`style`、`refactor`、`perf`、`test`、`build`、`ci`、`chore`
- **scope**: `cli`、`task`、`git`、`storage` など。省略可
- **subject**: 日本語で簡潔に書く

```
feat(git): タスク開始時のブランチ作成を追加

保存に失敗した場合は、作成したブランチを削除して元の位置に戻す。

Task-Id: 5
```

### プルリクエストプロセス

**作成前のチェック**:
- [ ] `npm run lint`、`npm run typecheck`、`npm run build`、`npm test` がこの順で成功する
- [ ] 変更した動作のテストがある
- [ ] 影響する `docs/` を更新した
- [ ] 1つの目的に絞られている(300行以内を目安)

**PRテンプレート**:
```markdown
## 概要
[何を、なぜ変更したか]

## 変更内容
- [変更点]

## 確認方法
- [実施したテストと結果]

## 関連
Closes #[Issue番号]
```

**レビュープロセス**: セルフレビュー → 自動チェック → レビュー → 指摘への対応 → 承認後にマージ

## スペック駆動開発の進め方

1. `CLAUDE.md` と関連する `docs/` を読む
2. 既存の類似実装を検索し、パターンを把握する
3. `steering` スキルで `.steering/[YYYYMMDD]-[タスク名]/` に計画を作る
4. `tasklist.md` に沿って実装し、完了したタスクから更新する
5. テストと動作確認を行い、振り返りを記録する
6. 基本設計が変わった場合は `docs/` を更新する

## テスト戦略

### テストの種類

| 種類 | 対象 | 外部依存の扱い | 比率の目安 |
|------|------|----------------|------------|
| ユニット | 関数・クラス | モックに置き換える | 70% |
| 統合 | ファイルとGitの連携 | 一時ディレクトリで実物を使う | 20% |
| E2E | ビルド済みCLIの操作 | 実物を使う | 10% |

**カバレッジ目標**: 全体80%以上(`vitest.config.ts` で設定済み)、`src/services/` は90%以上(実装時に設定を追加)。E2Eテストはカバレッジに含まれないため、CLIのコマンドにもユニットテストを書く

E2Eテストはビルド済みのCLIを使う。`npm test` は `pretest` で先にビルドする(実装時に設定)。`npm run test:watch` ではビルドされないため、E2Eテストの前に `npm run build` を実行する。

### テストの書き方

`describe` に対象、`it` に「条件と期待結果」を日本語で書き、Given-When-Thenで構成する。

```typescript
describe('TaskService', () => {
  describe('complete', () => {
    it('archivedのタスクを指定すると、InvalidTransitionErrorになる', async () => {
      // Given: 準備
      const service = createServiceWith([
        buildTask({ id: 1, status: 'archived' }),
      ]);

      // When/Then: 実行と検証
      await expect(service.complete(1)).rejects.toThrow(InvalidTransitionError);
    });
  });
});
```

### テストの独立性

- テストごとに `fs.mkdtemp` で一時ディレクトリを作り、終了後に削除する
- 開発中のリポジトリに対してGitを操作しない
- 開発者のGit設定の影響を受けないようにする
- モックには `vi.fn()` を使い、テスト間で状態を共有しない

バグを修正するときは、先にそのバグを再現するテストを書く。

## コードレビュー基準

### レビューポイント

- **機能性**: PRDの受け入れ条件を満たし、失敗時の動作が考慮されているか
- **データの安全性**: 途中で失敗しても、タスクデータと未コミットの変更が失われないか
- **保守性**: レイヤーの依存ルールを守り、責務が分かれているか
- **可読性**: 用語集に沿った名前で、意図が伝わるか
- **パフォーマンス**: 不要なGitの起動やファイルの読み書きがないか
- **セキュリティ**: 入力の検証と、安全なコマンド実行が行われているか

### レビューコメントの書き方

優先度を明示し、理由と改善案を添える。

- `[必須]`: 修正が必要
- `[推奨]`: 修正が望ましい
- `[提案]`: 検討してほしい
- `[質問]`: 理解のための質問

```markdown
[必須] 読み込みと保存の間がロックされておらず、同時に実行すると更新が失われます。
`TaskRepository.update` の中で変更してはどうでしょうか？
```

## 品質チェックの自動化

- **コミット前**: Huskyで `lint-staged`(ESLintとPrettier)と型検査を実行する(設定済み)
- **CI**: GitHub Actionsで `npm ci`、Lint、型検査、ビルド、テストを実行する(未設定。MVPの開発時に追加)
- **CIの対象**: Linux、macOS、Windows上のNode.js 24

## 開発環境セットアップ

### 必要なツール

| ツール | バージョン | インストール方法 |
|--------|-----------|-----------------|
| Docker | 最新の安定版 | [公式サイト](https://www.docker.com/) |
| Visual Studio Code | 最新の安定版 | [公式サイト](https://code.visualstudio.com/) |
| Dev Containers拡張機能 | 最新版 | VS Codeの拡張機能から導入 |

Node.js、npm、Gitは開発コンテナに含まれる。

サポート対象の最小バージョンであるNode.js 24で開発する。現在の開発コンテナは `lts` を指定しており、より新しい版が入るため、実装開始時に `24` へ固定する。

### セットアップ手順

```bash
# 1. リポジトリのクローン
git clone https://github.com/ryufuta/claude-code-book-chapter8.git
cd claude-code-book-chapter8

# 2. VS Codeで開き、「Reopen in Container」を選択
#    依存関係は自動でインストールされる

# 3. 動作確認
npm run typecheck
npm test
```

### 主なコマンド

| コマンド | 用途 |
|----------|------|
| `npm run build` | `dist/` にビルド |
| `npm run dev` | 変更を監視してビルド |
| `npm test` | テストを1回実行(実装時の設定変更後は、先にビルドも実行) |
| `npm run test:watch` | 変更を監視してテスト |
| `npm run test:coverage` | カバレッジを測定 |
| `npm run lint` | 静的解析 |
| `npm run format` | コードを整形 |
| `npm run typecheck` | 型検査 |
