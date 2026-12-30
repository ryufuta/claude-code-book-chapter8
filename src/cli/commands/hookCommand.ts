import { resolve } from 'node:path';
import type { Command } from 'commander';
import { TaskCliError } from '../../errors/TaskCliError.js';
import type { CliContext } from '../CliContext.js';

export function registerHookCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('hook', { hidden: true })
    .description('Gitフックから呼び出す内部コマンド')
    .command('commit-msg')
    .argument('<file>', 'コミットメッセージのファイル')
    .action(async (file: string) => {
      try {
        const service = await context.services.createCommitHookService();
        await service?.appendTaskId(resolve(context.cwd, file));
      } catch (error) {
        // コミットを妨げないよう、失敗は警告にとどめて正常終了する
        const reason = error instanceof Error ? error.message : String(error);
        const hint = error instanceof TaskCliError ? `\n${error.hint}` : '';
        context.warn(`Task-Idを追記できませんでした: ${reason}${hint}`);
      }
    });
}
