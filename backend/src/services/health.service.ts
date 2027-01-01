import { sequelize } from '../config/database';

export const healthService = {
  /** Returns true when the database answers a simple query. */
  isDatabaseUp: async (): Promise<boolean> => {
    try {
      await sequelize.authenticate();
      return true;
    } catch {
      return false;
    }
  },
};
