import stringWidth from 'string-width';
import type { Task, TaskStatus } from '../types/Task.js';
import { paint, sanitize, type Color } from './style.js';

const STATUS_COLORS: Record<TaskStatus, Color | null> = {
  open: null,
  in_progress: 'yellow',
  completed: 'green',
  archived: 'gray',
};
const HEADERS = ['', 'ID', 'Status', 'Title', 'Branch'];
const STATUS_COLUMN = 2;
const COLUMN_GAP = '  ';
const DETAIL_LABEL_WIDTH = 12;

export class TaskFormatter {
  constructor(private readonly options: { color: boolean }) {}

  formatList(
    tasks: Task[],
    currentBranch: string | null,
    archivedCount = 0
  ): string {
    if (tasks.length === 0) return formatEmpty(archivedCount);
    const rows = tasks.map((task) => [
      task.branch !== null && task.branch === currentBranch ? '*' : ' ',
      String(task.id),
      task.status,
      toSingleLine(task.title),
      task.branch === null ? '-' : toSingleLine(task.branch),
    ]);
    const widths = HEADERS.map((header, column) =>
      Math.max(
        column === 0 ? 1 : stringWidth(header),
        ...rows.map((row) => stringWidth(row[column]))
      )
    );
    const header = formatRow(HEADERS, widths);
    const body = tasks.map((task, index) =>
      formatRow(rows[index], widths, (cell, column) =>
        column === STATUS_COLUMN ? this.colorStatus(cell, task.status) : cell
      )
    );
    return [header, ...body].join('\n');
  }

  formatDetail(task: Task): string {
    const fields: [string, string][] = [
      ['ID', String(task.id)],
      ['タイトル', toSingleLine(task.title)],
      ['ステータス', this.colorStatus(task.status, task.status)],
      ['ブランチ', task.branch === null ? '-' : toSingleLine(task.branch)],
      ['作成日時', formatDate(task.createdAt)],
      ['更新日時', formatDate(task.updatedAt)],
      ['完了日時', formatDate(task.completedAt)],
      ['説明', formatDescription(task.description)],
    ];
    return fields
      .map(([label, value]) => `${pad(label, DETAIL_LABEL_WIDTH)}${value}`)
      .join('\n');
  }

  private colorStatus(text: string, status: TaskStatus): string {
    const color = STATUS_COLORS[status];
    return color ? paint(color, text, this.options.color) : text;
  }
}

function formatEmpty(archivedCount: number): string {
  if (archivedCount === 0) {
    return 'タスクはありません。\ntask add "タイトル" で追加できます。';
  }
  return [
    `表示するタスクはありません(アーカイブ済み: ${archivedCount}件)。`,
    'task add "タイトル" で追加、task list --all ですべて表示できます。',
  ].join('\n');
}

function formatRow(
  cells: string[],
  widths: number[],
  decorate: (cell: string, column: number) => string = (cell) => cell
): string {
  return cells
    .map((cell, column) => {
      const padding = ' '.repeat(widths[column] - stringWidth(cell));
      return `${decorate(cell, column)}${padding}`;
    })
    .join(COLUMN_GAP)
    .trimEnd();
}

function pad(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - stringWidth(text)));
}

function toSingleLine(text: string): string {
  return sanitize(text).replace(/\n/g, ' ');
}

function formatDescription(description: string | null): string {
  if (description === null) return '-';
  const lines = sanitize(description.replace(/\r\n?/g, '\n')).split('\n');
  return lines.join(`\n${' '.repeat(DETAIL_LABEL_WIDTH)}`);
}

/** ローカル時刻の `YYYY-MM-DD HH:mm` にする */
function formatDate(value: string | null): string {
  if (value === null) return '-';
  const date = new Date(value);
  const two = (part: number) => String(part).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}
