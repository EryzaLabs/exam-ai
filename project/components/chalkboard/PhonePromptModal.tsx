import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Phone, ShieldCheck } from 'lucide-react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import Modal from './Modal';
import Button from './Button';

type Resolver = (phone: string | null) => void;
let activeHandler: ((resolve: Resolver) => void) | null = null;

export function requestPhoneNumberModal(): Promise<string | null> {
  return new Promise((resolve) => {
    if (activeHandler) {
      activeHandler(resolve);
    } else {
      resolve(null);
    }
  });
}

export default function PhonePromptModal() {
  const { colors, radii } = useChalkboardTheme();
  const [visible, setVisible] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resolver, setResolver] = useState<Resolver | null>(null);

  useEffect(() => {
    activeHandler = (res) => {
      setPhone('');
      setError(null);
      setResolver(() => res);
      setVisible(true);
    };
    return () => {
      activeHandler = null;
    };
  }, []);

  const handleClose = () => {
    setVisible(false);
    if (resolver) {
      resolver(null);
      setResolver(null);
    }
  };

  const handleSubmit = () => {
    const clean = phone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setVisible(false);
    if (resolver) {
      resolver(clean);
      setResolver(null);
    }
  };

  return (
    <Modal
      visible={visible}
      onClose={handleClose}
      title="Mobile Number for Receipt"
      maxWidth={420}
    >
      <View style={styles.body}>
        <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.muted }}>
          Enter your 10-digit WhatsApp/SMS number for your Cashfree payment receipt.
        </Text>
        <View
          style={[
            styles.inputRow,
            {
              backgroundColor: colors.bg,
              borderColor: error ? colors.danger : colors.accent,
              borderRadius: radii.input,
            },
          ]}
        >
          <View
            style={[
              styles.prefixBadge,
              { backgroundColor: colors.surface2, borderRightColor: colors.line },
            ]}
          >
            <Phone size={15} color={colors.accent} />
            <Text style={[styles.prefixText, { color: colors.text }]}>+91</Text>
          </View>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="9876543210"
            placeholderTextColor={colors.muted}
            keyboardType="phone-pad"
            maxLength={10}
            value={phone}
            onChangeText={(val) => {
              setPhone(val.replace(/\D/g, '').slice(0, 10));
              if (error) setError(null);
            }}
            onSubmitEditing={handleSubmit}
            autoFocus
          />
        </View>

        {error && (
          <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
        )}

        <View style={styles.trustRow}>
          <ShieldCheck size={14} color={colors.success} />
          <Text style={[styles.trustText, { color: colors.muted }]}>
            Used only for Cashfree order verification & receipt.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            title="Cancel"
            variant="ghost"
            onPress={handleClose}
            style={{ flex: 1 }}
          />
          <Button
            title="Continue to Pay"
            variant="primary"
            onPress={handleSubmit}
            style={{ flex: 1.5 }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    height: 52,
    overflow: 'hidden',
  },
  prefixBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: '100%',
    borderRightWidth: 1,
  },
  prefixText: { fontSize: 15, fontWeight: '700' },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.8,
    height: '100%',
  },
  errorText: { fontSize: 12.5, fontWeight: '500', marginTop: -4 },
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trustText: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
