import { setTimeout } from 'node:timers/promises';

export class Mutex {
  private locked = false;

  public async lock(): Promise<void> {
    while (this.locked) {
      await setTimeout(10);
    }
    this.locked = true;
  }

  public unlock(): void {
    this.locked = false;
  }
}
