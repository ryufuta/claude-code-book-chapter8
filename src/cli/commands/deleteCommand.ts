import type { Command } from 'commander';
import { ValidationError } from '../../errors/ValidationError.js';
import { parseTaskId } from '../../validators/parseTaskId.js';
import type { CliContext } from '../CliContext.js';
import { sanitize } from '../style.js';

export function registerDeleteCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('delete')
    .description('タスクを完全に削除する(Gitブランチは削除しない)')
    .argument('<id>', 'タスクID')
    .option('--yes', '確認せずに削除する')
    .action(async (value: string, options: { yes?: boolean }) => {
      const id = parseTaskId(value);
      const service = await context.services.createTaskService();
      const target = await service.get(id);
      if (!options.yes) {
        if (!context.isInteractive) {
          throw new ValidationError(
            '確認できない環境では `--yes` を指定してください',
            `例: \`task delete ${id} --yes\``
          );
        }
        const agreed = await context.confirm(
          `タスク #${id}「${sanitize(target.title)}」を完全に削除します。よろしいですか?`
        );
        if (!agreed) {
          context.print('削除を中止しました');
          return;
        }
      }
      const task = await service.delete(id);
      context.print(
        `タスクを削除しました: #${task.id} ${sanitize(task.title)}`
      );
    });
}
