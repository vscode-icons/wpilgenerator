import type { Logger } from './logger.ts';
import type { IParsedArgs } from './types/index.ts';

import { pathUnixJoin } from './utils.ts';

export abstract class GitClient {
  public readonly dirname: string;
  public readonly codeRepoFolder: string;
  public readonly codeRepoRootFolder: string;
  public readonly wikiRepoFolder: string;

  protected readonly codeRepoUrl: string;
  protected readonly wikiRepoUrl: string;
  protected readonly logGroupId: string;
  protected logger: Logger;
  protected pargs: IParsedArgs;

  constructor(pargs: IParsedArgs, logger: Logger, rootDir: string) {
    this.logger = logger;
    this.pargs = pargs;
    this.codeRepoUrl = `https://github.com/${this.pargs.account}/vscode-icons`;
    this.wikiRepoUrl = `${this.codeRepoUrl}.wiki`;
    this.codeRepoRootFolder = rootDir;
    this.dirname = pathUnixJoin(rootDir, './../../');
    this.codeRepoFolder = pathUnixJoin(
      this.dirname,
      this.pargs.account,
      'vscode-icons',
    );
    this.wikiRepoFolder = pathUnixJoin(
      this.dirname,
      this.pargs.account,
      'vscode-icons.wiki',
    );
    this.logger = logger;
    this.logGroupId = 'git';
  }

  public abstract getCodeRepository(): Promise<void>;

  public abstract getWikiRepository(): Promise<void>;

  public abstract tryCommitPreviewToWikiRepo(): Promise<boolean>;

  public abstract tryCommitToWikiRepo(
    filename: string,
    content: string,
  ): Promise<boolean>;

  public abstract tryPushToWikiRepo(numOfCommit: number): Promise<void>;
}
