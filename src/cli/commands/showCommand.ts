import type { Command } from 'commander';
import { parseTaskId } from '../../validators/parseTaskId.js';
import type { CliContext } from '../CliContext.js';

export function registerShowCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('show')
    .description('タスクの詳細を表示する')
    .argument('<id>', 'タスクID')
    .action(async (value: string) => {
      const id = parseTaskId(value);
      const service = await context.services.createTaskService();
      context.print(context.formatter.formatDetail(await service.get(id)));
    });
}
