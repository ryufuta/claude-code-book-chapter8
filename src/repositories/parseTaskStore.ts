import { StorageError } from '../errors/StorageError.js';
import type { Task, TaskStatus, TaskStore } from '../types/Task.js';
import { isTaskBranchName } from '../validators/isTaskBranchName.js';

const CURRENT_SCHEMA_VERSION = 1;
const STATUSES: readonly TaskStatus[] = [
  'open',
  'in_progress',
  'completed',
  'archived',
];
const RECOVERY_HINT =
  '`.task/tasks.json.bak` の内容を確認し、`.task/tasks.json` にコピーしてください';

/** 保存データを検証する。不正なデータは上書きさせないため例外にする */
export function parseTaskStore(json: string): TaskStore {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    throw corrupted('JSONとして読み込めません', error);
  }
  if (!isRecord(data)) throw corrupted('形式が不正です');
  assertSupportedVersion(data.schemaVersion);

  const { nextId, tasks } = data;
  if (!isPositiveInteger(nextId) || !Array.isArray(tasks)) {
    throw corrupted('nextIdまたはtasksが不正です');
  }
  const parsed = tasks.map(parseTask);
  assertUnique(parsed.map((task) => task.id));
  assertUnique(parsed.flatMap((task) => task.branch ?? []));
  if (parsed.some((task) => task.id >= nextId)) {
    throw corrupted('nextIdが既存のID以下です');
  }
  return { schemaVersion: CURRENT_SCHEMA_VERSION, nextId, tasks: parsed };
}

function assertSupportedVersion(version: unknown): void {
  if (version === CURRENT_SCHEMA_VERSION) return;
  if (typeof version === 'number' && version > CURRENT_SCHEMA_VERSION) {
    throw new StorageError(
      '.task/tasks.json は新しい形式で保存されています',
      'TaskCLIを更新してください'
    );
  }
  throw corrupted('schemaVersionが不正です');
}

function parseTask(value: unknown): Task {
  if (!isRecord(value)) throw corrupted('タスクの形式が不正です');
  const { id, title, description, status, branch } = value;
  const { createdAt, updatedAt, completedAt } = value;
  if (
    !isPositiveInteger(id) ||
    typeof title !== 'string' ||
    !isNullableString(description) ||
    !isStatus(status) ||
    !isNullableString(branch) ||
    (branch !== null && !isTaskBranchName(branch, id)) ||
    !isDate(createdAt) ||
    !isDate(updatedAt) ||
    !(completedAt === null || isDate(completedAt))
  ) {
    throw corrupted('タスクの項目が不正です');
  }
  return {
    id,
    title,
    description,
    status,
    branch,
    createdAt,
    updatedAt,
    completedAt,
  };
}

function corrupted(reason: string, cause?: unknown): StorageError {
  return new StorageError(
    `.task/tasks.json が破損しています(${reason})`,
    RECOVERY_HINT,
    { cause }
  );
}

function assertUnique(values: (number | string)[]): void {
  if (new Set(values).size !== values.length) {
    throw corrupted('IDまたはブランチが重複しています');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isStatus(value: unknown): value is TaskStatus {
  return STATUSES.includes(value as TaskStatus);
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
