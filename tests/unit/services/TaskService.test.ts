import { GitError } from '../../../src/errors/GitError.js';
import { InvalidTransitionError } from '../../../src/errors/InvalidTransitionError.js';
import { StorageError } from '../../../src/errors/StorageError.js';
import { TaskNotFoundError } from '../../../src/errors/TaskNotFoundError.js';
import { ValidationError } from '../../../src/errors/ValidationError.js';
import type { GitClient, HeadState } from '../../../src/git/GitClient.js';
import type { TaskRepository } from '../../../src/repositories/TaskRepository.js';
import { TaskService } from '../../../src/services/TaskService.js';
import type { Task, TaskStatus } from '../../../src/types/Task.js';
import { buildStore, buildTask } from '../../fixtures/buildTask.js';

const NOW = '2026-02-01T00:00:00.000Z';
const BRANCH = 'feature/task-1-login';

function setup(tasks: Task[] = [], head: HeadState = branchHead('main')) {
  const store = buildStore(tasks);
  const repository = {
    read: vi.fn(async () => store),
    update: vi.fn(async (mutate: (s: typeof store) => unknown) =>
      mutate(store)
    ),
  };
  const git = {
    getHead: vi.fn(async () => head),
    getCurrentBranch: vi.fn(async (): Promise<string | null> => 'main'),
    branchExists: vi.fn(async () => false),
    createAndSwitch: vi.fn(async (): Promise<string | null> => null),
    switchTo: vi.fn(async (): Promise<string | null> => null),
    undoCreate: vi.fn(async () => {}),
    restoreHead: vi.fn(async () => {}),
  };
  const service = new TaskService(
    repository as unknown as TaskRepository,
    git as unknown as GitClient,
    () => new Date(NOW)
  );
  return { service, store, git, repository };
}

function branchHead(name: string): HeadState {
  return { type: 'branch', name };
}

/** 変更を適用した後の保存で失敗させる */
function failOnSave(context: ReturnType<typeof setup>) {
  context.repository.update.mockImplementation(async (mutate) => {
    await mutate(context.store);
    throw new StorageError('保存に失敗', '再実行してください');
  });
}

