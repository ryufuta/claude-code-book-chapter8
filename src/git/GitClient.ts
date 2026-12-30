import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { GitError } from '../errors/GitError.js';

export type HeadState =
  | { type: 'branch'; name: string }
  | { type: 'detached'; commit: string }
  | { type: 'unborn'; name: string };

interface GitResult {
  /** 終了コード。gitを起動できなかった場合は null */
  code: number | null;
  stdout: string;
  stderr: string;
}

const BRANCH_PREFIX = 'refs/heads/';
const SCISSORS_LINE = /^\S{1,8} -{24} >8 -{24}\r?$/m;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

export class GitClient {
  constructor(private readonly cwd: string) {}

  /** Gitリポジトリ外では null。それ以外の失敗は GitError */
  async getRootDir(): Promise<string | null> {
    // リポジトリ外の判定にGitのメッセージを使うため、言語を固定する
    const result = await this.run(['rev-parse', '--show-toplevel'], {
      env: { LC_ALL: 'C' },
    });
    if (result.code === 0) return resolve(result.stdout.trim());
    if (result.code === null) {
      if (await this.hasDotGit()) throw this.toError(result);
      return null;
    }
    if (result.stderr.includes('not a git repository')) return null;
    throw this.toError(result);
  }

  async getHead(): Promise<HeadState> {
    const symbolic = await this.run(['symbolic-ref', '--quiet', 'HEAD']);
    if (symbolic.code === 0) {
      const name = stripBranchPrefix(symbolic.stdout.trim());
      const commit = await this.run(['rev-parse', '--verify', '-q', 'HEAD']);
      return { type: commit.code === 0 ? 'branch' : 'unborn', name };
    }
    // --quiet の終了コード1は detached HEAD を表す
    if (symbolic.code !== 1) throw this.toError(symbolic);
    const commit = await this.exec(['rev-parse', '--verify', 'HEAD']);
    return { type: 'detached', commit: commit.trim() };
  }

  /** detached HEAD、リポジトリ外、Git未インストールでは null */
  async getCurrentBranch(): Promise<string | null> {
    const result = await this.run(['symbolic-ref', '--quiet', 'HEAD'], {
      env: { LC_ALL: 'C' },
    });
    if (result.code === 0) return stripBranchPrefix(result.stdout.trim());
    const isUnavailable =
      result.code === 1 ||
      result.code === null ||
      result.stderr.includes('not a git repository');
    if (isUnavailable) return null;
    throw this.toError(result);
  }

  async branchExists(name: string): Promise<boolean> {
    const ref = `${BRANCH_PREFIX}${name}`;
    const result = await this.run(['show-ref', '--verify', '--quiet', ref]);
    if (result.code === 0) return true;
    if (result.code === 1) return false;
    throw this.toError(result);
  }

  /** 切り替えに成功し、警告がある場合はその内容を返す */
  async createAndSwitch(name: string): Promise<string | null> {
    const existed = await this.branchExists(name);
    const result = await this.run(['switch', '--quiet', '-c', name]);
    if (result.code === 0) return extractWarnings(result.stderr);
    if (await this.isOnBranch(name)) return hookWarning(result.stderr);
    if (!existed && (await this.branchExists(name))) {
      await this.exec(['branch', '-d', name]);
    }
    throw await this.switchError(result);
  }

  async switchTo(name: string): Promise<string | null> {
    const result = await this.run(['switch', '--quiet', '--no-guess', name]);
    if (result.code === 0) return extractWarnings(result.stderr);
    if (await this.isOnBranch(name)) return hookWarning(result.stderr);
    throw await this.switchError(result);
  }

  /** 元の位置に戻し、作成したブランチを削除する */
  async undoCreate(previous: HeadState, created: string): Promise<void> {
    await this.restoreHead(previous);
    await this.exec(['branch', '-d', created]);
  }

  async restoreHead(previous: HeadState): Promise<void> {
    if (previous.type !== 'detached') {
      await this.switchTo(previous.name);
      return;
    }
    const args = ['switch', '--quiet', '--detach', previous.commit];
    const result = await this.run(args);
    if (result.code === 0) return;
    const head = await this.getHead();
    if (head.type === 'detached' && head.commit === previous.commit) return;
    throw await this.switchError(result);
  }

  /** core.hooksPath の絶対パス */
  async getHooksPath(): Promise<string | null> {
    const value = await this.getConfigPath('core.hooksPath');
    if (value === null) return null;
    // 相対パスは、フックが実行される作業ツリーのルートが基準になる
    return resolve((await this.getRootDir()) ?? this.cwd, value);
  }

  async getGitPath(name: string): Promise<string> {
    const output = await this.exec(['rev-parse', '--git-path', name]);
    return resolve(this.cwd, output.trim());
  }

  /** Gitが空とみなすメッセージでは空文字を返す */
  async getMessageBody(messageFile: string): Promise<string> {
    // エディタを使わないコミットでは、Gitがフックに GIT_EDITOR=: を渡す
    const usedEditor = process.env.GIT_EDITOR !== ':';
    let message = await this.readText(messageFile);
    if (usedEditor) {
      const scissors = SCISSORS_LINE.exec(message);
      if (scissors) message = message.slice(0, scissors.index);
    }
    const stripsComments = usedEditor && (await this.removesComments());
    let body = await this.stripSpace(message, stripsComments);
    // エディタを使わないコミットでは、Gitもテンプレートを使わない
    const template = usedEditor ? await this.readTemplate(stripsComments) : '';
    if (template !== '' && body.startsWith(template)) {
      body = body.slice(template.length);
    }
    return body
      .split('\n')
      .filter((line) => !line.startsWith('Signed-off-by:'))
      .join('\n')
      .trim();
  }

