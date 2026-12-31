import type { GitClient } from './git-client.ts';
import type { Logger } from './logger.ts';

import fs from 'node:fs/promises';

import * as constants from './contants.ts';
import * as types from './types/index.ts';
import * as utils from './utils.ts';

export abstract class BaseGenerator {
  protected logger: Logger;
  protected logGroupId: string;
  protected readonly imagesUrl: string;
  protected readonly wikiUrl: string;

  constructor(
    private wikiPageFilename: string,
    private repoFilename: string,
    private pargs: types.ParsedArgs,
    private gitClient: GitClient,
    logger: Logger,
    logGroupId: string,
  ) {
    this.logger = logger;
    this.logGroupId = logGroupId;
    this.imagesUrl =
      `https://github.com/${pargs.account}/` +
      'vscode-icons/blob/master/icons/';
    this.wikiUrl =
      `https://raw.githubusercontent.com/wiki/${pargs.account}/` +
      'vscode-icons';
  }

  public async generate(): Promise<types.Result> {
    const wikiPageContent = await this.getWikiPage();
    const createdList = this.createList();

    const hasChanged = this.compareLists(wikiPageContent, createdList);

    if (this.pargs.output === 'repo' && !hasChanged) {
      return { filename: this.wikiPageFilename, content: '' };
    }

    const newWikiPage = this.createNewWikiPage(wikiPageContent, createdList);

    await this.tryWriteToFile(newWikiPage);

    return { filename: this.wikiPageFilename, content: newWikiPage };
  }

  public getHeaders(list: string[]): string {
    let text = '';
    list.forEach((element: string, index: number): void => {
      text += `| ${element} ${this.getLineEnd(list, index)}`;
    });

    for (let i = 0; i < list.length; i++) {
      text += `| :---${i === 1 ? '' : ':'} ${this.getLineEnd(list, i)}`;
    }

    return text;
  }

  public getName(extension?: types.DefaultExtension): string {
    let text = '| ';
    if (!extension) {
      return text;
    }
    text += this.pargs.useSmallFonts ? '<sub>' : '';
    text += `[${extension.icon}](#${extension.icon}) `;
    text = this.pargs.useSmallFonts ? text.replace(/\s*$/, '</sub> ') : text;
    return text;
  }

  public getExtensions(
    fileExtension?: types.DefaultExtension,
    additionalExtensions: types.FileExtension[] = [],
    isFolder: boolean = false,
  ): string {
    let text = '| ';

    if (!fileExtension) {
      return text;
    }

    text += this.pargs.useSmallFonts ? '<sub>' : '';

    const extensions = [fileExtension, ...additionalExtensions].filter(
      (entry): entry is types.FileExtension => this.isFileExtension(entry),
    );
    text += this.getAssociations(
      extensions.filter((entry): boolean => !entry.filename),
      'regular',
      /* filename */ false,
      isFolder,
    );
    text += this.getAssociations(
      extensions.filter((entry): boolean => !!entry.filename),
      'bold',
      /* filename */ true,
      isFolder,
    );
    text += this.getLanguageIds(extensions);

    text = this.pargs.useSmallFonts ? text.replace(/\s*$/, '</sub> ') : text;

    return text;
  }

  public getDarkThemeImages(
    extension?: types.DefaultExtension,
    extensionPrefix?: string,
    isFolder = false,
  ): string {
    let text = '| ';

    if (!extension) {
      return text;
    }

    extension.format ??= types.FileFormat.svg;

    const fileExtension = this.getFormat(extension);

    extensionPrefix ??= constants.defaultPrefix;

    // dark theme (closed)
    const darkClosedFilename =
      `${extensionPrefix}${extension.icon}.` + fileExtension;
    text +=
      `![${extension.icon}_dark${isFolder ? '_closed' : ''}](` +
      `${this.getPreviewUrl(darkClosedFilename, constants.darkTheme)}) `;

    if (isFolder) {
      // dark theme (opened)
      const darkOpenedFilename =
        `${extensionPrefix}${extension.icon}_opened.` + fileExtension;
      text +=
        `| ![${extension.icon}_dark_opened](` +
        `${this.getPreviewUrl(darkOpenedFilename, constants.darkTheme)}) `;
    }

    return text;
  }

