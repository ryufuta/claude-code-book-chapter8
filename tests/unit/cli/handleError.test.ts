import { handleError } from '../../../src/cli/handleError.js';
import { TaskNotFoundError } from '../../../src/errors/TaskNotFoundError.js';

function capture(error: unknown, debug = false) {
  let text = '';
  const code = handleError(error, {
    write: (chunk) => (text += chunk),
    color: false,
    debug,
  });
  return { code, text };
}

describe('handleError', () => {
  it('説明できるエラーは原因と対処方法を表示する', () => {
    const { code, text } = capture(new TaskNotFoundError(9));
    expect(code).toBe(1);
    expect(text).toContain('タスク #9 が見つかりません');
    expect(text).toContain('task list --all');
  });

  it('予期しないエラーは、デバッグ時だけスタックトレースを表示する', () => {
    const error = new Error('boom', { cause: new Error('root') });
    expect(capture(error).text).not.toContain(' at ');
    expect(capture(error, true).text).toContain(' at ');
    expect(capture('文字列').code).toBe(1);
  });

  it('AbortErrorは130になる', () => {
    const error = new Error('aborted');
    error.name = 'AbortError';
    expect(capture(error).code).toBe(130);
  });
});
