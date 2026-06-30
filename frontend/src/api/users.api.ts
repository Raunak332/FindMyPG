import { apiClient } from './client';
import type { UserProfile } from '@/types';

export interface CreateUserRequest {
  fullName: string;
  age: number;
  profilePhotoMediaId?: string | null;
}

export interface UpdateUserRequest {
  fullName?: string;
  age?: number;
  profilePhotoMediaId?: string | null;
}

export const usersApi = {
  createUser(body: CreateUserRequest) {
    return apiClient.post<UserProfile>('/v1/users', body);
  },

  getMe() {
    return apiClient.get<UserProfile>('/v1/users/me');
  },

  getUser(userId: string) {
    return apiClient.get<UserProfile>(`/v1/users/${userId}`);
  },

  updateUser(userId: string, body: UpdateUserRequest) {
    return apiClient.put<UserProfile>(`/v1/users/${userId}`, body);
  },
};
