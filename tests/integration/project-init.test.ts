import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GitClient } from '../../src/git/GitClient.js';
import { GitSetupRepository } from '../../src/git/GitSetupRepository.js';
import { TaskRepository } from '../../src/repositories/TaskRepository.js';
import { ProjectService } from '../../src/services/ProjectService.js';
import { createTempRepo, git, removeDir } from '../fixtures/tempRepo.js';

let dir: string;

beforeEach(async () => {
  dir = await createTempRepo();
});
afterEach(() => removeDir(dir));

function initialize(cwd: string) {
  const service = new ProjectService(
    new GitClient(cwd),
    new GitSetupRepository(),
    (root) => new TaskRepository(root)
  );
  return service.initialize(cwd);
}

describe('task init', () => {
  it('サブディレクトリから実行しても、ルートに作成して除外する', async () => {
    await mkdir(join(dir, 'sub'));
    const result = await initialize(join(dir, 'sub'));
    expect(result).toMatchObject({ rootDir: dir, hook: 'installed' });
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('Huskyでは手動設定を案内し、設定後は認識する', async () => {
    git(dir, 'config', 'core.hooksPath', '.husky/_');
    const first = await initialize(dir);
    expect(first).toMatchObject({
      hook: 'manual_required',
      hookFile: join(dir, '.husky', 'commit-msg'),
    });

    await mkdir(join(dir, '.husky'));
    await writeFile(
      join(dir, '.husky', 'commit-msg'),
      'task hook commit-msg "$1" || true\n'
    );
    expect(await initialize(dir)).toMatchObject({
      created: false,
      hook: 'already_installed',
    });
  });

  it('既存のフックは上書きしない', async () => {
    const hook = join(dir, '.git', 'hooks', 'commit-msg');
    await writeFile(hook, '#!/bin/sh\nexit 0\n');
    expect((await initialize(dir)).hook).toBe('manual_required');
    expect(await readFile(hook, 'utf8')).toBe('#!/bin/sh\nexit 0\n');
  });
});
