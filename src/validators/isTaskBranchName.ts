import { isValidSlug } from './validateSlug.js';

/** `feature/task-<id>` または `feature/task-<id>-<slug>` かを調べる */
export function isTaskBranchName(name: string, id: number): boolean {
  const base = `feature/task-${id}`;
  if (name === base) return true;
  return (
    name.startsWith(`${base}-`) && isValidSlug(name.slice(base.length + 1))
  );
}
