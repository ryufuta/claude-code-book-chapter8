import type { Command } from 'commander';
import { parseTaskId } from '../../validators/parseTaskId.js';
import type { CliContext } from '../CliContext.js';
import { sanitize } from '../style.js';

export function registerArchiveCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('archive')
    .description('タスクをアーカイブする')
    .argument('<id>', 'タスクID')
    .action(async (value: string) => {
      const id = parseTaskId(value);
      const service = await context.services.createTaskService();
      const task = await service.archive(id);
      context.print(
        `タスクをアーカイブしました: #${task.id} ${sanitize(task.title)}`
      );
    });
}
