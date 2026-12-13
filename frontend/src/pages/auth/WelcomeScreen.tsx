import React from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLightStatusBar } from '@/hooks/useStatusBarStyle';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { Icon, type IconName } from '@/components/ui/Icon';
import { BrandMark } from '@/components/layout/BrandMark';
import { colors, radius, space, useResponsive } from '@/styles/theme';
import type { AuthStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

const VALUE_PROPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'tag', title: 'Rent, upfront', body: 'Starting rent and room-wise prices before you make a single call.' },
  { icon: 'check-circle', title: 'See what’s open', body: 'Know which PGs have rooms available right now.' },
  { icon: 'phone', title: 'Talk to the owner', body: 'Call or WhatsApp the owner directly to plan a visit.' },
];

const PRIVACY_URL = 'https://findmypg.com/privacy';
const TERMS_URL = 'https://findmypg.com/terms';

export function WelcomeScreen({ navigation }: Props) {
  useLightStatusBar();
  const { isTablet } = useResponsive();
  const signUp = () => navigation.navigate('PhoneEntry', { intent: 'SIGNUP' });
  const logIn = () => navigation.navigate('PhoneEntry', { intent: 'LOGIN' });

  const hero = (
    <View style={[styles.hero, isTablet && styles.heroTablet]}>
      <BrandMark size={32} variant="light" withWordmark />
      <View style={styles.heroCopy}>
        <View style={styles.cityTag}>
          <Icon name="map-pin" size={12} color={colors.accent} />
          <Text variant="caption" style={styles.cityTagText}>
            Now live in Bengaluru
          </Text>
        </View>
        <Text variant="display" tone="inverse" style={[styles.headline, isTablet && styles.headlineTablet]} accessibilityRole="header">
          Find a PG near college or work, without the guesswork.
        </Text>
        <Text variant="body" style={styles.heroBody}>
          Compare PGs by rent, room type and amenities, see what’s available, and reach owners directly.
        </Text>
      </View>
      <View style={styles.props}>
        {VALUE_PROPS.map((p) => (
          <View key={p.title} style={styles.prop}>
            <View style={styles.propIcon}>
              <Icon name={p.icon} size={18} color={colors.white} />
            </View>
            <View style={styles.flex}>
              <Text variant="bodyStrong" tone="inverse">
                {p.title}
              </Text>
              <Text variant="small" style={styles.propBody}>
                {p.body}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  const actions = (
    <View style={[styles.actions, isTablet && styles.actionsTablet]}>
      {isTablet ? (
        <View style={styles.actionsIntro}>
          <Text variant="h1">Welcome to FindMyPG</Text>
          <Text variant="body" tone="secondary">
            Sign up with your mobile number. It takes under a minute.
          </Text>
        </View>
      ) : null}
      <Button title="Get started" size="lg" rightIcon="arrow-right" onPress={signUp} />
      <Button title="I already have an account" variant="outline" size="lg" onPress={logIn} />
      <Text variant="caption" tone="muted" align="center" style={styles.legal}>
        By continuing you agree to our{' '}
        <Text variant="caption" style={styles.legalLink} accessibilityRole="link" onPress={() => void Linking.openURL(TERMS_URL)}>
          Terms
        </Text>{' '}
        and{' '}
        <Text variant="caption" style={styles.legalLink} accessibilityRole="link" onPress={() => void Linking.openURL(PRIVACY_URL)}>
          Privacy Policy
        </Text>
        .
      </Text>
    </View>
  );

  if (isTablet) {
    return (
      <View style={styles.split}>
        <SafeAreaView style={styles.splitHero} edges={['top', 'bottom', 'left']}>
          {hero}
        </SafeAreaView>
        <SafeAreaView style={styles.splitActions} edges={['top', 'bottom', 'right']}>
          {actions}
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView bounces={false} contentContainerStyle={styles.mobileScroll} showsVerticalScrollIndicator={false}>
        <SafeAreaView edges={['top']} style={styles.mobileHero}>
          {hero}
        </SafeAreaView>
        <SafeAreaView edges={['bottom']}>{actions}</SafeAreaView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  mobileScroll: { flexGrow: 1 },
  mobileHero: { flexGrow: 1, backgroundColor: colors.primaryDeep },
  hero: { flexGrow: 1, paddingHorizontal: space[6], paddingTop: space[4], paddingBottom: space[8] },
  heroTablet: { paddingHorizontal: space[12], paddingTop: space[10], paddingBottom: space[12], justifyContent: 'space-between' },
  heroCopy: { marginTop: space[10] },
  cityTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1.5],
    paddingVertical: space[1],
    paddingLeft: space[2],
    paddingRight: space[3],
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cityTagText: { color: 'rgba(255,255,255,0.9)' },
  headline: { marginTop: space[4] },
  headlineTablet: { fontSize: 44, lineHeight: 50, letterSpacing: -1.2, maxWidth: 560 },
  heroBody: { color: 'rgba(255,255,255,0.78)', marginTop: space[3], maxWidth: 480 },
  props: { marginTop: space[8], gap: space[5] },
  prop: { flexDirection: 'row', gap: space[3], alignItems: 'flex-start', maxWidth: 480 },
  propIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  propBody: { color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  actions: { paddingHorizontal: space[6], paddingTop: space[6], paddingBottom: space[4], gap: space[3], backgroundColor: colors.background },
  actionsTablet: { width: '100%', maxWidth: 400, alignSelf: 'center', paddingHorizontal: 0 },
  actionsIntro: { gap: space[2], marginBottom: space[5] },
  legal: { marginTop: space[2], lineHeight: 18 },
  legalLink: { color: colors.text, textDecorationLine: 'underline' },
  split: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  splitHero: { flex: 1.1, backgroundColor: colors.primaryDeep },
  splitActions: { flex: 1, justifyContent: 'center', paddingHorizontal: space[10] },
});
