import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

const LINKS: Array<{ label: string; path: '/terms' | '/privacy' | '/refund' | '/contact' }> = [
  { label: 'Terms & Conditions', path: '/terms' },
  { label: 'Privacy Policy', path: '/privacy' },
  { label: 'Cancellation & Refund', path: '/refund' },
  { label: 'Contact Us', path: '/contact' },
];

export default function LegalFooter() {
  const { colors } = useChalkboardTheme();

  return (
    <View style={[styles.footer, { borderTopColor: colors.line }]}>
      <View style={styles.linksRow}>
        {LINKS.map((item, idx) => (
          <React.Fragment key={item.path}>
            <TouchableOpacity
              onPress={() => router.push(item.path as any)}
              activeOpacity={0.7}
            >
              <Text style={[styles.linkText, { color: colors.muted }]}>
                {item.label}
              </Text>
            </TouchableOpacity>
            {idx < LINKS.length - 1 ? (
              <Text style={[styles.dot, { color: colors.muted }]}>·</Text>
            ) : null}
          </React.Fragment>
        ))}
      </View>
      <Text style={[styles.copyText, { color: colors.muted }]}>
        © {new Date().getFullYear()} Astra Exam AI · Eryza Labs
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    marginTop: 28,
    paddingTop: 18,
    paddingBottom: 20,
    borderTopWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  dot: {
    fontSize: 12.5,
  },
  copyText: {
    fontSize: 11.5,
  },
});
