import { apiClient } from './client';
import type { ApiSuccess } from './client';

/** The logged-in user, as the backend returns it (dates arrive as ISO strings). */
export interface User {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
}

type UserResponse = ApiSuccess<{ user: User }>;

export const authApi = {
  /** Asks the server who is logged in. Fails with 401 when there is no valid session. */
  me: async (): Promise<User> => (await apiClient.get<UserResponse>('/auth/me')).data.data.user,

  login: async (input: LoginInput): Promise<User> =>
    (await apiClient.post<UserResponse>('/auth/login', input)).data.data.user,

  signup: async (input: SignupInput): Promise<User> =>
    (await apiClient.post<UserResponse>('/auth/signup', input)).data.data.user,

  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
  },
};
