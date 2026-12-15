// Wraps app.json so cloud builds can't ship an app that talks to localhost.
// The API URL comes from EAS environment variables (see README "Android test build").
module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  if (profile === 'preview' || profile === 'production') {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
    if (!/^https:\/\/[^/]+/.test(apiUrl) || /localhost|127\.0\.0\.1/.test(apiUrl)) {
      throw new Error(
        `EXPO_PUBLIC_API_URL must be your public https:// API address for the "${profile}" build ` +
          `(got "${apiUrl || 'nothing'}"). Set it with: ` +
          `eas env:create --environment ${profile} --name EXPO_PUBLIC_API_URL --value https://<your-domain> --visibility plaintext`,
      );
    }
    if (!process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY) {
      throw new Error(`EXPO_PUBLIC_TURNSTILE_SITE_KEY must be set for the "${profile}" build.`);
    }
  }
  return config;
};
