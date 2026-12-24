import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { isEncrypted } from './encrypted';
import { claimKey, EncryptedColumn, encryptStored, forgetOldKeys } from './stored-values';

const FIRST_RUN_MS = 5_000;
/** During a deploy the previous version still runs for a while and may add values its own way. */
const SECOND_RUN_MS = 5 * 60_000;

/** Encrypts what is already in the database, while the app is in use. */
@Injectable()
export class EncryptionService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit() {
    await claimKey(this.dataSource);
  }

  onApplicationBootstrap() {
    this.timers.push(
      setTimeout(() => void this.run(), FIRST_RUN_MS),
      setTimeout(() => void this.run(true), SECOND_RUN_MS),
    );
    // A script that uses the app (the seed) must still be able to end.
    for (const timer of this.timers) timer.unref?.();
  }

  onModuleDestroy() {
    for (const timer of this.timers) clearTimeout(timer);
  }

  columns(): EncryptedColumn[] {
    return this.dataSource.entityMetadatas.flatMap(({ tableName, columns }) =>
      columns.flatMap(({ databaseName, transformer }) =>
        isEncrypted(transformer) ? [{ table: tableName, column: databaseName, place: transformer.place }] : [],
      ),
    );
  }

  async run(isLast = false): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const { changed, problems } = await encryptStored(this.dataSource, this.columns(), (message) =>
        this.logger.error(`Could not encrypt ${message}`),
      );
      if (changed) this.logger.log(`Encrypted ${changed} stored values`);
      if (problems || !isLast) return;
      await forgetOldKeys(this.dataSource);
      this.logger.log('All sensitive data uses the current key');
    } catch (error) {
      this.logger.warn(`Encrypting stored data stopped: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }
}
