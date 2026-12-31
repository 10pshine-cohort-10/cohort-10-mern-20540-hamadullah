import { readFileSync } from 'node:fs';
import type { SslOptions } from 'mysql2';
import { Sequelize } from 'sequelize';
import { config } from './env';
import type { DatabaseConfig } from './env-schema';

/** The login and TLS options that every MySQL connection uses. */
export interface MysqlSecurityOptions {
  allowPublicKeyRetrieval: boolean;
  ssl?: SslOptions;
}

/**
 * With TLS on, the server's certificate must be signed by a trusted authority
 * (rejectUnauthorized) and be issued for DB_HOST (verifyIdentity). There is no option
 * to skip either check.
 */
export function mysqlSecurityOptions(
  database: DatabaseConfig,
  readFile: (path: string) => string = (path) => readFileSync(path, 'utf8'),
): MysqlSecurityOptions {
  if (!database.tls.enabled) {
    return { allowPublicKeyRetrieval: database.allowPublicKeyRetrieval };
  }
  const ssl: SslOptions = { rejectUnauthorized: true, verifyIdentity: true, minVersion: 'TLSv1.2' };
  if (database.tls.caFile !== null) {
    ssl.ca = readFile(database.tls.caFile);
  }
  // Over TLS the password is protected by the encrypted connection, so the server's
  // RSA public key is never needed.
  return { allowPublicKeyRetrieval: false, ssl };
}

const { database } = config;

/** The single shared Sequelize connection used by models, migrations and the app. */
export const sequelize = new Sequelize(database.name, database.user, database.password, {
  dialect: 'mysql',
  host: database.host,
  port: database.port,
  logging: false,
  dialectOptions: mysqlSecurityOptions(database),
  define: {
    underscored: true,
  },
  pool: {
    max: 10,
    min: 0,
    idle: 10_000,
  },
});
