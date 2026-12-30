import type {
  CommitResult,
  Options,
  RemoteWithRefs,
  SimpleGit,
  SimpleGitOptions,
  TaskOptions,
} from 'simple-git';

import type { Logger } from './logger.ts';
import type { IParsedArgs, ISpinner } from './types/index.ts';

import fs from 'node:fs/promises';
import { clearInterval } from 'node:timers';

import { simpleGit } from 'simple-git';

import * as constants from './contants.ts';
import { GitClient } from './git-client.ts';
import { Mutex } from './mutex.ts';

const gitOptions: Partial<SimpleGitOptions> = {
  allowConfig: ['credential.username'],
  unsafe: { allowUnsafeCredentialHelper: true },
};

export class SimpleGitClient extends GitClient {
  private mutex: Mutex;
  private wikiRepo: SimpleGit | undefined;

  constructor(pargs: IParsedArgs, logger: Logger, rootDir: string) {
    super(pargs, logger, rootDir);
    this.mutex = new Mutex();
  }

  public async getCodeRepository(): Promise<void> {
    if (this.pargs.output !== 'repo') {
      return;
    }
    await this.getRepository(this.codeRepoUrl, this.codeRepoFolder, 5);
  }

  public async getWikiRepository(): Promise<void> {
    if (this.pargs.output !== 'repo') {
      return;
    }

    this.wikiRepo = await this.getRepository(
      this.wikiRepoUrl,
      this.wikiRepoFolder,
      5,
    );
  }

  public async tryCommitPreviewToWikiRepo(): Promise<boolean> {
    if (this.pargs.output !== 'repo') {
      return false;
    }

    if (!this.wikiRepo) {
      await this.getWikiRepository();
    }

    if (!this.wikiRepo) {
      return false;
    }

    const spinner: ISpinner = this.logger.spinnerLogStart(
      'Creating preview commit',
      this.logGroupId,
    );

    try {
      await this.mutex.lock();
      await this.wikiRepo.add(constants.previewDirectoryName);
      const result: CommitResult = await this.wikiRepo.commit(
        ':robot: Update icon previews',
        {
          '--author': 'vscode-icons-bot <vscode-icons-bot@github.com>',
          '--date': +(Date.now() / 1000).toFixed(0),
        },
      );
      this.mutex.unlock();
      this.logger.spinnerLogStop(
        spinner,
        `Commit created: ${result.commit}`,
        this.logGroupId,
      );
      return true;
    } catch (e) {
      clearInterval(spinner.timer);
      this.mutex.unlock();
      throw e;
    }
  }

  public async tryCommitToWikiRepo(
    filename: string,
    content: string,
  ): Promise<boolean> {
    if (this.pargs.output !== 'repo' || !content) {
      return false;
    }

    // attempt to get the wiki repository
    // if it hasn't been initialized yet
    if (!this.wikiRepo) {
      await this.getWikiRepository();
    }

    // if it still hasn't been initialized,
    // return false
    if (!this.wikiRepo) {
      return false;
    }

    return this.commit(this.wikiRepo, filename);
  }

  public async tryPushToWikiRepo(numOfCommit: number): Promise<void> {
    if (this.pargs.output !== 'repo') {
      return;
    }

    // attempt to get the wiki repository
    // if it hasn't been initialized yet
    if (!this.wikiRepo) {
      await this.getWikiRepository();
    }

    // if it still hasn't been initialized,
    // return
    if (!this.wikiRepo) {
      return;
    }

    const remote: RemoteWithRefs = await this.addRemote(
      this.wikiRepo,
      'origin',
      this.wikiRepoUrl,
    );

    await this.push(this.wikiRepo, remote, numOfCommit);
  }

  private async getRepository(
    url: string,
    repoFolder: string,
    depth?: number,
  ): Promise<SimpleGit> {
    if (url) {
      try {
        await fs.access(repoFolder);
      } catch (error) {
        if (
          error instanceof Error &&
          'code' in error &&
          (error.code === 'ENOENT' || error.code === 'ENOTDIR')
        ) {
          return this.cloneRepo(url, repoFolder, depth);
        }
        throw error;
      }
    }
    return simpleGit(repoFolder, gitOptions);
  }

