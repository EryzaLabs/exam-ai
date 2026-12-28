import React from 'react';
import { ScrollView } from 'react-native';
import AppShell from './chalkboard/AppShell';

export default function DesktopDashboard({
  children,
  disableScroll,
}: React.PropsWithChildren<{ disableScroll?: boolean }>) {
  return (
    <AppShell maxWidth={1152}>
      {disableScroll ? (
        children
      ) : (
        <ScrollView contentContainerStyle={{ padding: 24 }}>{children}</ScrollView>
      )}
    </AppShell>
  );
}
