import { generateBranchName } from '../../../src/services/generateBranchName.js';

describe('generateBranchName', () => {
  it.each([
    ['Initial setup', 'feature/task-1-initial-setup'],
    ['ユーザー認証機能の実装', 'feature/task-1'],
    ['OAuth2 認証の追加', 'feature/task-1-oauth2'],
    [`${'a'.repeat(49)} b`, `feature/task-1-${'a'.repeat(49)}`],
  ])('%s から %s を生成する', (title, expected) => {
    expect(generateBranchName(1, title)).toBe(expected);
  });
});
