import * as SecureStore from 'expo-secure-store';

const KEYS = {
  accessToken: 'accessToken',
  refreshToken: 'refreshToken',
  refreshTokenBio: 'refreshTokenBio',
  sessionId: 'sessionId',
  userId: 'userId',
  phone: 'phone',
  expiresAt: 'expiresAt',
  biometricUnlockEnabled: 'biometricUnlockEnabled',
  pendingDeepLink: 'pendingDeepLink',
  biometricOnboardingShown: 'biometricOnboardingShown',
} as const;

async function getItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function setItem(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

async function deleteItem(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  async getAccessToken() {
    return getItem(KEYS.accessToken);
  },
  async getRefreshToken(biometric = false) {
    if (biometric) {
      return getItem(KEYS.refreshTokenBio);
    }
    return getItem(KEYS.refreshToken);
  },
  async getSessionId() {
    return getItem(KEYS.sessionId);
  },
  async getUserId() {
    return getItem(KEYS.userId);
  },
  async getPhone() {
    return getItem(KEYS.phone);
  },
  async getExpiresAt() {
    const val = await getItem(KEYS.expiresAt);
    return val ? Number(val) : null;
  },
  async isBiometricEnabled() {
    return (await getItem(KEYS.biometricUnlockEnabled)) === 'true';
  },
  async setBiometricEnabled(enabled: boolean) {
    if (enabled) {
      await setItem(KEYS.biometricUnlockEnabled, 'true');
    } else {
      await deleteItem(KEYS.biometricUnlockEnabled);
    }
  },
  async setTokens(params: {
    accessToken: string;
    refreshToken: string;
    sessionId: string;
    userId?: string;
    phone?: string;
    expiresIn: number;
    biometricProtected?: boolean;
  }) {
    const expiresAt = String(Date.now() + params.expiresIn * 1000);
    await setItem(KEYS.accessToken, params.accessToken);
    await setItem(KEYS.sessionId, params.sessionId);
    await setItem(KEYS.expiresAt, expiresAt);
    if (params.userId) await setItem(KEYS.userId, params.userId);
    if (params.phone) await setItem(KEYS.phone, params.phone);

    if (params.biometricProtected) {
      await setItem(KEYS.refreshTokenBio, params.refreshToken);
      await deleteItem(KEYS.refreshToken);
    } else {
      await setItem(KEYS.refreshToken, params.refreshToken);
      await deleteItem(KEYS.refreshTokenBio);
    }
  },
  async migrateRefreshToBiometric() {
    const token = await getItem(KEYS.refreshToken);
    if (token) {
      await setItem(KEYS.refreshTokenBio, token);
      await deleteItem(KEYS.refreshToken);
    }
  },
  async migrateRefreshFromBiometric() {
    const token = await getItem(KEYS.refreshTokenBio);
    if (token) {
      await setItem(KEYS.refreshToken, token);
      await deleteItem(KEYS.refreshTokenBio);
    }
  },
  async getPendingDeepLink() {
    const raw = await getItem(KEYS.pendingDeepLink);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      const captured = new Date(parsed.capturedAt).getTime();
      if (Date.now() - captured > 24 * 60 * 60 * 1000) {
        await deleteItem(KEYS.pendingDeepLink);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },
  async setPendingDeepLink(link: object) {
    await setItem(KEYS.pendingDeepLink, JSON.stringify(link));
  },
  async clearPendingDeepLink() {
    await deleteItem(KEYS.pendingDeepLink);
  },
  async isBiometricOnboardingShown() {
    return (await getItem(KEYS.biometricOnboardingShown)) === 'true';
  },
  async setBiometricOnboardingShown() {
    await setItem(KEYS.biometricOnboardingShown, 'true');
  },
  async clearAll() {
    await Promise.all(Object.values(KEYS).map((k) => deleteItem(k)));
  },
};
