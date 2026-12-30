import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CLI_PATH, createCliEnv, run } from '../fixtures/cli.js';
import {
  createTempDir,
  createTempRepo,
  git,
  removeDir,
} from '../fixtures/tempRepo.js';

let dir: string;
let binDir: string;
let env: NodeJS.ProcessEnv;

beforeEach(async () => {
  dir = await createTempRepo();
  binDir = await createTempDir();
  env = await createCliEnv(binDir);
});
afterEach(async () => {
  await removeDir(dir);
  await removeDir(binDir);
});

const task = (...args: string[]) =>
  run(process.execPath, [CLI_PATH, ...args], dir, env);

describe('タスクの一連の流れ', () => {
  it('init → add → start → commit → done → list', async () => {
    expect(task('init').code).toBe(0);
    expect(task('add', 'ユーザー認証').stdout).toContain('#1');
    expect(task('start', '1', '--slug', 'auth').stdout).toContain(
      'feature/task-1-auth'
    );
    await writeFile(join(dir, 'file'), 'x');
    git(dir, 'add', 'file');
    expect(run('git', ['commit', '-m', 'login'], dir, env).code).toBe(0);
    expect(git(dir, 'log', '-1', '--format=%B')).toContain('Task-Id: 1');
    expect(task('done', '1').code).toBe(0);

    const list = task('list').stdout;
    expect(list).toMatch(/\*\s+1\s+completed/);
    expect(list).not.toContain('\u001b');
  });

  it('別のタスクのブランチから開始すると警告する', () => {
    task('init');
    task('add', 'first');
    task('add', 'second');
    task('start', '1');
    const result = task('start', '2');
    expect(result.code).toBe(0);
    expect(result.stderr).toContain('タスク #1 のコミット');
  });

  it('対話できない環境では --yes のない削除がエラーになる', () => {
    task('init');
    task('add', 'first');
    const refused = task('delete', '1');
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain('--yes');
    expect(task('delete', '1', '--yes').code).toBe(0);
    expect(task('show', '1').code).toBe(1);
  });

  it('誤った指定は標準エラー出力と終了コード1になる', () => {
    expect(task('list').stderr).toContain('task init');
    const unknown = task('add');
    expect(unknown.code).toBe(1);
    expect(unknown.stderr).toContain('task add --help');
    expect(task('--help').code).toBe(0);
    expect(task('--help').stdout).not.toContain('hook');
    expect(task('--version').code).toBe(0);
  });
});
