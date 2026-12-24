import dataSource from './data-source';

/**
 * Undoes the last migration. Not with the TypeORM command line: that prints every
 * query, and with it every decrypted value.
 */
async function revert() {
  await dataSource.initialize();
  try {
    const [last] = await dataSource.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
    await dataSource.undoLastMigration();
    console.log(`Undone: ${last?.name ?? 'nothing'}`);
  } finally {
    await dataSource.destroy();
  }
}

revert().catch((error) => {
  console.error(`Nothing was changed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
