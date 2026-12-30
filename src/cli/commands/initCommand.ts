import { basename, dirname } from 'node:path';
import type { Command } from 'commander';
import type { InitResult } from '../../services/ProjectService.js';
import type { CliContext } from '../CliContext.js';

export function registerInitCommand(
  program: Command,
  context: CliContext
): void {
  program
    .command('init')
    .description('プロジェクトを初期化する')
    .action(async () => {
      const service = context.services.createProjectService();
      report(await service.initialize(context.cwd), context);
    });
}

function report(result: InitResult, context: CliContext): void {
  context.print(
    result.created
      ? `初期化しました: ${result.rootDir}`
      : `初期化済みです: ${result.rootDir}`
  );
  if (result.hook === 'no_git') {
    context.warn(
      'Gitリポジトリ外のため、Git連携(task start、Task-Idの追記)は使えません\n後で git init した場合は、task init を再実行してください'
    );
  } else if (result.hook === 'manual_required' && result.hookFile) {
    context.warn(manualSetupGuide(result.hookFile));
  } else {
    const state = result.hook === 'installed' ? '設定しました' : '設定済みです';
    context.print(`コミット連携用のGitフックは${state}`);
  }
  context.print('次の操作: task add "タイトル" でタスクを追加してください');
}

function manualSetupGuide(hookFile: string): string {
  const lines = [
    'Gitフックを自動で設定できません。次のファイルに1行を追加してください。',
    `ファイル: ${hookFile}`,
    '追加する行: task hook commit-msg "$1" || true',
    'exit や exec がある場合は、その行より前に追加してください。',
    'ファイルがない場合は作成してください。',
  ];
  if (basename(dirname(hookFile)) !== '.husky') {
    lines.push(
      'ファイルの先頭には #!/bin/sh を書き、実行権限(chmod +x)を付けてください。'
    );
  }
  lines.push('追加後に task init を再実行すると、設定を確認できます。');
  return lines.join('\n');
}
