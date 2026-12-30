import { TaskCliError } from './TaskCliError.js';

export class NotInitializedError extends TaskCliError {
  constructor() {
    super('初期化されていません', '`task init` を実行してください');
    this.name = 'NotInitializedError';
  }
}
