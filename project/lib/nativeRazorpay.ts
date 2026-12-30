import { Platform } from 'react-native';

export interface NativeRazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
}

export interface NativeRazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export async function openNativeRazorpay(
  options: NativeRazorpayOptions
): Promise<NativeRazorpaySuccess> {
  if (Platform.OS === 'web') {
    throw new Error('Native Razorpay SDK is only available on iOS/Android.');
  }

  // Lazy-require so web bundles never touch the native module
  const mod = require('react-native-razorpay');
  const RazorpayCheckout = mod?.default || mod;

  if (!RazorpayCheckout?.open) {
    throw new Error('Native Razorpay checkout module is not available.');
  }

  return await RazorpayCheckout.open(options);
}
