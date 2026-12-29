import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useAppStore } from '../store/appStore';

/** What a withdraw-only user may open: sign in, move money out, close positions. */
const OPEN_ROUTES = new Set([
  '/login',
  '/profile',
  '/portfolio',
  '/deposit-withdraw-history',
  '/trade-history',
  '/fees',
  '/terms',
  '/privacy-policy',
]);

/** Full-screen "not available here". `onWithdraw` adds the way out for funds. */
export function RegionBlockedView({ onWithdraw }: { onWithdraw?: () => void }) {
  return (
    <View style={styles.container}>
      <Ionicons name="globe-outline" size={64} color={colors.text.secondary} style={styles.icon} />
      <Text style={styles.title}>Region Not Supported</Text>
      <Text style={styles.subtitle}>
        This app is not available in your region due to regulatory restrictions.
        {onWithdraw ? ' You can still withdraw your funds.' : ''}
      </Text>
      {onWithdraw ? (
        <TouchableOpacity style={styles.button} onPress={onWithdraw} activeOpacity={0.85}>
          <Text style={styles.buttonText}>Withdraw my funds</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/**
 * Withdraw-only mode (backend/geo_block.py decides who gets it). Covers every
 * screen that is not about taking money out. The server enforces the same rule,
 * so this only keeps people away from screens that would fail.
 */
export function WithdrawOnlyGate() {
  const withdrawOnly = useAppStore((s) => s.withdrawOnly);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const pathname = usePathname();
  const router = useRouter();
  const offLimits = withdrawOnly && !OPEN_ROUTES.has(pathname);

  useEffect(() => {
    if (!offLimits || pathname === '/') return;
    // Native modals would sit above this view, so leave them first.
    if (router.canDismiss()) router.dismissAll();
    else router.replace('/');
  }, [offLimits, pathname, router]);

  if (!offLimits) return null;
  return (
    <View style={styles.overlay}>
      <RegionBlockedView onWithdraw={() => router.push(isAuthenticated ? '/profile' : '/login')} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 200, elevation: 200 },
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  icon: { marginBottom: 20 },
  title: {
    color: colors.text.primary,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    color: colors.text.secondary,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  button: {
    marginTop: 28,
    backgroundColor: colors.accent.gold,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  buttonText: { color: colors.background.primary, fontSize: 16, fontWeight: '600' },
});
