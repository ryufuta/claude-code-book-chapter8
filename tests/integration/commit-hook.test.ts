import { writeFile, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { createCliEnv, run } from '../fixtures/cli.js';
import {
  createTempDir,
  createTempRepo,
  git,
  removeDir,
} from '../fixtures/tempRepo.js';

let dir: string;
let binDir: string;
let env: NodeJS.ProcessEnv;

const task = (...args: string[]) => run('task', args, dir, env);
const commit = (args: string[], extraEnv: NodeJS.ProcessEnv = {}) =>
  run('git', ['commit', '--allow-empty', ...args], dir, {
    ...env,
    ...extraEnv,
  });
const lastMessage = () => git(dir, 'log', '-1', '--format=%B');
const countTaskIds = () => lastMessage().match(/Task-Id: 1/g)?.length ?? 0;

/** 保存時に内容を変えないエディタ、または指定した行を先頭に足すエディタ */
async function editor(line?: string): Promise<NodeJS.ProcessEnv> {
  if (line === undefined) return { GIT_EDITOR: 'true' };
  const path = join(binDir, 'editor');
  await writeFile(
    path,
    `#!/bin/sh\n{ echo '${line}'; cat "$1"; } > "$1.new" && mv "$1.new" "$1"\n`
  );
  await chmod(path, 0o755);
  return { GIT_EDITOR: 'editor' };
}

// 実行ファイルを直接起動するため、Windowsでは実行しない
describe.skipIf(process.platform === 'win32')('commit-msg フック', () => {
  beforeEach(async () => {
    dir = await createTempRepo();
    binDir = await createTempDir();
    env = await createCliEnv(binDir);
    task('init');
    task('add', 'Login');
    expect(task('start', '1').code).toBe(0);
  });

  afterEach(async () => {
    await removeDir(dir);
    await removeDir(binDir);
  });

  it.each([[[]], [['-v']], [['-s']], [['-s', '-v']]])(
    '本文が空のコミット(%j)は中止される',
    async (options: string[]) => {
      await writeFile(join(dir, 'file'), 'x');
      git(dir, 'add', 'file');
      expect(commit(options, await editor()).code).not.toBe(0);
      expect(git(dir, 'log', '-1', '--format=%s')).toBe('initial');
    }
  );

  it('テンプレートが未編集なら中止し、編集すれば追記する', async () => {
    const template = join(binDir, 'template');
    await writeFile(template, '件名:\n\n# 説明を書く\n理由:\n');
    git(dir, 'config', 'commit.template', template);

    expect(commit([], await editor()).code).not.toBe(0);
    expect(commit([], await editor('fix')).code).toBe(0);
    expect(countTaskIds()).toBe(1);
  });

  it('-v で編集したコミットでは、差分より前に追記する', async () => {
    await writeFile(join(dir, 'file'), 'x');
    git(dir, 'add', 'file');
    expect(commit(['-v'], await editor('add file')).code).toBe(0);
    expect(lastMessage()).toBe('add file\n\nTask-Id: 1');
  });

  it('# で始まるメッセージにも追記する', () => {
    expect(commit(['-m', '#12 を修正']).code).toBe(0);
    expect(lastMessage()).toBe('#12 を修正\n\nTask-Id: 1');
  });

  it('本文に --- があっても末尾に追記する', () => {
    commit(['-m', 'title\n\n---\nafter']);
    expect(lastMessage().endsWith('after\n\nTask-Id: 1')).toBe(true);
  });

  it('Signed-off-by があっても、amendで重複しない', () => {
    commit(['-m', 'title']);
    commit(['--amend', '-s', '--no-edit']);
    expect(countTaskIds()).toBe(1);
  });

  it('紐付かないブランチでは変更しない', () => {
    git(dir, 'switch', '--quiet', 'main');
    commit(['-m', 'title']);
    expect(lastMessage()).toBe('title');
  });

  it('追記に失敗してもコミットは成立し、警告を表示する', async () => {
    await writeFile(join(dir, '.task', 'tasks.json'), '{');
    const result = commit(['-m', 'title']);
    expect(result.code).toBe(0);
    expect(result.stderr).toContain('Task-Idを追記できませんでした');
  });
});
