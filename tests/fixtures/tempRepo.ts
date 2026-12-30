import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function createTempDir(): Promise<string> {
  // macOSの一時ディレクトリはシンボリックリンクのため、実体のパスにそろえる
  return realpath(await mkdtemp(join(tmpdir(), 'taskcli-')));
}

export function removeDir(path: string): Promise<void> {
  return rm(path, { recursive: true, force: true, maxRetries: 3 });
}

export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

export async function createTempRepo(options = { commit: true }) {
  const dir = await createTempDir();
  git(dir, 'init', '--quiet', '--initial-branch=main');
  if (options.commit) {
    git(dir, 'commit', '--quiet', '--allow-empty', '-m', 'initial');
  }
  return dir;
}
