import type {
  IFileCollection,
  IFolderCollection,
  IResult,
} from './types/index.ts';

import { FilesListGenerator } from './filesListGenerator.ts';
import { FoldersListGenerator } from './foldersListGenerator.ts';
import { Logger } from './logger.ts';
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

    const files: IFileCollection = (
      (await import(filesPath)) as Record<string, IFileCollection>
    ).extensions;
    const folders: IFolderCollection = (
      (await import(foldersPath)) as Record<string, IFolderCollection>
    ).extensions;

    // clone or open repo
    await Promise.all([
      gitClient.getCodeRepository(),
      gitClient.getWikiRepository(),
    ]);

    let results: IResult[] = [];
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
        results = results.filter((res: IResult): boolean => !!res);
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

    let hasCommit = false;
    if (results.length > 0) {
      await Promise.all(
        results.map(async (result: IResult): Promise<void> => {
          hasCommit ||= await gitClient.tryCommitToWikiRepo(
            result.filename,
            result.content,
          );
        }),
      );
    }

    if (hasCommit) {
      await gitClient.tryPushToWikiRepo(results.length);
    }

    logger.log('Finished');
  } catch (e) {
    const error = e instanceof Error ? e : new Error(e as string);
    logger.error(error.stack ?? error.message);
    process.exitCode = 1;
    return;
  }
}
