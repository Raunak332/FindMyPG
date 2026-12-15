/*
 * Settings for the account deletion page. Filled from site.config.json by build.mjs.
 *
 * apiBaseUrl: public URL of the Auth gateway (the service on port 8080), no
 *   trailing slash, e.g. "https://api.findmypg.in". If empty, the online form is
 *   hidden and the page shows only the in-app and email options.
 * turnstileSiteKey: the Cloudflare Turnstile site key the app uses
 *   (EXPO_PUBLIC_TURNSTILE_SITE_KEY). Add this site's domain to the widget's
 *   allowed hostnames in Cloudflare. Leave empty only when the backend runs with
 *   CAPTCHA_PROVIDER=mock (local testing).
 */
(function () {
  var value = function (v) { return v.indexOf('{{') === 0 ? '' : v; };
  window.FINDMYPG_CONFIG = {
    apiBaseUrl: value('{{API_BASE_URL}}'),
    turnstileSiteKey: value('{{TURNSTILE_SITE_KEY}}'),
  };
})();
