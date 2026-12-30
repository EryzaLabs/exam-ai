import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, CheckCircle2, Trash2 } from 'lucide-react-native';
import AppShell from '@/components/chalkboard/AppShell';
import Card from '@/components/chalkboard/Card';
import Button from '@/components/chalkboard/Button';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { useAuth } from '@/context/auth-context';
import { API_BASE_URL } from '@/config/api';

export default function DeleteAccountScreen() {
  const { colors, typography } = useChalkboardTheme();
  const { user } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ requestId: string; retentionNotice: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!user) {
      router.push('/login' as any);
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const token = await user.getIdToken();
      const resp = await fetch(`${API_BASE_URL}/account/delete-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmed: true }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || 'Request failed');
      setResult({
        requestId: data.requestId || 'pending',
        retentionNotice: data.retentionNotice || 'Your account deletion request has been queued.',
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to submit request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell maxWidth={680}>
      <ScrollView contentContainerStyle={styles.container}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={16} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 13.5, fontWeight: '600' }}>Back</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.text, fontFamily: typography.headingFamily }]}>
          Delete Astra Exam Prep Account
        </Text>

        {result ? (
          <Card style={{ gap: 10, borderColor: colors.success }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={20} color={colors.success} />
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>
                Deletion Request Recorded
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 13.5 }}>
              Reference ID: {result.requestId}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13.5, lineHeight: 20 }}>
              {result.retentionNotice}
            </Text>
          </Card>
        ) : (
          <Card style={{ gap: 12 }}>
            <Text style={{ color: colors.text, fontSize: 14.5, lineHeight: 21 }}>
              Request permanent deletion of your Astra Exam Prep account, profile, preferences, and registered push notification tokens.
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>
              Retention disclosure: Completed payment receipts and tax records may be retained strictly as required by applicable financial and legal obligations.
            </Text>
            {error ? <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text> : null}
            <Button
              title={
                !user
                  ? 'Sign In to Delete Account'
                  : submitting
                  ? 'Submitting Request...'
                  : 'Confirm Permanent Account Deletion'
              }
              variant="primary"
              disabled={submitting}
              onPress={handleConfirmDelete}
              icon={<Trash2 size={15} color={colors.accentText} />}
            />
          </Card>
        )}
      </ScrollView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: 48, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 24, fontWeight: '800' },
});
