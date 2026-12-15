import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { env } from '@/constants/env';
import { tokenStorage } from '@/services/tokenStorage';
import { createRefreshMutex } from '@/services/refreshMutex';
import { decodeJwtPayload } from '@/utils';
import type { ApiErrorBody } from '@/types';

type ProfileIncompleteHandler = () => void;
type SessionExpiredHandler = () => void;
type TokenReuseHandler = () => void;

let onProfileIncomplete: ProfileIncompleteHandler | null = null;
let onSessionExpired: SessionExpiredHandler | null = null;
let onTokenReuse: TokenReuseHandler | null = null;

export function setAuthHandlers(handlers: {
  onProfileIncomplete?: ProfileIncompleteHandler;
  onSessionExpired?: SessionExpiredHandler;
  onTokenReuse?: TokenReuseHandler;
}) {
  if (handlers.onProfileIncomplete) onProfileIncomplete = handlers.onProfileIncomplete;
  if (handlers.onSessionExpired) onSessionExpired = handlers.onSessionExpired;
  if (handlers.onTokenReuse) onTokenReuse = handlers.onTokenReuse;
}

export const apiClient = axios.create({
  baseURL: env.apiUrl,
  timeout: 120_000,
  headers: { Accept: 'application/json' },
});

async function performRefresh(): Promise<string | null> {
  const biometric = await tokenStorage.isBiometricEnabled();
  const refreshToken = await tokenStorage.getRefreshToken(biometric);
  if (!refreshToken) return null;

  try {
    const { data } = await axios.post(`${env.apiUrl}/v1/auth/refresh`, { refreshToken });
    await tokenStorage.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      sessionId: data.sessionId,
      expiresIn: data.expiresIn,
      biometricProtected: biometric,
    });
    return data.accessToken;
  } catch (err) {
    const error = err as AxiosError<ApiErrorBody>;
    const status = error.response?.status;
    if (error.response?.data?.code === 'TOKEN_REUSE_DETECTED') {
      await tokenStorage.clearAll();
      onTokenReuse?.();
    } else if (status === 401 || status === 403) {
      await tokenStorage.clearAll();
      onSessionExpired?.();
    }
    // Offline, timeouts, 429 and 5xx keep the session: the refresh token is
    // still valid, so the next request can try again instead of logging out.
    return null;
  }
}

const refreshMutex = createRefreshMutex(performRefresh);

apiClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await tokenStorage.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config;
    if (!original) throw error;

    const code = error.response?.data?.code;
    const status = error.response?.status;

    if (status === 403 && code === 'PROFILE_INCOMPLETE') {
      onProfileIncomplete?.();
      throw error;
    }

    const retried = (original as { _retried?: boolean })._retried;
    if (status === 401 && !retried && !original.url?.includes('/v1/auth/')) {
      (original as { _retried?: boolean })._retried = true;
      const newToken = await refreshMutex.refresh();
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(original);
      }
    }

    throw error;
  },
);

export function getApiError(error: unknown): ApiErrorBody | null {
  if (axios.isAxiosError(error) && error.response?.data) {
    return error.response.data as ApiErrorBody;
  }
  return null;
}

export function getRoleFromToken(accessToken: string): 'CUSTOMER' | 'ADMIN' {
  const payload = decodeJwtPayload(accessToken);
  return (payload?.role as 'CUSTOMER' | 'ADMIN') ?? 'CUSTOMER';
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function scheduleProactiveRefresh(expiresIn: number) {
  if (refreshTimer) clearTimeout(refreshTimer);
  const delay = Math.max((expiresIn - 120) * 1000, 0);
  refreshTimer = setTimeout(() => {
    void refreshMutex.refresh();
  }, delay);
}