  public getLightThemeImages(
    extension?: types.DefaultExtension,
    extensionPrefix?: string,
    isFolder = false,
    hasLightImage = false,
  ): string {
    let text = '| ';

    if (!extension) {
      return text;
    }

    extension.format ??= types.FileFormat.svg;

    extensionPrefix ??= constants.defaultPrefix;

    // A file can declare its own light icon, or a caller can mark a dedicated
    // default extension as a light variant even if it has no `light` property
    const isLightImage =
      ('light' in extension && !!extension.light) || hasLightImage;
    // Light variants retain the supplied prefix; standard images must fall back
    // to the non-light icon naming convention
    const imagePrefix = isLightImage
      ? extensionPrefix
      : extensionPrefix.replace(constants.lightThemePrefix, '');
    // Match the generated alt text to whether a dedicated light icon is shown
    const theme = isLightImage ? constants.lightThemePrefix : '';
    const fileExtension = this.getFormat(extension);

    // theme preview (closed)
    const lightClosedFilename =
      `${imagePrefix}${extension.icon}.` + fileExtension;
    text +=
      `![${extension.icon}_${theme}${isFolder ? 'closed' : ''}](` +
      `${this.getPreviewUrl(lightClosedFilename, constants.lightTheme)}) `;

    if (isFolder) {
      // theme preview (opened)
      const lightOpenedFilename =
        `${imagePrefix}${extension.icon}_opened.` + fileExtension;
      text +=
        `| ![${extension.icon}_${theme}opened](` +
        `${this.getPreviewUrl(lightOpenedFilename, constants.lightTheme)}) `;
    }

    return text;
  }

  public getLineEnd(list: string[], index: number): string {
    return index === list.length - 1 ? '|\n' : '';
  }

  protected getFormat(extension: types.DefaultExtension): string {
    if (typeof extension.format === 'string') {
      return extension.format;
    }
    return types.FileFormat[extension.format ?? types.FileFormat.svg];
  }

  private populate(
    ext: string,
    index: number,
    list: string[] = [],
    textStyle: 'regular' | 'bold' | 'italic' = 'regular',
  ): string {
    let name = '';
    switch (textStyle) {
      case 'regular':
        name = this.normalize(ext);
        break;
      case 'bold':
        name = `**${this.normalize(ext)}**`;
        break;
      case 'italic':
        name = `\`${this.normalize(ext)}\``;
        break;
    }
    return `${name}${index === list.length - 1 ? ' ' : ', '}`;
  }

  private getPreviewUrl(
    filename: string,
    theme: typeof constants.darkTheme | typeof constants.lightTheme,
  ): string {
    if (!filename.toLowerCase().endsWith('.svg')) {
      return `${this.imagesUrl}${filename}`;
    }

    if (this.pargs.output === 'repo') {
      return `${this.wikiUrl}/${constants.previewDirectoryName}/${theme}/${filename}`;
    }

    return `${constants.previewDirectoryName}/${theme}/${filename}`;
  }

  private isFileExtension(value: unknown): value is types.FileExtension {
    return (
      typeof value === 'object' &&
      value !== null &&
      ('extensions' in value ||
        'filename' in value ||
        'languages' in value ||
        'filenamesGlob' in value ||
        'extensionsGlob' in value)
    );
  }

  private normalize(text: string): string {
    const regex = /[_*]/g;
    const match = text.match(regex);
    if (!match) {
      return text;
    }
    return text.replace(regex, `\\${match[0]}`);
  }

  private async tryWriteToFile(content: string): Promise<void> {
    if (!content) {
      return;
    }

    const dirname =
      this.pargs.output === 'repo'
        ? this.gitClient.wikiRepoFolder
        : import.meta.dirname;
    const filePath = utils.pathUnixJoin(dirname, this.wikiPageFilename);
    const filePathLog =
      this.pargs.output === 'repo'
        ? filePath.replace(`${this.gitClient.dirname}`, '')
        : filePath;

    this.logger.updateLog(
      `Writing new wiki page to: ${filePathLog}`,
      this.logGroupId,
    );
    await fs.writeFile(filePath, content);
  }

