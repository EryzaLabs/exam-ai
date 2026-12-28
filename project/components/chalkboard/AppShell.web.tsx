import React from 'react';
import { View } from 'react-native';
import { useChalkboardTheme } from '@/constants/chalkboard-theme';
import { StudyHeader } from '../web/StudyHeader';
import type { AppShellProps } from './AppShell';

export default function AppShell({ children, maxWidth = 920 }: AppShellProps) {
  const { colors } = useChalkboardTheme();
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.bg }}>
      <StudyHeader />
      <View
        style={{
          flex: 1,
          minHeight: 0,
          width: '100%',
          alignSelf: 'center',
          maxWidth: maxWidth || undefined,
        }}
      >
        {children}
      </View>
    </View>
  );
}
