import mysql from 'mysql2/promise';
import { mysqlSecurityOptions } from '../config/database';
import type { DatabaseConfig } from '../config/env-schema';

/**
 * Creates the configured database if it does not exist yet.
 * Connects without selecting a database, because the database may not exist.
 */
export async function ensureDatabaseExists(database: DatabaseConfig): Promise<void> {
  const connection = await mysql.createConnection({
    host: database.host,
    port: database.port,
    user: database.user,
    password: database.password,
    ...mysqlSecurityOptions(database),
  });
  try {
    // `??` makes mysql2 escape the value as an identifier (a database name), not a string.
    await connection.query(
      'CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      [database.name],
    );
  } finally {
    await connection.end();
  }
}
