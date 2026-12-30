import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { StorageError } from '../errors/StorageError.js';
import { TaskCliError } from '../errors/TaskCliError.js';
import type { TaskStore } from '../types/Task.js';
import { parseTaskStore } from './parseTaskStore.js';

const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const LOCK_STALE_MS = 10_000;
const LOCK_RETRY_INTERVAL_MS = 100;
const LOCK_RETRY_COUNT = 30;
const RENAME_RETRY_COUNT = 5;
const INTERRUPTED_EXIT_CODE = 130;

export class TaskRepository {
  private readonly directory: string;
  private readonly dataFile: string;
  private readonly backupFile: string;
  private readonly lockPath: string;

  constructor(
    rootDir: string,
    private readonly onWarning: (message: string) => void = () => {}
  ) {
    this.directory = join(rootDir, '.task');
    this.dataFile = join(this.directory, 'tasks.json');
    this.backupFile = `${this.dataFile}.bak`;
    this.lockPath = join(this.directory, 'tasks.lock');
  }

  /**
   * 空のデータを作成する。既に存在する場合は検証だけを行い false を返す。
   * tasks.json がなくバックアップだけがある場合は StorageError
   */
  async initialize(): Promise<boolean> {
    await this.wrapIoError(this.directory, () =>
      mkdir(this.directory, { recursive: true, mode: DIRECTORY_MODE })
    );
    return this.withLock(async (assertLocked) => {
      const current = await this.readIfExists(this.dataFile);
      if (current !== null) {
        parseTaskStore(current);
        return false;
      }
      if ((await this.readIfExists(this.backupFile)) !== null) {
        throw this.missingDataError(true);
      }
      const empty: TaskStore = { schemaVersion: 1, nextId: 1, tasks: [] };
      await this.writeAtomically(this.dataFile, serialize(empty), assertLocked);
      return true;
    });
  }

  async read(): Promise<TaskStore> {
    return parseTaskStore(await this.readRaw());
  }

  /** ロック中に読み込み、変更関数を適用して保存する */
  async update<T>(mutate: (store: TaskStore) => Promise<T> | T): Promise<T> {
    return this.withLock(async (assertLocked) => {
      const raw = await this.readRaw();
      const store = parseTaskStore(raw);
      const before = serialize(store);
      const result = await mutate(store);
      const after = serialize(store);
      if (after !== before) {
        await this.writeAtomically(this.backupFile, raw, assertLocked);
        await this.writeAtomically(this.dataFile, after, assertLocked);
      }
      return result;
    });
  }

  private async withLock<T>(
    action: (assertLocked: () => void) => Promise<T>
  ): Promise<T> {
    let compromised: Error | null = null;
    const release = await this.acquireLock((error) => {
      compromised = error;
    });
    // Ctrl+Cで保存の途中終了を避け、ロックを解除してから130で終了する
    const onInterrupt = () => {
      process.exitCode = INTERRUPTED_EXIT_CODE;
    };
    process.on('SIGINT', onInterrupt);
    try {
      return await action(() => {
        if (compromised) {
          throw new StorageError(
            'ロックが失われたため、保存を中止しました',
            'もう一度実行してください',
            { cause: compromised }
          );
        }
      });
    } finally {
      try {
        await release();
      } catch {
        // 保存は完了しているため、解除の失敗で処理を失敗にはしない
        this.onWarning(`ロックを解除できませんでした: ${this.lockPath}`);
      }
      process.off('SIGINT', onInterrupt);
    }
  }

  private async acquireLock(
    onCompromised: (error: Error) => void
  ): Promise<() => Promise<void>> {
    // 起動時間を抑えるため、更新するときだけ読み込む
    const { default: lockfile } = await import('proper-lockfile');
    try {
      return await lockfile.lock(this.dataFile, {
        lockfilePath: this.lockPath,
        realpath: false,
        stale: LOCK_STALE_MS,
        retries: {
          retries: LOCK_RETRY_COUNT,
          factor: 1,
          minTimeout: LOCK_RETRY_INTERVAL_MS,
          maxTimeout: LOCK_RETRY_INTERVAL_MS,
        },
        onCompromised,
      });
    } catch (error) {
      throw new StorageError(
        `ロックを取得できません: ${this.lockPath}`,
        '他の `task` コマンドの終了を待つか、約10秒後に再実行してください',
        { cause: error }
      );
    }
  }

  private async readRaw(): Promise<string> {
    const content = await this.readIfExists(this.dataFile);
    if (content !== null) return content;
    const hasBackup = (await this.readIfExists(this.backupFile)) !== null;
    throw this.missingDataError(hasBackup);
  }

  private missingDataError(hasBackup: boolean): StorageError {
    return new StorageError(
      `${this.dataFile} がありません`,
      hasBackup
        ? `${this.backupFile} の内容を確認し、tasks.json にコピーしてください`
        : '`task init` を実行してください'
    );
  }

  private async readIfExists(path: string): Promise<string | null> {
    return this.wrapIoError(path, async () => {
      try {
        return await readFile(path, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    });
  }

  private async writeAtomically(
    path: string,
    content: string,
    assertLocked: () => void
  ): Promise<void> {
    const temporary = `${path}.${randomUUID()}.tmp`;
    await this.wrapIoError(path, async () => {
      try {
        const handle = await open(temporary, 'wx', FILE_MODE);
        try {
          await handle.writeFile(content, 'utf8');
          await handle.sync();
        } finally {
          await handle.close();
        }
        assertLocked();
        await renameWithRetry(temporary, path);
      } finally {
        await rm(temporary, { force: true });
      }
    });
  }

  private async wrapIoError<T>(
    path: string,
    action: () => Promise<T>
  ): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (error instanceof TaskCliError) throw error;
      throw new StorageError(
        `${path} の読み書きに失敗しました: ${(error as Error).message}`,
        'アクセス権と空き容量を確認して、再実行してください',
        { cause: error }
      );
    }
  }
}

function serialize(store: TaskStore): string {
  return `${JSON.stringify(store, null, 2)}\n`;
}

/** Windowsではウイルス対策ソフトなどで一時的に失敗することがある */
async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      const isTemporary = code === 'EPERM' || code === 'EBUSY';
      if (!isTemporary || attempt >= RENAME_RETRY_COUNT) throw error;
      await sleep(LOCK_RETRY_INTERVAL_MS);
    }
  }
}
