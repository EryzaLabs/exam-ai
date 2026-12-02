import { Linking, Platform } from 'react-native';
import { trackFunnelEvent } from '@/services/analytics-service';

const SITE_ORIGIN = 'https://exambc.alaotach.com';

export function getPublicOrigin(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return SITE_ORIGIN;
}

export async function shareScoreOnWhatsApp(params: {
  testTitle: string;
  percentage: number;
  examCategory?: string;
  referralCode?: string;
}): Promise<void> {
  const origin = getPublicOrigin();
  const examSlug =
    params.examCategory && ['upsc', 'uppsc', 'tgt', 'pgt'].includes(params.examCategory.toLowerCase())
      ? params.examCategory.toLowerCase()
      : 'upsc';

  const url = params.referralCode
    ? `${origin}/exam/${examSlug}?ref=${encodeURIComponent(params.referralCode)}&utm_source=whatsapp_share`
    : `${origin}/exam/${examSlug}?utm_source=whatsapp_share`;

  const message = `I scored ${Math.round(params.percentage)}% in Astra Exam AI's ${params.testTitle}. Can you beat my score? Attempt your free test: ${url}`;

  trackFunnelEvent('whatsapp_share_clicked', { exam_category: examSlug }).catch(() => {});

  const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  } else {
    await Linking.openURL(waUrl).catch(() => {});
  }
}

export async function shareReferralOnWhatsApp(referralCode: string, examCategory = 'upsc'): Promise<void> {
  const origin = getPublicOrigin();
  const url = `${origin}/exam/${examCategory}?ref=${encodeURIComponent(referralCode)}&utm_source=whatsapp_referral`;
  const message = `Preparing for UPSC/UP Principal or DSSSB TGT/PGT? Practice 2 full CBT mock tests free (no sign-up needed) on Astra Exam AI: ${url}`;

  trackFunnelEvent('whatsapp_share_clicked', { exam_category: examCategory }).catch(() => {});

  const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  } else {
    await Linking.openURL(waUrl).catch(() => {});
  }
}