  private async cloneRepo(
    url: string,
    repoFolder: string,
    depth?: number,
  ): Promise<SimpleGit> {
    const message = `Cloning repo: '${url}' into '${repoFolder.replace(
      `${this.dirname}`,
      '',
    )}'`;
    const spinner: ISpinner = this.logger.spinnerLogStart(
      message,
      this.logGroupId,
    );
    try {
      await simpleGit().clone(
        url,
        repoFolder,
        depth ? { '--depth': depth } : [],
      );
      this.logger.spinnerLogStop(
        spinner,
        message.replace('Cloning', 'Cloned'),
        this.logGroupId,
      );
      return simpleGit(repoFolder, gitOptions);
    } catch (e) {
      clearInterval(spinner.timer);
      throw e;
    }
  }

  private async commit(repo: SimpleGit, filename: string): Promise<boolean> {
    const spinner: ISpinner = this.logger.spinnerLogStart(
      `Creating commit`,
      this.logGroupId,
    );

    try {
      const matches: RegExpMatchArray | null = /files|folders/i.exec(filename);
      const name = matches && matches[0];
      if (!name) {
        throw new Error('Can not determine list name');
      }

      // our own bot!!
      const commitMessage = `:robot: Update list of ${name.toLowerCase()}`;
      const date = +(Date.now() / 1000).toFixed(0); // unix UTC
      const options: Options = {
        '--author': 'vscode-icons-bot <vscode-icons-bot@github.com>',
        '--date': date,
      };

      // lock the process for concurrent commits
      await this.mutex.lock();

      await repo.add(filename);
      const result: CommitResult = await repo.commit(commitMessage, options);

      this.mutex.unlock();

      this.logger.spinnerLogStop(
        spinner,
        `Commit created: ${result.commit}`,
        this.logGroupId,
      );

      return true;
    } catch (e) {
      clearInterval(spinner.timer);
      this.mutex.unlock();
      throw e;
    }
  }

  private async addRemote(
    repo: SimpleGit,
    name: string,
    url: string,
  ): Promise<RemoteWithRefs> {
    const remoteRepo: string = await repo.listRemote(['--get-url', name]);
    if (remoteRepo) {
      await repo.removeRemote(name);
    }
    await repo.addRemote(name, url);
    return (await repo.getRemotes(true)).filter(
      (remote: RemoteWithRefs): boolean => remote.name === name,
    )[0];
  }

  private async push(
    repo: SimpleGit,
    remote: RemoteWithRefs,
    numOfCommits: number,
  ): Promise<number> {
    const suffix = numOfCommits > 1 ? 's' : '';
    const spinner: ISpinner = this.logger.spinnerLogStart(
      `Pushing ${numOfCommits} commit${suffix} to: ${remote.name}`,
      this.logGroupId,
    );
    const timer = setTimeout((): void => {
      clearInterval(spinner.timer);
      throw new Error('Timeout on push action');
    }, 60000);
    const options: TaskOptions = {
      // '--dry-run': null,
      // '--verbose': null,
      '--quiet': null,
    };

    try {
      await this.setCredentials(repo);
      await repo.push(remote.name, 'master', options);
      this.logger.spinnerLogStop(
        spinner,
        `${numOfCommits} commit${suffix} pushed`,
        this.logGroupId,
      );
      clearTimeout(timer);
      return Promise.resolve(numOfCommits);
    } catch (e) {
      clearInterval(spinner.timer);
      throw e;
    }
  }

  private async setCredentials(repo: SimpleGit): Promise<void> {
    await repo.addConfig('credential.username', this.pargs.account);
    await repo.addConfig(
      'credential.helper',
      `!f() { sleep 1; echo "password=${this.pargs.token}"; }; f`,
    );
  }
}
