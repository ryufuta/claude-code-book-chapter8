import { setupCli } from '../../../fixtures/cliContext.js';

describe('show', () => {
  it('結果を表示する', async () => {
    const { run, out } = setupCli();
    await run('show', '1');
    expect(out.join('\n')).toContain('ステータス');
  });
});
