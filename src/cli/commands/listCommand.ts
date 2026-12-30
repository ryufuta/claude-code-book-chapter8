import type { Command } from 'commander';
import type { CliContext } from '../CliContext.js';

export function registerListCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('list')
    .description('タスクを一覧表示する(* は現在のブランチのタスク)')
    .option('--all', 'アーカイブ済みのタスクも表示する')
    .action(async (options: { all?: boolean }) => {
      const service = await context.services.createTaskService();
      const result = await service.list({
        includeArchived: options.all === true,
      });
      result.warnings.forEach((warning) => context.warn(warning));
      context.print(
        context.formatter.formatList(
          result.tasks,
          result.currentBranch,
          result.archivedCount
        )
      );
    });
}
