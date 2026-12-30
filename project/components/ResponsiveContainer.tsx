import React from 'react';
import { View, ViewStyle, StyleSheet, Platform, StatusBar, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/theme-context';

interface ResponsiveContainerProps {
  children: React.ReactNode;
  style?: ViewStyle;
  maxWidth?: number | string;
}

export default function ResponsiveContainer({
  children,
  style,
  maxWidth = '100%', // Fully responsive for web
}: ResponsiveContainerProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const numericMaxWidth = typeof maxWidth === 'number' ? maxWidth : 1200;
  const isWideScreen = typeof maxWidth === 'number' ? width > maxWidth : false;
  const safeTop =
    Platform.OS === 'android'
      ? Math.max(insets.top, StatusBar.currentHeight || 0)
      : Platform.OS === 'web'
        ? 0
        : insets.top;
  const safeBottom = Platform.OS === 'android' ? insets.bottom : 0;

  return (
    <View
      style={[
        styles.outerContainer,
        { backgroundColor: colors.background, paddingTop: safeTop, paddingBottom: safeBottom },
        isWideScreen && { backgroundColor: colors.background },
      ]}
    >
      <View
        style={[
          styles.innerContainer,
          { backgroundColor: colors.background },
          isWideScreen && { 
            maxWidth, 
            width: '100%', 
            alignSelf: 'center', 
          } as any,
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    width: '100%',
  },
  innerContainer: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
});
