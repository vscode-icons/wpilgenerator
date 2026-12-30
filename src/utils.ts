import fs from 'node:fs/promises';
import path from 'node:path';

export function pathUnixJoin(...paths: string[]): string {
  return path.posix.join(...paths);
}

export function combine(
  array1: string[],
  array2: string[],
  separator = '.',
): string[] {
  return array1.reduce(
    (previous: string[], current: string): string[] =>
      previous.concat(
        array2.map((value: string): string => [current, value].join(separator)),
      ),
    [],
  );
}

export async function findDirectory(dirName: string): Promise<string> {
  let dir = path.resolve();
  const root = path.parse(dir).root;
  while (true) {
    try {
      await fs.access(path.resolve(dir, dirName));
      return path.join(dir, dirName);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !('code' in error) ||
        (error.code !== 'ENOENT' && error.code !== 'ENOTDIR')
      ) {
        throw error;
      }
    }
    if (dir === root) {
      return dir;
    }
    dir = path.dirname(dir);
  }
}

export async function findFile(
  filePath: string | RegExp,
  rootPath?: string,
  results?: string[],
): Promise<string[]> {
  if (!rootPath) {
    rootPath = path.resolve();
  }
  if (!results) {
    results = [];
  }
  const files = await fs.readdir(rootPath);
  for (const file of files) {
    const filename = path.join(rootPath, file);
    const stat = await fs.lstat(filename);
    if (stat.isDirectory()) {
      await findFile(filePath, filename, results);
    }
    if (filePath instanceof RegExp) {
      if (filePath.test(filename)) {
        results.push(filename);
      }
      continue;
    }
    if (filename.includes(filePath)) {
      results.push(filename);
    }
  }
  return results;
}
