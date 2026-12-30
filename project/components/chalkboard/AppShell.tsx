import React, { useMemo } from 'react';
import {
  View,
  StyleSheet,
  useWindowDimensions,
  Platform,
  TouchableOpacity,
  Text,
  Image,
  PanResponder,
} from 'react-native';
import { MessageSquare } from 'lucide-react-native';
import { router, usePathname } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { useLanguage } from '@/context/language-context';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import SideNav from './SideNav';
import BottomNav, { MOBILE_TABS } from './BottomNav';
import TopBar from './TopBar';
import SpotlightTarget from '@/components/SpotlightTarget';

export interface AppShellProps {
  children: React.ReactNode;
  maxWidth?: number;
  hideSidebar?: boolean;
  title?: string;
}

export default function AppShell({
  children,
  maxWidth = 820,
  hideSidebar = false,
}: AppShellProps) {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 700;
  const { user } = useAuth();
  const { t } = useLanguage();
  const { colors, radii } = useChalkboardTheme();
  const pathname = usePathname();

  // Show floating AI action button on mobile if on Home or Practice
  const showFloatingAI =
    !isDesktop && (pathname === '/' || pathname === '/practice');

  // If user is guest and on guest flows, don't show desktop sidebar
  const showSidebar = isDesktop && !hideSidebar && user;

  const activeTabIndex = MOBILE_TABS.findIndex((tab) =>
    tab.path === '/'
      ? pathname === '/' || pathname === '/index'
      : pathname === tab.path || pathname.startsWith(`${tab.path}/`)
  );

  const swipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) => {
          if (Platform.OS === 'web' || isDesktop || activeTabIndex === -1) return false;
          return Math.abs(gs.dx) > 22 && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.8;
        },
        onPanResponderRelease: (_, gs) => {
          if (activeTabIndex === -1) return;
          const swipeLeft = gs.dx < -60 || (gs.dx < -30 && gs.vx < -0.45);
          const swipeRight = gs.dx > 60 || (gs.dx > 30 && gs.vx > 0.45);
          if (swipeLeft && activeTabIndex < MOBILE_TABS.length - 1) {
            router.navigate(MOBILE_TABS[activeTabIndex + 1].path as any);
          } else if (swipeRight && activeTabIndex > 0) {
            router.navigate(MOBILE_TABS[activeTabIndex - 1].path as any);
          }
        },
      }),
    [isDesktop, activeTabIndex]
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={styles.horizontalWrap}>
        {/* Desktop Sidebar */}
        {showSidebar && <SideNav />}

        {/* Main Content Area */}
        <View style={styles.mainColumn}>
          {/* Top Bar */}
          <TopBar showLogo={!showSidebar} />

          {/* Scrollable / Page Content */}
          <View style={styles.contentWrap} {...swipeResponder.panHandlers}>
            <View
              style={[
                styles.innerContent,
                maxWidth ? { maxWidth } : { width: '100%' },
              ]}
            >
              {children}
            </View>
          </View>

          {/* Mobile Floating AI Action */}
          {showFloatingAI && (
            <SpotlightTarget
              id="floating-vidya-btn"
              style={{ position: 'absolute', bottom: 76, right: 20, zIndex: 99 }}
            >
              <TouchableOpacity
                style={[
                  styles.floatingAI,
                  {
                    backgroundColor: colors.accent,
                    borderRadius: radii.pill,
                  },
                ]}
                onPress={() => router.push('/assistant')}
                activeOpacity={0.8}
                accessibilityLabel="Open Vidya AI study assistant"
              >
                <Image
                  source={require('@/assets/images/vidya.png')}
                  style={styles.floatingVidyaImg}
                  resizeMode="contain"
                />
                <Text style={[styles.floatingAIText, { color: colors.accentText }]}>
                  {t('Ask Vidya', 'विद्या से पूछें')}
                </Text>
              </TouchableOpacity>
            </SpotlightTarget>
          )}

          {/* Mobile Bottom Navigation */}
          {!isDesktop && <BottomNav />}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  horizontalWrap: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    height: '100%',
  },
  mainColumn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    height: '100%',
    position: 'relative',
  },
  contentWrap: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  innerContent: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
  floatingAI: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  floatingVidyaImg: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  floatingAIText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
