import { GitError } from '../errors/GitError.js';
import {
  InvalidTransitionError,
  type TransitionAction,
} from '../errors/InvalidTransitionError.js';
import { StorageError } from '../errors/StorageError.js';
import { TaskNotFoundError } from '../errors/TaskNotFoundError.js';
import { ValidationError } from '../errors/ValidationError.js';
import type { GitClient, HeadState } from '../git/GitClient.js';
import type { TaskRepository } from '../repositories/TaskRepository.js';
import type { Task, TaskStatus, TaskStore } from '../types/Task.js';
import { validateSlug } from '../validators/validateSlug.js';
import { validateTitle } from '../validators/validateTitle.js';
import { generateBranchName } from './generateBranchName.js';

export interface CreateTaskInput {
  title: string;
  description?: string;
}

export interface TaskListResult {
  tasks: Task[];
  currentBranch: string | null;
  /** 表示対象に含めなかったアーカイブ済みタスクの件数 */
  archivedCount: number;
  warnings: string[];
}

export interface StartResult {
  task: Task;
  warnings: string[];
}

interface BranchSwitch {
  branch: string;
  warnings: string[];
  /** Gitを変更した場合だけ設定する */
  undo?: () => Promise<void>;
}

const ALLOWED_STATUSES: Record<TransitionAction, readonly TaskStatus[]> = {
  start: ['open', 'in_progress', 'completed'],
  complete: ['open', 'in_progress'],
  archive: ['open', 'in_progress', 'completed'],
};

export class TaskService {
  constructor(
    private readonly repository: TaskRepository,
    private readonly git: GitClient,
    private readonly now: () => Date = () => new Date()
  ) {}

  async create(input: CreateTaskInput): Promise<Task> {
    const title = validateTitle(input.title);
    return this.repository.update((store) => {
      const timestamp = this.now().toISOString();
      const task: Task = {
        id: store.nextId,
        title,
        description: input.description || null,
        status: 'open',
        branch: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        completedAt: null,
      };
      store.tasks.push(task);
      store.nextId += 1;
      return task;
    });
  }

  async list(options: { includeArchived: boolean }): Promise<TaskListResult> {
    const { tasks } = await this.repository.read();
    const visible = tasks
      .filter((task) => options.includeArchived || task.status !== 'archived')
      .sort((a, b) => a.id - b.id);
    const result: TaskListResult = {
      tasks: visible,
      currentBranch: null,
      archivedCount: tasks.length - visible.length,
      warnings: [],
    };
    // 表示対象がなければ目印は不要なので、Gitを起動しない
    if (visible.length === 0) return result;
    try {
      result.currentBranch = await this.git.getCurrentBranch();
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
      result.warnings.push(
        `現在のブランチを取得できません。${error.message}\n${error.hint}`
      );
    }
    return result;
  }

  async get(id: number): Promise<Task> {
    return findTask(await this.repository.read(), id);
  }

  async start(id: number, options: { slug?: string }): Promise<StartResult> {
    const slug =
      options.slug === undefined ? undefined : validateSlug(options.slug);
    let undo: BranchSwitch['undo'];
    let previous: HeadState | undefined;
    try {
      return await this.repository.update(async (store) => {
        const task = findTask(store, id);
        assertTransition(task, 'start');
        if (slug !== undefined && task.branch !== null) {
          throw new ValidationError(
            `タスク #${id} には既にブランチがあります`,
            '`--slug` を付けずに実行してください'
          );
        }
        previous = await this.git.getHead();
        const switched = await this.switchBranch(store, task, previous, slug);
        undo = switched.undo;
        this.markStarted(task, switched.branch);
        return { task, warnings: switched.warnings };
      });
    } catch (error) {
      // 保存に失敗した場合は、タスクと一致するようにGitを元に戻す
      if (undo && previous) await restore(undo, previous, error);
      throw error;
    }
  }

  async complete(id: number): Promise<Task> {
    return this.changeStatus(id, 'complete', (task, timestamp) => {
      task.status = 'completed';
      task.completedAt = timestamp;
    });
  }

