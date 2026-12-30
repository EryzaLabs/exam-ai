import { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { useFullscreen } from '@/hooks/useFullscreen';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold
} from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@/context/auth-context';
import { SubscriptionProvider } from '@/context/subscription-context';
import { ThemeProvider } from '@/context/theme-context';
import { LanguageProvider } from '@/context/language-context';
import { ExamProvider, useExam } from '@/context/exam-context';
import { AppConfigProvider } from '@/context/app-config-context';
import { WalkthroughProvider } from '@/context/walkthrough-context';
import FirstTimeWalkthrough from '@/components/FirstTimeWalkthrough';
import PhonePromptModal from '@/components/chalkboard/PhonePromptModal';
import UpiPaymentModal from '@/components/chalkboard/UpiPaymentModal';
import RazorpayQrModal from '@/components/chalkboard/RazorpayQrModal';
import InAppViewerModal from '@/components/chalkboard/InAppViewerModal';
import CommunityPromptModal from '@/components/chalkboard/CommunityPromptModal';
import AppUpdatePrompt from '@/components/chalkboard/AppUpdatePrompt';
import ErrorBoundary from '@/components/ErrorBoundary';
import { checkAndDownloadOtaUpdate } from '@/services/ota-update-service';

SplashScreen.preventAutoHideAsync();

import ResponsiveContainer from '@/components/ResponsiveContainer';

function DynamicWebTitle() {
  const pathname = usePathname();
  const { examInfo, examMode } = useExam();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    let pageTitle = 'Astra Exam AI';
    let pageDescription =
      'Astra Exam AI is a specialized CBT mock test & AI preparation platform for UPSC Principal, UP Principal, DSSSB TGT, and DSSSB PGT exams with bilingual English & Hindi explanations.';

    if (!pathname || pathname === '/' || pathname === '/index') {
      pageTitle = `Astra Exam AI • ${examInfo.shortName} Mocks & CBT Practice`;
    } else if (pathname.startsWith('/exam/upsc')) {
      pageTitle = 'UPSC Principal & Vice-Principal CBT Mock Tests | Astra Exam AI';
      pageDescription =
        'Prepare for the UPSC Principal Examination with focused CBT mock tests covering CCS Rules, GFR 2017, DSEA 1973, RTE, NEP 2020, and school leadership. Try 2 free tests.';
    } else if (pathname.startsWith('/exam/uppsc')) {
      pageTitle = 'UPESSC Exam (Principal, HM, VP, TGT & PGT) Mocks | Astra Exam AI';
      pageDescription =
        'Practice UPESSC Exam (Principal, Headmaster, Vice Principal, TGT & PGT) CBT mock tests and bilingual topic sets covering UP Education Acts, service rules, and leadership.';
    } else if (pathname.startsWith('/exam/tgt')) {
      pageTitle = 'DSSSB TGT Solved Previous-Year Papers & CBT Mocks | Astra Exam AI';
      pageDescription =
        'Practice DSSSB TGT previous-year solved papers and full-length CBT mock tests across subjects with bilingual English & Hindi explanations.';
    } else if (pathname.startsWith('/exam/pgt')) {
      pageTitle = 'DSSSB PGT Subject-Wise Solved Papers & CBT Mocks | Astra Exam AI';
      pageDescription =
        'Strengthen your DSSSB PGT preparation with subject-specific solved papers, full-length CBT simulation, and detailed bilingual explanations.';
    } else if (pathname.includes('/test-list')) {
      pageTitle = `Test Center • ${examInfo.shortName} Mocks | Astra Exam AI`;
    } else if (pathname.includes('/mock-test')) {
      pageTitle = `Live Mock Exam • Astra Exam AI`;
    } else if (pathname.includes('/test-instructions')) {
      pageTitle = `Exam Instructions • ${examInfo.shortName} | Astra Exam AI`;
    } else if (pathname.includes('/test-result')) {
      pageTitle = `Performance Analytics • Astra Exam AI`;
    } else if (pathname.includes('/progress')) {
      pageTitle = `Analytics & Weaknesses • Astra Exam AI`;
    } else if (pathname.includes('/practice')) {
      pageTitle = `Practice Center • ${examInfo.shortName} | Astra Exam AI`;
    } else if (pathname.includes('/custom-test') || pathname.includes('/custom-ai-test')) {
      pageTitle = `AI Custom Test Generator • Astra Exam AI`;
    } else if (pathname.includes('/premium')) {
      pageTitle = `Pass 2026 • Starting ₹49 CBT Mock Test Pass | Astra Exam AI`;
    } else if (pathname.includes('/profile')) {
      pageTitle = `User Profile & Settings • Astra Exam AI`;
    } else if (pathname.includes('/login')) {
      pageTitle = `Sign In • Astra Exam AI`;
    } else if (pathname.includes('/signup')) {
      pageTitle = `Create Account • Astra Exam AI`;
    } else {
      const cleanPath = pathname.replace(/^\//, '').split('/')[0];
      const formatted = cleanPath.charAt(0).toUpperCase() + cleanPath.slice(1);
      pageTitle = `${formatted} • Astra Exam AI`;
    }

    document.title = pageTitle;

    const setMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
      try {
        const selector = `meta[${attr}="${key.replace(/"/g, '\\"')}"]`;
        let el = document.querySelector(selector);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute(attr, key);
          document.head.appendChild(el);
        }
        el.setAttribute('content', content);
      } catch {
        // Safe query fallback
      }
    };

    const canonicalUrl = `https://astra.eryzalabs.cloud${pathname === '/index' ? '/' : pathname || '/'}`;
    try {
      let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!canonicalEl) {
        canonicalEl = document.createElement('link');
        canonicalEl.rel = 'canonical';
        document.head.appendChild(canonicalEl);
      }
      canonicalEl.href = canonicalUrl;
    } catch {}

    setMetaTag('name', 'description', pageDescription);
    setMetaTag('name', 'keywords', 'Astra Exam AI, UPSC Principal, UP Principal, DSSSB TGT, DSSSB PGT, CCS Conduct Rules, GFR 2017, DSEA 1973, NEP 2020, RTE Act');
    setMetaTag('name', 'author', 'Eryza Labs');
    setMetaTag('property', 'og:title', pageTitle);
    setMetaTag('property', 'og:description', pageDescription);
    setMetaTag('property', 'og:url', canonicalUrl);
    setMetaTag('property', 'og:type', 'website');
    setMetaTag('property', 'og:site_name', 'Astra Exam AI');
    setMetaTag('name', 'twitter:title', pageTitle);
    setMetaTag('name', 'twitter:description', pageDescription);

    // BreadcrumbList JSON-LD on exam landing routes
    try {
      const existingLd = document.getElementById('astra-breadcrumb-ld');
      if (pathname && pathname.startsWith('/exam/')) {
        const slug = pathname.split('/')[2] || 'upsc';
        const ld = {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://astra.eryzalabs.cloud/' },
            { '@type': 'ListItem', position: 2, name: slug.toUpperCase(), item: canonicalUrl },
          ],
        };
        const scriptEl = existingLd || document.createElement('script');
        scriptEl.id = 'astra-breadcrumb-ld';
        scriptEl.setAttribute('type', 'application/ld+json');
        scriptEl.textContent = JSON.stringify(ld);
        if (!existingLd) document.head.appendChild(scriptEl);
      } else if (existingLd) {
        existingLd.remove();
      }
    } catch {}

    // Ensure favicon is present and linked
    try {
      let svgIcon = document.querySelector('link[rel="icon"][type="image/svg+xml"]') as HTMLLinkElement | null;
      if (!svgIcon) {
        svgIcon = document.createElement('link');
        svgIcon.rel = 'icon';
        svgIcon.type = 'image/svg+xml';
        document.head.appendChild(svgIcon);
      }
      svgIcon.href = '/astra-mark.svg';

      let pngIcon = document.querySelector('link[rel="icon"][sizes="48x48"]') as HTMLLinkElement | null;
      if (!pngIcon) {
        pngIcon = document.createElement('link');
        pngIcon.rel = 'icon';
        pngIcon.type = 'image/png';
        pngIcon.setAttribute('sizes', '48x48');
        document.head.appendChild(pngIcon);
      }
      pngIcon.href = '/favicon.png';

      let icoLink = document.querySelector('link[rel="shortcut icon"]') as HTMLLinkElement | null;
      if (!icoLink) {
        icoLink = document.createElement('link');
        icoLink.rel = 'shortcut icon';
        document.head.appendChild(icoLink);
      }
      icoLink.href = '/favicon.ico';

      let appleIcon = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
      if (!appleIcon) {
        appleIcon = document.createElement('link');
        appleIcon.rel = 'apple-touch-icon';
        document.head.appendChild(appleIcon);
      }
      appleIcon.href = '/icon-192.png';

      // Load Newsreader & Noto Sans Devanagari fonts for chalkboard headings and bilingual Hindi rendering
      let fontLink = document.querySelector('link#newsreader-font') as HTMLLinkElement | null;
      if (!fontLink) {
        fontLink = document.createElement('link');
        fontLink.id = 'newsreader-font';
        fontLink.rel = 'stylesheet';
        fontLink.href = 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,500..600;1,6..72,500..600&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap';
        document.head.appendChild(fontLink);
      }
    } catch {
      // Safe favicon fallback
    }
  }, [pathname, examInfo, examMode]);

  return null;
}

