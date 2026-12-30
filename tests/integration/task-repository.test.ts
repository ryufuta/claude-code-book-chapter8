import {
  mkdir,
  readFile,
  readdir,
  stat,
  writeFile,
  rm,
} from 'node:fs/promises';
import { join } from 'node:path';
import { StorageError } from '../../src/errors/StorageError.js';
import { findProjectRoot } from '../../src/repositories/findProjectRoot.js';
import { TaskRepository } from '../../src/repositories/TaskRepository.js';
import { buildStore, buildTask } from '../fixtures/buildTask.js';
import { createTempDir, removeDir } from '../fixtures/tempRepo.js';

let dir: string;
let repository: TaskRepository;
const dataFile = () => join(dir, '.task', 'tasks.json');

beforeEach(async () => {
  dir = await createTempDir();
  repository = new TaskRepository(dir);
});
afterEach(() => removeDir(dir));

function addTask() {
  return repository.update((store) => {
    store.tasks.push(buildTask({ id: store.nextId }));
    store.nextId += 1;
  });
}

describe('TaskRepository', () => {
  it('初期化し、再実行してもデータを失わない', async () => {
    expect(await repository.initialize()).toBe(true);
    await addTask();
    expect(await repository.initialize()).toBe(false);
    expect((await repository.read()).tasks).toHaveLength(1);
  });

  it('変更前の内容をバックアップし、一時ファイルを残さない', async () => {
    await repository.initialize();
    const before = await readFile(dataFile(), 'utf8');
    await addTask();
    expect(await readFile(`${dataFile()}.bak`, 'utf8')).toBe(before);
    expect((await readdir(join(dir, '.task'))).sort()).toEqual([
      'tasks.json',
      'tasks.json.bak',
    ]);
  });

  it.skipIf(process.platform === 'win32')(
    '所有者だけが読み書きできる権限にする',
    async () => {
      await repository.initialize();
      expect((await stat(join(dir, '.task'))).mode & 0o777).toBe(0o700);
      expect((await stat(dataFile())).mode & 0o777).toBe(0o600);
    }
  );

  it('変更がなければ書き込まない', async () => {
    await repository.initialize();
    await repository.update(() => {});
    expect(await readdir(join(dir, '.task'))).toEqual(['tasks.json']);
  });

  it('同時に更新しても失われない', async () => {
    await repository.initialize();
    await Promise.all(Array.from({ length: 10 }, addTask));
    expect((await repository.read()).tasks).toHaveLength(10);
  });

  it('変更関数が失敗した場合は保存せず、ロックを解除する', async () => {
    await repository.initialize();
    await expect(
      repository.update(() => {
        throw new Error('失敗');
      })
    ).rejects.toThrow('失敗');
    await addTask();
    expect((await repository.read()).tasks).toHaveLength(1);
  });

  const valid = buildStore([buildTask()]);
  it.each([
    ['JSONでない', '{'],
    ['配列', '[]'],
    ['版が不正', JSON.stringify({ ...valid, schemaVersion: 0 })],
    ['nextIdが不正', JSON.stringify({ ...valid, nextId: 1 })],
    ['tasksがない', JSON.stringify({ ...valid, tasks: null })],
    ['項目が不正', JSON.stringify({ ...valid, tasks: [{ id: 1 }] })],
    ['タスクが値', JSON.stringify({ ...valid, tasks: [1] })],
    [
      'ブランチが不正',
      JSON.stringify(buildStore([buildTask({ branch: '--force' })])),
    ],
    ['IDが重複', JSON.stringify(buildStore([buildTask(), buildTask()]))],
  ])('破損(%s)は上書きせずに停止する', async (_name, content) => {
    await repository.initialize();
    await writeFile(dataFile(), content);
    await expect(addTask()).rejects.toThrow(StorageError);
    await expect(repository.initialize()).rejects.toThrow(StorageError);
    expect(await readFile(dataFile(), 'utf8')).toBe(content);
  });

  it('新しい形式は更新を促す', async () => {
    await repository.initialize();
    await writeFile(dataFile(), '{"schemaVersion":2}');
    await expect(repository.read()).rejects.toMatchObject({
      hint: 'TaskCLIを更新してください',
    });
  });

  it('バックアップだけがある場合は、空のデータを作らない', async () => {
    await repository.initialize();
    await addTask();
    await rm(dataFile());
    await expect(repository.initialize()).rejects.toThrow(StorageError);
    await expect(repository.read()).rejects.toMatchObject({
      hint: expect.stringContaining('tasks.json.bak'),
    });
  });

  it('データがない場合は task init を案内する', async () => {
    await mkdir(join(dir, '.task'));
    await expect(repository.read()).rejects.toMatchObject({
      hint: expect.stringContaining('task init'),
    });
  });

  it('ロックを取得できない場合はエラーになる', async () => {
    await repository.initialize();
    await mkdir(join(dir, '.task', 'tasks.lock'));
    await expect(addTask()).rejects.toMatchObject({
      hint: expect.stringContaining('約10秒後'),
    });
  });

  it('更新中のSIGINTは保存を終えてから終了コード130にする', async () => {
    await repository.initialize();
    try {
      await repository.update((store) => {
        process.emit('SIGINT');
        store.nextId += 1;
      });
      expect(process.exitCode).toBe(130);
      expect((await repository.read()).nextId).toBe(2);
    } finally {
      process.exitCode = 0;
    }
  });
});

describe('findProjectRoot', () => {
  it('上位の .task/ を見つける', async () => {
    await mkdir(join(dir, '.task'));
    await mkdir(join(dir, 'a', 'b'), { recursive: true });
    expect(await findProjectRoot(join(dir, 'a', 'b'))).toBe(dir);
  });

  it('.git を越えて検索しない', async () => {
    await mkdir(join(dir, '.task'));
    await mkdir(join(dir, 'sub', '.git'), { recursive: true });
    expect(await findProjectRoot(join(dir, 'sub'))).toBeNull();
  });
});
