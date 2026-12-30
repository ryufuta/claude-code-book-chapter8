import { chmod, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { GitError } from '../errors/GitError.js';
import type { HookSetupResult } from '../types/HookSetupResult.js';

const MANAGED_MARKER = '# managed-by: taskcli';
const HOOK_COMMAND = 'task hook commit-msg';
const HOOK_SCRIPT = `#!/bin/sh
${MANAGED_MARKER}
task hook commit-msg "$1" || echo "TaskCLI: Task-Idを追記できませんでした" >&2
exit 0
`;
const HOOK_MODE = 0o755;

export class GitSetupRepository {
  /** 登録済みの場合は何もしない */
  async addExclude(excludeFile: string, pattern: string): Promise<void> {
    await this.wrapError(excludeFile, async () => {
      const content = (await readIfExists(excludeFile)) ?? '';
      if (content.split(/\r?\n/).includes(pattern)) return;
      const separator = content === '' || content.endsWith('\n') ? '' : '\n';
      await mkdir(dirname(excludeFile), { recursive: true });
      await writeFile(excludeFile, `${content}${separator}${pattern}\n`);
    });
  }

  /** 上書きが必要な既存のフックは変更せず、manual_required を返す */
  async installHook(hookFile: string): Promise<HookSetupResult> {
    return this.wrapError(hookFile, async () => {
      const content = await readIfExists(hookFile);
      if (content === null) {
        await mkdir(dirname(hookFile), { recursive: true });
        await writeFile(hookFile, HOOK_SCRIPT, { flag: 'wx' });
        await chmod(hookFile, HOOK_MODE);
        return 'installed';
      }
      // 利用者が追記した内容を失わないよう、生成したままのフックだけを扱い直す
      if (content === HOOK_SCRIPT) {
        await chmod(hookFile, HOOK_MODE);
        return 'already_installed';
      }
      const isActive = callsHook(content) && (await isExecutable(hookFile));
      return isActive ? 'already_installed' : 'manual_required';
    });
  }

  /** フックに task hook commit-msg の記述があり、実行される状態かを調べる */
  async hasHookCommand(
    hookFile: string,
    options: { requireExecutable: boolean }
  ): Promise<boolean> {
    return this.wrapError(hookFile, async () => {
      if (!callsHook((await readIfExists(hookFile)) ?? '')) return false;
      return !options.requireExecutable || isExecutable(hookFile);
    });
  }

  private async wrapError<T>(
    path: string,
    action: () => Promise<T>
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw new GitError(
        `${path} を設定できません: ${(error as Error).message}`,
        'アクセス権を確認して、`task init` を再実行してください',
        { cause: error }
      );
    }
  }
}

/** Gitは実行権限のないフックを無視する。Windowsには実行権限がない */
async function isExecutable(path: string): Promise<boolean> {
  if (process.platform === 'win32') return true;
  return ((await stat(path)).mode & 0o111) !== 0;
}

function callsHook(content: string): boolean {
  return content
    .split('\n')
    .some(
      (line) => !line.trimStart().startsWith('#') && line.includes(HOOK_COMMAND)
    );
}

async function readIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