  async addTrailer(
    messageFile: string,
    key: string,
    value: string
  ): Promise<void> {
    // 利用者の trailer.* 設定の影響を避けるため、動作をすべて指定する
    await this.exec([
      'interpret-trailers',
      '--in-place',
      '--no-divider',
      '--where',
      'end',
      '--if-exists',
      'addIfDifferent',
      '--if-missing',
      'add',
      '--trailer',
      `${key}: ${value}`,
      messageFile,
    ]);
  }

  /** commit.cleanup の設定によっては、Gitは # の行を本文として残す */
  private async removesComments(): Promise<boolean> {
    const result = await this.run(['config', '--get', 'commit.cleanup']);
    if (result.code === 1) return true;
    if (result.code !== 0) throw this.toError(result);
    return ['default', 'strip'].includes(result.stdout.trim());
  }

  private async readTemplate(shouldStripComments: boolean): Promise<string> {
    const path = await this.getConfigPath('commit.template');
    if (path === null) return '';
    const template = await this.readText(resolve(this.cwd, path));
    return this.stripSpace(template, shouldStripComments);
  }

  private async stripSpace(
    text: string,
    shouldStripComments: boolean
  ): Promise<string> {
    const args = ['stripspace'];
    if (shouldStripComments) args.push('--strip-comments');
    return this.exec(args, text);
  }

  private async getConfigPath(key: string): Promise<string | null> {
    const result = await this.run(['config', '--type=path', '--get', key]);
    if (result.code === 1) return null;
    if (result.code !== 0) throw this.toError(result);
    return result.stdout.replace(/\r?\n$/, '') || null;
  }

  private async readText(path: string): Promise<string> {
    try {
      return await readFile(resolve(this.cwd, path), 'utf8');
    } catch (error) {
      throw new GitError(
        `${path} を読み込めません`,
        'ファイルの有無とアクセス権を確認してください',
        { cause: error }
      );
    }
  }

  private async isOnBranch(name: string): Promise<boolean> {
    return (await this.getCurrentBranch()) === name;
  }

  private async switchError(result: GitResult): Promise<GitError> {
    const hint = await this.switchHint();
    return new GitError(
      `ブランチを切り替えられません\n${result.stderr.trim()}`,
      hint
    );
  }

  /** Gitのメッセージは言語設定で変わるため、状態を調べて案内を選ぶ */
  private async switchHint(): Promise<string> {
    // `feature` ブランチがあると feature/... は作成できない
    if (await this.branchExists('feature')) {
      return '`feature` という名前のブランチを `git branch -m feature <新しい名前>` で変更してください';
    }
    const changes = await this.exec(['status', '--porcelain']);
    return changes === ''
      ? 'Gitの出力を確認して、原因を取り除いてから再実行してください'
      : '未コミットの変更が原因の場合は、コミットまたは `git stash` の後に再実行してください';
  }

  private async hasDotGit(): Promise<boolean> {
    let current = resolve(this.cwd);
    for (;;) {
      try {
        await access(join(current, '.git'));
        return true;
      } catch {
        const parent = dirname(current);
        if (parent === current) return false;
        current = parent;
      }
    }
  }

  private async exec(args: string[], input?: string): Promise<string> {
    const result = await this.run(args, { input });
    if (result.code !== 0) throw this.toError(result);
    return result.stdout;
  }

  private run(
    args: string[],
    options: { input?: string; env?: NodeJS.ProcessEnv } = {}
  ): Promise<GitResult> {
    return new Promise((done) => {
      const child = execFile(
        'git',
        args,
        {
          cwd: this.cwd,
          env: { ...process.env, ...options.env },
          maxBuffer: MAX_OUTPUT_BYTES,
        },
        (error, stdout, stderr) => {
          if (!error) return done({ code: 0, stdout, stderr });
          const code = typeof error.code === 'number' ? error.code : null;
          // シグナルによる終了は、起動の失敗と区別して通常の失敗にする
          done({
            code: error.signal ? 128 : code,
            stdout,
            stderr: stderr || error.message,
          });
        }
      );
      // gitが入力を読まずに終了した場合のエラーは、終了コードで判定する
      child.stdin?.on('error', () => {});
      child.stdin?.end(options.input ?? '');
    });
  }

  private toError(result: GitResult): GitError {
    if (result.code === null) {
      return new GitError(
        `gitコマンドを実行できません\n${result.stderr.trim()}`,
        'Git 2.30以上をインストールし、PATHを確認してください'
      );
    }
    return new GitError(
      `Gitの操作に失敗しました\n${result.stderr.trim()}`,
      'Gitの出力を確認して、原因を取り除いてから再実行してください'
    );
  }
}

function stripBranchPrefix(ref: string): string {
  return ref.startsWith(BRANCH_PREFIX) ? ref.slice(BRANCH_PREFIX.length) : ref;
}

function extractWarnings(stderr: string): string | null {
  const warnings = stderr
    .split('\n')
    .filter((line) => line.startsWith('warning:'));
  return warnings.length > 0 ? warnings.join('\n') : null;
}

function hookWarning(stderr: string): string {
  return `ブランチは切り替わりましたが、Gitのフックが失敗しました\n${stderr.trim()}`.trim();
}
