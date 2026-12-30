export type HookSetupResult =
  | 'installed'
  | 'already_installed'
  | 'manual_required'
  | 'no_git';
