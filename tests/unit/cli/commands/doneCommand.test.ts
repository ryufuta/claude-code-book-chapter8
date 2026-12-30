import { ValidationError } from '../../../../src/errors/ValidationError.js';
import { setupCli } from '../../../fixtures/cliContext.js';

describe('done', () => {
  it('結果を表示する', async () => {
    const { run, out } = setupCli();
    await run('done', '1');
    expect(out.join('\n')).toContain('タスクを完了しました');
  });

  it('不正なIDはサービスを呼ばずにエラーになる', async () => {
    const { run, tasks } = setupCli();
    await expect(run('done', '#1')).rejects.toThrow(ValidationError);
    expect(tasks.complete).not.toHaveBeenCalled();
  });
});
