import { Command } from 'commander';
import type { CliContext } from './CliContext.js';
import { registerAddCommand } from './commands/addCommand.js';
import { registerArchiveCommand } from './commands/archiveCommand.js';
import { registerDeleteCommand } from './commands/deleteCommand.js';
import { registerDoneCommand } from './commands/doneCommand.js';
import { registerHookCommand } from './commands/hookCommand.js';
import { registerInitCommand } from './commands/initCommand.js';
import { registerListCommand } from './commands/listCommand.js';
import { registerShowCommand } from './commands/showCommand.js';
import { registerStartCommand } from './commands/startCommand.js';

const COMMANDS = [
  registerInitCommand,
  registerAddCommand,
  registerListCommand,
  registerShowCommand,
  registerStartCommand,
  registerDoneCommand,
  registerArchiveCommand,
  registerDeleteCommand,
  registerHookCommand,
];

export function createProgram(context: CliContext, version: string): Command {
  const program = new Command();
  // exitOverride はサブコマンドの作成前に設定しないと引き継がれない
  program
    .name('task')
    .description('Gitと一体化したタスク管理ツール')
    .version(version)
    .exitOverride();
  COMMANDS.forEach((register) => register(program, context));
  program.commands.forEach((command) => {
    command.showHelpAfterError(
      `(使い方は task ${command.name()} --help で確認できます)`
    );
  });
  program.showHelpAfterError('(使い方は task --help で確認できます)');
  return program;
}
