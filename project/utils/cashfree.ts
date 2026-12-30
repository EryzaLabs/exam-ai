import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { auth } from '@/services/firebaseConfig';
import { requestPhoneNumberModal } from '@/components/chalkboard/PhonePromptModal';
import { requestUpiPaymentModal } from '@/components/chalkboard/UpiPaymentModal';
import { openRazorpayQrModal } from '@/components/chalkboard/RazorpayQrModal';
import { openNativeRazorpay } from '@/lib/nativeRazorpay';
import { canInitiateCheckout } from '@/config/checkout-policy';

const USE_DIRECT_UPI = process.env.EXPO_PUBLIC_DIRECT_UPI === 'true';
const RAZORPAY_KEY_ID = process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID || '';

/**
 * Dynamically loads Razorpay Standard Checkout JS SDK onto the web page.
 */
const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    if (Platform.OS !== 'web') {
      return reject('Razorpay Web SDK is only supported on web currently');
    }
    if (typeof window !== 'undefined' && (window as any).Razorpay) {
      return resolve(true);
    }
    const existingScript = document.getElementById('razorpay-checkout-js');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true));
      existingScript.addEventListener('error', () => reject('Failed to load Razorpay SDK'));
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => reject('Failed to load Razorpay SDK script from CDN');
    document.body.appendChild(script);
  });
};

import { API_BASE_URL } from '@/config/api';
export const PENDING_ORDER_STORAGE_KEY = '@astra_pending_payment_order';

/**
 * Dynamically loads the official Cashfree JS SDK v3 onto the web page.
 */
const loadCashfreeScript = (): Promise<boolean> => {
  return new Promise((resolve, reject) => {
    if (Platform.OS !== 'web') {
      return reject('Cashfree Web SDK is only supported on web currently');
    }

    // Check if Cashfree global is already available
    if (typeof window !== 'undefined' && (window as any).Cashfree) {
      return resolve(true);
    }

    // Check if script tag is already in DOM
    const existingScript = document.getElementById('cashfree-js-sdk');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(true));
      existingScript.addEventListener('error', () => reject('Failed to load Cashfree SDK'));
      return;
    }

    const script = document.createElement('script');
    script.id = 'cashfree-js-sdk';
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => reject('Failed to load Cashfree SDK script from CDN');
    document.body.appendChild(script);
  });
};

export interface InitiatePaymentOptions {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  amountInPaise?: number;
  amountInRupees?: number;
  couponCode?: string;
  planId?: string;
  subject?: string;
}

/**
 * Initiates checkout via Cashfree Payment Gateway (v2023-08-01 / v3 SDK).
 * 1. Creates an order on backend to obtain payment_session_id.
 * 2. Mounts Cashfree checkout modal.
 * 3. Verifies payment completion with backend.
 */
export const verifyOrderWithServer = async (
  orderId: string,
  uid?: string,
  planId?: string,
  subject?: string
): Promise<{ success: boolean; status?: string; message?: string }> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const idToken = await auth.currentUser?.getIdToken().catch(() => null);
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  const verifyResponse = await fetch(`${API_BASE_URL}/payment/verify`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ order_id: orderId, uid, plan_id: planId, subject }),
  });
  const verifyData = await verifyResponse.json().catch(() => ({}));
  const isPaid = Boolean(verifyData?.success === true || verifyData?.order_status === 'PAID');
  if (isPaid) {
    AsyncStorage.removeItem(PENDING_ORDER_STORAGE_KEY).catch(() => {});
  }
  return {
    success: isPaid,
    status: verifyData?.order_status,
    message: verifyData?.message,
  };
};

