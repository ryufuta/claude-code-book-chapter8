import type { GitClient } from '../../../src/git/GitClient.js';
import type { TaskRepository } from '../../../src/repositories/TaskRepository.js';
import { CommitHookService } from '../../../src/services/CommitHookService.js';
import { buildStore, buildTask } from '../../fixtures/buildTask.js';

function setup(branch: string | null, body = 'message') {
  const repository = {
    read: vi.fn(async () =>
      buildStore([buildTask({ branch: 'feature/task-1' })])
    ),
  };
  const git = {
    getCurrentBranch: vi.fn(async () => branch),
    getMessageBody: vi.fn(async () => body),
    addTrailer: vi.fn(async () => {}),
  };
  const service = new CommitHookService(
    repository as unknown as TaskRepository,
    git as unknown as GitClient
  );
  return { service, git };
}

describe('CommitHookService', () => {
  it('紐付くブランチではTask-Idを追記する', async () => {
    const { service, git } = setup('feature/task-1');
    await service.appendTaskId('MSG');
    expect(git.addTrailer).toHaveBeenCalledWith('MSG', 'Task-Id', '1');
  });

  it.each([
    ['detached HEAD', null, 'message'],
    ['紐付かないブランチ', 'main', 'message'],
    ['本文が空', 'feature/task-1', ''],
  ])('%sでは追記しない', async (_name, branch, body) => {
    const { service, git } = setup(branch, body);
    await service.appendTaskId('MSG');
    expect(git.addTrailer).not.toHaveBeenCalled();
  });
});
