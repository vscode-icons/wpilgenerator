import type { GitClient } from './git-client.ts';
import type { Logger } from './logger.ts';
import type {
  FolderCollection,
  FolderExtension,
  ParsedArgs,
} from './types/index.ts';

import { BaseGenerator } from './base.ts';
import * as constants from './contants.ts';

export class FoldersListGenerator extends BaseGenerator {
  constructor(
    private folders: FolderCollection,
    pargs: ParsedArgs,
    gitClient: GitClient,
    logger: Logger,
  ) {
    super(
      'ListOfFolders.md',
      'supportedFolders.ts',
      pargs,
      gitClient,
      logger,
      'folders',
    );
  }

  public createList(): string {
    const listHeaders = [
      'Name',
      'Folder Name',
      'Preview Closed Dark Theme',
      'Preview Opened Dark Theme',
      'Preview Closed Light Theme',
      'Preview Opened Light Theme',
    ];

    this.logger.log('Starting list creation', this.logGroupId);

    // Headers and Separator
    let mdText = this.getHeaders(listHeaders);

    // Default Folder Dark Theme
    mdText += this.getName(this.folders.default.folder);
    mdText += this.getExtensions(
      this.folders.default.folder,
      [],
      /* isFolder */ true,
    );
    mdText += this.getDarkThemeImages(
      this.folders.default.folder,
      constants.defaultPrefix,
      /* isFolder */ true,
    );
    mdText += this.getLightThemeImages(
      this.folders.default.folder,
      constants.defaultPrefix,
      /* isFolder */ true,
    );
    mdText += this.getLineEnd([], -1);

    // Default Folder Light Theme
    if (this.folders.default.folder_light) {
      mdText += this.getName(this.folders.default.folder_light);
      mdText += this.getExtensions(
        this.folders.default.folder_light,
        [],
        /* isFolder */ true,
      );
      mdText += this.getDarkThemeImages(
        this.folders.default.folder_light,
        constants.defaultPrefix,
        /* isFolder */ true,
      );
      mdText += this.getLightThemeImages(
        this.folders.default.folder_light,
        constants.defaultPrefix,
        /* isFolder */ true,
        /* hasLightImage */ true,
      );
      mdText += this.getLineEnd([], -1);
    }

    // Default Root Folder Dark Theme
    mdText += this.getName(this.folders.default.root_folder);
    mdText += this.getExtensions(
      this.folders.default.root_folder,
      [],
      /* isFolder */ true,
    );
    mdText += this.getDarkThemeImages(
      this.folders.default.root_folder,
      constants.defaultPrefix,
      /* isFolder */ true,
    );
    mdText += this.getLightThemeImages(
      this.folders.default.root_folder,
      constants.defaultPrefix,
      /* isFolder */ true,
    );
    mdText += this.getLineEnd([], -1);

    // Default Root Folder Light Theme
    if (this.folders.default.root_folder_light) {
      mdText += this.getName(this.folders.default.root_folder_light);
      mdText += this.getExtensions(
        this.folders.default.root_folder_light,
        [],
        /* isFolder */ true,
      );
      mdText += this.getDarkThemeImages(
        this.folders.default.root_folder_light,
        constants.defaultPrefix,
        /* isFolder */ true,
      );
      mdText += this.getLightThemeImages(
        this.folders.default.root_folder_light,
        constants.defaultPrefix,
        /* isFolder */ true,
        /* hasLightImage */ true,
      );
      mdText += this.getLineEnd([], -1);
    }

    // Supported Folders
    this.folders.supported.forEach((folder: FolderExtension): void => {
      mdText += this.getName(folder);
      mdText += this.getExtensions(folder, [], /* isFolder */ true);
      mdText += this.getDarkThemeImages(
        folder,
        constants.folderPrefix,
        /* isFolder */ true,
      );
      mdText += this.getLightThemeImages(
        folder,
        constants.folderLightPrefix,
        /* isFolder */ true,
      );
      mdText += this.getLineEnd([], -1);
    });

    this.logger.updateLog('Finished list created', this.logGroupId);

    return mdText;
  }
}
