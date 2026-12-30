import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GitError } from '../../src/errors/GitError.js';
import { GitSetupRepository } from '../../src/git/GitSetupRepository.js';
import { createTempDir, removeDir } from '../fixtures/tempRepo.js';

const setup = new GitSetupRepository();
let dir: string;
let hook: string;

beforeEach(async () => {
  dir = await createTempDir();
  hook = join(dir, 'hooks', 'commit-msg');
  await mkdir(join(dir, 'hooks'));
});
afterEach(() => removeDir(dir));

describe('GitSetupRepository', () => {
  it('除外設定を1回だけ追記する', async () => {
    const exclude = join(dir, 'info', 'exclude');
    await setup.addExclude(exclude, '.task/');
    await writeFile(exclude, 'a');
    await setup.addExclude(exclude, '.task/');
    await setup.addExclude(exclude, '.task/');
    expect(await readFile(exclude, 'utf8')).toBe('a\n.task/\n');
  });

  it('フックを作成し、再実行では設定済みになる', async () => {
    expect(await setup.installHook(hook)).toBe('installed');
    expect(await setup.installHook(hook)).toBe('already_installed');
    expect(await setup.hasHookCommand(hook, { requireExecutable: true })).toBe(
      true
    );
    if (process.platform !== 'win32') {
      expect((await stat(hook)).mode & 0o111).not.toBe(0);
    }
  });

  it('利用者が追記した管理下のフックは上書きしない', async () => {
    await setup.installHook(hook);
    const edited = (await readFile(hook, 'utf8')).replace(
      'exit 0',
      'npm run my-check'
    );
    await writeFile(hook, edited);
    expect(await setup.installHook(hook)).toBe('already_installed');
    expect(await readFile(hook, 'utf8')).toBe(edited);
  });

  it.skipIf(process.platform === 'win32')(
    '実行権限のないフックは設定済みとしない',
    async () => {
      await writeFile(hook, 'task hook commit-msg "$1" || true\n', {
        mode: 0o644,
      });
      expect(await setup.installHook(hook)).toBe('manual_required');
      expect(
        await setup.hasHookCommand(hook, { requireExecutable: true })
      ).toBe(false);
      // Huskyは sh で実行するため、実行権限を必要としない
      expect(
        await setup.hasHookCommand(hook, { requireExecutable: false })
      ).toBe(true);
    }
  );

  it.each([
    ['#!/bin/sh\nnpm run lint\n', 'manual_required'],
    ['# task hook commit-msg\n', 'manual_required'],
    ['#!/bin/sh\ntask hook commit-msg "$1" || true\n', 'already_installed'],
  ])('既存のフック %j は変更しない', async (content, expected) => {
    await writeFile(hook, content, { mode: 0o755 });
    expect(await setup.installHook(hook)).toBe(expected);
    expect(await readFile(hook, 'utf8')).toBe(content);
  });

  it('読み書きできない場合はGitErrorになる', async () => {
    await expect(setup.installHook(dir)).rejects.toThrow(GitError);
  });
});
