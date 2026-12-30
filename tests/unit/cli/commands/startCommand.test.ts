import { setupCli } from '../../../fixtures/cliContext.js';

describe('start', () => {
  it('結果を表示する', async () => {
    const { run, out } = setupCli();
    await run('start', '1');
    expect(out.join('\n')).toContain('タスクを開始しました');
  });
});
