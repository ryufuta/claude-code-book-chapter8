import { TaskCliError } from '../errors/TaskCliError.js';
import { paint, sanitize } from './style.js';

interface ErrorOutput {
  write(text: string): void;
  color: boolean;
  /** true の場合はスタックトレースを表示する */
  debug: boolean;
}

const DEFAULT_OUTPUT: ErrorOutput = {
  write: (text) => process.stderr.write(text),
  color: false,
  debug: false,
};

/** エラーを表示して終了コードを返す */
export function handleError(
  error: unknown,
  output: ErrorOutput = DEFAULT_OUTPUT
): number {
  if (error instanceof Error && error.name === 'AbortError') {
    output.write('\n中断しました\n');
    return 130;
  }
  const isExplainable = error instanceof TaskCliError;
  const message = error instanceof Error ? error.message : String(error);
  const prefix = isExplainable ? 'エラー' : '予期しないエラー';
  output.write(
    `${paint('red', `${prefix}: ${sanitize(message)}`, output.color)}\n`
  );
  if (isExplainable) output.write(`${sanitize(error.hint)}\n`);
  if (output.debug && error instanceof Error) {
    output.write(`${error.stack}\n`);
    if (error.cause instanceof Error) output.write(`${error.cause.stack}\n`);
  }
  return 1;
}
