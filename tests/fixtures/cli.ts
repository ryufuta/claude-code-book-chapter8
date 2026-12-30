import { spawnSync } from 'node:child_process';
import { chmod, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';

export const CLI_PATH = resolve('dist/index.js');

/** Gitフックから `task` を呼び出せるように、PATHに置くスクリプトを作る */
export async function createCliEnv(binDir: string): Promise<NodeJS.ProcessEnv> {
  const script = join(binDir, 'task');
  const node = process.execPath.replaceAll('\\', '/');
  const cli = CLI_PATH.replaceAll('\\', '/');
  await writeFile(script, `#!/bin/sh\nexec "${node}" "${cli}" "$@"\n`);
  await chmod(script, 0o755);
  // Windowsの環境変数名は大文字小文字を区別しないため、実際の名前を使う
  const pathKey =
    Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ??
    'PATH';
  return {
    ...process.env,
    [pathKey]: `${binDir}${delimiter}${process.env[pathKey]}`,
  };
}

export function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv
) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
  return {
    code: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}
