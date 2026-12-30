import { setupCli } from '../../../fixtures/cliContext.js';

describe('archive', () => {
  it('結果を表示する', async () => {
    const { run, out } = setupCli();
    await run('archive', '1');
    expect(out.join('\n')).toContain('タスクをアーカイブしました');
  });
});
