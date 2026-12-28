import React, { useEffect } from 'react';
import { router } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import AppShell from '@/components/chalkboard/AppShell';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';

export default function BookCartRedirect() {
  const { colors } = useChalkboardTheme();
  useEffect(() => {
    router.replace('/books' as any);
  }, []);
  return (
    <AppShell>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    </AppShell>
  );
}
