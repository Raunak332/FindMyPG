import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { env } from '@/constants/env';
import { colors, radius, space } from '@/styles/theme';
import { Text } from './Text';
import { Icon } from './Icon';

interface TurnstileWebViewProps {
  onToken: (token: string) => void;
  onError?: () => void;
  resetKey?: number;
}

export function TurnstileWebView({ onToken, onError, resetKey = 0 }: TurnstileWebViewProps) {
  useEffect(() => {
    if (env.captchaMock) {
      onToken('test-pass');
    }
  }, [onToken, resetKey]);

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
      <style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:80px;background:#F8F8F6;}</style>
    </head>
    <body>
      <div class="cf-turnstile" data-sitekey="${env.turnstileSiteKey}" data-callback="onSuccess"
        data-expired-callback="onExpired" data-error-callback="onFail"></div>
      <script>
        function send(msg) { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
        function onSuccess(token) { send({ type: 'token', token: token }); }
        function onExpired() { send({ type: 'expired' }); }
        function onFail() { send({ type: 'error' }); }
      </script>
    </body>
    </html>
  `;

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; token?: string };
      if (data.type === 'token' && data.token) {
        onToken(data.token);
      } else if (data.type === 'expired' || data.type === 'error') {
        onError?.();
      }
    } catch {
      onError?.();
    }
  };

  if (env.captchaMock) {
    return (
      <View style={styles.mock}>
        <Icon name="check-circle" size={16} color={colors.success} />
        <Text variant="small" tone="secondary">
          Verified (test mode)
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        key={resetKey}
        // Turnstile refuses to run on about:blank, which is the page's origin
        // without a baseUrl. The host must be allowed in the Turnstile widget
        // settings (Cloudflare's test keys allow any host).
        source={{ html, baseUrl: env.turnstileBaseUrl }}
        originWhitelist={['*']}
        onMessage={handleMessage}
        onError={() => onError?.()}
        style={styles.webview}
        scrollEnabled={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 80,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSubtle,
  },
  webview: { flex: 1, backgroundColor: 'transparent' },
  mock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    height: 48,
    paddingHorizontal: space[3],
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
