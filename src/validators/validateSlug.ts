import { ValidationError } from '../errors/ValidationError.js';

export const MAX_SLUG_LENGTH = 50;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

export function validateSlug(slug: string): string {
  if (!isValidSlug(slug)) {
    throw new ValidationError(
      `slugは小文字の英数字とハイフンで、${MAX_SLUG_LENGTH}文字以内で指定してください`,
      '例: `user-authentication`'
    );
  }
  return slug;
}
