import React, { useEffect, useState } from 'react';
import { View, Text, Image, ActivityIndicator, StyleSheet } from 'react-native';
import { ShieldCheck, CheckCircle2, IndianRupee, QrCode } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { API_BASE_URL } from '@/config/api';
import { canInitiateCheckout } from '@/config/checkout-policy';
import { auth } from '@/services/firebaseConfig';
import Modal from './Modal';
import Button from './Button';

export interface RazorpayQrParams {
  qrId: string;
  imageUrl: string;
  amountRupees: number;
  planName: string;
}

type Resolver = (paid: boolean) => void;
let activeHandler: ((params: RazorpayQrParams, resolve: Resolver) => void) | null = null;

export function openRazorpayQrModal(params: RazorpayQrParams): Promise<boolean> {
  if (!canInitiateCheckout()) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    if (activeHandler) {
      activeHandler(params, resolve);
    } else {
      resolve(false);
    }
  });
}

export default function RazorpayQrModal() {
  const { colors, radii } = useChalkboardTheme();
  const [visible, setVisible] = useState(false);
  const [params, setParams] = useState<RazorpayQrParams | null>(null);
  const [resolver, setResolver] = useState<Resolver | null>(null);
  const [paid, setPaid] = useState(false);
  const [manualChecking, setManualChecking] = useState(false);

  useEffect(() => {
    activeHandler = (p, res) => {
      setParams(p);
      setPaid(false);
      setManualChecking(false);
      setResolver(() => res);
      setVisible(true);
    };
    return () => {
      activeHandler = null;
    };
  }, []);

  const checkStatus = async (isManual = false) => {
    if (!params?.qrId || paid) return;
    try {
      if (isManual) setManualChecking(true);
      const headers: Record<string, string> = {};
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch(
        `${API_BASE_URL}/payment/razorpay/qr-status/${encodeURIComponent(params.qrId)}`,
        { headers }
      );
      const data = await res.json().catch(() => ({}));
      if (data?.paid) {
        setPaid(true);
        setTimeout(() => {
          setVisible(false);
          if (resolver) {
            resolver(true);
            setResolver(null);
          }
        }, 700);
      }
    } catch {
    } finally {
      if (isManual) setManualChecking(false);
    }
  };

  useEffect(() => {
    if (!visible || !params?.qrId || paid) return;
    const interval = setInterval(() => {
      checkStatus(false);
    }, 3000);
    return () => clearInterval(interval);
  }, [visible, params?.qrId, paid]);

  const handleClose = () => {
    setVisible(false);
    if (resolver) {
      resolver(paid);
      setResolver(null);
    }
  };

  return (
    <Modal visible={visible} onClose={handleClose} title="Razorpay UPI QR Payment" maxWidth={400}>
      <View style={{ gap: 14, alignItems: 'center' }}>
        <View
          style={[
            styles.amountRow,
            { backgroundColor: colors.bg, borderColor: colors.line, borderRadius: radii.button },
          ]}
        >
          <View>
            <Text style={{ fontSize: 12, color: colors.muted, fontWeight: '600' }}>
              {params?.planName || 'Astra Exam AI Pass'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
              <IndianRupee size={18} color={colors.accent} />
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>
                {params?.amountRupees ?? ''}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <QrCode size={16} color={colors.accent} />
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.accent }}>
              DYNAMIC QR
            </Text>
          </View>
        </View>

        {paid ? (
          <View style={{ alignItems: 'center', paddingVertical: 24, gap: 10 }}>
            <CheckCircle2 size={46} color={colors.success} />
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
              Payment Received! Activating pass...
            </Text>
          </View>
        ) : params?.imageUrl ? (
          <>
            <View
              style={{
                backgroundColor: '#FFFFFF',
                padding: 4,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <Image
                source={{ uri: params.imageUrl }}
                style={{ width: 270, height: 380 }}
                resizeMode="contain"
                accessibilityLabel="Razorpay UPI QR code"
              />
            </View>
            <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 }}>
              Scan with GPay, PhonePe, Paytm, or any UPI app (or screenshot &amp; scan from gallery).
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={{ fontSize: 12.5, color: colors.text, fontWeight: '600' }}>
                Waiting for Razorpay confirmation...
              </Text>
            </View>
            <Button
              title={manualChecking ? 'Checking...' : "I've Paid — Check Now"}
              variant="secondary"
              onPress={() => checkStatus(true)}
              loading={manualChecking}
              style={{ width: '100%' }}
            />
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.accent} />
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <ShieldCheck size={14} color={colors.success} />
          <Text style={{ fontSize: 11.5, color: colors.muted }}>
            100% automated verification via Razorpay · No manual UTR needed
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  amountRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
});
