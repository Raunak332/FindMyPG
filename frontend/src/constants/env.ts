export const env = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080',
  turnstileSiteKey: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '',
  turnstileBaseUrl: process.env.EXPO_PUBLIC_TURNSTILE_BASE_URL ?? 'https://findmypg.com',
  captchaMock: process.env.EXPO_PUBLIC_CAPTCHA_MOCK === 'test-pass',
  biometricMock: process.env.EXPO_PUBLIC_BIOMETRIC_MOCK === 'true',
} as const;
