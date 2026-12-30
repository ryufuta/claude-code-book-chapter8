import { TaskFormatter } from '../../../src/cli/TaskFormatter.js';
import { buildTask } from '../../fixtures/buildTask.js';

const plain = new TaskFormatter({ color: false });

describe('TaskFormatter', () => {
  describe('formatList', () => {
    it('全角文字を含んでも列がそろい、現在のタスクに*が付く', () => {
      const tasks = [
        buildTask({
          title: 'ユーザー認証機能の実装',
          status: 'in_progress',
          branch: 'feature/task-1',
        }),
        buildTask({ id: 2, title: 'Initial setup' }),
      ];
      expect(plain.formatList(tasks, 'feature/task-1')).toBe(
        [
          '   ID  Status       Title                   Branch',
          '*  1   in_progress  ユーザー認証機能の実装  feature/task-1',
          '   2   open         Initial setup           -',
        ].join('\n')
      );
    });

    it('0件の場合は追加方法を案内する', () => {
      expect(plain.formatList([], null)).toContain('タスクはありません。');
    });

    it('アーカイブ済みだけの場合は --all を案内する', () => {
      const output = plain.formatList([], null, 3);
      expect(output).toContain('アーカイブ済み: 3件');
      expect(output).toContain('--all');
    });

    it('制御文字を除去し、色なしではエスケープを含まない', () => {
      const task = buildTask({ title: 'a\u001b[31mb', status: 'completed' });
      expect(plain.formatList([task], null)).not.toContain('\u001b');
    });

    it.each(['in_progress', 'completed', 'archived'] as const)(
      '色ありでは %s に色を付ける',
      (status) => {
        const colored = new TaskFormatter({ color: true });
        const task = buildTask({ status });
        expect(colored.formatList([task], null)).toContain('\u001b[');
      }
    );
  });

  describe('formatDetail', () => {
    it('全項目をローカル時刻で表示し、説明の改行を保つ', () => {
      const createdAt = new Date(2026, 0, 2, 3, 4).toISOString();
      const output = plain.formatDetail(
        buildTask({
          createdAt,
          description: '1行目\r\n2行目',
          branch: 'feature/task-1',
          completedAt: createdAt,
        })
      );
      expect(output).toContain('作成日時    2026-01-02 03:04');
      expect(output).toContain('説明        1行目\n            2行目');
      expect(output).toContain('ブランチ    feature/task-1');
    });

    it('未設定の項目は - にする', () => {
      expect(plain.formatDetail(buildTask())).toContain('説明        -');
    });
  });
});
