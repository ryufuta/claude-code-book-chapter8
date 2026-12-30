import { ValidationError } from '../errors/ValidationError.js';

const MAX_TITLE_LENGTH = 200;
// 制御文字に加え、改行として扱われる U+2028 と U+2029 も拒否する
const FORBIDDEN_CHARACTERS = /[\p{Cc}\u2028\u2029]/u;

/** 前後の空白を除いたタイトルを返す。長さはコードポイント数で数える */
export function validateTitle(title: string): string {
  const trimmed = title.trim();
  const length = [...trimmed].length;
  if (
    length === 0 ||
    length > MAX_TITLE_LENGTH ||
    FORBIDDEN_CHARACTERS.test(trimmed)
  ) {
    throw new ValidationError(
      `タイトルは改行を含まない1〜${MAX_TITLE_LENGTH}文字で入力してください`,
      '例: `task add "ログイン機能の実装"`'
    );
  }
  return trimmed;
}
