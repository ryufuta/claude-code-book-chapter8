import type { ServiceFactory } from './ServiceFactory.js';
import type { TaskFormatter } from './TaskFormatter.js';

export interface CliContext {
  services: ServiceFactory;
  formatter: TaskFormatter;
  cwd: string;
  /** 標準入力が端末かどうか */
  isInteractive: boolean;
  confirm(message: string): Promise<boolean>;
  /** 通常の結果を標準出力に表示する */
  print(text: string): void;
  /** 警告を標準エラー出力に表示する */
  warn(message: string): void;
}