  private createNewWikiPage(wikiPage: string, newList: string): string {
    try {
      this.logger.log('Starting new wiki page creation', this.logGroupId);
      const newWikiPage = wikiPage.replace(
        this.getReplaceText(wikiPage),
        newList,
      );
      this.logger.updateLog('New wiki page created', this.logGroupId);
      return newWikiPage.endsWith('\n') ? newWikiPage : `${newWikiPage}\n`;
    } catch (e) {
      throw new Error('Failed creating new wiki page', { cause: e });
    }
  }

  private getAssociations(
    extensions: types.FileExtension[],
    textStyle: 'regular' | 'bold' | 'italic' = 'regular',
    filename: boolean = false,
    isFolder: boolean = false,
  ): string {
    const prefix = filename
      ? 'Filenames: '
      : isFolder
        ? ''
        : 'File Extensions: ';
    const associations = extensions.flatMap((extension): string[] => [
      ...(extension.extensions ?? []),
      ...utils.combine(
        extension.filenamesGlob ?? [],
        extension.extensionsGlob ?? [],
      ),
    ]);
    const text = associations
      .map((ext, index): string =>
        this.populate(ext, index, associations, textStyle),
      )
      .join('');
    return text ? `${prefix}${text}<br>` : '';
  }

  private getLanguageIds(extensions: types.FileExtension[]): string {
    const ids = extensions.flatMap((extension): string[] =>
      (extension.languages ?? []).flatMap((language): string[] =>
        Array.isArray(language.ids) ? language.ids : [language.ids],
      ),
    );
    const text = ids
      .map((id, index): string => this.populate(id, index, ids, 'italic'))
      .join('');
    return text ? `Language IDs: ${text}<br>` : '';
  }

  private getReplaceText(text: string): string {
    const regex = /^\|.*\|\r\n|^\|.*\|\n/gm;
    let strToReplace = '';
    let matches = regex.exec(text);
    while (matches) {
      // This is necessary to avoid infinite loops with zero-width matches
      if (matches.index === regex.lastIndex) {
        regex.lastIndex++;
      }
      strToReplace += matches.join();
      // Repeat
      matches = regex.exec(text);
    }
    return strToReplace;
  }

  private async getWikiPage(): Promise<string> {
    if (this.pargs.output === 'repo') {
      const filePath = utils.pathUnixJoin(
        this.gitClient.wikiRepoFolder,
        this.wikiPageFilename,
      );
      this.logger.log(
        `Reading wiki page from: ${filePath.replace(
          `${this.gitClient.dirname}`,
          '',
        )}`,
        this.logGroupId,
      );
      let content = await fs.readFile(filePath, 'utf8');
      content = content.endsWith('\n') ? content : `${content}\n`;
      return content;
    }

    const uri = `${this.wikiUrl}/${this.wikiPageFilename}`;

    const spinner: types.Spinner = this.logger.spinnerLogStart(
      `Requesting wiki page from: ${uri}`,
      this.logGroupId,
    );

    try {
      const response = await fetch(uri);

      if (response.status !== 200) {
        throw new Error(
          response.statusText || `HTTP status ${response.status}`,
        );
      }

      const content = await response.text();
      this.logger.spinnerLogStop(
        spinner,
        'Wiki page received',
        this.logGroupId,
      );
      return content;
    } catch (e: unknown) {
      clearInterval(spinner.timer);
      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  private compareLists(wikiPageContent: string, createdList: string): boolean {
    if (this.pargs.output !== 'repo') {
      return false;
    }

    this.logger.updateLog(
      `Checking for changes to: '${this.repoFilename}'`,
      this.logGroupId,
    );

    const newIconsList = createdList.split(/\r\n|\n/gm);
    if (!newIconsList[newIconsList.length - 1]) {
      newIconsList.pop();
    }
    const currentIconsList =
      this.getReplaceText(wikiPageContent).split(/\r\n|\n/gm);
    if (!currentIconsList[currentIconsList.length - 1]) {
      currentIconsList.pop();
    }

    this.logger.updateLog('Comparing lists', this.logGroupId);

    const hasChanged =
      newIconsList.length !== currentIconsList.length ||
      !newIconsList.every(
        (value, index): boolean => value === currentIconsList[index],
      );

    this.logger.updateLog(
      `${hasChanged ? 'C' : 'No c'}hanges detected to: '${this.repoFilename}'`,
      this.logGroupId,
    );

    return hasChanged;
  }

  public abstract createList(): string;
}
