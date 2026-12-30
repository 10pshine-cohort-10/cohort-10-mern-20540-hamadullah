import { Sequelize } from 'sequelize';
import { config } from './env';

const { database } = config;

/** The single shared Sequelize connection used by models, migrations and the app. */
export const sequelize = new Sequelize(database.name, database.user, database.password, {
  dialect: 'mysql',
  host: database.host,
  port: database.port,
  logging: false,
  dialectOptions: {
    allowPublicKeyRetrieval: database.allowPublicKeyRetrieval,
  },
  define: {
    underscored: true,
  },
  pool: {
    max: 10,
    min: 0,
    idle: 10_000,
  },
});
