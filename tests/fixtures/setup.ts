import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// 開発者のGit設定や、実行元のリポジトリの影響を受けないようにする
const config = join(mkdtempSync(join(tmpdir(), 'taskcli-config-')), 'config');
writeFileSync(
  config,
  '[user]\n\tname = Test\n\temail = test@example.com\n[commit]\n\tgpgsign = false\n'
);
process.env.GIT_CONFIG_GLOBAL = config;
process.env.GIT_CONFIG_NOSYSTEM = '1';
delete process.env.GIT_DIR;
delete process.env.GIT_WORK_TREE;
delete process.env.GIT_INDEX_FILE;
delete process.env.GIT_EDITOR;
