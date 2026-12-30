import type { CommitHookService } from '../services/CommitHookService.js';
import type { ProjectService } from '../services/ProjectService.js';
import type { TaskService } from '../services/TaskService.js';

/** 必要になった時点でサービスを組み立てる。--help では呼び出さない */
export interface ServiceFactory {
  createProjectService(): ProjectService;
  /** .task/ がなければ NotInitializedError */
  createTaskService(): Promise<TaskService>;
  /** .task/ がなければ null */
  createCommitHookService(): Promise<CommitHookService | null>;
}
