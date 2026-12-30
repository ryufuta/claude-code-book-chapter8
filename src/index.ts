#!/usr/bin/env node
import { createRequire } from 'node:module';
import { CommanderError } from 'commander';
import type { CliContext } from './cli/CliContext.js';
import { confirm } from './cli/confirm.js';
import { createProgram } from './cli/createProgram.js';
import { handleError } from './cli/handleError.js';
import type { ServiceFactory } from './cli/ServiceFactory.js';
import { paint, sanitize } from './cli/style.js';
import { TaskFormatter } from './cli/TaskFormatter.js';
import { NotInitializedError } from './errors/NotInitializedError.js';
import { GitClient } from './git/GitClient.js';
import { GitSetupRepository } from './git/GitSetupRepository.js';
import { findProjectRoot } from './repositories/findProjectRoot.js';
import { TaskRepository } from './repositories/TaskRepository.js';
import { CommitHookService } from './services/CommitHookService.js';
import { ProjectService } from './services/ProjectService.js';
import { TaskService } from './services/TaskService.js';

const useColor = (stream: NodeJS.WriteStream) =>
  stream.isTTY === true && !process.env.NO_COLOR;

function warn(message: string): void {
  const text = `警告: ${sanitize(message)}`;
  process.stderr.write(`${paint('yellow', text, useColor(process.stderr))}\n`);
}

const createRepository = (rootDir: string) => new TaskRepository(rootDir, warn);

const services: ServiceFactory = {
  createProjectService: () =>
    new ProjectService(
      new GitClient(process.cwd()),
      new GitSetupRepository(),
      createRepository
    ),
  async createTaskService() {
    const root = await findProjectRoot(process.cwd());
    if (root === null) throw new NotInitializedError();
    return new TaskService(createRepository(root), new GitClient(root));
  },
  async createCommitHookService() {
    const root = await findProjectRoot(process.cwd());
    if (root === null) return null;
    return new CommitHookService(createRepository(root), new GitClient(root));
  },
};

const context: CliContext = {
  services,
  formatter: new TaskFormatter({ color: useColor(process.stdout) }),
  cwd: process.cwd(),
  isInteractive: process.stdin.isTTY === true,
  confirm: (message) => confirm(message),
  print: (text) => process.stdout.write(`${text}\n`),
  warn,
};

// `task list | head` のように出力先が先に閉じた場合は、エラーにしない
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') throw error;
});

const { version } = createRequire(import.meta.url)('../package.json') as {
  version: string;
};

try {
  await createProgram(context, version).parseAsync(process.argv);
} catch (error) {
  // 引数の誤りやヘルプの表示は、Commanderが出力済み
  const code =
    error instanceof CommanderError
      ? Math.min(error.exitCode, 1)
      : handleError(error, {
          write: (text) => process.stderr.write(text),
          color: useColor(process.stderr),
          debug: process.env.TASKCLI_DEBUG === '1',
        });
  // Ctrl+Cを受けた場合の130は、後から起きたエラーで上書きしない
  if (process.exitCode !== 130) process.exitCode = code;
}
