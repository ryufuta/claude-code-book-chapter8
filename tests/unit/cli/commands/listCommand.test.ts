import { setupCli } from '../../../fixtures/cliContext.js';

describe('list', () => {
  it('--all を渡し、警告を表示する', async () => {
    const { run, tasks, errors } = setupCli();
    await run('list', '--all');
    expect(tasks.list).toHaveBeenCalledWith({ includeArchived: true });
    expect(errors).toEqual(['w']);
  });
});
