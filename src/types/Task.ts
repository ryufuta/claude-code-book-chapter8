export type TaskStatus = 'open' | 'in_progress' | 'completed' | 'archived';

export interface Task {
  id: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  branch: string | null;
  /** ISO 8601(UTC) */
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskStore {
  schemaVersion: 1;
  nextId: number;
  tasks: Task[];
}
