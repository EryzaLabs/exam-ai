import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  Image,
  ImageBackground,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Crown,
  Check,
  ShieldCheck,
  Sparkles,
  Zap,
  BookOpen,
  Award,
  Globe,
  BarChart2,
  HelpCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Lock,
  Target,
  FileText,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Scale,
  Brain,
  MessageCircle,
  Phone,
  X,
  QrCode,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/context/auth-context';
import { useSub } from '@/context/subscription-context';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { auth } from '@/services/firebaseConfig';
import userService from '@/services/user-service';
import { initiatePayment, initiateRazorpayQrPayment, PENDING_ORDER_STORAGE_KEY, verifyOrderWithServer } from '@/utils/cashfree';
import { trackFunnelEvent } from '@/services/analytics-service';
import DesktopDashboard from '@/components/DesktopDashboard';
import { AstraMark } from '@/components/chalkboard/AstraLogo';
import LegalFooter from '@/components/chalkboard/LegalFooter';
import { requestCommunityPrompt } from '@/components/chalkboard/CommunityPromptModal';
import { useChalkboardTheme, ChalkboardTypography } from '@/constants/chalkboard-theme';

export interface PlanTier {
  id: 'daily' | 'notes_monthly' | 'mocks_monthly' | 'combo_monthly' | 'monthly' | 'lifetime' | 'tgt-series' | 'pgt-series';
  name: string;
  durationLabel: string;
  periodDays: number;
  price: number;
  originalPrice: number;
  badge?: string;
  popular?: boolean;
  bestValue?: boolean;
  description: string;
}

// Dynamic Plan Tiers (Direct pricing — no coupon code required)
export const PLANS: PlanTier[] = [
  {
    id: 'notes_monthly',
    name: 'Daily PDFs & Chapterwise Mocks',
    durationLabel: '30 Days',
    periodDays: 30,
    price: 49,
    originalPrice: 149,
    description: 'Daily study notes PDFs & chapterwise mock tests inside the app (30 days)',
  },
  {
    id: 'mocks_monthly',
    name: 'All Mock Tests Monthly Pass',
    durationLabel: '30 Days',
    periodDays: 30,
    price: 49,
    originalPrice: 199,
    description: 'All 150+ Full Mock Tests, Topic Tests & Previous Year Papers (30 days)',
  },
  {
    id: 'combo_monthly',
    name: 'All Mocks + Daily PDFs',
    durationLabel: '30 Days',
    periodDays: 30,
    price: 99,
    originalPrice: 299,
    badge: 'Best monthly combo',
    description: 'All 150+ full mocks, topic tests, previous year papers, daily PDFs & chapterwise mocks (30 days)',
  },
  {
    id: 'monthly',
    name: 'Pro + Video Lectures',
    durationLabel: '30 Days',
    periodDays: 30,
    price: 199,
    originalPrice: 499,
    popular: true,
    description: 'Everything in the Combo + Daily Video Lectures & Full Bilingual Explanations (30 days)',
  },
  {
    id: 'lifetime',
    name: 'Complete Lifetime Pass',
    durationLabel: 'Lifetime',
    periodDays: 36500,
    price: 299,
    originalPrice: 1499,
    badge: 'Best value',
    bestValue: true,
    description: 'Everything in Pro, forever: All Mocks, Daily PDFs, Video Lectures, UPSC, UPPSC, TGT & PGT',
  },
  {
    id: 'daily',
    name: 'Daily Trial Pass',
    durationLabel: '24 Hours',
    periodDays: 1,
    price: 9,
    originalPrice: 9,
    description: '1 day full access to all mock tests & AI analytics',
  },
  {
    id: 'tgt-series',
    name: 'TGT Test Series (All Subjects)',
    durationLabel: '2026 Cycle',
    periodDays: 365,
    price: 199,
    originalPrice: 199,
    popular: true,
    description: 'Complete access to official TGT question papers: Hindi, Maths, Science, Social Science, English & PE',
  },
  {
    id: 'pgt-series',
    name: 'PGT Test Series (All Subjects)',
    durationLabel: '2026 Cycle',
    periodDays: 365,
    price: 199,
    originalPrice: 199,
    description: 'Complete access to official PGT question papers: Commerce, Physics, Chemistry, Biology, History, Economics & Geography',
  },
];

const PLAN_CHECKLIST: Record<PlanTier['id'], string[]> = {
  notes_monthly: ['Daily study notes PDFs', 'Chapterwise mock tests'],
  mocks_monthly: ['All 150+ full mocks', 'Topic tests & previous year papers'],
  combo_monthly: ['All 150+ full mocks', 'Topic tests & previous year papers', 'Daily PDFs & chapterwise mocks'],
  monthly: ['Everything in the Combo', 'Daily video lectures', 'Full bilingual explanations'],
  lifetime: ['Everything in Pro, forever', 'No expiry if exam postpones', 'Daily PDFs, mocks & lectures', 'UPSC, UPPSC, TGT & PGT'],
  daily: ['24-hour full mock access', 'All topic tests & AI analytics'],
  'tgt-series': ['All official TGT subject papers', 'Bilingual solutions', 'Valid for 2026 cycle'],
  'pgt-series': ['All official PGT subject papers', 'Bilingual solutions', 'Valid for 2026 cycle'],
};

const COMPARE_ROWS: Array<{ label: string; tiers: [boolean, boolean, boolean, boolean] }> = [
  { label: 'Daily PDFs', tiers: [true, true, true, true] },
  { label: 'Chapterwise mocks', tiers: [true, true, true, true] },
  { label: 'All 150+ full mocks', tiers: [false, true, true, true] },
  { label: 'Topic tests & previous year papers', tiers: [false, true, true, true] },
  { label: 'Daily video lectures', tiers: [false, false, true, true] },
  { label: 'Full bilingual explanations', tiers: [false, false, true, true] },
  { label: 'Other exams (UPPSC, TGT, PGT)', tiers: [false, false, false, true] },
];

import { API_BASE_URL } from '@/config/api';

