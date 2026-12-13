import { apiClient } from './client';
import type { AuthIntent, AuthTokens, Session } from '@/types';

export interface SendOtpRequest {
  phoneNumber: string;
  intent: AuthIntent;
  captchaToken: string;
}

export interface VerifyOtpRequest {
  phoneNumber: string;
  otp: string;
  intent: AuthIntent;
}

export interface VerifyOtpResponse extends AuthTokens {
  profileComplete?: boolean;
}

export const authApi = {
  sendOtp(body: SendOtpRequest) {
    return apiClient.post<{ message: string; expiresInSeconds: number }>(
      '/v1/auth/otp/send',
      body,
    );
  },

  verifyOtp(body: VerifyOtpRequest) {
    return apiClient.post<VerifyOtpResponse>('/v1/auth/otp/verify', body);
  },

  logout(phoneNumber: string) {
    return apiClient.post('/v1/auth/logout', { phoneNumber });
  },

  listSessions() {
    return apiClient.get<{ sessions: Session[] }>('/v1/auth/sessions');
  },

  /** Permanently deletes the account (profile, login, sessions). 204 on success. */
  deleteAccount() {
    return apiClient.delete('/v1/users/me');
  },

  revokeSession(sessionId: string) {
    return apiClient.delete(`/v1/auth/sessions/${sessionId}`);
  },
};
