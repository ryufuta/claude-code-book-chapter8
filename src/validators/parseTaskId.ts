import { ValidationError } from '../errors/ValidationError.js';

export function parseTaskId(value: string): number {
  const id = Number(value);
  if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(id)) {
    throw new ValidationError(
      'IDは1以上の整数で指定してください',
      '例: `task show 1`'
    );
  }
  return id;
}
