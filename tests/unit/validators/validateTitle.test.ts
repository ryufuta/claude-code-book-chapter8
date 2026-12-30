import { ValidationError } from '../../../src/errors/ValidationError.js';
import { isTaskBranchName } from '../../../src/validators/isTaskBranchName.js';
import { parseTaskId } from '../../../src/validators/parseTaskId.js';
import { validateSlug } from '../../../src/validators/validateSlug.js';
import { validateTitle } from '../../../src/validators/validateTitle.js';

describe('validateTitle', () => {
  it('前後の空白を除いたタイトルを返す', () => {
    expect(validateTitle('  修正  ')).toBe('修正');
  });

  it('200コードポイントは受け付ける', () => {
    expect(validateTitle('𠮷'.repeat(200))).toHaveLength(400);
  });

  it.each(['', '   ', 'a'.repeat(201), 'a\nb', 'a\u001bb', 'a\u2028b'])(
    '%j はValidationErrorになる',
    (title) => {
      expect(() => validateTitle(title)).toThrow(ValidationError);
    }
  );
});

describe('parseTaskId', () => {
  it('正の整数を数値にする', () => {
    expect(parseTaskId('12')).toBe(12);
  });

  it.each(['0', '-1', '#1', '1.5', '01', 'a', '', '99999999999999999999'])(
    '%j はValidationErrorになる',
    (value) => {
      expect(() => parseTaskId(value)).toThrow(ValidationError);
    }
  );
});

describe('validateSlug', () => {
  it('小文字の英数字とハイフンを受け付ける', () => {
    expect(validateSlug('user-auth2')).toBe('user-auth2');
  });

  it.each(['', 'A', '-a', 'a-', 'a--b', 'a b', '../x', 'a'.repeat(51)])(
    '%j はValidationErrorになる',
    (slug) => {
      expect(() => validateSlug(slug)).toThrow(ValidationError);
    }
  );
});

describe('isTaskBranchName', () => {
  it.each([
    ['feature/task-1', true],
    ['feature/task-1-a-b', true],
    ['feature/task-10', false],
    ['feature/task-1-', false],
    ['main', false],
    ['--force', false],
  ])('%s の判定は %s になる', (name, expected) => {
    expect(isTaskBranchName(name, 1)).toBe(expected);
  });
});
