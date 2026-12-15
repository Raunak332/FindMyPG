/*
 * Web account deletion for FindMyPG (Google Play "delete account" URL).
 * Flow: POST /v1/auth/otp/send (LOGIN) -> POST /v1/auth/otp/verify -> DELETE /v1/users/me.
 * Tokens live only in memory on this page and are never stored.
 */
(function () {
  'use strict';

  var config = window.FINDMYPG_CONFIG || {};
  var apiBase = (config.apiBaseUrl || '').replace(/\/+$/, '');
  var siteKey = config.turnstileSiteKey || '';

  var $ = function (id) { return document.getElementById(id); };
  var steps = ['step-phone', 'step-otp', 'step-confirm', 'step-done', 'step-cancelled', 'flow-unavailable'];

  var state = { phone: '', accessToken: '', sessionId: '', captchaToken: '', widgetId: null };

  function show(id) {
    steps.forEach(function (s) { $(s).hidden = s !== id; });
    var focusable = $(id).querySelector('input, button');
    if (focusable) focusable.focus();
  }

  function formatPhone(p) { return '+91 ' + p.slice(0, 5) + ' ' + p.slice(5); }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    if (busy) {
      button.dataset.label = button.textContent;
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + (label || 'Please wait');
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
    }
  }

  function api(path, options) {
    options = options || {};
    var headers = { Accept: 'application/json' };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (state.accessToken) headers.Authorization = 'Bearer ' + state.accessToken;
    return fetch(apiBase + path, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'omit',
    }).then(function (res) {
      if (res.status === 204) return {};
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.message || 'Request failed');
          err.code = data.code || '';
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function friendlyError(err) {
    switch (err.code) {
      case 'INVALID_PHONE_NUMBER':
      case 'VALIDATION_ERROR':
        return 'Please check the number and try again.';
      case 'CAPTCHA_FAILED':
        return 'The security check failed. Please complete it again.';
      case 'OTP_RATE_LIMIT_EXCEEDED':
      case 'RATE_LIMIT_EXCEEDED':
        return 'Too many attempts. Please wait 15 minutes and try again.';
      case 'OTP_LOCKOUT':
        return 'Too many wrong codes. Please wait 15 minutes and try again.';
      case 'INVALID_OTP':
        return err.message || 'That code is not right.';
      case 'OTP_EXPIRED':
        return 'That code has expired or this number has no FindMyPG account. Tap \u201cChange number or resend code\u201d to try again.';
      case 'USER_NOT_FOUND':
        return 'There is no FindMyPG account for this number, so there is nothing to delete.';
      case 'ADMIN_ACCOUNT_DELETION_FORBIDDEN':
        return 'Admin accounts cannot be deleted here. Please contact us by email.';
      case 'SMS_PROVIDER_UNAVAILABLE':
      case 'SMS_TEMPORARILY_UNAVAILABLE':
      case 'SERVICE_UNAVAILABLE':
        return 'We could not send the code right now. Please try again in a few minutes, or email us.';
      default:
        if (err instanceof TypeError) return 'Could not reach FindMyPG. Check your connection and try again.';
        return 'Something went wrong. Please try again, or email us.';
    }
  }

  /* ── CAPTCHA (Cloudflare Turnstile) ─────────────────────────────── */

  function loadCaptcha() {
    if (!siteKey) return;
    $('captcha').hidden = false;
    window.onFindMyPgTurnstileLoad = function () {
      state.widgetId = window.turnstile.render('#captcha', {
        sitekey: siteKey,
        callback: function (token) { state.captchaToken = token; },
        'expired-callback': function () { state.captchaToken = ''; },
        'error-callback': function () { state.captchaToken = ''; },
      });
    };
    var script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onFindMyPgTurnstileLoad';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  function resetCaptcha() {
    state.captchaToken = '';
    if (window.turnstile && state.widgetId !== null) window.turnstile.reset(state.widgetId);
  }

  /* ── Steps ──────────────────────────────────────────────────────── */

  $('phone').addEventListener('input', function (e) {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
  });
  $('otp').addEventListener('input', function (e) {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  });

  $('step-phone').addEventListener('submit', function (e) {
    e.preventDefault();
    var phone = $('phone').value.trim();
    var error = $('phone-error');
    error.textContent = '';
    if (!/^[6-9]\d{9}$/.test(phone)) {
      error.textContent = 'Enter your 10-digit Indian mobile number.';
      return;
    }
    if (siteKey && !state.captchaToken) {
      error.textContent = 'Please complete the security check.';
      return;
    }
    var button = $('send-otp');
    setBusy(button, true, 'Sending');
    var body = { phoneNumber: phone, intent: 'LOGIN' };
    if (state.captchaToken) body.captchaToken = state.captchaToken;
    api('/v1/auth/otp/send', { method: 'POST', body: body })
      .then(function () {
        state.phone = phone;
        $('otp-phone').textContent = formatPhone(phone);
        $('otp').value = '';
        $('otp-error').textContent = '';
        show('step-otp');
      })
      .catch(function (err) { error.textContent = friendlyError(err); })
      .then(function () { setBusy(button, false); resetCaptcha(); });
  });

  $('step-otp').addEventListener('submit', function (e) {
    e.preventDefault();
    var otp = $('otp').value.trim();
    var error = $('otp-error');
    error.textContent = '';
    if (!/^\d{6}$/.test(otp)) {
      error.textContent = 'Enter the 6-digit code.';
      return;
    }
    var button = $('verify-otp');
    setBusy(button, true, 'Verifying');
    api('/v1/auth/otp/verify', { method: 'POST', body: { phoneNumber: state.phone, otp: otp, intent: 'LOGIN' } })
      .then(function (data) {
        state.accessToken = data.accessToken;
        state.sessionId = data.sessionId;
        $('confirm-phone').textContent = formatPhone(state.phone);
        $('confirm-check').checked = false;
        $('confirm-delete').disabled = true;
        $('confirm-error').textContent = '';
        show('step-confirm');
      })
      .catch(function (err) { error.textContent = friendlyError(err); })
      .then(function () { setBusy(button, false); });
  });

  $('change-number').addEventListener('click', function () {
    show('step-phone');
  });

  $('confirm-check').addEventListener('change', function (e) {
    $('confirm-delete').disabled = !e.target.checked;
  });

  $('step-confirm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!$('confirm-check').checked) return;
    var button = $('confirm-delete');
    var error = $('confirm-error');
    error.textContent = '';
    setBusy(button, true, 'Deleting');
    $('cancel-delete').disabled = true;
    api('/v1/users/me', { method: 'DELETE' })
      .then(function () {
        state.accessToken = '';
        state.sessionId = '';
        show('step-done');
      })
      .catch(function (err) {
        if (err.status === 401) {
          error.textContent = 'Your verification expired. Please start again.';
          state.accessToken = '';
        } else {
          error.textContent = friendlyError(err);
        }
        setBusy(button, false);
        $('cancel-delete').disabled = false;
      });
  });

  $('cancel-delete').addEventListener('click', function () {
    // End only the session this page created, so other devices stay logged in.
    var sessionId = state.sessionId;
    var done = function () {
      state.accessToken = '';
      state.sessionId = '';
      show('step-cancelled');
    };
    if (!sessionId || !state.accessToken) return done();
    api('/v1/auth/sessions/' + encodeURIComponent(sessionId), { method: 'DELETE' }).then(done, done);
  });

  /* ── Start ──────────────────────────────────────────────────────── */

  if (!apiBase || !window.fetch) {
    show('flow-unavailable');
    return;
  }
  loadCaptcha();
  steps.forEach(function (s) { $(s).hidden = s !== 'step-phone'; });
})();
