import { setupCli } from '../../../fixtures/cliContext.js';

describe('add', () => {
  it('説明を渡し、IDとタイトルを表示する', async () => {
    const { run, tasks, out } = setupCli();
    await run('add', 'T', '--description', 'd');
    expect(tasks.create).toHaveBeenCalledWith({ title: 'T', description: 'd' });
    expect(out).toEqual(['タスクを作成しました: #1 T']);
  });
});
