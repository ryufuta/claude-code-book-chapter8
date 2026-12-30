import { PassThrough } from 'node:stream';
import { confirm } from '../../../src/cli/confirm.js';

describe('confirm', () => {
  function ask(send: (input: PassThrough) => void) {
    // Ctrl+Cを解釈させるため、端末として扱う
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const output = Object.assign(new PassThrough(), { isTTY: true });
    output.resume();
    const answer = confirm('削除しますか?', { input, output });
    send(input);
    return answer;
  }

  it.each([
    ['y', true],
    ['YES', true],
    ['', false],
    ['n', false],
    ['yeah', false],
  ])('%j の回答は %s になる', async (text, expected) => {
    expect(await ask((input) => input.write(`${text}\r`))).toBe(expected);
  });

  it('Ctrl+CはAbortErrorになる', async () => {
    await expect(ask((input) => input.write('\u0003'))).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('入力が閉じた場合は同意しない', async () => {
    expect(await ask((input) => input.end())).toBe(false);
  });
});