export const initiateRazorpayQrPayment = async (
  onSuccess: () => void,
  onError: (error: string) => void,
  optionsInput?: InitiatePaymentOptions
) => {
  if (!canInitiateCheckout()) {
    onError('In-app checkout is disabled in this distribution build.');
    return;
  }
  try {
    if (!auth.currentUser) {
      onError('Please log in before making a purchase.');
      return;
    }
    const amountInRupees =
      optionsInput?.amountInRupees ??
      (optionsInput?.amountInPaise ? Math.round(optionsInput.amountInPaise / 100) : 499);
    const currentUid = optionsInput?.userId || auth.currentUser?.uid;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (idToken) headers.Authorization = `Bearer ${idToken}`;

    const res = await fetch(`${API_BASE_URL}/payment/razorpay/create-qr`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amount: amountInRupees,
        uid: currentUid,
        plan_id: optionsInput?.planId || 'lifetime',
        subject: optionsInput?.subject,
        coupon_code: optionsInput?.couponCode,
        customer_name: optionsInput?.userName || auth.currentUser?.displayName || 'Aspirant',
        customer_email: optionsInput?.userEmail || auth.currentUser?.email || '',
        customer_phone: optionsInput?.userPhone || '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.qr_id || !data?.image_url) {
      const errMsg = String(data?.error || '');
      // If Razorpay QR Codes API is not enabled on this merchant account, fall back cleanly to Razorpay Standard Checkout
      if (res.status === 404 || /not found|not enabled|qr/i.test(errMsg)) {
        await initiatePayment(onSuccess, onError, optionsInput);
        return;
      }
      throw new Error(errMsg || 'Failed to generate Razorpay QR code');
    }

    const paid = await openRazorpayQrModal({
      qrId: data.qr_id,
      imageUrl: data.image_url,
      amountRupees: data.amount_rupees ?? amountInRupees,
      planName: data.plan_name || 'Astra Exam AI Pass',
    });

    if (paid) {
      onSuccess();
    } else {
      onError('Payment cancelled');
    }
  } catch (err: any) {
    onError(err?.message || 'Failed to start Razorpay QR payment');
  }
};

