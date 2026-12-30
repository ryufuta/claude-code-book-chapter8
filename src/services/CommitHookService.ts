import type { GitClient } from '../git/GitClient.js';
import type { TaskRepository } from '../repositories/TaskRepository.js';

export class CommitHookService {
  constructor(
    private readonly repository: TaskRepository,
    private readonly git: GitClient
  ) {}

  async appendTaskId(messageFile: string): Promise<void> {
    const branch = await this.git.getCurrentBranch();
    if (branch === null) return;
    const { tasks } = await this.repository.read();
    const task = tasks.find((candidate) => candidate.branch === branch);
    if (!task) return;
    // 空のメッセージに追記すると、Gitが中止するはずのコミットが成立してしまう
    if ((await this.git.getMessageBody(messageFile)) === '') return;
    await this.git.addTrailer(messageFile, 'Task-Id', String(task.id));
  }
}
