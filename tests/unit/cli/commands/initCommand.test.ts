import { setupCli } from '../../../fixtures/cliContext.js';

describe('init', () => {
  it.each([
    [{ hook: 'installed' }, 'フックは設定しました'],
    [{ hook: 'already_installed', created: false }, '初期化済みです'],
    [{ hook: 'no_git' }, 'Gitリポジトリ外'],
    [
      { hook: 'manual_required', hookFile: '/repo/hooks/commit-msg' },
      'chmod +x',
    ],
    [
      { hook: 'manual_required', hookFile: '/repo/.husky/commit-msg' },
      'task hook commit-msg "$1" || true',
    ],
  ] as const)('%o の結果を表示する', async (result, expected) => {
    const { run, out, errors, init } = setupCli();
    Object.assign(init, result);
    await run('init');
    expect([...out, ...errors].join('\n')).toContain(expected);
  });
});
