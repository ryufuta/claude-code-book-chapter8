import type { Command } from 'commander';
import type { CliContext } from '../CliContext.js';
import { sanitize } from '../style.js';

export function registerAddCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('add')
    .description('タスクを追加する')
    .argument('<title>', 'タスクのタイトル(1〜200文字)')
    .option('--description <text>', 'タスクの説明')
    .action(async (title: string, options: { description?: string }) => {
      const service = await context.services.createTaskService();
      const task = await service.create({
        title,
        description: options.description,
      });
      context.print(
        `タスクを作成しました: #${task.id} ${sanitize(task.title)}`
      );
    });
}
