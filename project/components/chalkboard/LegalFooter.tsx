import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, Platform } from 'react-native';
import { router } from 'expo-router';
import { FontAwesome5 } from '@expo/vector-icons';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { TELEGRAM_CHANNEL_URL, WHATSAPP_GROUP_URL } from './CommunityPromptModal';

const LINKS: Array<{ label: string; path: '/terms' | '/privacy' | '/refund' | '/contact' }> = [
  { label: 'Terms & Conditions', path: '/terms' },
  { label: 'Privacy Policy', path: '/privacy' },
  { label: 'Cancellation & Refund', path: '/refund' },
  { label: 'Contact Us', path: '/contact' },
];

export default function LegalFooter() {
  const { colors, radii } = useChalkboardTheme();

  const openCommunityLink = (url: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch(() => {});
    }
  };

  return (
    <View style={[styles.footer, { borderTopColor: colors.line }]}>
      <View style={styles.communityRow}>
        <TouchableOpacity
          onPress={() => openCommunityLink(TELEGRAM_CHANNEL_URL)}
          activeOpacity={0.75}
          style={[
            styles.communityPill,
            {
              borderColor: '#229ED9',
              backgroundColor: 'rgba(34, 158, 217, 0.1)',
              borderRadius: radii.pill,
            },
          ]}
        >
          <FontAwesome5 name="telegram-plane" size={13} color="#229ED9" />
          <Text style={[styles.communityText, { color: colors.text }]}>Telegram</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => openCommunityLink(WHATSAPP_GROUP_URL)}
          activeOpacity={0.75}
          style={[
            styles.communityPill,
            {
              borderColor: '#25D366',
              backgroundColor: 'rgba(37, 211, 102, 0.1)',
              borderRadius: radii.pill,
            },
          ]}
        >
          <FontAwesome5 name="whatsapp" size={14} color="#25D366" />
          <Text style={[styles.communityText, { color: colors.text }]}>WhatsApp</Text>
        </TouchableOpacity>
      </View>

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
    gap: 10,
  },
  communityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 2,
  },
  communityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  communityText: {
    fontSize: 12,
    fontWeight: '700',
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
