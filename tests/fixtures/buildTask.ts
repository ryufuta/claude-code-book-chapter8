import type { Task, TaskStore } from '../../src/types/Task.js';

export function buildTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: 'タスク',
    description: null,
    status: 'open',
    branch: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

export function buildStore(tasks: Task[] = []): TaskStore {
  const nextId = Math.max(0, ...tasks.map((task) => task.id)) + 1;
  return { schemaVersion: 1, nextId, tasks };
}
