import { vi } from 'vitest';
import type { CliContext } from '../../src/cli/CliContext.js';
import { createProgram } from '../../src/cli/createProgram.js';
import { TaskFormatter } from '../../src/cli/TaskFormatter.js';
import type { InitResult } from '../../src/services/ProjectService.js';
import { buildTask } from './buildTask.js';

/** サービスをモックにしてコマンドを実行する */
export function setupCli(overrides: Partial<CliContext> = {}) {
  const task = buildTask({ title: 'T', branch: 'feature/task-1' });
  const tasks = {
    create: vi.fn(async () => task),
    list: vi.fn(async () => ({
      tasks: [task],
      currentBranch: null,
      archivedCount: 0,
      warnings: ['w'],
    })),
    get: vi.fn(async () => task),
    start: vi.fn(async () => ({ task, warnings: ['w'] })),
    complete: vi.fn(async () => task),
    archive: vi.fn(async () => task),
    delete: vi.fn(async () => task),
  };
  const init: InitResult = {
    rootDir: '/repo',
    created: true,
    hook: 'installed',
    hookFile: null,
  };
  const project = { initialize: vi.fn(async () => init) };
  const hook = { appendTaskId: vi.fn(async () => {}) };
  const out: string[] = [];
  const errors: string[] = [];
  const context = {
    services: {
      createProjectService: () => project,
      createTaskService: async () => tasks,
      createCommitHookService: async () => hook,
    },
    formatter: new TaskFormatter({ color: false }),
    cwd: '/repo',
    isInteractive: true,
    confirm: vi.fn(async () => true),
    print: (text: string) => out.push(text),
    warn: (text: string) => errors.push(text),
    ...overrides,
  } as unknown as CliContext;
  const run = (...args: string[]) =>
    createProgram(context, '1.0.0').parseAsync(args, { from: 'user' });
  return { run, tasks, project, hook, out, errors, context, init };
}
