import type { Command } from 'commander';
import { parseTaskId } from '../../validators/parseTaskId.js';
import type { CliContext } from '../CliContext.js';
import { sanitize } from '../style.js';

export function registerDoneCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('done')
    .description('タスクを完了にする')
    .argument('<id>', 'タスクID')
    .action(async (value: string) => {
      const id = parseTaskId(value);
      const service = await context.services.createTaskService();
      const task = await service.complete(id);
      context.print(
        `タスクを完了しました: #${task.id} ${sanitize(task.title)}`
      );
    });
}
