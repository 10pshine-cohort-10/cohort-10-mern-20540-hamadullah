import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { QueryInterface, Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug } from 'umzug';
import type { MigrationParams, UmzugOptions } from 'umzug';

/** The shape every migration file exports. */
export type MigrationFn = (params: MigrationParams<QueryInterface>) => Promise<void>;

interface MigrationModule {
  up: MigrationFn;
  down: MigrationFn;
}

/**
 * Creates an Umzug migrator that runs the files in src/db/migrations
 * (or dist/db/migrations after a build) and records them in the `SequelizeMeta` table.
 * Pass a `logger` (such as `console`) to print progress; it is silent by default.
 */
export function createMigrator(
  sequelize: Sequelize,
  logger?: UmzugOptions<QueryInterface>['logger'],
): Umzug<QueryInterface> {
  return new Umzug<QueryInterface>({
    migrations: {
      glob: ['migrations/*.{ts,js}', { cwd: __dirname, ignore: ['**/*.d.ts'] }],
      resolve: ({ name, path: filePath, context }) => {
        if (!filePath) {
          throw new Error(`Migration "${name}" has no file path.`);
        }
        const load = async (): Promise<MigrationModule> =>
          (await import(pathToFileURL(filePath).href)) as MigrationModule;

        return {
          // Store the name without ".ts"/".js" so dev (tsx) and prod (compiled) runs match.
          name: path.parse(name).name,
          up: async (params) => (await load()).up({ ...params, context }),
          down: async (params) => (await load()).down({ ...params, context }),
        };
      },
    },
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize, tableName: 'SequelizeMeta' }),
    logger,
  });
}