export default function PremiumScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640 && width < 1024;
  const { colors, isDark } = useChalkboardTheme();
  const { user, isSubscribed: authSubscribed, isSubscriptionLoading, refreshSubscription, requireAuth } = useAuth();
  const { refreshEntitlements } = useSub();

  // Auto-sync entitlements whenever user opens the Premium screen
  useFocusEffect(
    useCallback(() => {
      refreshEntitlements().catch(() => {});
      refreshSubscription?.();
    }, [refreshEntitlements, refreshSubscription])
  );

  const [loading, setLoading] = useState(false);
  const [localSubscribed, setLocalSubscribed] = useState<boolean | null>(null);
  const isSubscribed = localSubscribed !== null ? localSubscribed : authSubscribed;
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null);
  const [isLegacySubscriber, setIsLegacySubscriber] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  const [showCouponBox, setShowCouponBox] = useState(false);
  const [showCompareTable, setShowCompareTable] = useState(false);

  const { plan: initialPlanParam, coupon: initialCouponParam } = useLocalSearchParams<{ plan?: string; coupon?: string }>();
  // Plan Selection State (default to ₹99 Best monthly combo for new users)
  const [selectedPlanId, setSelectedPlanId] = useState<PlanTier['id']>(
    (initialPlanParam && PLANS.some((p) => p.id === initialPlanParam) ? initialPlanParam : 'combo_monthly') as PlanTier['id']
  );
  const selectedPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[2];
  const [showUpsellModal, setShowUpsellModal] = useState(false);
  const [upsellChoice, setUpsellChoice] = useState<PlanTier['id']>('combo_monthly');
  const [checkoutPlanId, setCheckoutPlanId] = useState<PlanTier['id'] | null>(null);

  const visiblePlans = React.useMemo(() => {
    if (!isSubscribed) {
      const baseIds: PlanTier['id'][] = ['mocks_monthly', 'notes_monthly', 'combo_monthly', 'monthly', 'lifetime'];
      if (initialPlanParam && PLANS.some((p) => p.id === initialPlanParam) && !baseIds.includes(initialPlanParam as PlanTier['id'])) {
        baseIds.push(initialPlanParam as PlanTier['id']);
      }
      return PLANS.filter((p) => baseIds.includes(p.id));
    }
    const pid = (currentPlanId || '').toLowerCase();
    if (pid === 'lifetime' && !isLegacySubscriber) {
      return [];
    }
    if (pid === 'monthly' && !isLegacySubscriber) {
      return PLANS.filter((p) => p.id === 'lifetime');
    }
    if (pid === 'combo_monthly' || pid === 'notes_monthly') {
      return PLANS.filter((p) => p.id === 'monthly' || p.id === 'lifetime');
    }
    if (pid === 'mocks_monthly' || isLegacySubscriber) {
      return PLANS.filter((p) => ['notes_monthly', 'monthly', 'lifetime'].includes(p.id));
    }
    if (pid === 'daily') {
      return PLANS.filter((p) => ['notes_monthly', 'mocks_monthly', 'combo_monthly', 'monthly', 'lifetime'].includes(p.id));
    }
    // tgt-series / pgt-series or other active pass: show upgrade paths for Notes, Video Lectures, or Lifetime
    return PLANS.filter((p) => ['notes_monthly', 'monthly', 'lifetime'].includes(p.id));
  }, [isSubscribed, currentPlanId, isLegacySubscriber]);

  useEffect(() => {
    if (visiblePlans.length > 0 && !visiblePlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(visiblePlans[0].id);
    }
  }, [visiblePlans, selectedPlanId]);

  const urlCouponAppliedRef = React.useRef(false);
  useEffect(() => {
    if (initialCouponParam && !urlCouponAppliedRef.current) {
      urlCouponAppliedRef.current = true;
      const cleanCode = String(initialCouponParam).trim().toUpperCase();
      if (cleanCode) {
        setCouponInput(cleanCode);
        setShowCouponBox(true);
        const targetPlan = PLANS.find((p) => p.id === selectedPlanId) || selectedPlan;
        revalidateCouponForPlan(cleanCode, targetPlan.id, targetPlan.price);
      }
    }
  }, [initialCouponParam]);

  // Interactive Live Preview State
  const [sampleLang, setSampleLang] = useState<'en' | 'hi'>('en');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);

  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneError, setPhoneError] = useState('');

  // Coupon State
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountType: string;
    discountAmount: number;
    finalAmount: number;
    isFree: boolean;
    description: string;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');
  const [statusNotice, setStatusNotice] = useState<{
    title: string;
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const revalidateCouponForPlan = async (code: string, planId: string, basePrice: number) => {
    try {
      const res = await fetch(`${API_BASE_URL}/payment/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, plan_id: planId, amount: basePrice }),
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedCoupon(data);
        setCouponSuccess(data.description || `Coupon ${data.code} applied!`);
      }
    } catch (e) {
      console.error('Coupon revalidation error:', e);
    }
  };

  const handleSelectPlan = (planId: PlanTier['id']) => {
    setSelectedPlanId(planId);
    const plan = PLANS.find((p) => p.id === planId) || PLANS[3];
    if (appliedCoupon?.code) {
      revalidateCouponForPlan(appliedCoupon.code, planId, plan.price);
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) {
      setCouponError('Please enter a coupon code');
      return;
    }
    setCouponLoading(true);
    setCouponError('');
    setCouponSuccess('');

    try {
      const res = await fetch(`${API_BASE_URL}/payment/validate-coupon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          plan_id: selectedPlan.id,
          amount: selectedPlan.price,
        }),
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedCoupon(data);
        setCouponSuccess(data.description || `Coupon ${data.code} applied!`);
        setCouponError('');
      } else {
        setAppliedCoupon(null);
        setCouponError(data.error || 'Invalid or expired coupon code');
      }
    } catch (e) {
      console.error('Coupon validation error:', e);
      setCouponError('Could not validate coupon. Please try again.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    setCouponSuccess('');
  };

  useEffect(() => {
    checkSubscriptionStatus();
  },
 [user]);

  const checkSubscriptionStatus = async () => {
    setCheckingStatus(true);
    try {
      if (user?.uid) {
        const cached = await AsyncStorage.getItem(`@user_subscribed_${user.uid}`).catch(() => null);
        if (cached === 'true') {
          setLocalSubscribed(true);
        }

        const profile = await userService.getUserProfile(user.uid);
        if (profile?.isSubscribed === true) {
          setLocalSubscribed(true);
        }

        // Recover any interrupted Cashfree or Razorpay checkout before reading status
        try {
          const pendingRaw = await AsyncStorage.getItem(PENDING_ORDER_STORAGE_KEY).catch(() => null);
          if (pendingRaw) {
            const pending = JSON.parse(pendingRaw);
            if (pending?.order_id) {
              if (pending.gateway === 'razorpay') {
                const vRes = await fetch(`${API_BASE_URL}/payment/razorpay/verify-order`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ order_id: pending.order_id }),
                }).catch(() => null);
                const vData = vRes ? await vRes.json().catch(() => null) : null;
                if (vData?.success || Date.now() - Number(pending.createdAt || 0) > 15 * 60 * 1000) {
                  await AsyncStorage.removeItem(PENDING_ORDER_STORAGE_KEY).catch(() => {});
                }
              } else {
                const cfRes = await verifyOrderWithServer(
                  pending.order_id,
                  user.uid,
                  pending.planId,
                  pending.subject
                ).catch(() => null);
                if (cfRes?.success || Date.now() - Number(pending.createdAt || 0) > 15 * 60 * 1000) {
                  await AsyncStorage.removeItem(PENDING_ORDER_STORAGE_KEY).catch(() => {});
                }
              }
            }
          }
        } catch {}

        try {
          const res = await fetch(`${API_BASE_URL}/payment/subscription-status/${user.uid}`);
          if (res.ok) {
            const data = await res.json();
            if (data?.isSubscribed) {
              setLocalSubscribed(true);
              const serverPlanId = data?.planId || data?.subscription?.planId;
              if (serverPlanId) setCurrentPlanId(String(serverPlanId).toLowerCase());
              await AsyncStorage.setItem(`@user_subscribed_${user.uid}`, 'true').catch(() => {});
              await refreshSubscription().catch(() => {});
            }
          }
        } catch (err) {}

        try {
          const idToken = await auth?.currentUser?.getIdToken().catch(() => null);
          if (idToken) {
            const notesRes = await fetch(`${API_BASE_URL}/notes`, {
              headers: { Authorization: `Bearer ${idToken}` },
            });
            if (notesRes.ok) {
              const notesData = await notesRes.json();
              if (notesData?.planId) setCurrentPlanId(String(notesData.planId).toLowerCase());
              setIsLegacySubscriber(Boolean(notesData?.isLegacySubscriber));
            }
          }
        } catch (err) {}

        const savedPhone = profile?.phoneNumber || user?.phoneNumber || (await AsyncStorage.getItem('@user_phone_number')) || '';
        if (savedPhone) {
          setPhoneNumber(savedPhone.replace(/\D/g, '').slice(-10));
        }
      } else {
        setLocalSubscribed(false);
      }
    } catch (e) {
      console.error('Error checking subscription:', e);
    } finally {
      setCheckingStatus(false);
    }
  };

  const preferQrRef = React.useRef(false);

  const handlePurchase = async (useRazorpayQr = false) => {
    preferQrRef.current = useRazorpayQr === true;
    if (!user) {
      requireAuth(() => {}, {
        title: 'Sign in to unlock Premium',
        subtitle: 'Log in or create an account so your pass is saved to your profile.',
        feature: selectedPlan.name,
      });
      return;
    }

    // If 100% Free VIP coupon (e.g. Atrocious2512), redeem directly on backend without payment gateway
    if (appliedCoupon && appliedCoupon.isFree) {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/payment/redeem-coupon`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: appliedCoupon.code,
            uid: user.uid,
            customer_email: user.email || '',
            customer_phone: phoneNumber || '',
            plan_id: selectedPlan.id,
          }),
        });
        const data = await res.json();
        if (data.success) {
          if (user?.uid) {
            await AsyncStorage.setItem(`@user_subscribed_${user.uid}`, 'true').catch(() => {});
          }
          await refreshSubscription();
          setLocalSubscribed(true);
          const msg = data.message || `Coupon '${appliedCoupon.code}' applied! ${selectedPlan.name} activated.`;
          setStatusNotice({ title: 'Pass Activated', message: msg, type: 'success' });
          setTimeout(() => requestCommunityPrompt({ reason: 'purchase' }), 500);
        } else {
          setStatusNotice({
            title: 'Coupon Error',
            message: data.error || 'Failed to redeem coupon code',
            type: 'error',
          });
        }
      } catch (err: any) {
        console.error('Error redeeming coupon:', err);
        setStatusNotice({
          title: 'Coupon Error',
          message: 'Failed to redeem coupon. Please try again.',
          type: 'error',
        });
      } finally {
        setLoading(false);
      }
      return;
    }

    if ((selectedPlan.id === 'notes_monthly' || selectedPlan.id === 'mocks_monthly' || selectedPlan.id === 'monthly') && !appliedCoupon) {
      setUpsellChoice(selectedPlan.id);
      setShowUpsellModal(true);
      return;
    }

    setCheckoutPlanId(selectedPlan.id);
    setPhoneError('');
    setShowPhoneModal(true);
  };

  const proceedWithPayment = async (phone: string) => {
    setShowPhoneModal(false);
    setLoading(true);

    const activeCheckoutPlan =
      (checkoutPlanId && PLANS.find((p) => p.id === checkoutPlanId)) || selectedPlan;

    await AsyncStorage.setItem('@user_phone_number', phone).catch(() => {});
    if (user?.uid) {
      userService.updateUserProfile({ phoneNumber: phone }).catch(() => {});
    }

    const finalAmount = appliedCoupon ? appliedCoupon.finalAmount : activeCheckoutPlan.price;

    trackFunnelEvent('checkout_started', {
      planId: activeCheckoutPlan.id,
      amount: finalAmount,
    }).catch(() => {});

    const payRunner = preferQrRef.current ? initiateRazorpayQrPayment : initiatePayment;
    payRunner(
      async () => {
        try {
          trackFunnelEvent('payment_success', {
            planId: activeCheckoutPlan.id,
            amount: finalAmount,
          }).catch(() => {});
          trackFunnelEvent('pass_activated', {
            planId: activeCheckoutPlan.id,
            amount: finalAmount,
          }).catch(() => {});
          if (user?.uid) {
            await AsyncStorage.setItem(`@user_subscribed_${user.uid}`, 'true').catch(() => {});
          }
          setLocalSubscribed(true);
          await Promise.all([
            refreshSubscription().catch(() => {}),
            checkSubscriptionStatus().catch(() => {}),
          ]);
          setLoading(false);
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          const successMsg = `Congratulations! Your ${activeCheckoutPlan.name} is now active. All Mock Tests and AI Analytics are unlocked!`;
          setStatusNotice({
            title: 'Payment Successful',
            message: successMsg,
            type: 'success',
          });
          setTimeout(() => requestCommunityPrompt({ reason: 'purchase' }), 500);
        } catch (e) {
          console.error('Error in subscription callback:', e);
        }
      },

      (error) => {
        setLoading(false);
        trackFunnelEvent('payment_failed', {
          planId: activeCheckoutPlan.id,
          amount: finalAmount,
        }).catch(() => {});
        if (!/cancel/i.test(error || '')) {
          setStatusNotice({
            title: 'Payment Incomplete',
            message: error || 'Payment could not be completed. Please try again.',
            type: 'error',
          });
        }
      },

      {
        userName: user?.displayName || (user?.email ? user.email.split('@')[0] : 'Aspirant'),
        userEmail: user?.email || '',
        userPhone: phone,
        amountInRupees: finalAmount,
        couponCode: appliedCoupon?.code,
        planId: activeCheckoutPlan.id,
      }
    ).finally(() => setLoading(false));
  };

  const sampleQuestion = {
    en: {
      question:
        'Under Rule 3(1) of the Central Civil Services (Conduct) Rules 1964, which of the following is specifically mandated for a Government servant holding supervisory or administrative charge in an educational institution?',
      options: [
        'To take all possible steps to ensure the integrity and devotion to duty of all government servants under his control and authority.',
        'To submit annual confidential reports directly to the Ministry of Education without review.',
        'To permit staff members to engage in private commercial coaching after school hours.',
        'To waive disciplinary proceedings for non-gazetted teaching staff upon written apology.',
      ],
      correctIndex: 0,
      explanation:
        'Correct Answer: (A). Rule 3(2)(i) of the CCS (Conduct) Rules 1964 explicitly mandates: "Every Government servant holding a supervisory post shall take all possible steps to ensure the integrity and devotion to duty of all government servants for the time being under his control and authority."',
      topic: 'Service Rules & CCS Conduct Rules 1964',
    },

    hi: {
      question:
        'केंद्रीय सिविल सेवा (आचरण) नियम 1964 के नियम 3(1) के अंतर्गत, एक शैक्षणिक संस्थान में पर्यवेक्षी या प्रशासनिक प्रभार संभालने वाले सरकारी कर्मचारी के लिए निम्नलिखित में से क्या अनिवार्य है?',
      options: [
        'अपने नियंत्रण और प्राधिकार में कार्यरत सभी सरकारी कर्मचारियों की सत्यनिष्ठा और कर्तव्यपरायणता सुनिश्चित करने के लिए सभी संभव कदम उठाना।',
        'बिना समीक्षा के सीधे शिक्षा मंत्रालय को वार्षिक गोपनीय रिपोर्ट प्रस्तुत करना।',
        'स्कूल समय के बाद कर्मचारियों को निजी व्यावसायिक कोचिंग में संलग्न होने की अनुमति देना।',
        'लिखित क्षमायाचना पर गैर-राजपत्रित शिक्षण कर्मचारियों के विरुद्ध अनुशासनात्मक कार्यवाही रद्द करना।',
      ],
      correctIndex: 0,
      explanation:
        'सही उत्तर: (A)। सीसीएस (आचरण) नियम 1964 के नियम 3(2)(i) में स्पष्ट रूप से प्रावधान है कि पर्यवेक्षी पद धारण करने वाले प्रत्येक सरकारी कर्मचारी का यह कर्तव्य है कि वह अपने नियंत्रण में कार्यरत सभी कर्मचारियों की सत्यनिष्ठा और कर्तव्यनिष्ठा सुनिश्चित करने हेतु सभी आवश्यक कदम उठाए।',
      topic: 'सेवा नियम और सीसीएस आचरण नियम 1964',
    },

  };

  const syllabusModules = [
    {
      title: 'Educational Administration & School Leadership',
      tests: '15 Full Mocks',
      highlights: 'NEP 2020, NCF-SE 2023, School Development Plans, Pedagogical Leadership, CBSE Affiliation Bye-laws',
      icon: BookOpen,
      iconBg: '#d5dfd9',
      iconColor: '#2f8f62',
    },

    {
      title: 'Service & Conduct Rules (Swamy’s Handbook)',
      tests: '12 Topic Tests',
      highlights: 'CCS (Conduct) Rules 1964, CCS (CCA) Rules 1965, Leave Rules, LTC, Medical Attendance Rules',
      icon: Scale,
      iconBg: '#D1FAE5',
      iconColor: '#059669',
    },

    {
      title: 'Financial Administration & Accounts',
      tests: '10 Topic Tests',
      highlights: 'General Financial Rules (GFR 2017), GeM Procurement, VPF/GPF, Contingency Grants, Audit & Budget',
      icon: BarChart2,
      iconBg: '#FFEDD5',
      iconColor: '#EA580C',
    },

    {
      title: 'Child Rights, Protection & Acts',
      tests: '8 Topic Tests',
      highlights: 'POCSO Act 2012 (Mandatory Reporting), RTE Act 2009 (PTR, Section 12), RPwD Act 2016',
      icon: ShieldCheck,
      iconBg: '#EDE9FE',
      iconColor: '#7C3AED',
    },

    {
      title: 'General Studies & Government Initiatives',
      tests: '10 Full Mocks',
      highlights: 'PM SHRI Schools, Samagra Shiksha, DIKSHA, Vidyanjali, Current Educational Schemes & Policies',
      icon: Globe,
      iconBg: '#FCE7F3',
      iconColor: '#DB2777',
    },

  ];

  const faqs = [
    {
      q: 'What happens to my current subscription?',
      a: 'Your existing access stays exactly as it is. A new plan adds features on top of it.',
    },
    {
      q: 'Will I be charged again after 30 days?',
      a: 'No. Every plan is a one-time payment. There is no auto-renew and no auto-debit.',
    },
    {
      q: 'When does access start?',
      a: 'Immediately after payment. Your tests, notes and lectures unlock right away.',
    },
    {
      q: 'Which payment methods work?',
      a: 'UPI (GPay, PhonePe, Paytm), cards and net banking, processed securely by Cashfree.',
    },
  ];

  const activeQuestion = sampleQuestion[sampleLang];

  const activePlanStatusName =
    currentPlanId === 'notes_monthly'
      ? 'Daily PDFs & Chapterwise Mocks pass'
      : currentPlanId === 'mocks_monthly'
      ? 'All Mock Tests Monthly pass'
      : currentPlanId === 'combo_monthly'
      ? 'All Mocks + Daily PDFs combo'
      : currentPlanId === 'monthly' && !isLegacySubscriber
      ? 'Pro Monthly + Video Lectures'
      : currentPlanId === 'lifetime' && !isLegacySubscriber
      ? 'Complete Lifetime Pass'
      : 'mock subscription';

  const finalDisplayPrice = appliedCoupon
    ? appliedCoupon.isFree
      ? 0
      : appliedCoupon.finalAmount
    : selectedPlan.price;

  const formatValidity = (plan: PlanTier) => {
    if (plan.id === 'lifetime') return 'one payment, no renewal';
    if (plan.periodDays === 30) return `for 30 days · about ₹${(plan.price / 30).toFixed(1)} a day`;
    return `for ${plan.durationLabel.toLowerCase()}`;
  };

  // The main page content that renders inside both DesktopDashboard (on web/desktop) and Native container (on mobile)
  const pageContent = (
    <View style={[styles.pageWrapper, { maxWidth: 1040, alignSelf: 'center', width: '100%' }]}>
      {/* ================= PAGE HEADER ================= */}
      <View style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <AstraMark size={28} />
          <Text
            style={{
              fontFamily: ChalkboardTypography.headingFamily,
              fontSize: isDesktop ? 34 : 27,
              fontWeight: '600',
              color: colors.text,
              letterSpacing: -0.3,
              lineHeight: isDesktop ? 40 : 33,
              flex: 1,
            }}
          >
            {isSubscribed && visiblePlans.length > 0
              ? 'Upgrade your plan for UPSC Principal'
              : 'Choose a plan for UPSC Principal'}
          </Text>
        </View>
        <Text style={{ fontSize: 15.5, color: colors.muted, maxWidth: 620, lineHeight: 23 }}>
          One-time payment for the period you pick. No auto-renew, no auto-debit. Access starts the moment you pay.
        </Text>
      </View>

      {/* ================= SLIM 1-LINE ACTIVE STATUS BANNER ================= */}
      {isSubscribed && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.success,
            backgroundColor: colors.successBg,
            marginBottom: 14,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 240 }}>
            <Check size={17} color={colors.success} strokeWidth={2.5} />
            <Text style={{ fontSize: 14.5, color: colors.text, flex: 1, lineHeight: 20 }}>
              <Text style={{ fontWeight: '700' }}>Your {activePlanStatusName} is active. </Text>
              <Text style={{ color: colors.muted }}>
                {visiblePlans.length > 0
                  ? 'Nothing changes if you don’t upgrade. These plans add more on top.'
                  : 'You have full access to all mocks, daily PDFs, video lectures, and AI tools.'}
              </Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push('/test-list')}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Practice Mocks →</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/daily-notes' as any)}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 8,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>Daily Notes →</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ================= COMPACT 1-LINE EXAM BLUEPRINT + LIMITED TIME OFFER ================= */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18, rowGap: 8, marginBottom: 24 }}>
        <View
          style={{
            backgroundColor: colors.accent,
            paddingHorizontal: 10,
            paddingVertical: 3,
            borderRadius: 99,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accentText }}>
            Limited time offer
          </Text>
        </View>
        <Text style={{ fontSize: 14, color: colors.muted }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>120</Text> questions
        </Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>300</Text> marks
        </Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>2 hours</Text>
        </Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>
          Marking <Text style={{ fontWeight: '700', color: colors.text }}>+2.5 / -0.83</Text>
        </Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>
          <Text style={{ fontWeight: '700', color: colors.text }}>Bilingual</Text> English and Hindi
        </Text>
      </View>

      {/* ================= 4-COLUMN RESPONSIVE PLAN CARDS ================= */}
      {visiblePlans.length > 0 && (
        <>
          {!isDesktop && visiblePlans.length > 1 && (
            <View style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Tap a plan to switch ({visiblePlans.length} options)
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {visiblePlans.map((plan) => {
                  const active = selectedPlanId === plan.id;
                  const shortLabel =
                    plan.id === 'mocks_monthly'
                      ? 'All Mocks'
                      : plan.id === 'notes_monthly'
                      ? 'PDFs + Mocks'
                      : plan.id === 'combo_monthly'
                      ? 'Combo'
                      : plan.id === 'monthly'
                      ? 'Pro + Video'
                      : plan.id === 'lifetime'
                      ? 'Lifetime'
                      : plan.name;
                  return (
                    <TouchableOpacity
                      key={`pill-${plan.id}`}
                      onPress={() => handleSelectPlan(plan.id)}
                      activeOpacity={0.85}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 10,
                        borderWidth: active ? 2 : 1,
                        borderColor: active ? colors.accent : colors.line,
                        backgroundColor: active ? colors.accent + '18' : colors.surface,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                        {shortLabel}
                      </Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: active ? colors.accent : colors.muted }}>
                        ₹{plan.price}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View
            style={{
              flexDirection: isDesktop || isTablet ? 'row' : 'column',
              flexWrap: isDesktop || isTablet ? 'wrap' : 'nowrap',
              justifyContent: isDesktop ? 'center' : 'flex-start',
              gap: 16,
              marginBottom: 22,
            }}
          >
            {visiblePlans.map((plan) => {
              const isSelected = selectedPlanId === plan.id;
              const checklist = PLAN_CHECKLIST[plan.id] || [plan.description];
              const cardFlexStyle = isDesktop
                ? visiblePlans.length >= 4
                  ? { width: '31.5%' as any, minWidth: 260, maxWidth: 340 }
                  : { flex: 1, maxWidth: 360 }
                : isTablet
                ? { width: '48.5%' as any }
                : { width: '100%' as any };

              return (
                <TouchableOpacity
                  key={plan.id}
                  onPress={() => handleSelectPlan(plan.id)}
                  activeOpacity={0.85}
                  style={[
                    cardFlexStyle,
                    {
                      position: 'relative',
                      backgroundColor: colors.surface,
                      borderRadius: 16,
                      paddingHorizontal: isSelected ? 17 : 18,
                      paddingVertical: isSelected ? 19 : 20,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? colors.accent : colors.line,
                      justifyContent: 'space-between',
                    },
                  ]}
                >
                  {plan.badge && (
                    <View
                      style={{
                        position: 'absolute',
                        top: -11,
                        left: 16,
                        backgroundColor: colors.accent,
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                        borderRadius: 99,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accentText }}>
                        {plan.badge}
                      </Text>
                    </View>
                  )}

                  <View>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: '600',
                        color: colors.text,
                        minHeight: isDesktop ? 42 : undefined,
                        lineHeight: 21,
                      }}
                    >
                      {plan.name}
                    </Text>

                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
                      <Text
                        style={{
                          fontFamily: ChalkboardTypography.headingFamily,
                          fontSize: 38,
                          fontWeight: '600',
                          color: colors.text,
                          lineHeight: 44,
                        }}
                      >
                        ₹{plan.price}
                      </Text>
                      {plan.originalPrice > plan.price && (
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: '500',
                            color: colors.muted,
                            textDecorationLine: 'line-through',
                          }}
                        >
                          ₹{plan.originalPrice}
                        </Text>
                      )}
                    </View>

                    <Text style={{ fontSize: 13.5, color: colors.muted, marginTop: 2 }}>
                      {formatValidity(plan)}
                    </Text>

                    <View
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: colors.line,
                        marginTop: 14,
                        paddingTop: 14,
                        gap: 8,
                      }}
                    >
                      {checklist.map((item, idx) => (
                        <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                          <Check size={15} color={colors.success} strokeWidth={2.5} style={{ marginTop: 2 }} />
                          <Text style={{ fontSize: 14, color: colors.text, flex: 1, lineHeight: 19 }}>
                            {item}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 }}>
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        borderWidth: 2,
                        borderColor: isSelected ? colors.accent : colors.line,
                        backgroundColor: isSelected ? colors.accent : 'transparent',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isSelected && (
                        <View
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 4,
                            backgroundColor: colors.surface,
                          }}
                        />
                      )}
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
                      {isSelected ? 'Selected' : 'Select'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ================= STICKY CHECKOUT BAR ================= */}
          <View
            style={[
              {
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 16,
                paddingHorizontal: 18,
                paddingVertical: 16,
                marginBottom: 28,
                gap: 12,
                ...Platform.select({
                  web: isDesktop
                    ? {
                        position: 'sticky' as any,
                        bottom: 12,
                        zIndex: 20,
                        boxShadow: isDark ? '0 8px 28px rgba(0,0,0,0.45)' : '0 8px 28px rgba(0,0,0,0.12)',
                      }
                    : {},
                  default: {},
                }),
              },
            ]}
          >
            <View
              style={{
                flexDirection: isDesktop || isTablet ? 'row' : 'column',
                alignItems: isDesktop || isTablet ? 'center' : 'stretch',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <View>
                <Text style={{ fontSize: 13.5, color: colors.muted }}>You selected</Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                  <Text
                    style={{
                      fontFamily: ChalkboardTypography.headingFamily,
                      fontSize: 20,
                      fontWeight: '600',
                      color: colors.text,
                    }}
                  >
                    {selectedPlan.name}
                  </Text>
                  <Text style={{ fontSize: 14.5, color: colors.muted }}>
                    ₹{finalDisplayPrice}, {selectedPlan.id === 'lifetime' ? 'lifetime' : selectedPlan.durationLabel.toLowerCase()}
                  </Text>
                </View>
              </View>

              <View
                style={{
                  flexDirection: isDesktop || isTablet ? 'row' : 'column',
                  alignItems: isDesktop || isTablet ? 'center' : 'stretch',
                  gap: 10,
                }}
              >
                <TouchableOpacity
                  onPress={() => handlePurchase(false)}
                  disabled={loading}
                  activeOpacity={0.88}
                  style={{
                    backgroundColor: colors.accent,
                    borderRadius: 10,
                    paddingHorizontal: 22,
                    paddingVertical: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 8,
                    opacity: loading ? 0.7 : 1,
                  }}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color={colors.accentText} />
                  ) : (
                    <Text style={{ fontSize: 15.5, fontWeight: '700', color: colors.accentText }}>
                      {appliedCoupon?.isFree
                        ? 'Unlock Free'
                        : `Pay ₹${finalDisplayPrice} securely`}
                    </Text>
                  )}
                </TouchableOpacity>

                {!appliedCoupon?.isFree && (
                  <TouchableOpacity
                    onPress={() => handlePurchase(true)}
                    disabled={loading}
                    activeOpacity={0.85}
                    style={{
                      backgroundColor: colors.surface2,
                      borderWidth: 1,
                      borderColor: colors.line,
                      borderRadius: 10,
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: 6,
                      opacity: loading ? 0.6 : 1,
                    }}
                  >
                    <QrCode size={15} color={colors.accent} />
                    <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>
                      UPI QR Code
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Collapsed / Expanded Coupon Section */}
            {appliedCoupon ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.successBg,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderWidth: 1,
                  borderColor: colors.success,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <CheckCircle2 size={15} color={colors.success} />
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
                    {appliedCoupon.code} applied · {appliedCoupon.description}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleRemoveCoupon}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.danger }}>Remove</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <TouchableOpacity
                  onPress={() => setShowCouponBox((prev) => !prev)}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <Text style={{ fontSize: 13.5, color: colors.muted, textDecorationLine: 'underline' }}>
                    {showCouponBox ? 'Hide coupon' : 'Have a coupon?'}
                  </Text>
                </TouchableOpacity>

                {showCouponBox && (
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput
                        style={{
                          flex: 1,
                          backgroundColor: colors.bg,
                          borderWidth: 1,
                          borderColor: colors.line,
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 9,
                          color: colors.text,
                          fontSize: 14,
                        }}
                        placeholder="Enter coupon code"
                        placeholderTextColor={colors.muted}
                        value={couponInput}
                        onChangeText={(t) => {
                          setCouponInput(t);
                          setCouponError('');
                        }}
                        autoCapitalize="characters"
                      />
                      <TouchableOpacity
                        onPress={handleApplyCoupon}
                        disabled={!couponInput.trim() || couponLoading}
                        style={{
                          backgroundColor: colors.surface2,
                          borderWidth: 1,
                          borderColor: colors.line,
                          borderRadius: 10,
                          paddingHorizontal: 16,
                          justifyContent: 'center',
                          opacity: !couponInput.trim() || couponLoading ? 0.5 : 1,
                        }}
                      >
                        {couponLoading ? (
                          <ActivityIndicator size="small" color={colors.text} />
                        ) : (
                          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Apply</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                    {couponError ? (
                      <Text style={{ fontSize: 12.5, color: colors.danger }}>{couponError}</Text>
                    ) : null}
                  </View>
                )}
              </View>
            )}

            {/* Single Trust Line */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, rowGap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Lock size={13} color={colors.success} />
                <Text style={{ fontSize: 13, color: colors.muted }}>Secure checkout via Cashfree</Text>
              </View>
              <Text style={{ fontSize: 13, color: colors.muted }}>UPI, cards and net banking</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>Instant access</Text>
            </View>
          </View>
        </>
      )}

      {/* ================= COLLAPSED COMPARE PLANS TABLE ================= */}
      <Text
        style={{
          fontFamily: ChalkboardTypography.headingFamily,
          fontSize: 23,
          fontWeight: '600',
          color: colors.text,
          marginBottom: 10,
        }}
      >
        Compare plans
      </Text>
      <View
        style={{
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 14,
          overflow: 'hidden',
          marginBottom: 16,
        }}
      >
        <TouchableOpacity
          onPress={() => setShowCompareTable((prev) => !prev)}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 18,
            paddingVertical: 15,
          }}
        >
          <Text style={{ fontSize: 15.5, fontWeight: '600', color: colors.text }}>
            See what each plan includes
          </Text>
          <Text style={{ fontSize: 20, color: colors.muted, lineHeight: 20 }}>
            {showCompareTable ? '−' : '+'}
          </Text>
        </TouchableOpacity>

        {showCompareTable && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ minWidth: 640, width: '100%', paddingBottom: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  borderTopWidth: 1,
                  borderTopColor: colors.line,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                }}
              >
                <Text style={{ flex: 2, fontSize: 13.5, fontWeight: '600', color: colors.muted }} />
                {['Daily PDFs', 'Combo', 'Pro', 'Lifetime'].map((label, idx) => {
                  const prices = [99, 149, 299, 399];
                  return (
                    <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                      <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>{label}</Text>
                      <Text style={{ fontSize: 12.5, color: colors.muted }}>₹{prices[idx]}</Text>
                    </View>
                  );
                })}
              </View>

              {COMPARE_ROWS.map((row) => (
                <View
                  key={row.label}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    borderTopWidth: 1,
                    borderTopColor: colors.line,
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                  }}
                >
                  <Text style={{ flex: 2, fontSize: 14, color: colors.text }}>{row.label}</Text>
                  {row.tiers.map((included, i) => (
                    <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                      {included ? (
                        <Check size={16} color={colors.success} strokeWidth={2.5} />
                      ) : (
                        <Text style={{ fontSize: 14, color: colors.line }}>—</Text>
                      )}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        )}
      </View>

      {/* ================= TRIAL & SUBJECT-SERIES ROW ================= */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
          marginBottom: 32,
        }}
      >
        <Text style={{ fontSize: 14, color: colors.muted }}>Just want to try first?</Text>
        <TouchableOpacity
          onPress={() => {
            if (!user) {
              requireAuth(() => {}, {
                title: 'Sign in for ₹9 Day Pass',
                subtitle: 'Log in or create an account to activate your 24-hour pass.',
                feature: 'Daily Trial Pass',
              });
              return;
            }
            setCheckoutPlanId('daily');
            setPhoneError('');
            setShowPhoneModal(true);
          }}
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            borderRadius: 10,
            paddingHorizontal: 13,
            paddingVertical: 8,
          }}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
            Day pass, ₹9 for 24 hours
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => router.push('/daily-notes' as any)}
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            borderRadius: 10,
            paddingHorizontal: 13,
            paddingVertical: 8,
          }}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
            Free Day 1 PDFs and mock
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            handleSelectPlan('tgt-series');
          }}
        >
          <Text style={{ fontSize: 13.5, color: colors.muted }}>
            TGT or PGT only? Series are ₹199 each.
          </Text>
        </TouchableOpacity>
      </View>

      {/* ================= BEFORE YOU BUY (4 SHORT FAQS) ================= */}
      <Text
        style={{
          fontFamily: ChalkboardTypography.headingFamily,
          fontSize: 23,
          fontWeight: '600',
          color: colors.text,
          marginBottom: 12,
        }}
      >
        Before you buy
      </Text>
      <View style={{ gap: 10, marginBottom: 28 }}>
        {faqs.map((faq, index) => {
          const isExpanded = expandedFaq === index;
          return (
            <TouchableOpacity
              key={index}
              onPress={() => setExpandedFaq(isExpanded ? null : index)}
              activeOpacity={0.75}
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 14,
                paddingHorizontal: 18,
                paddingVertical: 15,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 15.5, fontWeight: '600', color: colors.text, flex: 1 }}>
                  {faq.q}
                </Text>
                <Text style={{ fontSize: 20, color: colors.muted, lineHeight: 20 }}>
                  {isExpanded ? '−' : '+'}
                </Text>
              </View>
              {isExpanded && (
                <Text style={{ fontSize: 14.5, color: colors.muted, marginTop: 10, lineHeight: 21 }}>
                  {faq.a}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <LegalFooter />
      <View style={{ height: 40 }} />
    </View>
  );

  const renderPhoneModal = () => {
    const isCleanPhoneValid = phoneNumber.replace(/\D/g, '').length === 10;
    const activeCheckoutPlan =
      (checkoutPlanId && PLANS.find((p) => p.id === checkoutPlanId)) || selectedPlan;

    const isMocksPick = selectedPlan.id === 'mocks_monthly';
    const isMonthlyPick = selectedPlan.id === 'monthly';
    const upsellOptions: Array<{
      id: PlanTier['id'];
      name: string;
      price: number;
      validity: string;
      tag?: string;
      features?: string[];
    }> = isMonthlyPick
      ? [
          {
            id: 'lifetime',
            name: 'Complete Lifetime Pass',
            price: 299,
            validity: 'Pay once, no renewal',
            tag: 'Best value',
            features: [
              'In case the exam postpones, your access never expires',
              'Everything in Pro, forever',
              'UPSC, UPPSC, TGT & PGT',
            ],
          },
          {
            id: 'monthly',
            name: 'Pro + Video Lectures',
            price: 199,
            validity: '30 days, your current pick',
          },
        ]
      : [
          ...(!isSubscribed
            ? [
                {
                  id: 'combo_monthly' as const,
                  name: 'Mocks + Daily PDFs Combo',
                  price: 99,
                  validity: '30 days',
                  tag: 'Recommended',
                  features: [
                    'All 150+ full mocks',
                    'Topic tests & previous year papers',
                    'Daily PDFs & chapterwise mocks',
                  ],
                },
              ]
            : []),
          {
            id: 'monthly',
            name: 'Pro + Video Lectures',
            price: 199,
            validity: '30 days',
            tag: isSubscribed ? 'Recommended' : undefined,
            features: [
              'Everything in the Combo',
              'Daily video lectures',
              'Full bilingual explanations',
            ],
          },
          {
            id: 'lifetime',
            name: 'Complete Lifetime Pass',
            price: 299,
            validity: 'Pay once, no renewal',
            features: [
              'Everything, forever',
              'No expiry if exam postpones',
              'Mocks, daily PDFs & video lectures',
            ],
          },
          {
            id: selectedPlan.id,
            name: isMocksPick ? 'All Mocks only' : 'Daily PDFs only',
            price: selectedPlan.price,
            validity: '30 days, your current pick',
          },
        ];

    const chosenUpsell = upsellOptions.find((o) => o.id === upsellChoice) || upsellOptions[0];

    return (
      <>
      <Modal
        visible={showUpsellModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUpsellModal(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(6, 14, 11, 0.62)',
            justifyContent: isDesktop ? 'center' : 'flex-end',
            alignItems: 'center',
            padding: isDesktop ? 20 : 0,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: isDesktop ? 440 : undefined,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: isDesktop ? 20 : 0,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              paddingHorizontal: 22,
              paddingTop: 26,
              paddingBottom: 20,
              maxHeight: '90%',
            }}
          >
            <TouchableOpacity
              onPress={() => setShowUpsellModal(false)}
              accessibilityLabel="Close"
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                width: 36,
                height: 36,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface2,
                zIndex: 2,
              }}
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.success, marginBottom: 4 }}>
                {isMonthlyPick
                  ? 'Just ₹100 more for Lifetime'
                  : isSubscribed
                  ? 'Unlock Video Lectures & Lifetime'
                  : isMocksPick
                  ? 'Only ₹70 more for Combo'
                  : 'Only ₹50 more for Combo'}
              </Text>
              <Text
                style={{
                  fontFamily: ChalkboardTypography.headingFamily,
                  fontSize: 25,
                  fontWeight: '600',
                  color: colors.text,
                  lineHeight: 30,
                  paddingRight: 28,
                }}
              >
                {isMonthlyPick
                  ? 'Upgrade to Complete Lifetime?'
                  : isMocksPick
                  ? 'Add Daily PDFs & Video Lectures'
                  : 'Add all 150+ full mocks & lectures'}
              </Text>
              <Text style={{ fontSize: 14.5, color: colors.muted, marginTop: 8, marginBottom: 16, lineHeight: 21 }}>
                {isMonthlyPick
                  ? 'In case the exam postpones, you might need longer access. Pay once and stay covered forever with zero renewal.'
                  : isMocksPick
                  ? 'Your pick covers Mock Tests only. Pick a plan below. Every plan is a one-time payment.'
                  : 'Your pick covers Daily PDFs and chapterwise mocks. Pick a plan below. Every plan is a one-time payment.'}
              </Text>

              <View style={{ gap: 10 }}>
                {upsellOptions.map((opt) => {
                  const isChecked = upsellChoice === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      onPress={() => setUpsellChoice(opt.id)}
                      activeOpacity={0.85}
                      style={{
                        position: 'relative',
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 12,
                        borderWidth: isChecked ? 2 : 1,
                        borderColor: isChecked ? colors.accent : colors.line,
                        borderRadius: 14,
                        paddingHorizontal: isChecked ? 13 : 14,
                        paddingVertical: isChecked ? 13 : 14,
                        backgroundColor: colors.surface,
                      }}
                    >
                      {opt.tag && (
                        <View
                          style={{
                            position: 'absolute',
                            top: -10,
                            left: 44,
                            backgroundColor: colors.accent,
                            paddingHorizontal: 9,
                            paddingVertical: 1,
                            borderRadius: 99,
                          }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.accentText }}>
                            {opt.tag}
                          </Text>
                        </View>
                      )}

                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          borderWidth: 2,
                          borderColor: isChecked ? colors.accent : colors.line,
                          backgroundColor: isChecked ? colors.accent : 'transparent',
                          marginTop: 2,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {isChecked && (
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: colors.surface,
                            }}
                          />
                        )}
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>
                          {opt.name}
                        </Text>
                        <Text style={{ fontSize: 13.5, color: colors.muted, marginTop: 2 }}>
                          {opt.validity}
                        </Text>

                        {opt.features && isChecked && (
                          <View style={{ gap: 4, marginTop: 8 }}>
                            {opt.features.map((feat) => (
                              <View key={feat} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}>
                                <Check size={14} color={colors.success} strokeWidth={2.5} style={{ marginTop: 2 }} />
                                <Text style={{ fontSize: 13.5, color: colors.text, flex: 1 }}>{feat}</Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={{
                            fontFamily: ChalkboardTypography.headingFamily,
                            fontSize: 23,
                            fontWeight: '600',
                            color: colors.text,
                            lineHeight: 26,
                          }}
                        >
                          ₹{opt.price}
                        </Text>
                        {(() => {
                          const match = PLANS.find((p) => p.id === opt.id);
                          if (!match || match.originalPrice <= opt.price) return null;
                          return (
                            <Text
                              style={{
                                fontSize: 12.5,
                                color: colors.muted,
                                textDecorationLine: 'line-through',
                              }}
                            >
                              ₹{match.originalPrice}
                            </Text>
                          );
                        })()}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={() => {
                  setCheckoutPlanId(chosenUpsell.id);
                  setShowUpsellModal(false);
                  setPhoneError('');
                  setShowPhoneModal(true);
                }}
                activeOpacity={0.88}
                style={{
                  backgroundColor: colors.accent,
                  borderRadius: 10,
                  paddingVertical: 13,
                  paddingHorizontal: 18,
                  alignItems: 'center',
                  marginTop: 18,
                }}
              >
                <Text style={{ fontSize: 15.5, fontWeight: '700', color: colors.accentText }}>
                  {chosenUpsell.id === selectedPlan.id
                    ? `Continue with ₹${chosenUpsell.price}`
                    : `Upgrade for ₹${chosenUpsell.price}`}
                </Text>
              </TouchableOpacity>

              <View style={{ alignItems: 'center', marginTop: 10 }}>
                <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>
                  No auto-renew. Access starts right after payment.
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setCheckoutPlanId(selectedPlan.id);
                    setShowUpsellModal(false);
                    setPhoneError('');
                    setShowPhoneModal(true);
                  }}
                  style={{ paddingVertical: 6, marginTop: 4 }}
                >
                  <Text style={{ fontSize: 13.5, color: colors.muted, textDecorationLine: 'underline' }}>
                    {isMonthlyPick
                      ? 'Continue with ₹199 (30 days) only'
                      : isMocksPick
                      ? 'Continue with ₹49 All Mocks only'
                      : 'Continue with ₹49 Daily PDFs only'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={showPhoneModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!loading) setShowPhoneModal(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* Modal Header Icon */}
            <View style={styles.modalHeaderIcon}>
              <Phone size={24} color="#2f8f62" />
            </View>
            <Text style={styles.modalTitle}>Enter Mobile Number</Text>
            <Text style={styles.modalSubtitle}>
              Cashfree requires your 10-digit mobile number for transaction receipts and payment verification.
            </Text>

            {/* Input Box */}
            <View style={[styles.phoneInputContainer, phoneError ? styles.phoneInputContainerError : null]}>
              <View style={styles.phoneCountryPrefix}>
                <Text style={styles.phoneCountryFlag}>🇮🇳</Text>
                <Text style={styles.phoneCountryCode}>+91</Text>
              </View>
              <TextInput
                style={styles.phoneTextInput}
                placeholder="Enter 10-digit number"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                maxLength={10}
                value={phoneNumber}
                onChangeText={(text) => {
                  const cleaned = text.replace(/\D/g, '');
                  setPhoneNumber(cleaned);
                  if (cleaned.length === 10) {
                    setPhoneError('');
                  }
                }}
                autoFocus
              />
            </View>

            {phoneError ? (
              <Text style={styles.phoneErrorText}>{phoneError}</Text>
            ) : null}

            {/* Modal Actions */}
            <TouchableOpacity
              style={[
                styles.modalSubmitBtn,
                !isCleanPhoneValid && styles.modalSubmitBtnDisabled,
              ]}
              onPress={() => {
                const clean = phoneNumber.replace(/\D/g, '').slice(-10);
                if (clean.length !== 10) {
                  setPhoneError('Please enter a valid 10-digit mobile number');
                  return;
                }
                proceedWithPayment(clean);
              }}
              disabled={loading || !isCleanPhoneValid}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.modalSubmitBtnText}>Proceed to Payment · ₹{appliedCoupon ? (appliedCoupon.isFree ? 0 : appliedCoupon.finalAmount) : activeCheckoutPlan.price}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setShowPhoneModal(false)}
              disabled={loading}
              activeOpacity={0.7}
            >
              <Text style={styles.modalCancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(statusNotice)}
        transparent
        animationType="fade"
        onRequestClose={() => setStatusNotice(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View
              style={[
                styles.modalHeaderIcon,
                statusNotice?.type === 'success'
                  ? { backgroundColor: '#DCFCE7' }
                  : statusNotice?.type === 'error'
                  ? { backgroundColor: '#FEE2E2' }
                  : undefined,
              ]}
            >
              {statusNotice?.type === 'success' ? (
                <CheckCircle2 size={24} color="#16A34A" />
              ) : (
                <ShieldCheck
                  size={24}
                  color={statusNotice?.type === 'error' ? '#DC2626' : '#16241f'}
                />
              )}
            </View>
            <Text style={styles.modalTitle}>{statusNotice?.title}</Text>
            <Text style={styles.modalSubtitle}>{statusNotice?.message}</Text>
            <TouchableOpacity
              style={styles.modalSubmitBtn}
              onPress={() => setStatusNotice(null)}
              activeOpacity={0.88}
            >
              <Text style={styles.modalSubmitBtnText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
    );
  };

  const isPageLoading = isSubscriptionLoading || (user && localSubscribed === null && checkingStatus);

  if (isPageLoading) {
    const loadingView = (
      <View style={{ flex: 1, minHeight: 450, justifyContent: 'center', alignItems: 'center', padding: 32, backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.success} />
        <Text style={{ marginTop: 16, fontSize: 16, fontWeight: '600', color: colors.text }}>
          Verifying All-Access Pass...
        </Text>
        <Text style={{ marginTop: 6, fontSize: 14, color: colors.muted, textAlign: 'center' }}>
          Checking your subscription status with first priority
        </Text>
      </View>
    );

    if (isDesktop) {
      return (
        <DesktopDashboard disableScroll={true}>
          {loadingView}
        </DesktopDashboard>
      );
    }

    return (
      <SafeAreaView style={styles.mobileSafeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.mobileTopBar}>
          <TouchableOpacity
            style={styles.mobileBackBtn}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/');
              }
            }}
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.mobileHeaderCenter}>
            <Text style={styles.mobileHeaderTitle}>Premium Pass</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>
        {loadingView}
      </SafeAreaView>
    );
  }

  // If on large screen / desktop, wrap inside the app's standard DesktopDashboard layout!
  if (isDesktop) {
    return (
      <>
        <DesktopDashboard disableScroll={false}>
          {pageContent}
        </DesktopDashboard>
        {renderPhoneModal()}
      </>
    );
  }

  // On Mobile: Render clean native mobile layout with top header & sticky bottom purchase bar
  // Play Store consumption-only build: preserve status & existing access,
  // hide ALL checkout UI, sticky purchase bar, coupons, UPI, QR & payment modals.
  if (!canInitiateCheckout()) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <ArrowLeft size={18} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 14, fontWeight: '600' }}>Back</Text>
          </TouchableOpacity>
          <View style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 20, gap: 12 }}>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}>
              Your Astra Account Access
            </Text>
            <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
              {isSubscribed
                ? `Active Plan: ${String(currentPlanId || 'Subscribed').replace(/_/g, ' ').toUpperCase()}`
                : 'No active subscription found on this account yet.'}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
              Any subscription or digital book linked to your account syncs automatically here.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
              <TouchableOpacity
                onPress={() => {
                  refreshEntitlements().catch(() => {});
                  refreshSubscription?.();
                }}
                style={{ backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 }}
              >
                <Text style={{ color: colors.accentText, fontWeight: '800', fontSize: 13.5 }}>Refresh Access</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/books/order' as any)}
                style={{ backgroundColor: colors.surface2, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 }}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13.5 }}>My Books</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.mobileSafeArea, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* MOBILE TOP BAR */}
      <View style={[styles.mobileTopBar, { backgroundColor: colors.surface, borderBottomColor: colors.line, borderBottomWidth: 1 }]}>
        <TouchableOpacity
          style={[styles.mobileBackBtn, { backgroundColor: colors.surface2 }]}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/');
            }
          }}
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.mobileHeaderCenter}>
          <AstraMark size={22} />
          <Text style={[styles.mobileHeaderTitle, { color: colors.text }]}>Astra Plans</Text>
        </View>
        <TouchableOpacity
          style={[styles.mobileHelpBtn, { backgroundColor: colors.surface2 }]}
          onPress={() =>
            setStatusNotice({
              title: 'Support',
              message: 'Contact Support: eryzalabs@gmail.com | +917607117079',
              type: 'info',
            })
          }
        >
          <Text style={[styles.mobileHelpText, { color: colors.text }]}>Help</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={[styles.mobileScrollView, { backgroundColor: colors.bg }]}
        contentContainerStyle={{ paddingBottom: visiblePlans.length > 0 ? 100 : 30 }}
        showsVerticalScrollIndicator={false}
      >
        {pageContent}
      </ScrollView>

      {/* STICKY BOTTOM BUY BAR ON MOBILE */}
      {visiblePlans.length > 0 && (
        <View style={[styles.stickyMobileBar, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
          <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
            <Text style={[styles.stickyPrice, { color: colors.text, fontFamily: ChalkboardTypography.headingFamily }]}>
              ₹{finalDisplayPrice}
            </Text>
            <Text style={[styles.stickyPeriod, { color: colors.muted }]} numberOfLines={1}>
              {selectedPlan.name} · {selectedPlan.id === 'lifetime' ? 'lifetime' : selectedPlan.durationLabel.toLowerCase()}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!appliedCoupon?.isFree && (
              <TouchableOpacity
                style={{
                  backgroundColor: colors.surface2,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  opacity: loading ? 0.6 : 1,
                }}
                onPress={() => handlePurchase(true)}
                disabled={loading}
                activeOpacity={0.85}
              >
                <QrCode size={14} color={colors.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.text }}>
                  Pay with QR
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.stickyBuyBtn, { backgroundColor: colors.accent }]}
              onPress={() => handlePurchase(false)}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.accentText} />
              ) : (
                <Text style={[styles.stickyBuyBtnText, { color: colors.accentText }]}>
                  {appliedCoupon?.isFree
                    ? 'Unlock Free'
                    : `Pay ₹${finalDisplayPrice} securely`}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {renderPhoneModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Coupon Box Styles
  couponContainer: {
    backgroundColor: '#f2f5f3',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    padding: 14,
    marginBottom: 16,
  },

  couponHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },

  couponHeaderText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },

  couponInputRow: {
    flexDirection: 'row',
    gap: 8,
  },

  couponInput: {
    flex: 1,
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#16241f',
    letterSpacing: 0.5,
  },

  applyCouponBtn: {
    backgroundColor: '#2f8f62',
    borderRadius: 10,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },

  applyCouponBtnDisabled: {
    backgroundColor: '#94A3B8',
  },

  applyCouponBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },

  couponErrorText: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 6,
    fontWeight: '500',
  },

  appliedCouponBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    padding: 10,
  },

  appliedCouponCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#15803D',
    letterSpacing: 0.5,
  },

  appliedPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },

  appliedPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#16A34A',
  },

  appliedCouponDesc: {
    fontSize: 12,
    color: '#166534',
    marginTop: 2,
    fontWeight: '500',
  },

  removeCouponBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  removeCouponText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },


  pageWrapper: {
    padding: 16,
    maxWidth: 1140,
    alignSelf: 'center',
    width: '100%',
  },

  mobileSafeArea: {
    flex: 1,
    backgroundColor: '#16241f',
  },

  mobileTopBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#16241f',
  },

  mobileBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  mobileHeaderCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  mobileHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },

  mobileHelpBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  mobileHelpText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
    fontWeight: '600',
  },

  mobileScrollView: {
    flex: 1,
    backgroundColor: '#f2f5f3',
  },

  heroBanner: {
    borderRadius: 24,
    padding: 24,
    marginBottom: 24,
    overflow: 'hidden',
  },

  heroContent: {
    zIndex: 2,
  },

  heroTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },

  heroTagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },

  heroTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  heroVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(52, 211, 153, 0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },

  heroVerifiedText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '800',
  },

  heroTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 34,
    marginBottom: 8,
  },

  heroDesc: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
    lineHeight: 20,
    marginBottom: 20,
    maxWidth: 720,
  },

  heroMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },

  heroMetricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    minWidth: 130,
  },

  statIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  metricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#16241f',
  },

  metricLbl: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },

  activePlanCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#34D399',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },

  activePlanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  activeCheckCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },

  activePlanTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 2,
  },

  activePlanSub: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },

  activePlanActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 18,
  },

  exploreTestsBtn: {
    backgroundColor: '#e0a800',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },

  exploreTestsBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  pricingSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },

  pricingLayout: {
    gap: 24,
  },

  pricingLayoutDesktop: {
    flexDirection: 'row',
    gap: 36,
  },

  pricingLeftCol: {
    width: '100%',
  },

  pricingRightCol: {
    width: '100%',
  },

  launchOfferTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },

  launchOfferTagText: {
    color: '#B45309',
    fontSize: 11,
    fontWeight: '800',
  },

  pricingPlanName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#16241f',
    marginBottom: 4,
  },

  pricingPlanSub: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 16,
  },

  anchorPriceBlock: {
    alignItems: 'center',
    marginBottom: 16,
  },

  anchorPriceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },

  anchorCurrency: {
    fontSize: 28,
    fontWeight: '800',
    color: '#16241f',
    marginTop: 4,
  },

  anchorAmount: {
    fontSize: 54,
    fontWeight: '900',
    color: '#16241f',
    lineHeight: 58,
    letterSpacing: -1,
  },

  anchorDiscountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    marginBottom: 6,
  },

  anchorOriginalPrice: {
    fontSize: 18,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '700',
  },

  anchorSavePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },

  anchorSavePillText: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '800',
  },

  anchorTermsText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },

  checklist: {
    gap: 10,
  },

  checkItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },

  checkText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },

  boldText: {
    fontWeight: '800',
    color: '#16241f',
  },

  checkoutActionBox: {
    backgroundColor: '#f2f5f3',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    alignItems: 'center',
  },

  trustShieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },

  trustShieldText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '700',
  },

  planSelectorHeader: {
    width: '100%',
    marginBottom: 12,
  },

  planSelectorTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#16241f',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },

  planSelectorSubtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },

  planSelectorGrid: {
    width: '100%',
    gap: 8,
    marginBottom: 18,
  },

  planCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: '#d5dfd9',
    position: 'relative',
  },

  planCardSelected: {
    borderColor: '#2f8f62',
    backgroundColor: '#e9efeb',
    shadowColor: '#2f8f62',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },

  planBadge: {
    position: 'absolute',
    top: -9,
    right: 12,
    backgroundColor: '#64748B',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    zIndex: 1,
  },

  planBadgeSelected: {
    backgroundColor: '#2f8f62',
  },

  planBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  planBadgeTextSelected: {
    color: '#FFFFFF',
  },

  planCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  planCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },

  planRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  planRadioSelected: {
    borderColor: '#2f8f62',
  },

  planRadioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2f8f62',
  },

  planName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },

  planNameSelected: {
    color: '#16241f',
    fontWeight: '800',
  },

  planDuration: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
    marginTop: 1,
  },

  planPriceCol: {
    alignItems: 'flex-end',
  },

  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },

  planPrice: {
    fontSize: 16,
    fontWeight: '900',
    color: '#16241f',
  },

  planPriceSelected: {
    color: '#16241f',
  },

  planOriginalPrice: {
    fontSize: 12,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },

  payNowBtn: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#2f8f62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 8,
  },

  payNowBtnDisabled: {
    opacity: 0.6,
  },

  payNowGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
    gap: 8,
  },

  payNowBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  clarityPointsList: {
    width: '100%',
    gap: 8,
    marginTop: 8,
    marginBottom: 16,
  },

  clarityPoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  clarityPointText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },

  cleanTrustRow: {
    width: '100%',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#d5dfd9',
    alignItems: 'center',
  },

  cleanTrustText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 6,
  },

  cleanPayBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },

  cleanPayBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  beforePurchasingGrid: {
    gap: 12,
  },

  beforePurchasingGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },

  beforePurchasingCard: {
    flex: 1,
    minWidth: 240,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },

  bpCardQuestion: {
    fontSize: 14,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 6,
  },

  bpCardAnswer: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },

  reportTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#e9efeb',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },

  reportTagText: {
    color: '#16241f',
    fontSize: 11,
    fontWeight: '700',
  },

  sampleReportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },

  reportCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 16,
  },

  reportExamName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 2,
  },

  reportScoreText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },

  reportScoreHighlight: {
    fontSize: 16,
    fontWeight: '900',
    color: '#2f8f62',
  },

  percentileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },

  percentileBadgeText: {
    color: '#047857',
    fontSize: 12,
    fontWeight: '800',
  },

  reportMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },

  reportMetricBox: {
    flex: 1,
    minWidth: 110,
    backgroundColor: '#f2f5f3',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  reportMetricLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 2,
  },

  reportMetricVal: {
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 2,
  },

  reportMetricSub: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
  },

  reportSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 12,
  },

  reportBarsList: {
    gap: 12,
    marginBottom: 18,
  },

  reportBarItem: {
    gap: 4,
  },

  reportBarLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  reportBarTopic: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },

  reportBarPct: {
    fontSize: 11,
    fontWeight: '800',
  },

  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },

  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },

  aiAlertBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },

  aiAlertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },

  aiAlertTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },

  aiAlertText: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 18,
  },

  sectionBlock: {
    marginBottom: 28,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#16241f',
  },

  interactiveHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },

  bilingualToggle: {
    flexDirection: 'row',
    backgroundColor: '#d5dfd9',
    borderRadius: 10,
    padding: 3,
  },

  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },

  toggleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  toggleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },

  toggleBtnTextActive: {
    color: '#16241f',
    fontWeight: '800',
  },

  sampleQuestionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },

  sampleCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  topicBadge: {
    backgroundColor: '#e9efeb',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },

  topicBadgeText: {
    color: '#16241f',
    fontSize: 11,
    fontWeight: '700',
  },

  marksBadgeText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },

  sampleQuestionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
    lineHeight: 22,
    marginBottom: 16,
  },

  optionsList: {
    gap: 8,
    marginBottom: 14,
  },

  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d5dfd9',
    backgroundColor: '#FFFFFF',
  },

  optionItemSelected: {
    borderColor: '#e0a800',
    backgroundColor: '#e9efeb',
  },

  optionItemCorrect: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },

  optionItemWrong: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },

  optionLetterCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  optionLetterCircleSelected: {
    backgroundColor: '#e0a800',
  },

  optionLetterCircleCorrect: {
    backgroundColor: '#10B981',
  },

  optionLetterCircleWrong: {
    backgroundColor: '#EF4444',
  },

  optionLetterText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },

  optionContentText: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },

  explanationBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },

  explanationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },

  explanationTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#065F46',
  },

  explanationText: {
    fontSize: 12,
    color: '#047857',
    lineHeight: 18,
  },

  revealHintBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },

  revealHintText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2f8f62',
  },

  modulesGrid: {
    gap: 12,
  },

  modulesGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },

  moduleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  moduleCardDesktop: {
    width: '48.8%',
  },

  moduleCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },

  moduleCountBadge: {
    backgroundColor: '#f2f5f3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  moduleCountText: {
    fontSize: 11,
    fontWeight: '800',
  },

  moduleTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 4,
  },

  moduleHighlights: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },

  comparisonTable: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  compTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f5f3',
    borderBottomWidth: 1,
    borderBottomColor: '#d5dfd9',
  },

  compHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },

  compHeaderHighlight: {
    backgroundColor: '#e9efeb',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
  },

  compTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 12,
  },

  compColFeature: {
    flex: 1.4,
    paddingHorizontal: 16,
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },

  compColFree: {
    flex: 1,
    paddingHorizontal: 8,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },

  compColPremium: {
    flex: 1.2,
    paddingHorizontal: 8,
    fontSize: 12,
    color: '#16241f',
    textAlign: 'center',
  },

  compBold: {
    fontWeight: '800',
  },

  faqList: {
    gap: 10,
  },

  faqCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  faqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  faqQuestion: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#16241f',
    paddingRight: 8,
  },

  faqAnswer: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },

  bottomCtaBanner: {
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 20,
  },

  bottomCtaContent: {
    alignItems: 'center',
    zIndex: 2,
  },

  bottomTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
  },

  bottomTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },

  bottomTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 6,
  },

  bottomSub: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    maxWidth: 560,
    lineHeight: 19,
    marginBottom: 18,
  },

  bottomBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    marginBottom: 8,
  },

  bottomBtnText: {
    color: '#16241f',
    fontSize: 15,
    fontWeight: '900',
  },

  bottomFootnote: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.75)',
  },

  supportBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d5dfd9',
  },

  supportTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 2,
  },

  supportDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },

  stickyMobileBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#d5dfd9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 8,
  },

  stickyPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },

  stickyPrice: {
    fontSize: 22,
    fontWeight: '900',
    color: '#16241f',
  },

  stickyPriceCut: {
    fontSize: 13,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },

  stickyPeriod: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },

  stickyBuyBtn: {
    backgroundColor: '#2f8f62',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: '#2f8f62',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },

  stickyBuyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    width: '100%',
    maxWidth: 440,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 25,
    elevation: 10,
  },

  modalHeaderIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#e9efeb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#16241f',
    marginBottom: 8,
    textAlign: 'center',
  },

  modalSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },

  phoneInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#d5dfd9',
    borderRadius: 12,
    width: '100%',
    height: 52,
    backgroundColor: '#f2f5f3',
    overflow: 'hidden',
  },

  phoneInputContainerError: {
    borderColor: '#EF4444',
  },

  phoneCountryPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    height: '100%',
    borderRightWidth: 1,
    borderRightColor: '#d5dfd9',
    gap: 6,
  },

  phoneCountryFlag: {
    fontSize: 16,
  },

  phoneCountryCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },

  phoneTextInput: {
    flex: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#16241f',
    height: '100%',
  },

  phoneErrorText: {
    fontSize: 12,
    color: '#EF4444',
    marginTop: 6,
    alignSelf: 'flex-start',
    fontWeight: '500',
  },

  modalSubmitBtn: {
    backgroundColor: '#2f8f62',
    width: '100%',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: '#2f8f62',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },

  modalSubmitBtnDisabled: {
    backgroundColor: '#94A3B8',
    shadowOpacity: 0,
    elevation: 0,
  },

  modalSubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  modalCancelBtn: {
    marginTop: 12,
    paddingVertical: 8,
  },

  modalCancelBtnText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },

});
