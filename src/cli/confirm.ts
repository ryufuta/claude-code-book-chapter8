import { createInterface } from 'node:readline/promises';

interface ConfirmStreams {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
}

/**
 * `y` か `yes` だけを同意とみなす。Ctrl+Cは AbortError になる。
 * 通常の結果と混ざらないよう、質問は標準エラー出力に表示する。
 */
export async function confirm(
  message: string,
  streams: ConfirmStreams = { input: process.stdin, output: process.stderr }
): Promise<boolean> {
  const readline = createInterface(streams);
  const abort = new AbortController();
  readline.once('SIGINT', () => abort.abort());
  // Ctrl+Dなどで入力が閉じた場合は、同意しなかったとみなす
  const closed = new Promise<string>((done) => {
    readline.once('close', () => done(''));
  });
  try {
    const question = readline.question(`${message} (y/N) `, {
      signal: abort.signal,
    });
    const answer = await Promise.race([question, closed]);
    return /^(y|yes)$/i.test(answer.trim());
  } finally {
    readline.close();
  }
}
