import { stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { StorageError } from '../errors/StorageError.js';

/** 上位ディレクトリをたどって .task/ のある場所を返す */
export async function findProjectRoot(cwd: string): Promise<string | null> {
  let current = resolve(cwd);
  for (;;) {
    if ((await statIfExists(join(current, '.task')))?.isDirectory()) {
      return current;
    }
    // 別のリポジトリのタスクを操作しないよう、.git を検索の境界にする
    if (await statIfExists(join(current, '.git'))) return null;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

async function statIfExists(path: string) {
  try {
    return await stat(path);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw new StorageError(
      `${path} を確認できません`,
      'アクセス権を確認してください',
      { cause: error }
    );
  }
}