export const initiatePayment = async (
  onSuccess: () => void,
  onError: (error: string) => void,
  optionsInput?: InitiatePaymentOptions
) => {
  if (!canInitiateCheckout()) {
    onError('In-app checkout is disabled in this distribution build.');
    return;
  }
  try {
    if (!auth.currentUser) {
      onError('Please log in before making a purchase.');
      return;
    }
    if (Platform.OS === 'web') {
      // 1. Ensure Cashfree SDK is loaded on web
      await loadCashfreeScript();

      if (!(window as any).Cashfree) {
        throw new Error('Cashfree SDK is not available after script injection');
      }
    }

    // Calculate amount in Rupees
    let amountInRupees = 499;
    if (optionsInput?.amountInRupees) {
      amountInRupees = optionsInput.amountInRupees;
    } else if (optionsInput?.amountInPaise) {
      amountInRupees = Math.round(optionsInput.amountInPaise / 100);
    }

    // Resolve customer phone number
    let userPhone = (optionsInput?.userPhone || '').replace(/\D/g, '').slice(-10);
    if (!userPhone || userPhone.length !== 10) {
      try {
        const storedPhone = await AsyncStorage.getItem('@user_phone_number');
        if (storedPhone) {
          userPhone = storedPhone.replace(/\D/g, '').slice(-10);
        }
      } catch (e) {}
    }

    if (!userPhone || userPhone.length !== 10) {
      const entered = await requestPhoneNumberModal();
      if (!entered) {
        onError('Payment cancelled');
        return;
      }
      userPhone = entered.replace(/\D/g, '').slice(-10);
      if (userPhone.length === 10) {
        AsyncStorage.setItem('@user_phone_number', userPhone).catch(() => {});
      }
    }

    const currentUid = optionsInput?.userId || auth.currentUser?.uid;

    // 1. Razorpay Checkout (Web SDK on web, Native SDK on Android/iOS)
    if (!USE_DIRECT_UPI) {
      if (Platform.OS === 'web') {
        await loadRazorpayScript();
        if (!(window as any).Razorpay) {
          throw new Error('Razorpay SDK is not available after script injection');
        }
      }

      const orderHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) orderHeaders.Authorization = `Bearer ${idToken}`;

      const orderRes = await fetch(`${API_BASE_URL}/payment/razorpay/create-order`, {
        method: 'POST',
        headers: orderHeaders,
        body: JSON.stringify({
          amount: amountInRupees,
          currency: 'INR',
          receipt: `rcpt_${Date.now()}`,
          uid: currentUid,
          plan_id: optionsInput?.planId || 'lifetime',
          subject: optionsInput?.subject,
          coupon_code: optionsInput?.couponCode,
        }),
      });

      if (!orderRes.ok) {
        const errData = await orderRes.json().catch(() => ({}));
        throw new Error(errData.error || `Failed to create Razorpay order (HTTP ${orderRes.status})`);
      }

      const orderData = await orderRes.json();
      const { order_id, amount, currency, key_id } = orderData;

      AsyncStorage.setItem(
        PENDING_ORDER_STORAGE_KEY,
        JSON.stringify({
          order_id,
          uid: currentUid,
          planId: optionsInput?.planId,
          subject: optionsInput?.subject,
          gateway: 'razorpay',
          createdAt: Date.now(),
        })
      ).catch(() => {});

      if (Platform.OS !== 'web') {
        try {
          const rzpResponse = await openNativeRazorpay({
            key: key_id || RAZORPAY_KEY_ID,
            amount,
            currency: currency || 'INR',
            name: 'Astra Exam AI',
            description: `${optionsInput?.planId || 'Premium'} Pass`,
            order_id,
            prefill: {
              name: optionsInput?.userName || 'Aspirant',
              email: optionsInput?.userEmail || 'aspirant@exam-ai.com',
              contact: userPhone || '9999999999',
            },
            theme: { color: '#f2c94c' },
          });

          const verifyHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
          const freshToken = await auth.currentUser?.getIdToken().catch(() => null);
          if (freshToken) verifyHeaders.Authorization = `Bearer ${freshToken}`;

          const verifyRes = await fetch(`${API_BASE_URL}/payment/razorpay/verify-payment`, {
            method: 'POST',
            headers: verifyHeaders,
            body: JSON.stringify({
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
              uid: currentUid,
              plan_id: optionsInput?.planId,
              subject: optionsInput?.subject,
              customer_email: optionsInput?.userEmail,
              customer_phone: userPhone,
            }),
          });
          const verifyData = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && verifyData?.success) {
            await AsyncStorage.removeItem(PENDING_ORDER_STORAGE_KEY).catch(() => {});
            onSuccess();
          } else {
            onError(verifyData?.error || 'Payment signature verification failed');
          }
        } catch (err: any) {
          const desc =
            err?.error?.description || err?.description || err?.message || 'Payment cancelled by user';
          onError(desc);
        }
        return;
      }

      const rzp = new (window as any).Razorpay({
        key: key_id || RAZORPAY_KEY_ID,
        amount,
        currency: currency || 'INR',
        name: 'Astra Exam AI',
        description: `${optionsInput?.planId || 'Premium'} Pass`,
        order_id,
        prefill: {
          name: optionsInput?.userName || 'Aspirant',
          email: optionsInput?.userEmail || 'aspirant@exam-ai.com',
          contact: userPhone || '9999999999',
        },
        theme: { color: '#f2c94c' },
        config: {
          display: {
            blocks: {
              upi: {
                name: 'Pay via UPI (QR / App / ID)',
                instruments: [
                  {
                    method: 'upi',
                    flows: ['qr', 'intent', 'collect'],
                  },
                ],
              },
            },
            sequence: ['block.upi'],
            preferences: {
              show_default_blocks: true,
            },
          },
        },
        modal: {
          ondismiss: () => {
            onError('Payment cancelled by user');
          },
        },
        handler: async (rzpResponse: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
            const freshToken = await auth.currentUser?.getIdToken().catch(() => null);
            if (freshToken) verifyHeaders.Authorization = `Bearer ${freshToken}`;

            const verifyRes = await fetch(`${API_BASE_URL}/payment/razorpay/verify-payment`, {
              method: 'POST',
              headers: verifyHeaders,
              body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
                uid: currentUid,
                plan_id: optionsInput?.planId,
                subject: optionsInput?.subject,
                customer_email: optionsInput?.userEmail,
                customer_phone: userPhone,
              }),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));
            if (verifyRes.ok && verifyData?.success) {
              await AsyncStorage.removeItem(PENDING_ORDER_STORAGE_KEY).catch(() => {});
              onSuccess();
            } else {
              onError(verifyData?.error || 'Payment signature verification failed');
            }
          } catch (err: any) {
            onError(err?.message || 'Error verifying Razorpay payment');
          }
        },
      });

      rzp.on('payment.failed', (resp: any) => {
        onError(resp?.error?.description || 'Razorpay payment failed');
      });

      rzp.open();
      return;
    }

    // Temporary production workaround if Direct UPI is enabled:
    // Go directly to UPI + UTR claim flow without triggering Cashfree errors.
    if (USE_DIRECT_UPI) {
      await requestUpiPaymentModal({
        uid: currentUid,
        planId: optionsInput?.planId || 'monthly',
        amountInRupees,
        couponCode: optionsInput?.couponCode,
        subject: optionsInput?.subject,
        userEmail: optionsInput?.userEmail,
        userPhone,
      });
      return;
    }

    // 2. Call backend to create order & generate payment_session_id
    console.log(`[Cashfree] Creating order on backend for ₹${amountInRupees} (UID: ${currentUid || 'anonymous'}, Phone: ${userPhone || '9999999999'})...`);
    const orderHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (idToken) orderHeaders.Authorization = `Bearer ${idToken}`;

    const orderResponse = await fetch(`${API_BASE_URL}/payment/create-order`, {
      method: 'POST',
      headers: orderHeaders,
      body: JSON.stringify({
        amount: amountInRupees,
        currency: 'INR',
        uid: currentUid,
        plan_id: optionsInput?.planId || 'lifetime',
        subject: optionsInput?.subject,
        customer_name: optionsInput?.userName || 'Aspirant',
        customer_email: optionsInput?.userEmail || 'aspirant@exam-ai.com',
        customer_phone: userPhone || '9999999999',
        coupon_code: optionsInput?.couponCode,
      }),
    });

    if (!orderResponse.ok) {
      const errData = await orderResponse.json().catch(() => ({}));
      throw new Error(errData.error || `Failed to create payment order (HTTP ${orderResponse.status})`);
    }

    const orderData = await orderResponse.json();
    const { order_id, payment_session_id, payment_link } = orderData;

    if (!payment_session_id) {
      throw new Error('Backend did not return a valid payment_session_id from Cashfree');
    }

    // Save pending order locally for interrupted-checkout recovery
    AsyncStorage.setItem(
      PENDING_ORDER_STORAGE_KEY,
      JSON.stringify({
        order_id,
        uid: currentUid,
        planId: optionsInput?.planId,
        subject: optionsInput?.subject,
        createdAt: Date.now(),
      })
    ).catch(() => {});

    if (orderData.is_sandbox_fallback) {
      console.log('[Cashfree] Sandbox test fallback mode active. Verifying with server...');
      try {
        const res = await verifyOrderWithServer(
          order_id,
          currentUid,
          optionsInput?.planId,
          optionsInput?.subject
        );
        if (res.success) {
          onSuccess();
        } else {
          onError(res.message || 'Sandbox verification failed');
        }
      } catch (err: any) {
        onError(err?.message || 'Unable to verify sandbox order');
      }
      return;
    }

    // Native (iOS / Android): open hosted Cashfree payment link in WebBrowser then verify
    if (Platform.OS !== 'web') {
      if (!payment_link) {
        onError('Payment link unavailable for mobile checkout');
        return;
      }
      await WebBrowser.openBrowserAsync(payment_link);
      try {
        const res = await verifyOrderWithServer(
          order_id,
          currentUid,
          optionsInput?.planId,
          optionsInput?.subject
        );
        if (res.success) {
          onSuccess();
        } else {
          onError(res.message || `Payment not completed (${res.status || 'PENDING'})`);
        }
      } catch (err: any) {
        onError(err?.message || 'Could not verify payment status. Please check again shortly.');
      }
      return;
    }

    // 3. Initialize Cashfree instance matching the backend's authoritative environment
    const envMode = (
      orderData.cashfree_env ||
      process.env.EXPO_PUBLIC_CASHFREE_ENV ||
      'sandbox'
    ).toLowerCase();
    const mode = envMode === 'production' ? 'production' : 'sandbox';

    const cashfree = (window as any).Cashfree({ mode });

    // 4. Open Cashfree checkout in popup modal
    const checkoutOptions = {
      paymentSessionId: payment_session_id,
      redirectTarget: '_modal',
    };

    cashfree
      .checkout(checkoutOptions)
      .then(async (result: any) => {
        if (result && result.error) {
          console.warn('[Cashfree] Checkout error:', result.error);
          onError(result.error.message || 'Payment cancelled by user');
          return;
        }

        if (result && result.redirect) {
          console.log('[Cashfree] Customer redirected to external authentication');
          return;
        }

        // 5. Verify payment status strictly with our server
        console.log(`[Cashfree] Checkout finished for order ${order_id}. Verifying...`);
        try {
          const res = await verifyOrderWithServer(
            order_id,
            currentUid,
            optionsInput?.planId,
            optionsInput?.subject
          );
          if (res.success) {
            console.log('[Cashfree] Payment verified successfully!');
            onSuccess();
          } else {
            onError(res.message || `Payment was not completed (status: ${res.status || 'UNKNOWN'})`);
          }
        } catch (verifyErr: any) {
          console.warn('[Cashfree] Verify network issue:', verifyErr);
          onError(verifyErr?.message || 'Unable to verify payment right now. If money was deducted, please refresh in a minute.');
        }
      })
      .catch((err: any) => {
        console.error('[Cashfree] Checkout invocation error:', err);
        onError(err?.message || 'Payment initiation failed');
      });
  } catch (error: any) {
    console.error('[Payment] Error in initiatePayment:', error);
    onError(error?.message || 'Unable to connect to payment gateway');
  }
};
