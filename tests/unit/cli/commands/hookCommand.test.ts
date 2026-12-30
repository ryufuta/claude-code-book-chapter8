import { GitError } from '../../../../src/errors/GitError.js';
import { setupCli } from '../../../fixtures/cliContext.js';

describe('hook commit-msg', () => {
  it('ファイルを絶対パスにして渡す', async () => {
    const { run, hook } = setupCli();
    await run('hook', 'commit-msg', 'MSG');
    expect(hook.appendTaskId).toHaveBeenCalledWith(
      expect.stringMatching(/repo[\\/]MSG$/)
    );
  });

  it.each([new GitError('失敗', '対処'), 'text'])(
    '失敗しても警告にとどめる',
    async (error) => {
      const { run, hook, errors } = setupCli();
      hook.appendTaskId.mockRejectedValue(error);
      await run('hook', 'commit-msg', 'MSG');
      expect(errors[0]).toContain('追記できませんでした');
    }
  );
});
