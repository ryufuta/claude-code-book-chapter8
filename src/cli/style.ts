import { styleText } from 'node:util';

export type Color = 'red' | 'yellow' | 'green' | 'gray';

/** 色の要否は出力先ごとに呼び出し側で判定する */
export function paint(color: Color, text: string, enabled: boolean): string {
  return enabled ? styleText(color, text, { validateStream: false }) : text;
}

/** 端末エスケープの混入を防ぐため、改行以外の制御文字を取り除く */
export function sanitize(text: string): string {
  return text.replace(/[^\P{Cc}\n]/gu, '');
}
