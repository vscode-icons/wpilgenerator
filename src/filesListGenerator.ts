import type { GitClient } from './git-client.ts';
import type { Logger } from './logger.ts';
import type {
  IFileCollection,
  IFileExtension,
  IParsedArgs,
} from './types/index.ts';

import { BaseGenerator } from './base.ts';

export class FilesListGenerator extends BaseGenerator {
  constructor(
    private files: IFileCollection,
    pargs: IParsedArgs,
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
    const darkThemePrefix = 'file_type_';
    const lightThemePrefix = `${darkThemePrefix}light_`;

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
      this.defaultPrefix,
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
        this.defaultPrefix,
        /* isFolder */ false,
        /* hasLightImage */ true,
      );
      mdText += this.getLineEnd([], -1);
    }

    // Supported Files
    this.files.supported.forEach((file: IFileExtension): void => {
      mdText += this.getName(file);
      mdText += this.getExtensions(file);
      mdText += this.getDarkThemeImages(file, darkThemePrefix);
      mdText += this.getLightThemeImages(file, lightThemePrefix);
      mdText += this.getLineEnd([], -1);
    });

    this.logger.updateLog('Finished list created', this.logGroupId);

    return mdText;
  }
}
