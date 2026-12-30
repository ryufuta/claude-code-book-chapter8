import { ValidationError } from '../../../../src/errors/ValidationError.js';
import { setupCli } from '../../../fixtures/cliContext.js';

describe('delete', () => {
  it('同意すると削除する', async () => {
    const { run, tasks } = setupCli();
    await run('delete', '1');
    expect(tasks.delete).toHaveBeenCalledWith(1);
  });

  it('同意しないと削除しない', async () => {
    const { run, tasks } = setupCli({ confirm: async () => false });
    await run('delete', '1');
    expect(tasks.delete).not.toHaveBeenCalled();
  });

  it('対話できない環境では --yes が必要', async () => {
    const { run, tasks, context } = setupCli({ isInteractive: false });
    await expect(run('delete', '1')).rejects.toThrow(ValidationError);
    expect(tasks.delete).not.toHaveBeenCalled();
    await run('delete', '1', '--yes');
    expect(tasks.delete).toHaveBeenCalled();
    expect(context.confirm).not.toHaveBeenCalled();
  });
});
