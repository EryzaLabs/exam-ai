import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, ScrollView, Image } from 'react-native';
import { router, usePathname, useLocalSearchParams } from 'expo-router';
import {
  Home,
  FileText,
  Clock,
  Grid,
  SlidersHorizontal,
  BookOpen,
  Brain,
  BarChart2,
  MessageSquare,
  Bookmark,
  User,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useAuth } from '@/context/auth-context';
import { useSub } from '@/context/subscription-context';
import { useLanguage } from '@/context/language-context';
import AstraLogo from './AstraLogo';
import SpotlightTarget from '@/components/SpotlightTarget';

export const NAV_ITEMS = [
  { label: 'Home', labelHi: 'होम', path: '/', icon: Home },
  { label: 'Tests', labelHi: 'टेस्ट', path: '/test-list', icon: FileText },
  { label: 'Full Mocks', labelHi: 'फुल मॉक्स', path: '/test-list?category=full', icon: Clock },
  { label: 'Topic Wise', labelHi: 'टॉपिक वाइज', path: '/test-list?category=topic', icon: Grid },
  { label: 'Daily Notes', labelHi: 'दैनिक नोट्स', path: '/daily-notes', icon: BookOpen },
  { label: 'Books', labelHi: 'पुस्तकें', path: '/books', icon: BookOpen },
  { label: 'Custom Test 👑', labelHi: 'कस्टम टेस्ट 👑', path: '/custom-test', icon: SlidersHorizontal, requiresSub: true },
  { label: 'Practice', labelHi: 'अभ्यास', path: '/practice', icon: Brain },
  { label: 'Analytics', labelHi: 'एनालिटिक्स', path: '/progress', icon: BarChart2 },
  { label: 'Vidya AI', labelHi: 'विद्या AI', path: '/assistant', icon: MessageSquare, isVidya: true },
  { label: 'Bookmarks', labelHi: 'बुकमार्क्स', path: '/bookmarks', icon: Bookmark },
  { label: 'Profile', labelHi: 'प्रोफ़ाइल', path: '/profile', icon: User },
];

export default function SideNav() {
  const pathname = usePathname();
  const { category: activeCategory } = useLocalSearchParams<{ category?: string }>();
  const { colors, typography, radii } = useChalkboardTheme();
  const { user } = useAuth();
  const { isSubscribed, subscriptionData } = useSub();
  const { isHindi } = useLanguage();

  const activePlanLabel = (() => {
    const pid = String(subscriptionData?.planId || '').toLowerCase();
    if (pid === 'notes_monthly') return 'Notes Pass Active';
    if (pid === 'mocks_monthly') return 'Mocks Pass Active';
    if (pid === 'combo_monthly') return 'Combo Pass Active';
    if (pid === 'monthly') return 'Pro Monthly Active';
    if (pid === 'lifetime') return 'Lifetime Pass Active';
    return 'Series Pass Active';
  })();

  const isItemActive = (path: string) => {
    if (path === '/') {
      return pathname === '/' || pathname === '/index';
    }
    if (path === '/test-list') {
      return pathname.startsWith('/test-list') && (!activeCategory || activeCategory === 'all');
    }
    if (path === '/test-list?category=full') {
      return pathname.startsWith('/test-list') && activeCategory === 'full';
    }
    if (path === '/test-list?category=topic') {
      return pathname.startsWith('/test-list') && activeCategory === 'topic';
    }
    return pathname.startsWith(path);
  };

  return (
    <View
      style={[
        styles.sidebar,
        {
          backgroundColor: colors.surface,
          borderRightColor: colors.line,
        },
      ]}
    >
      {/* Brand Header with Theme-Aware Astra Logo */}
      <TouchableOpacity
        style={styles.brandHeader}
        onPress={() => router.push('/')}
        activeOpacity={0.8}
      >
        <AstraLogo variant="full" height={32} />
      </TouchableOpacity>

      {/* Nav Menu */}
      <ScrollView style={styles.menuScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.menuList}>
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item.path);
            const Icon = item.icon;
            const targetId =
              item.path === '/practice'
                ? 'nav-practice-side'
                : item.path === '/assistant'
                ? 'nav-vidya-side'
                : item.path === '/progress'
                ? 'nav-analytics-side'
                : null;

            const buttonEl = (
              <TouchableOpacity
                key={item.path}
                style={[
                  styles.navItem,
                  {
                    backgroundColor: active ? colors.surface2 : 'transparent',
                    borderColor: active ? colors.line : 'transparent',
                    borderRadius: radii.button,
                  },
                ]}
                onPress={() => router.push(((item as any).requiresSub && !isSubscribed ? '/premium' : item.path) as any)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                {item.isVidya ? (
                  <Image
                    source={require('@/assets/images/vidya.png')}
                    style={styles.vidyaNavImg}
                    resizeMode="contain"
                  />
                ) : (
                  <Icon
                    size={19}
                    color={active ? colors.text : colors.muted}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                )}
                <Text
                  style={[
                    styles.navItemText,
                    {
                      color: active ? colors.text : colors.muted,
                      fontWeight: active ? '700' : '500',
                    },
                  ]}
                >
                  {isHindi ? item.labelHi : item.label}
                </Text>
              </TouchableOpacity>
            );

            return targetId ? (
              <SpotlightTarget key={item.path} id={targetId}>
                {buttonEl}
              </SpotlightTarget>
            ) : (
              buttonEl
            );
          })}
        </View>
      </ScrollView>

      {/* Pass Status Card at bottom */}
      <View style={[styles.footerCard, { borderTopColor: colors.line }]}>
        <TouchableOpacity
          style={[
            styles.statusBox,
            {
              backgroundColor: isSubscribed ? colors.successBg : colors.surface2,
              borderColor: isSubscribed ? colors.success : colors.accent,
              borderRadius: radii.button,
            },
          ]}
          onPress={() => router.push('/premium' as any)}
          activeOpacity={0.8}
        >
          <ShieldCheck size={16} color={isSubscribed ? colors.success : colors.accent} />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.statusTitle,
                { color: isSubscribed ? colors.success : colors.text },
              ]}
              numberOfLines={1}
            >
              {isSubscribed ? activePlanLabel : 'Upgrade Pass'}
            </Text>
            <Text style={[styles.statusSubtitle, { color: colors.muted }]} numberOfLines={1}>
              {isSubscribed ? 'View access & upgrades' : 'Plans from ₹49/mo'}
            </Text>
          </View>
          <ChevronRight size={14} color={isSubscribed ? colors.success : colors.accent} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 240,
    height: '100%',
    borderRightWidth: 1,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'transparent',
  },
  brandLogoImg: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  vidyaNavImg: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  brandTagline: {
    fontSize: 11,
    fontWeight: '500',
  },
  menuScroll: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  menuList: {
    gap: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    minHeight: 44,
  },
  navItemText: {
    fontSize: 14.5,
  },
  footerCard: {
    padding: 16,
    borderTopWidth: 1,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: 1,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
});