describe('TaskService', () => {
  describe('create', () => {
    it('openのタスクを連番で作成し、削除したIDは再利用しない', async () => {
      const { service } = setup();
      const first = await service.create({ title: ' a ', description: '' });
      await service.delete(first.id);
      const second = await service.create({ title: 'b', description: 'd' });

      expect(first).toMatchObject({
        id: 1,
        title: 'a',
        description: null,
        status: 'open',
        createdAt: NOW,
      });
      expect(second).toMatchObject({ id: 2, description: 'd' });
    });

    it('不正なタイトルは保存しない', async () => {
      const { service, repository } = setup();
      await expect(service.create({ title: ' ' })).rejects.toThrow(
        ValidationError
      );
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe('状態遷移', () => {
    const cases: [TaskStatus, boolean, boolean, boolean][] = [
      ['open', true, true, true],
      ['in_progress', true, true, true],
      ['completed', true, false, true],
      ['archived', false, false, false],
    ];

    it.each(cases)(
      '%s: start=%s done=%s archive=%s',
      async (status, canStart, canComplete, canArchive) => {
        const actions = [
          [canStart, (s: TaskService) => s.start(1, {})],
          [canComplete, (s: TaskService) => s.complete(1)],
          [canArchive, (s: TaskService) => s.archive(1)],
        ] as const;
        for (const [isAllowed, act] of actions) {
          const { service } = setup([buildTask({ status })]);
          if (isAllowed) await expect(act(service)).resolves.toBeDefined();
          else
            await expect(act(service)).rejects.toThrow(InvalidTransitionError);
        }
      }
    );

    it('完了日時は完了で記録し、再開で消去し、アーカイブでは変えない', async () => {
      const { service } = setup([buildTask()]);
      expect((await service.complete(1)).completedAt).toBe(NOW);
      expect((await service.start(1, {})).task.completedAt).toBeNull();
      await service.complete(1);
      expect((await service.archive(1)).completedAt).toBe(NOW);
    });
  });

  describe('list / get / delete', () => {
    it('ID昇順で返し、archivedは指定時だけ含める', async () => {
      const { service } = setup([
        buildTask({ id: 2 }),
        buildTask({ id: 1, status: 'archived' }),
      ]);
      const normal = await service.list({ includeArchived: false });
      const all = await service.list({ includeArchived: true });

      expect(normal.tasks.map((task) => task.id)).toEqual([2]);
      expect(normal.archivedCount).toBe(1);
      expect(normal.currentBranch).toBe('main');
      expect(all.tasks.map((task) => task.id)).toEqual([1, 2]);
    });

    it('ブランチを取得できない場合は警告を返す', async () => {
      const { service, git } = setup([buildTask()]);
      git.getCurrentBranch.mockRejectedValue(new GitError('失敗', '対処'));
      const result = await service.list({ includeArchived: false });
      expect(result.currentBranch).toBeNull();
      expect(result.warnings).toHaveLength(1);
    });

    it('Git以外の予期しないエラーは伝える', async () => {
      const { service, git } = setup([buildTask()]);
      git.getCurrentBranch.mockRejectedValue(new Error('bug'));
      await expect(service.list({ includeArchived: false })).rejects.toThrow(
        'bug'
      );
    });

    it('表示対象がなければGitを呼ばない', async () => {
      const { service, git } = setup();
      await service.list({ includeArchived: false });
      expect(git.getCurrentBranch).not.toHaveBeenCalled();
    });

    it('存在しないIDはTaskNotFoundErrorになる', async () => {
      const { service } = setup();
      await expect(service.get(9)).rejects.toThrow(TaskNotFoundError);
      await expect(service.delete(9)).rejects.toThrow(TaskNotFoundError);
    });
  });

  describe('start', () => {
    it('ブランチを作成して紐付ける', async () => {
      const { service, git } = setup([buildTask({ title: 'Login' })]);
      const { task, warnings } = await service.start(1, {});

      expect(git.createAndSwitch).toHaveBeenCalledWith(BRANCH);
      expect(task).toMatchObject({ status: 'in_progress', branch: BRANCH });
      expect(warnings).toEqual([]);
    });

    it('--slugを指定すると、その名前を使う', async () => {
      const { service } = setup([buildTask()]);
      const { task } = await service.start(1, { slug: 'login' });
      expect(task.branch).toBe(BRANCH);
    });

    it('別のタスクのブランチから作成すると警告する', async () => {
      const other = buildTask({ id: 2, branch: 'feature/task-2' });
      const { service, git } = setup(
        [buildTask(), other],
        branchHead('feature/task-2')
      );
      git.createAndSwitch.mockResolvedValue('フックが失敗');
      const { warnings } = await service.start(1, {});
      expect(warnings).toHaveLength(2);
      expect(warnings[1]).toContain('タスク #2 のブランチ');
    });

    it('紐付け済みなら、そのブランチに切り替える', async () => {
      const { service, git } = setup([buildTask({ branch: BRANCH })]);
      git.branchExists.mockResolvedValue(true);
      git.switchTo.mockResolvedValue('警告');
      const { warnings } = await service.start(1, {});
      expect(git.switchTo).toHaveBeenCalledWith(BRANCH);
      expect(warnings).toEqual(['警告']);
    });

    it('対象のブランチにいる場合は切り替えず、更新日時も変えない', async () => {
      const task = buildTask({ branch: BRANCH, status: 'in_progress' });
      const { service, git } = setup([task], branchHead(BRANCH));
      git.branchExists.mockResolvedValue(true);
      const result = await service.start(1, {});
      expect(git.switchTo).not.toHaveBeenCalled();
      expect(result.task.updatedAt).not.toBe(NOW);
    });

    it('紐付くブランチがない場合は、作り直し方を案内する', async () => {
      const { service } = setup([buildTask({ branch: BRANCH })]);
      await expect(service.start(1, {})).rejects.toMatchObject({
        hint: expect.stringContaining(`git branch ${BRANCH}`),
      });
    });

    it('作成予定の名前が使われている場合は --slug を案内する', async () => {
      const { service, git } = setup([buildTask()]);
      git.branchExists.mockResolvedValue(true);
      await expect(service.start(1, {})).rejects.toMatchObject({
        hint: expect.stringContaining('--slug'),
      });
    });

    it('紐付け済みのタスクへの --slug はエラーになる', async () => {
      const { service } = setup([buildTask({ branch: BRANCH })]);
      await expect(service.start(1, { slug: 'x' })).rejects.toThrow(
        ValidationError
      );
    });

    it('コミットがないリポジトリではエラーになる', async () => {
      const { service } = setup([buildTask()], {
        type: 'unborn',
        name: 'main',
      });
      await expect(service.start(1, {})).rejects.toThrow(GitError);
    });

    it('Git操作に失敗した場合は、タスクを変更しない', async () => {
      const { service, git, store } = setup([buildTask()]);
      git.createAndSwitch.mockRejectedValue(new GitError('拒否', '対処'));
      await expect(service.start(1, {})).rejects.toThrow(GitError);
      expect(store.tasks[0]).toMatchObject({ status: 'open', branch: null });
    });

    it('保存に失敗した場合は、作成したブランチを取り消す', async () => {
      const context = setup([buildTask({ title: 'Login' })]);
      failOnSave(context);
      await expect(context.service.start(1, {})).rejects.toThrow(StorageError);
      expect(context.git.undoCreate).toHaveBeenCalledWith(
        branchHead('main'),
        BRANCH
      );
    });

    it('保存に失敗した場合は、切り替え前の位置に戻す', async () => {
      const context = setup([buildTask({ branch: BRANCH })]);
      context.git.branchExists.mockResolvedValue(true);
      failOnSave(context);
      await expect(context.service.start(1, {})).rejects.toThrow(StorageError);
      expect(context.git.restoreHead).toHaveBeenCalledWith(branchHead('main'));
    });

    it.each([
      [branchHead('main'), 'main'],
      [{ type: 'detached', commit: 'abc123' } as HeadState, 'abc123'],
    ])('元に戻せない場合は、復旧方法を表示する', async (head, position) => {
      const context = setup([buildTask()], head);
      context.git.undoCreate.mockRejectedValue(new Error('戻せない'));
      failOnSave(context);
      await expect(context.service.start(1, {})).rejects.toMatchObject({
        hint: expect.stringContaining(position),
      });
    });
  });
});