export default function RootLayout() {
  useFrameworkReady();
  useFullscreen();

  const [fontsLoaded, fontError] = useFonts({
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
      // Background non-blocking OTA update check on native release builds
      if (Platform.OS !== 'web') {
        checkAndDownloadOtaUpdate().catch(() => {});
      }
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ErrorBoundary>
    <ThemeProvider>
      <SafeAreaProvider>
        <AuthProvider>
          <SubscriptionProvider>
            <LanguageProvider>
              <AppConfigProvider>
                <ExamProvider>
                  <WalkthroughProvider>
                    <DynamicWebTitle />
                    <ResponsiveContainer>
                      <Stack
                        screenOptions={{
                          headerShown: false,
                          animation: Platform.OS === 'android' ? 'fade_from_bottom' : 'default',
                          animationDuration: 140,
                        }}
                      >
                        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'none' }} />
                        <Stack.Screen name="test-list" options={{ headerShown: false, animation: 'none' }} />
                        <Stack.Screen name="daily-notes" options={{ headerShown: false, animation: 'none' }} />
                        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
                        <Stack.Screen name="+not-found" />
                      </Stack>
                      <StatusBar style="auto" backgroundColor="transparent" translucent={true} />
                    </ResponsiveContainer>
                    <FirstTimeWalkthrough />
                    <PhonePromptModal />
                    <UpiPaymentModal />
                    <RazorpayQrModal />
                    <InAppViewerModal />
                    <CommunityPromptModal />
                    <AppUpdatePrompt />
                  </WalkthroughProvider>
                </ExamProvider>
              </AppConfigProvider>
            </LanguageProvider>
          </SubscriptionProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </ThemeProvider>
    </ErrorBoundary>
  );
}
