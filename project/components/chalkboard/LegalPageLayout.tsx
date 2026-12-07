import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import AppShell from './AppShell';
import Card from './Card';
import LegalFooter from './LegalFooter';

export interface LegalSection {
  heading: string;
  body: string;
}

interface LegalPageLayoutProps {
  title: string;
  subtitle?: string;
  lastUpdated?: string;
  sections: LegalSection[];
}

export default function LegalPageLayout({
  title,
  subtitle,
  lastUpdated = 'December 2026',
  sections,
}: LegalPageLayoutProps) {
  const { colors, typography } = useChalkboardTheme();

  return (
    <AppShell maxWidth={820}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={styles.backRow}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          activeOpacity={0.7}
        >
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={[styles.backText, { color: colors.muted }]}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerBlock}>
          <Text
            style={[
              styles.title,
              {
                color: colors.text,
                fontFamily: Platform.OS === 'web' ? typography.headingFamily : undefined,
              },
            ]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text>
          ) : null}
          <Text style={[styles.updated, { color: colors.muted }]}>
            Last updated: {lastUpdated}
          </Text>
        </View>

        <View style={styles.sectionsWrap}>
          {sections.map((sec, idx) => (
            <Card key={idx} style={styles.sectionCard}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>
                {sec.heading}
              </Text>
              <Text style={[styles.sectionBody, { color: colors.muted }]}>
                {sec.body}
              </Text>
            </Card>
          ))}
        </View>

        <LegalFooter />
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    paddingBottom: 40,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
    alignSelf: 'flex-start',
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  headerBlock: {
    marginBottom: 20,
    gap: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  updated: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionsWrap: {
    gap: 12,
  },
  sectionCard: {
    padding: 18,
    gap: 8,
  },
  sectionHeading: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  sectionBody: {
    fontSize: 13.5,
    lineHeight: 21,
  },
});
