import type {
  Extension,
  FileCollection,
  FolderCollection,
  Result,
  SupportedExtensions,
  SupportedFolders,
} from './types/index.ts';

import { FilesListGenerator } from './filesListGenerator.ts';
import { FoldersListGenerator } from './foldersListGenerator.ts';
import { Logger } from './logger.ts';
import { PreviewGenerator } from './previewGenerator.ts';
import { SimpleGitClient } from './simplegit-client.ts';
import { findDirectory, findFile } from './utils.ts';
import { YargsParser } from './yargsParser.ts';

export async function main(): Promise<void> {
  const logger = new Logger();

  try {
    const yargsParser = new YargsParser(logger);
    const pargs = await yargsParser.parse();
    // Locate 'vscode-icons' root directory
    const rootDir = await findDirectory('vscode-icons');

    if (!rootDir) {
      throw Error(
        `Directory 'vscode-icons' could not be found, ` +
          `try cloning the repository first, in the parent directory.`,
      );
    }

    const gitClient = new SimpleGitClient(pargs, logger, rootDir);

    // Find files and folders path
    const baseRegex =
      'src(?:(?:\\/|\\\\)[a-zA-Z0-9\\s_@-^!#$%&+={}\\[\\]]+)*(?:\\/|\\\\)';
    const extensionsRegex = new RegExp(`${baseRegex}supportedExtensions\\.js`);
    const filesPaths = await findFile(extensionsRegex, rootDir);
    const foldersRegex = new RegExp(`${baseRegex}supportedFolders\\.js`);
    const foldersPaths = await findFile(foldersRegex, rootDir);

    if (!filesPaths.length || !foldersPaths.length) {
      throw Error(
        `Looks like 'vscode-icons' has not been build yet, ` +
          `try performing a build first.`,
      );
    }

    const filesPath = filesPaths[0];
    const foldersPath = foldersPaths[0];
    const filesModule = (await import(filesPath)) as SupportedExtensions;
    const foldersModule = (await import(foldersPath)) as SupportedFolders;
    const files: FileCollection = filesModule.extensions;
    const folders: FolderCollection = foldersModule.extensions;

    // clone or open repo
    await Promise.all([
      gitClient.getCodeRepository(),
      gitClient.getWikiRepository(),
    ]);

    // Sort files
    Object.values(files.default)
      .sort()
      .sort((a: Extension, b: Extension): number =>
        a.icon.localeCompare(b.icon),
      );
    files.supported.sort((a: Extension, b: Extension): number =>
      a.icon.localeCompare(b.icon),
    );

    // Sort folders
    Object.values(folders.default)
      .sort()
      .sort((a: Extension, b: Extension): number =>
        a.icon.localeCompare(b.icon),
      );
    folders.supported.sort((a: Extension, b: Extension): number =>
      a.icon.localeCompare(b.icon),
    );

    const previewsChanged = await new PreviewGenerator(
      files,
      folders,
      pargs,
      gitClient,
    ).generate();

    let results: Result[] = [];
    switch (pargs.command) {
      case 'all': {
        results = await Promise.all([
          new FilesListGenerator(files, pargs, gitClient, logger).generate(),
          new FoldersListGenerator(
            folders,
            pargs,
            gitClient,
            logger,
          ).generate(),
        ]);
        results = results.filter((res: Result): boolean => !!res);
        break;
      }
      case 'files': {
        const result = await new FilesListGenerator(
          files,
          pargs,
          gitClient,
          logger,
        ).generate();
        if (result.content) {
          results.push(result);
        }
        break;
      }
      case 'folders': {
        const result = await new FoldersListGenerator(
          folders,
          pargs,
          gitClient,
          logger,
        ).generate();
        if (result.content) {
          results.push(result);
        }
        break;
      }
    }

    let commitCount = 0;
    if (previewsChanged) {
      commitCount += (await gitClient.tryCommitPreviewToWikiRepo()) ? 1 : 0;
    }

    if (results.length > 0) {
      const pageCommits = await Promise.all(
        results.map((result: Result): Promise<boolean> =>
          gitClient.tryCommitToWikiRepo(result.filename, result.content),
        ),
      );
      commitCount += pageCommits.filter(Boolean).length;
    }

    if (commitCount > 0) {
      await gitClient.tryPushToWikiRepo(commitCount);
    }

    logger.log('Finished');
  } catch (e) {
    const error = e instanceof Error ? e : new Error(e as string);
    logger.error(error.stack ?? error.message);
    process.exitCode = 1;
    return;
  }
}
