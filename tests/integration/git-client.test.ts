import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GitError } from '../../src/errors/GitError.js';
import { GitClient } from '../../src/git/GitClient.js';
import {
  createTempDir,
  createTempRepo,
  git,
  removeDir,
} from '../fixtures/tempRepo.js';

let dir: string;
let client: GitClient;

beforeEach(async () => {
  dir = await createTempRepo();
  client = new GitClient(dir);
});
afterEach(() => removeDir(dir));

async function addHook(name: string, script: string) {
  const path = join(dir, '.git', 'hooks', name);
  await writeFile(path, `#!/bin/sh\n${script}\n`);
  await chmod(path, 0o755);
}

async function commitFile(content: string) {
  await writeFile(join(dir, 'file'), content);
  git(dir, 'add', 'file');
  git(dir, 'commit', '--quiet', '-m', content);
}

describe('GitClient', () => {
  it('サブディレクトリからルートとgitのパスを返す', async () => {
    await mkdir(join(dir, 'sub'));
    const sub = new GitClient(join(dir, 'sub'));
    expect(await sub.getRootDir()).toBe(dir);
    expect(await sub.getGitPath('info/exclude')).toBe(
      join(dir, '.git', 'info', 'exclude')
    );
  });

  it('HEADの状態を返す', async () => {
    expect(await client.getHead()).toEqual({ type: 'branch', name: 'main' });
    git(dir, 'switch', '--quiet', '--detach');
    expect(await client.getHead()).toMatchObject({ type: 'detached' });
    expect(await client.getCurrentBranch()).toBeNull();
    git(dir, 'switch', '--quiet', '--orphan', 'empty');
    expect(await client.getHead()).toEqual({ type: 'unborn', name: 'empty' });
  });

  it('リポジトリ外では null を返し、操作はGitErrorになる', async () => {
    const outside = await createTempDir();
    const other = new GitClient(outside);
    expect(await other.getRootDir()).toBeNull();
    expect(await other.getCurrentBranch()).toBeNull();
    await expect(other.getHead()).rejects.toThrow(GitError);
    await expect(other.branchExists('main')).rejects.toThrow(GitError);
    await removeDir(outside);
  });

  it('Gitがない場合、.gitがなければnull、あればGitErrorになる', async () => {
    const outside = await createTempDir();
    const path = process.env.PATH;
    process.env.PATH = outside;
    try {
      expect(await new GitClient(outside).getRootDir()).toBeNull();
      expect(await client.getCurrentBranch()).toBeNull();
      await expect(client.getRootDir()).rejects.toThrow(GitError);
    } finally {
      process.env.PATH = path;
      await removeDir(outside);
    }
  });

  it('ブランチを作成して切り替え、取り消せる', async () => {
    const previous = await client.getHead();
    expect(await client.createAndSwitch('feature/task-1')).toBeNull();
    expect(await client.getCurrentBranch()).toBe('feature/task-1');
    await client.undoCreate(previous, 'feature/task-1');
    expect(await client.getCurrentBranch()).toBe('main');
    expect(await client.branchExists('feature/task-1')).toBe(false);
  });

  it('detached HEADに戻せる', async () => {
    git(dir, 'switch', '--quiet', '--detach');
    const previous = await client.getHead();
    await client.createAndSwitch('feature/task-1');
    await client.restoreHead(previous);
    expect(await client.getHead()).toEqual(previous);
  });

  it('未コミットの変更を破棄せず、切り替えを中止する', async () => {
    await commitFile('main');
    await client.createAndSwitch('feature/task-1');
    await commitFile('branch');
    await client.switchTo('main');
    await writeFile(join(dir, 'file'), 'uncommitted');
    await expect(client.switchTo('feature/task-1')).rejects.toMatchObject({
      hint: expect.stringContaining('git stash'),
    });
    expect(await client.getCurrentBranch()).toBe('main');
  });

  it('feature ブランチがある場合は、名前の変更を案内する', async () => {
    git(dir, 'branch', 'feature');
    await expect(
      client.createAndSwitch('feature/task-1')
    ).rejects.toMatchObject({ hint: expect.stringContaining('git branch -m') });
  });

  it.skipIf(process.platform === 'win32')(
    'post-checkoutフックだけが失敗した場合は、警告を返す',
    async () => {
      await addHook('post-checkout', 'echo hook-failed >&2; exit 1');
      expect(await client.createAndSwitch('feature/task-1')).toContain(
        'hook-failed'
      );
      expect(await client.switchTo('main')).toContain('hook-failed');
      await client.restoreHead({
        type: 'detached',
        commit: git(dir, 'rev-parse', 'HEAD'),
      });
    }
  );

  it('core.hooksPathはルートを基準にした絶対パスになる', async () => {
    expect(await client.getHooksPath()).toBeNull();
    git(dir, 'config', 'core.hooksPath', '.husky/_');
    await mkdir(join(dir, 'sub'));
    expect(await new GitClient(join(dir, 'sub')).getHooksPath()).toBe(
      join(dir, '.husky', '_')
    );
  });

  describe('getMessageBody / addTrailer', () => {
    const message = () => join(dir, 'MSG');
    afterEach(() => {
      delete process.env.GIT_EDITOR;
    });

    async function bodyOf(text: string, usedEditor: boolean) {
      if (usedEditor) delete process.env.GIT_EDITOR;
      else process.env.GIT_EDITOR = ':';
      await writeFile(message(), text);
      return client.getMessageBody(message());
    }

    it('エディタを使った場合だけコメントと差分を除く', async () => {
      const scissors = '# ------------------------ >8 ------------------------';
      expect(await bodyOf(`# c\n${scissors}\ndiff\n`, true)).toBe('');
      expect(await bodyOf('#12 fix\n', false)).toBe('#12 fix');
    });

    it.each(['whitespace', 'scissors', 'verbatim'])(
      'commit.cleanup=%s では # の行を本文とする',
      async (mode) => {
        git(dir, 'config', 'commit.cleanup', mode);
        expect(await bodyOf('#12 fix\n', true)).toBe('#12 fix');
      }
    );

    it('テンプレートはエディタを使った場合だけ参照する', async () => {
      git(dir, 'config', 'commit.template', join(dir, 'missing'));
      expect(await bodyOf('work\n', false)).toBe('work');
      await writeFile(join(dir, 'template'), '件名:\n');
      git(dir, 'config', 'commit.template', join(dir, 'template'));
      expect(await bodyOf('件名:\n', true)).toBe('');
      expect(await bodyOf('件名:\n', false)).toBe('件名:');
    });

    it('同じトレーラーを重複させない', async () => {
      await writeFile(message(), 'title\n');
      await client.addTrailer(message(), 'Task-Id', '1');
      await client.addTrailer(message(), 'Task-Id', '1');
      expect(await readFile(message(), 'utf8')).toBe('title\n\nTask-Id: 1\n');
    });
  });

  it('未コミットの変更がない失敗では、Gitの出力の確認を案内する', async () => {
    const other = `${dir}-worktree`;
    git(dir, 'worktree', 'add', '--quiet', '-b', 'feature/task-1', other);
    try {
      await expect(client.switchTo('feature/task-1')).rejects.toMatchObject({
        hint: expect.stringContaining('Gitの出力を確認'),
      });
    } finally {
      await removeDir(other);
    }
  });

  it('読み込めないメッセージはGitErrorになる', async () => {
    await expect(client.getMessageBody('missing')).rejects.toThrow(GitError);
  });
});
