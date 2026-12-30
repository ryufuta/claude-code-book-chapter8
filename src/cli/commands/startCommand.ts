import type { Command } from 'commander';
import { parseTaskId } from '../../validators/parseTaskId.js';
import type { CliContext } from '../CliContext.js';
import { sanitize } from '../style.js';

export function registerStartCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('start')
    .description('タスクを開始し、専用のブランチに切り替える')
    .argument('<id>', 'タスクID')
    .option(
      '--slug <slug>',
      'ブランチ名に使う文字列(小文字の英数字とハイフン、50文字以内)'
    )
    .action(async (value: string, options: { slug?: string }) => {
      const id = parseTaskId(value);
      const service = await context.services.createTaskService();
      const { task, warnings } = await service.start(id, options);
      context.print(
        `タスクを開始しました: #${task.id} ${sanitize(task.title)}`
      );
      context.print(`ブランチ: ${task.branch}`);
      warnings.forEach((warning) => context.warn(warning));
    });
}
