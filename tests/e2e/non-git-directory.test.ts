import { CLI_PATH, run } from '../fixtures/cli.js';
import { createTempDir, removeDir } from '../fixtures/tempRepo.js';

describe('Gitリポジトリ外での利用', () => {
  it('Git以外の操作は使え、startはエラーになる', async () => {
    const dir = await createTempDir();
    const task = (...args: string[]) =>
      run(process.execPath, [CLI_PATH, ...args], dir, process.env);
    try {
      expect(task('init').stderr).toContain('Gitリポジトリ外');
      expect(task('add', 'first').code).toBe(0);
      const list = task('list');
      expect(list.stdout).toContain('first');
      expect(list.stderr).toBe('');
      expect(task('start', '1').code).toBe(1);
      expect(task('done', '1').code).toBe(0);
      expect(task('archive', '1').code).toBe(0);
    } finally {
      await removeDir(dir);
    }
  });
});
