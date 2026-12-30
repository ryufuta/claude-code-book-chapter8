/** 利用者に原因と対処方法を説明できるエラーの基底クラス */
export class TaskCliError extends Error {
  constructor(
    message: string,
    readonly hint: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = 'TaskCliError';
  }
}
