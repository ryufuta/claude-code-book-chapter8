import { join } from 'node:path';
import type { GitClient } from '../../../src/git/GitClient.js';
import type { GitSetupRepository } from '../../../src/git/GitSetupRepository.js';
import type { TaskRepository } from '../../../src/repositories/TaskRepository.js';
import { ProjectService } from '../../../src/services/ProjectService.js';

function setup(root: string | null, hooksPath: string | null = null) {
  const git = {
    getRootDir: vi.fn(async () => root),
    getGitPath: vi.fn(async (name: string) => join('/repo/.git', name)),
    getHooksPath: vi.fn(async () => hooksPath),
  };
  const gitSetup = {
    addExclude: vi.fn(async () => {}),
    installHook: vi.fn(async () => 'installed'),
    hasHookCommand: vi.fn(async () => false),
  };
  const createRepository = vi.fn(
    () => ({ initialize: async () => true }) as unknown as TaskRepository
  );
  const service = new ProjectService(
    git as unknown as GitClient,
    gitSetup as unknown as GitSetupRepository,
    createRepository
  );
  return { service, gitSetup, createRepository };
}

describe('ProjectService', () => {
  it('Gitリポジトリ外ではカレントディレクトリに作成する', async () => {
    const { service, gitSetup } = setup(null);
    expect(await service.initialize('/work')).toEqual({
      rootDir: '/work',
      created: true,
      hook: 'no_git',
      hookFile: null,
    });
    expect(gitSetup.addExclude).not.toHaveBeenCalled();
  });

  it('Gitリポジトリではルートに作成し、除外設定とフックを設定する', async () => {
    const { service, gitSetup, createRepository } = setup('/repo');
    const result = await service.initialize('/repo/src');
    expect(createRepository).toHaveBeenCalledWith('/repo');
    expect(gitSetup.addExclude).toHaveBeenCalledWith(
      join('/repo/.git', 'info/exclude'),
      '.task/'
    );
    expect(result.hook).toBe('installed');
  });

  it.each([
    [join('/repo', '.husky', '_'), join('/repo', '.husky', 'commit-msg')],
    [join('/repo', 'hooks'), join('/repo', 'hooks', 'commit-msg')],
  ])('core.hooksPath が %s の場合は確認だけする', async (path, hookFile) => {
    const { service, gitSetup } = setup('/repo', path);
    const result = await service.initialize('/repo');
    expect(result).toMatchObject({ hook: 'manual_required', hookFile });
    expect(gitSetup.installHook).not.toHaveBeenCalled();
    // Husky以外のフックはGitが直接実行するため、実行権限を確認する
    expect(gitSetup.hasHookCommand).toHaveBeenCalledWith(hookFile, {
      requireExecutable: !path.endsWith('_'),
    });

    gitSetup.hasHookCommand.mockResolvedValue(true);
    expect((await service.initialize('/repo')).hook).toBe('already_installed');
  });
});
