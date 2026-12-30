import { basename, dirname, join } from 'node:path';
import type { GitClient } from '../git/GitClient.js';
import type { GitSetupRepository } from '../git/GitSetupRepository.js';
import type { TaskRepository } from '../repositories/TaskRepository.js';
import type { HookSetupResult } from '../types/HookSetupResult.js';

export interface InitResult {
  rootDir: string;
  /** false の場合は初期化済み */
  created: boolean;
  hook: HookSetupResult;
  /** 手動設定で編集するファイル */
  hookFile: string | null;
}

export class ProjectService {
  constructor(
    private readonly git: GitClient,
    private readonly gitSetup: GitSetupRepository,
    private readonly createRepository: (rootDir: string) => TaskRepository
  ) {}

  async initialize(cwd: string): Promise<InitResult> {
    const gitRoot = await this.git.getRootDir();
    const rootDir = gitRoot ?? cwd;
    const created = await this.createRepository(rootDir).initialize();
    if (gitRoot === null) {
      return { rootDir, created, hook: 'no_git', hookFile: null };
    }
    const excludeFile = await this.git.getGitPath('info/exclude');
    await this.gitSetup.addExclude(excludeFile, '.task/');
    return { rootDir, created, ...(await this.setUpHook()) };
  }

  private async setUpHook(): Promise<{
    hook: HookSetupResult;
    hookFile: string;
  }> {
    const hooksPath = await this.git.getHooksPath();
    if (hooksPath === null) {
      const hookFile = await this.git.getGitPath('hooks/commit-msg');
      return { hook: await this.gitSetup.installHook(hookFile), hookFile };
    }
    // core.hooksPath は利用者の管理下にあるため、書き換えずに確認だけする
    const directory = resolveHooksDirectory(hooksPath);
    const hookFile = join(directory, 'commit-msg');
    // Husky 9 は sh で読み込むため、実行権限を必要としない
    const isConfigured = await this.gitSetup.hasHookCommand(hookFile, {
      requireExecutable: directory === hooksPath,
    });
    const hook = isConfigured ? 'already_installed' : 'manual_required';
    return { hook, hookFile };
  }
}

/** Husky 9 の `.husky/_` は生成物のため、利用者が編集する `.husky` を対象にする */
function resolveHooksDirectory(hooksPath: string): string {
  const isHusky =
    basename(hooksPath) === '_' && basename(dirname(hooksPath)) === '.husky';
  return isHusky ? dirname(hooksPath) : hooksPath;
}
