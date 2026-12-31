import type { GitClient } from './git-client.ts';
import type { Logger } from './logger.ts';
import type {
  FileCollection,
  FileExtension,
  ParsedArgs,
} from './types/index.ts';

import { BaseGenerator } from './base.ts';
import * as constants from './contants.ts';

export class FilesListGenerator extends BaseGenerator {
  constructor(
    private files: FileCollection,
    pargs: ParsedArgs,
    gitClient: GitClient,
    logger: Logger,
  ) {
    super(
      'ListOfFiles.md',
      'supportedExtensions.ts',
      { ...pargs, useSmallFonts: true },
      gitClient,
      logger,
      'files',
    );
  }

  public createList(): string {
    const listHeaders = [
      'Name',
      'Extensions / Filenames / Language IDs',
      'Preview Dark Theme',
      'Preview Light Theme',
    ];

    this.logger.log('Starting list creation', this.logGroupId);

    // Headers and Separator
    let mdText = this.getHeaders(listHeaders);

    // Default File Dark Theme
    mdText += this.getName(this.files.default.file);
    mdText += this.getExtensions(this.files.default.file);
    mdText += this.getDarkThemeImages(this.files.default.file);
    mdText += this.getLightThemeImages(
      this.files.default.file_light ?? this.files.default.file,
      constants.defaultPrefix,
      /* isFolder */ false,
      /* hasLightImage */ !!this.files.default.file_light,
    );
    mdText += this.getLineEnd([], -1);

    // Default File Light Theme
    if (this.files.default.file_light) {
      mdText += this.getName(this.files.default.file_light);
      mdText += this.getExtensions(this.files.default.file_light);
      mdText += this.getDarkThemeImages(this.files.default.file_light);
      mdText += this.getLightThemeImages(
        this.files.default.file_light,
        constants.defaultPrefix,
        /* isFolder */ false,
        /* hasLightImage */ true,
      );
      mdText += this.getLineEnd([], -1);
    }

    const groups = new Map<string, FileExtension[]>();
    this.files.supported.forEach((file): void => {
      const group = groups.get(file.icon) ?? [];
      group.push(file);
      groups.set(file.icon, group);
    });

    // Supported Files
    groups.forEach((group): void => {
      const [file, ...additionalExtensions] = group;
      // if (
      //   additionalExtensions.some(
      //     (entry): boolean =>
      //       this.getFormat(entry) !== this.getFormat(file) ||
      //       !!entry.light !== !!file.light,
      //   )
      // ) {
      //   throw new Error(`Conflicting preview metadata for icon '${file.icon}'`);
      // }
      mdText += this.getName(file);
      mdText += this.getExtensions(
        file,
        additionalExtensions,
        /* isFolder */ false,
      );
      mdText += this.getDarkThemeImages(file, constants.filePrefix);
      mdText += this.getLightThemeImages(file, constants.fileLightPrefix);
      mdText += this.getLineEnd([], -1);
    });

    this.logger.updateLog('Finished list created', this.logGroupId);

    return mdText;
  }
}
