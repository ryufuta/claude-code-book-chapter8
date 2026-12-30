import { TaskCliError } from './TaskCliError.js';

export class TaskNotFoundError extends TaskCliError {
  constructor(readonly taskId: number) {
    super(
      `タスク #${taskId} が見つかりません`,
      '`task list --all` で確認してください'
    );
    this.name = 'TaskNotFoundError';
  }
}
