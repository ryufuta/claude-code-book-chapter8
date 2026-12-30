import type { TaskStatus } from '../types/Task.js';
import { TaskCliError } from './TaskCliError.js';

export type TransitionAction = 'start' | 'complete' | 'archive';

const ACTION_LABELS: Record<TransitionAction, string> = {
  start: '開始',
  complete: '完了',
  archive: 'アーカイブ',
};

export class InvalidTransitionError extends TaskCliError {
  constructor(
    readonly taskId: number,
    readonly status: TaskStatus,
    readonly action: TransitionAction
  ) {
    const alreadyCompleted = action === 'complete' && status === 'completed';
    super(
      alreadyCompleted
        ? `タスク #${taskId} は既に completed です`
        : `タスク #${taskId} は ${status} のため${ACTION_LABELS[action]}できません`,
      alreadyCompleted
        ? `再開する場合は \`task start ${taskId}\` を実行してください`
        : '必要な場合は `task add` で新しいタスクを作成してください'
    );
    this.name = 'InvalidTransitionError';
  }
}
