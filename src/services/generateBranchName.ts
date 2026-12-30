import { MAX_SLUG_LENGTH } from '../validators/validateSlug.js';

export function generateBranchName(id: number, source: string): string {
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '');

  return slug ? `feature/task-${id}-${slug}` : `feature/task-${id}`;
}