  async archive(id: number): Promise<Task> {
    return this.changeStatus(id, 'archive', (task) => {
      task.status = 'archived';
    });
  }

  async delete(id: number): Promise<Task> {
    return this.repository.update((store) => {
      const task = findTask(store, id);
      store.tasks = store.tasks.filter((other) => other.id !== id);
      return task;
    });
  }

  private async changeStatus(
    id: number,
    action: TransitionAction,
    apply: (task: Task, timestamp: string) => void
  ): Promise<Task> {
    return this.repository.update((store) => {
      const task = findTask(store, id);
      assertTransition(task, action);
      const timestamp = this.now().toISOString();
      apply(task, timestamp);
      task.updatedAt = timestamp;
      return task;
    });
  }

  private markStarted(task: Task, branch: string): void {
    if (task.status === 'in_progress' && task.branch === branch) return;
    task.status = 'in_progress';
    task.branch = branch;
    task.completedAt = null;
    task.updatedAt = this.now().toISOString();
  }

  private async switchBranch(
    store: TaskStore,
    task: Task,
    head: HeadState,
    slug: string | undefined
  ): Promise<BranchSwitch> {
    if (head.type === 'unborn') {
      throw new GitError(
        'コミットがまだないため、ブランチを作成できません',
        '最初のコミットを作成してから再実行してください'
      );
    }
    return task.branch === null
      ? this.createBranch(store, task, head, slug)
      : this.switchToLinked(task.branch, head);
  }

  private async switchToLinked(
    branch: string,
    head: HeadState
  ): Promise<BranchSwitch> {
    if (!(await this.git.branchExists(branch))) {
      throw new GitError(
        `紐付くブランチ ${branch} がありません`,
        `\`git branch ${branch}\` で作り直してから再実行してください`
      );
    }
    if (head.type === 'branch' && head.name === branch) {
      return { branch, warnings: [] };
    }
    const warning = await this.git.switchTo(branch);
    return {
      branch,
      warnings: warning ? [warning] : [],
      undo: () => this.git.restoreHead(head),
    };
  }

  private async createBranch(
    store: TaskStore,
    task: Task,
    head: HeadState,
    slug: string | undefined
  ): Promise<BranchSwitch> {
    const branch = generateBranchName(task.id, slug ?? task.title);
    if (await this.git.branchExists(branch)) {
      throw new GitError(
        `ブランチ ${branch} は既にあります`,
        '`--slug` で別の名前を指定してください'
      );
    }
    const warning = await this.git.createAndSwitch(branch);
    const warnings = warning ? [warning] : [];
    const source = store.tasks.find(
      (other) => head.type === 'branch' && other.branch === head.name
    );
    if (source?.branch) warnings.push(branchSourceWarning(source));
    return {
      branch,
      warnings,
      undo: () => this.git.undoCreate(head, branch),
    };
  }
}

function findTask(store: TaskStore, id: number): Task {
  const task = store.tasks.find((candidate) => candidate.id === id);
  if (!task) throw new TaskNotFoundError(id);
  return task;
}

function assertTransition(task: Task, action: TransitionAction): void {
  if (!ALLOWED_STATUSES[action].includes(task.status)) {
    throw new InvalidTransitionError(task.id, task.status, action);
  }
}

function branchSourceWarning(source: Task): string {
  return [
    `タスク #${source.id} のブランチ ${source.branch} から作成しました。`,
    `タスク #${source.id} のコミットが含まれる可能性があります。`,
    '分けて作業する場合は、先に main などへ切り替えてから task start を実行してください。',
  ].join('\n');
}

async function restore(
  undo: () => Promise<void>,
  previous: HeadState,
  cause: unknown
): Promise<void> {
  try {
    await undo();
  } catch (undoError) {
    const position =
      previous.type === 'detached' ? previous.commit : previous.name;
    throw new StorageError(
      `保存に失敗し、Gitを元に戻せませんでした: ${(undoError as Error).message}`,
      `現在のブランチを \`git status\` で確認し、\`git switch\` で ${position} に戻してください。今回作成したブランチが残っていれば \`git branch -d\` で削除してください`,
      { cause }
    );
  }
}
