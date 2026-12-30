import { TaskCliError } from './TaskCliError.js';

export class StorageError extends TaskCliError {
  constructor(message: string, hint: string, options?: ErrorOptions) {
    super(message, hint, options);
    this.name = 'StorageError';
  }
}
