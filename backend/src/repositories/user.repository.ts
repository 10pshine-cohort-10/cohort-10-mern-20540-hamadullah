import { User } from '../models';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
}

/** The only place that talks to the `users` table. */
export const userRepository = {
  findByEmail: (email: string): Promise<User | null> => User.findOne({ where: { email } }),

  findById: (id: number): Promise<User | null> => User.findByPk(id),

  create: (data: CreateUserData): Promise<User> => User.create(data),
};
