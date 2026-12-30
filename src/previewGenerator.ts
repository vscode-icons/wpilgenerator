import type { Dirent } from 'node:fs';

import type { GitClient } from './git-client.ts';
import type {
  IDefaultExtension,
  IFileCollection,
  IFolderCollection,
  IParsedArgs,
} from './types/index.ts';

import fs from 'node:fs/promises';

import * as constants from './contants.ts';
import * as types from './types/index.ts';
import * as utils from './utils.ts';

export class PreviewGenerator {
  private readonly previews = new Map<string, string>();

  constructor(
    private files: IFileCollection,
    private folders: IFolderCollection,
    private pargs: IParsedArgs,
    private gitClient: GitClient,
  ) {}

  public async generate(): Promise<boolean> {
    this.previews.clear();

    this.addFilePreviews(
      this.files.default.file,
      constants.defaultPrefix,
      constants.defaultPrefix,
      false,
    );
    if (this.files.default.file_light) {
      this.addFilePreviews(
        this.files.default.file_light,
        constants.defaultPrefix,
        constants.defaultPrefix,
        true,
      );
    }
    this.files.supported.forEach((extension): void => {
      this.addFilePreviews(
        extension,
        constants.filePrefix,
        constants.fileLightPrefix,
        !!extension.light,
      );
    });

    this.addFolderPreviews(
      this.folders.default.folder,
      constants.defaultPrefix,
      constants.defaultPrefix,
      false,
    );
    if (this.folders.default.folder_light) {
      this.addFolderPreviews(
        this.folders.default.folder_light,
        constants.defaultPrefix,
        constants.defaultPrefix,
        true,
      );
    }
    this.addFolderPreviews(
      this.folders.default.root_folder,
      constants.defaultPrefix,
      constants.defaultPrefix,
      false,
    );
    if (this.folders.default.root_folder_light) {
      this.addFolderPreviews(
        this.folders.default.root_folder_light,
        constants.defaultPrefix,
        constants.defaultPrefix,
        true,
      );
    }
    this.folders.supported.forEach((extension): void => {
      this.addFolderPreviews(
        extension,
        constants.folderPrefix,
        constants.folderLightPrefix,
        !!extension.light,
      );
    });

    const outputDirectory =
      this.pargs.output === 'repo'
        ? utils.pathUnixJoin(
            this.gitClient.wikiRepoFolder,
            constants.previewDirectoryName,
          )
        : utils.pathUnixJoin(
            import.meta.dirname,
            constants.previewDirectoryName,
          );
    const sourceRoot =
      this.pargs.output === 'repo'
        ? this.gitClient.codeRepoFolder
        : this.gitClient.codeRepoRootFolder;

    const transformed = await Promise.all(
      [...this.previews.entries()].map(
        async ([previewPath, filename]): Promise<[string, string]> => {
          const sourcePath = utils.pathUnixJoin(sourceRoot, 'icons', filename);
          const svg = await fs.readFile(sourcePath, 'utf8');
          const background = previewPath.startsWith(`${constants.darkTheme}/`)
            ? constants.darkBackground
            : constants.lightBackground;
          const needsIsolation = /mix-blend-mode/i.test(svg);
          let svgWithBackground = svg.replace(
            /<svg\b[^>]*>/i,
            (openingTag: string): string =>
              `${openingTag}<rect width="100%" height="100%" fill="${background}"/>` +
              (needsIsolation ? '<g style="isolation:isolate">' : ''),
          );
          if (needsIsolation) {
            svgWithBackground = svgWithBackground.replace(
              /<\/svg\s*>(?![\s\S]*<\/svg\s*>)/i,
              (closingTag: string): string => `</g>${closingTag}`,
            );
          }
          return [previewPath, svgWithBackground];
        },
      ),
    );

    const existing = await this.collectFiles(outputDirectory);
    const existingSet = new Set(existing);
    const expectedSet = new Set(
      transformed.map(([previewPath]: [string, string]): string => previewPath),
    );
    let changed = false;

    for (const relativePath of existing) {
      if (!expectedSet.has(relativePath)) {
        changed = true;
      }
    }

    await fs.mkdir(outputDirectory, { recursive: true });

    await Promise.all(
      transformed.map(async ([previewPath, content]): Promise<void> => {
        const targetPath = utils.pathUnixJoin(outputDirectory, previewPath);
        let differs = !existingSet.has(previewPath);
        if (!differs) {
          differs = (await fs.readFile(targetPath, 'utf8')) !== content;
        }
        if (differs) {
          changed = true;
          await fs.mkdir(
            utils.pathUnixJoin(outputDirectory, previewPath.split('/')[0]),
            {
              recursive: true,
            },
          );
          await fs.writeFile(targetPath, content);
        }
      }),
    );

    await Promise.all(
      existing
        .filter((relativePath): boolean => !expectedSet.has(relativePath))
        .map((relativePath): Promise<void> =>
          fs.rm(utils.pathUnixJoin(outputDirectory, relativePath)),
        ),
    );

    return changed;
  }

  private addPreview(
    filename: string,
    theme: typeof constants.darkTheme | typeof constants.lightTheme,
  ): void {
    if (filename.toLowerCase().endsWith('.svg')) {
      this.previews.set(`${theme}/${filename}`, filename);
    }
  }

  private addFilePreviews(
    extension: IDefaultExtension | undefined,
    darkPrefix: string,
    lightPrefix: string,
    lightVariant: boolean,
  ): void {
    if (!extension) {
      return;
    }
    const format = this.getFormat(extension);
    this.addPreview(
      `${darkPrefix}${extension.icon}.${format}`,
      constants.darkTheme,
    );
    const imagePrefix = lightVariant
      ? lightPrefix
      : lightPrefix.replace('light_', '');
    this.addPreview(
      `${imagePrefix}${extension.icon}.${format}`,
      constants.lightTheme,
    );
  }

  private addFolderPreviews(
    extension: IDefaultExtension | undefined,
    darkPrefix: string,
    lightPrefix: string,
    lightVariant: boolean,
  ): void {
    if (!extension) {
      return;
    }
    const format = this.getFormat(extension);
    for (const suffix of ['', constants.openedSuffix]) {
      this.addPreview(
        `${darkPrefix}${extension.icon}${suffix}.${format}`,
        constants.darkTheme,
      );
      const imagePrefix = lightVariant
        ? lightPrefix
        : lightPrefix.replace('light_', '');
      this.addPreview(
        `${imagePrefix}${extension.icon}${suffix}.${format}`,
        constants.lightTheme,
      );
    }
  }

  private getFormat(extension: IDefaultExtension): string {
    if (typeof extension.format === 'string') {
      return extension.format;
    }
    return types.FileFormat[extension.format ?? types.FileFormat.svg];
  }

  private async collectFiles(
    directory: string,
    prefix = '',
  ): Promise<string[]> {
    const files: string[] = [];
    let entries: Dirent[];
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        return files;
      }
      throw error;
    }

    await Promise.all(
      entries.map(async (entry): Promise<void> => {
        const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          files.push(
            ...(await this.collectFiles(
              utils.pathUnixJoin(directory, entry.name),
              relativePath,
            )),
          );
        } else {
          files.push(relativePath);
        }
      }),
    );
    return files;
  }
}
